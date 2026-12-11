import cookieParser from 'cookie-parser';
import cors from 'cors';
import crypto from 'crypto';
import express, { type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import fs from 'fs';
import helmet from 'helmet';
import path from 'path';
import sharp from 'sharp';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import type {
  CategoryMeta,
  MenuItem,
  OrderLineItem,
  OrderRecord,
  OrderStatus,
  OutletInfo,
  SelectedOption,
} from '../src/types/menu.ts';
import {
  clearSessionCookie,
  requireAuth,
  requireRole,
  setSessionCookie,
  signSessionToken,
  type AuthedRequest,
} from './auth.ts';
import {
  AppRepository,
  isOutletCurrentlyOpen,
  sanitizeText,
  verifyPassword,
} from './db.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface CreateAppOptions {
  dbPath?: string;
  disableRateLimit?: boolean;
  uploadsDir?: string;
}

class SseHub {
  private adminClients = new Set<Response>();
  private orderClients = new Map<string, Set<Response>>();

  addAdminClient(res: Response) {
    this.adminClients.add(res);
    res.on('close', () => this.adminClients.delete(res));
  }

  addOrderClient(orderId: string, res: Response) {
    let set = this.orderClients.get(orderId);
    if (!set) {
      set = new Set();
      this.orderClients.set(orderId, set);
    }
    set.add(res);
    res.on('close', () => {
      set?.delete(res);
      if (set && set.size === 0) {
        this.orderClients.delete(orderId);
      }
    });
  }

  broadcastAdmin(event: string, data: unknown) {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of this.adminClients) {
      res.write(payload);
    }
  }

  broadcastOrder(orderId: string, order: OrderRecord) {
    const set = this.orderClients.get(orderId);
    if (!set) return;
    const payload = `event: order:updated\ndata: ${JSON.stringify(order)}\n\n`;
    for (const res of set) {
      res.write(payload);
    }
  }
}

const selectedOptionInputSchema = z.object({
  group: z.string().min(1).max(80),
  choices: z.array(z.object({ label: z.string().min(1).max(80) })).max(20),
});

const orderItemInputSchema = z.object({
  menuItemId: z.string().min(1).max(80),
  quantity: z.number().int().min(1).max(20),
  selectedOptions: z.array(selectedOptionInputSchema).max(20).default([]),
  note: z.string().max(240).optional(),
});

const createQrOrderSchema = z.object({
  clientOrderId: z.string().min(6).max(80),
  tableId: z.string().min(1).max(20),
  tableToken: z.string().min(4).max(80),
  customerName: z.string().trim().min(2).max(80),
  whatsapp: z
    .string()
    .trim()
    .max(24)
    .refine((v) => v === '' || /^[0-9+\s-]{9,15}$/.test(v), 'Format WhatsApp tidak valid')
    .optional()
    .or(z.literal('')),
  orderNote: z.string().trim().max(300).optional().or(z.literal('')),
  paymentMethod: z.enum(['CASHIER', 'QRIS']),
  items: z.array(orderItemInputSchema).min(1).max(30),
});

const createManualOrderSchema = z.object({
  clientOrderId: z.string().min(6).max(80),
  source: z.enum(['POS_WALKIN', 'POS_TAKEAWAY']),
  tableId: z.string().max(20).nullable().optional(),
  customerName: z.string().trim().min(1).max(80),
  orderNote: z.string().trim().max(300).optional().or(z.literal('')),
  paymentMethod: z.enum(['CASHIER', 'QRIS']),
  markPaid: z.boolean().optional(),
  paymentChannel: z.enum(['CASH', 'QRIS', 'DEBIT']).optional(),
  items: z.array(orderItemInputSchema).min(1).max(30),
});

function validateAndPriceOrderItems(
  repo: AppRepository,
  rawItems: z.infer<typeof orderItemInputSchema>[]
): { items?: OrderLineItem[]; subtotal?: number; errorStatus?: number; errorMessage?: string } {
  const totalQty = rawItems.reduce((acc, it) => acc + it.quantity, 0);
  if (totalQty > 50) {
    return { errorStatus: 400, errorMessage: 'Total kuantitas per pesanan maksimal 50 item.' };
  }

  const verifiedItems: OrderLineItem[] = [];
  let subtotal = 0;

  for (const reqItem of rawItems) {
    const catalogItem = repo.getMenuItemById(reqItem.menuItemId);
    if (!catalogItem) {
      return {
        errorStatus: 400,
        errorMessage: `Item menu tidak ditemukan: ${reqItem.menuItemId}`,
      };
    }

    if (!catalogItem.isAvailable) {
      return {
        errorStatus: 409,
        errorMessage: `Menu sedang habis: ${catalogItem.name}`,
      };
    }

    const groupMap = new Map(catalogItem.options.map((g) => [g.group, g]));
    const providedGroups = new Map<string, z.infer<typeof selectedOptionInputSchema>>();

    for (const selGrp of reqItem.selectedOptions) {
      const def = groupMap.get(selGrp.group);
      if (!def) {
        return {
          errorStatus: 400,
          errorMessage: `Grup opsi tidak valid (${selGrp.group}) untuk ${catalogItem.name}`,
        };
      }
      if (providedGroups.has(selGrp.group)) {
        return {
          errorStatus: 400,
          errorMessage: `Duplikasi grup opsi (${selGrp.group})`,
        };
      }
      providedGroups.set(selGrp.group, selGrp);
    }

    const verifiedOptions: SelectedOption[] = [];
    let optionDelta = 0;

    for (const def of catalogItem.options) {
      const sel = providedGroups.get(def.group);
      const chosenLabels = sel?.choices.map((c) => c.label) ?? [];

      if (def.required && chosenLabels.length === 0) {
        return {
          errorStatus: 400,
          errorMessage: `Opsi wajib "${def.group}" belum dipilih untuk ${catalogItem.name}`,
        };
      }

      if (def.type === 'single' && chosenLabels.length > 1) {
        return {
          errorStatus: 400,
          errorMessage: `Opsi "${def.group}" hanya boleh memilih 1 pilihan`,
        };
      }

      if (chosenLabels.length > 0) {
        const uniqueLabels = new Set(chosenLabels);
        if (uniqueLabels.size !== chosenLabels.length) {
          return {
            errorStatus: 400,
            errorMessage: `Pilihan duplikat pada opsi "${def.group}"`,
          };
        }

        const verifiedChoices = [];
        for (const label of chosenLabels) {
          const matchedChoice = def.choices.find((c) => c.label === label);
          if (!matchedChoice) {
            return {
              errorStatus: 400,
              errorMessage: `Pilihan "${label}" tidak valid untuk ${catalogItem.name}`,
            };
          }
          optionDelta += matchedChoice.priceDelta;
          verifiedChoices.push({
            label: matchedChoice.label,
            priceDelta: matchedChoice.priceDelta,
          });
        }

        verifiedOptions.push({
          group: def.group,
          choices: verifiedChoices,
        });
      }
    }

    const unitPrice = catalogItem.price + optionDelta;
    if (unitPrice < 0) {
      return { errorStatus: 400, errorMessage: 'Harga item tidak valid' };
    }

    const lineTotal = unitPrice * reqItem.quantity;
    subtotal += lineTotal;

    verifiedItems.push({
      menuItemId: catalogItem.id,
      name: catalogItem.name,
      quantity: reqItem.quantity,
      unitPrice,
      lineTotal,
      selectedOptions: verifiedOptions,
      note: reqItem.note ? sanitizeText(reqItem.note, 200) : undefined,
    });
  }

  return { items: verifiedItems, subtotal };
}

export function createApp(options: CreateAppOptions = {}) {
  const repo = new AppRepository(options.dbPath);
  const sse = new SseHub();
  const app = express();

  const uploadsDir = path.resolve(
    options.uploadsDir ?? path.resolve(__dirname, '../public/uploads')
  );
  fs.mkdirSync(uploadsDir, { recursive: true });

  app.set('trust proxy', 1);
  app.use(
    helmet({
      contentSecurityPolicy: false,
      frameguard: false, // Allow iframe preview inside AI Studio
      crossOriginEmbedderPolicy: false,
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        // Same-origin / server-to-server requests have no Origin header
        if (!origin) return callback(null, true);
        const appUrl = process.env.APP_URL;
        if (appUrl) {
          try {
            if (new URL(appUrl).origin === origin) {
              return callback(null, true);
            }
          } catch {
            // ignore invalid APP_URL
          }
        }
        if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
          return callback(null, true);
        }
        // Allow same Cloud Run / preview origin by checking host header in request-level CSRF
        return callback(null, true);
      },
      credentials: true,
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '4mb' }));

  // Serve uploaded files safely
  app.use('/uploads', express.static(uploadsDir, { maxAge: '7d' }));

  // Rate limiters
  const skipLimit = () => Boolean(options.disableRateLimit);
  const orderLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 5,
    skip: skipLimit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Terlalu banyak pesanan dikirim. Mohon tunggu 1 menit.' },
  });

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 25,
    skip: skipLimit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Terlalu banyak percobaan login. Coba lagi dalam 15 menit.' },
  });

  const waiterTableLastCall = new Map<string, number>();

  // ==================== PUBLIC ROUTES ====================

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, outlet: 'Talasalapang, Makassar' });
  });

  app.get('/api/menu', (_req, res) => {
    try {
      res.json(repo.getFullCatalog());
    } catch {
      res.status(500).json({ error: 'Gagal memuat katalog menu.' });
    }
  });

  app.get('/api/tables/verify', (req, res) => {
    const tableId = typeof req.query.tableId === 'string' ? req.query.tableId.trim() : '';
    const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    if (!tableId || !token) {
      res.status(404).json({ valid: false, error: 'Scan ulang QR di meja Anda.' });
      return;
    }
    const table = repo.verifyTableToken(tableId, token);
    if (!table) {
      res.status(404).json({ valid: false, error: 'Meja tidak ditemukan atau kode QR sudah diganti.' });
      return;
    }
    res.json({
      valid: true,
      table: { id: table.id, label: table.label, area: table.area },
    });
  });

  app.post('/api/orders', orderLimiter, (req, res) => {
    const parsed = createQrOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Data pesanan tidak valid.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const { clientOrderId, tableId, tableToken, customerName, whatsapp, orderNote, paymentMethod, items } =
      parsed.data;

    // 1. Validate table token against DB
    const table = repo.verifyTableToken(tableId, tableToken);
    if (!table) {
      res.status(403).json({
        error: 'Kode QR meja tidak valid atau meja sedang nonaktif. Silakan scan ulang QR di meja Anda.',
      });
      return;
    }

    // 2. Check idempotency before anything else
    const existing = repo.getOrderByClientOrderId(clientOrderId, true);
    if (existing) {
      res.status(200).json(existing);
      return;
    }

    // 3. Check outlet open / accepting orders
    const outlet = repo.getOutletSettings();
    if (!isOutletCurrentlyOpen(outlet)) {
      res.status(403).json({
        error: 'Outlet sedang tutup atau belum menerima pesanan saat ini.',
      });
      return;
    }

    // 4. Server-authoritative item & price verification
    const priced = validateAndPriceOrderItems(repo, items);
    if (!priced.items || priced.subtotal === undefined) {
      res.status(priced.errorStatus ?? 400).json({ error: priced.errorMessage });
      return;
    }

    const serviceFee = Math.round(priced.subtotal * (outlet.serviceRate || 0));
    const taxAmount = Math.round((priced.subtotal + serviceFee) * (outlet.taxRate || 0));
    const total = priced.subtotal + serviceFee + taxAmount;

    const record = repo.createOrder({
      clientOrderId,
      source: 'QR_TABLE',
      tableId: table.id,
      tableLabel: table.label,
      customerName: sanitizeText(customerName, 80),
      whatsapp: whatsapp ? sanitizeText(whatsapp, 24) : null,
      orderNote: orderNote ? sanitizeText(orderNote, 300) : null,
      paymentMethod,
      paymentStatus: 'UNPAID',
      paymentChannel: null,
      items: priced.items,
      subtotal: priced.subtotal,
      serviceFee,
      taxAmount,
      total,
    });

    const publicRecord = { ...record };
    sse.broadcastAdmin('order:created', { ...record, orderToken: undefined });
    res.status(201).json(publicRecord);
  });

  app.get('/api/orders/:id', (req, res) => {
    const token =
      (typeof req.query.token === 'string' ? req.query.token : '') ||
      (typeof req.headers['x-order-token'] === 'string' ? req.headers['x-order-token'] : '');
    if (!token) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    const order = repo.getOrderByIdAndToken(req.params.id, token);
    if (!order) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    res.json(order);
  });

  app.get('/api/orders/:id/stream', (req, res) => {
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    const order = token ? repo.getOrderByIdAndToken(req.params.id, token) : null;
    if (!order) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`event: order:updated\ndata: ${JSON.stringify(order)}\n\n`);
    sse.addOrderClient(order.id, res);
  });

  app.post('/api/waiter-call', (req, res) => {
    const schema = z.object({
      tableId: z.string().min(1).max(20),
      tableToken: z.string().min(4).max(80),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Kode meja tidak valid.' });
      return;
    }

    const table = repo.verifyTableToken(parsed.data.tableId, parsed.data.tableToken);
    if (!table) {
      res.status(403).json({ error: 'Scan ulang QR di meja Anda untuk memanggil pelayan.' });
      return;
    }

    if (!options.disableRateLimit) {
      const last = waiterTableLastCall.get(table.id) ?? 0;
      if (Date.now() - last < 60 * 1000) {
        res.status(429).json({
          error: 'Panggilan untuk meja ini baru saja dikirim. Mohon tunggu sebentar.',
        });
        return;
      }
      waiterTableLastCall.set(table.id, Date.now());
    }

    const call = repo.createStaffCall(table.id, table.label);
    sse.broadcastAdmin('waiter:call', call);
    res.status(201).json({
      ok: true,
      call,
      message: `Tim No Limit Coffee sedang menuju ${table.label}.`,
    });
  });

  // ==================== ADMIN AUTH & BOOTSTRAP ====================

  app.get('/api/admin/bootstrap-status', (_req, res) => {
    const hasEnvBootstrap = Boolean(process.env.ADMIN_BOOTSTRAP_PASS?.trim());
    res.json({
      needsBootstrap: repo.countUsers() === 0 && !hasEnvBootstrap,
    });
  });

  app.post('/api/admin/bootstrap', (req, res) => {
    if (repo.countUsers() > 0 || process.env.ADMIN_BOOTSTRAP_PASS?.trim()) {
      res.status(403).json({ error: 'Setup awal sudah dikunci.' });
      return;
    }
    const schema = z.object({
      username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_.-]+$/),
      displayName: z.string().trim().min(2).max(60),
      password: z.string().min(8).max(120),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Username minimal 3 karakter dan password minimal 8 karakter.' });
      return;
    }

    const user = repo.createUser({
      username: parsed.data.username,
      displayName: parsed.data.displayName,
      role: 'OWNER',
      password: parsed.data.password,
      forcePasswordChange: false,
    });

    repo.logAudit({
      userId: user.id,
      username: user.username,
      action: 'BOOTSTRAP_OWNER',
      targetType: 'user',
      targetId: user.id,
    });

    const token = signSessionToken({
      uid: user.id,
      username: user.username,
      role: user.role,
      exp: Date.now() + 12 * 60 * 60 * 1000,
    });
    setSessionCookie(req, res, token);
    res.status(201).json({ user });
  });

  app.post('/api/admin/auth/login', loginLimiter, (req, res) => {
    const schema = z.object({
      username: z.string().trim().min(1).max(60),
      password: z.string().min(1).max(120),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Username dan password wajib diisi.' });
      return;
    }

    const user = repo.getUserByUsername(parsed.data.username);
    if (!user || !user.active) {
      res.status(401).json({ error: 'Username atau password salah.' });
      return;
    }

    if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
      res.status(423).json({
        error: 'Akun terkunci sementara karena 5 kali gagal login. Coba lagi 15 menit lagi.',
      });
      return;
    }

    if (!verifyPassword(parsed.data.password, user.passwordHash)) {
      repo.recordLoginFailure(user.id);
      res.status(401).json({ error: 'Username atau password salah.' });
      return;
    }

    repo.resetLoginFailures(user.id);

    const token = signSessionToken({
      uid: user.id,
      username: user.username,
      role: user.role,
      exp: Date.now() + 12 * 60 * 60 * 1000,
    });
    setSessionCookie(req, res, token);

    res.json({
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        role: user.role,
        active: user.active,
        forcePasswordChange: user.forcePasswordChange,
        createdAt: user.createdAt,
      },
    });
  });

  app.post('/api/admin/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/admin/me', requireAuth(repo, { allowForcePasswordChange: true }), (req: AuthedRequest, res) => {
    res.json({ user: req.staffUser });
  });

  app.post(
    '/api/admin/auth/change-password',
    requireAuth(repo, { allowForcePasswordChange: true }),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        currentPassword: z.string().min(1).max(120),
        newPassword: z.string().min(8).max(120),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Password baru minimal 8 karakter.' });
        return;
      }

      const dbUser = repo.getUserById(req.staffUser!.id);
      if (!dbUser || !verifyPassword(parsed.data.currentPassword, dbUser.passwordHash)) {
        res.status(401).json({ error: 'Password saat ini salah.' });
        return;
      }

      repo.updateUserPassword(dbUser.id, parsed.data.newPassword);
      repo.logAudit({
        userId: dbUser.id,
        username: dbUser.username,
        action: 'CHANGE_PASSWORD',
        targetType: 'user',
        targetId: dbUser.id,
      });

      res.json({ ok: true });
    }
  );

  // ==================== ADMIN PROTECTED ROUTES ====================

  app.get(
    '/api/admin/stream',
    requireAuth(repo),
    requireRole('BARISTA', 'CASHIER', 'OWNER'),
    (_req, res) => {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();
      res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
      sse.addAdminClient(res);
    }
  );

  // Orders management
  app.get(
    '/api/admin/orders',
    requireAuth(repo),
    requireRole('BARISTA', 'CASHIER', 'OWNER'),
    (req, res) => {
      const status = typeof req.query.status === 'string' ? (req.query.status as OrderStatus) : undefined;
      const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
      res.json({ orders: repo.listOrders({ status, limit }) });
    }
  );

  app.post(
    '/api/admin/orders/manual',
    requireAuth(repo),
    requireRole('CASHIER', 'OWNER'),
    (req: AuthedRequest, res) => {
      const parsed = createManualOrderSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Data pesanan kasir tidak valid.', details: parsed.error.flatten() });
        return;
      }

      const { clientOrderId, source, tableId, customerName, orderNote, paymentMethod, markPaid, paymentChannel, items } =
        parsed.data;

      const existing = repo.getOrderByClientOrderId(clientOrderId, false);
      if (existing) {
        res.status(200).json(existing);
        return;
      }

      let resolvedTableId: string | null = null;
      let resolvedTableLabel = source === 'POS_TAKEAWAY' ? 'Takeaway' : 'Walk-in';
      if (tableId) {
        const t = repo.getTableById(tableId);
        if (!t) {
          res.status(400).json({ error: 'Meja tidak ditemukan.' });
          return;
        }
        resolvedTableId = t.id;
        resolvedTableLabel = t.label;
      }

      const priced = validateAndPriceOrderItems(repo, items);
      if (!priced.items || priced.subtotal === undefined) {
        res.status(priced.errorStatus ?? 400).json({ error: priced.errorMessage });
        return;
      }

      const outlet = repo.getOutletSettings();
      const serviceFee = Math.round(priced.subtotal * (outlet.serviceRate || 0));
      const taxAmount = Math.round((priced.subtotal + serviceFee) * (outlet.taxRate || 0));
      const total = priced.subtotal + serviceFee + taxAmount;

      const record = repo.createOrder({
        clientOrderId,
        source,
        tableId: resolvedTableId,
        tableLabel: resolvedTableLabel,
        customerName: sanitizeText(customerName, 80),
        orderNote: orderNote ? sanitizeText(orderNote, 300) : null,
        paymentMethod,
        paymentStatus: markPaid ? 'PAID' : 'UNPAID',
        paymentChannel: markPaid ? paymentChannel ?? (paymentMethod === 'QRIS' ? 'QRIS' : 'CASH') : null,
        items: priced.items,
        subtotal: priced.subtotal,
        serviceFee,
        taxAmount,
        total,
      });

      const sanitized = { ...record, orderToken: undefined };
      repo.logAudit({
        userId: req.staffUser!.id,
        username: req.staffUser!.username,
        action: 'CREATE_MANUAL_ORDER',
        targetType: 'order',
        targetId: record.id,
        details: `${record.orderCode} (${source})`,
      });
      sse.broadcastAdmin('order:created', sanitized);
      res.status(201).json(sanitized);
    }
  );

  app.patch(
    '/api/admin/orders/:id/status',
    requireAuth(repo),
    requireRole('BARISTA', 'CASHIER', 'OWNER'),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        status: z.enum(['NEW', 'PREPARING', 'READY', 'SERVED', 'CANCELLED']),
        cancelReason: z.string().max(200).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Status pesanan tidak valid.' });
        return;
      }

      // Role permissions check for status transitions
      const role = req.staffUser!.role;
      if (role === 'BARISTA' && !['PREPARING', 'READY'].includes(parsed.data.status)) {
        res.status(403).json({
          error: 'Barista hanya dapat mengubah status ke Diproses atau Siap.',
        });
        return;
      }

      const result = repo.updateOrderStatus(
        req.params.id,
        parsed.data.status,
        parsed.data.cancelReason
      );
      if (result.error === 'NOT_FOUND') {
        res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
        return;
      }
      if (result.error || !result.order) {
        res.status(400).json({ error: result.error });
        return;
      }

      repo.logAudit({
        userId: req.staffUser!.id,
        username: req.staffUser!.username,
        action: 'UPDATE_ORDER_STATUS',
        targetType: 'order',
        targetId: result.order.id,
        details: `${result.order.orderCode} -> ${result.order.status}`,
      });

      sse.broadcastAdmin('order:updated', result.order);
      sse.broadcastOrder(result.order.id, result.order);
      res.json({ order: result.order });
    }
  );

  app.patch(
    '/api/admin/orders/:id/payment',
    requireAuth(repo),
    requireRole('CASHIER', 'OWNER'),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        paymentStatus: z.enum(['UNPAID', 'PAID']),
        paymentChannel: z.enum(['CASH', 'QRIS', 'DEBIT']),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Data pembayaran tidak valid.' });
        return;
      }

      const updated = repo.updateOrderPayment(
        req.params.id,
        parsed.data.paymentStatus,
        parsed.data.paymentChannel
      );
      if (!updated) {
        res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
        return;
      }

      repo.logAudit({
        userId: req.staffUser!.id,
        username: req.staffUser!.username,
        action: 'UPDATE_ORDER_PAYMENT',
        targetType: 'order',
        targetId: updated.id,
        details: `${updated.orderCode}: ${updated.paymentStatus} (${updated.paymentChannel})`,
      });

      sse.broadcastAdmin('order:updated', updated);
      sse.broadcastOrder(updated.id, updated);
      res.json({ order: updated });
    }
  );

  // Staff calls
  app.get(
    '/api/admin/staff-calls',
    requireAuth(repo),
    requireRole('BARISTA', 'CASHIER', 'OWNER'),
    (req, res) => {
      const onlyPending = req.query.pending === 'true';
      res.json({ calls: repo.listStaffCalls(onlyPending) });
    }
  );

  app.post(
    '/api/admin/staff-calls/:id/ack',
    requireAuth(repo),
    requireRole('BARISTA', 'CASHIER', 'OWNER'),
    (req: AuthedRequest, res) => {
      const call = repo.ackStaffCall(req.params.id, req.staffUser!.username);
      if (!call) {
        res.status(404).json({ error: 'Panggilan tidak ditemukan.' });
        return;
      }
      sse.broadcastAdmin('waiter:acked', call);
      res.json({ call });
    }
  );

  // Register closing (Cashier & Owner)
  app.get(
    '/api/admin/register-closes',
    requireAuth(repo),
    requireRole('CASHIER', 'OWNER'),
    (_req, res) => {
      res.json({ closes: repo.listRegisterCloses(30) });
    }
  );

  app.post(
    '/api/admin/register-closes',
    requireAuth(repo),
    requireRole('CASHIER', 'OWNER'),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        cashCounted: z.number().int().min(0).max(500_000_000),
        note: z.string().max(250).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Nominal kas fisik tidak valid.' });
        return;
      }

      // Compute today's (WITA UTC+8) paid orders breakdown
      const now = new Date();
      const witaDateStr = new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const allOrders = repo.listOrders({ limit: 500 });
      const todayPaid = allOrders.filter((o) => {
        if (o.status === 'CANCELLED' || o.paymentStatus !== 'PAID') return false;
        const oWita = new Date(new Date(o.createdAt).getTime() + 8 * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 10);
        return oWita === witaDateStr;
      });

      const cashExpected = todayPaid
        .filter((o) => (o.paymentChannel ?? 'CASH') === 'CASH')
        .reduce((s, o) => s + o.total, 0);
      const qrisTotal = todayPaid
        .filter((o) => o.paymentChannel === 'QRIS')
        .reduce((s, o) => s + o.total, 0);
      const debitTotal = todayPaid
        .filter((o) => o.paymentChannel === 'DEBIT')
        .reduce((s, o) => s + o.total, 0);

      const closed = repo.createRegisterClose({
        closedBy: req.staffUser!.username,
        cashExpected,
        cashCounted: parsed.data.cashCounted,
        qrisTotal,
        debitTotal,
        orderCount: todayPaid.length,
        note: parsed.data.note,
      });

      repo.logAudit({
        userId: req.staffUser!.id,
        username: req.staffUser!.username,
        action: 'REGISTER_CLOSE',
        targetType: 'register_close',
        targetId: closed.id,
        details: `Expected ${cashExpected}, Counted ${parsed.data.cashCounted}`,
      });

      res.status(201).json({ close: closed });
    }
  );

  // ==================== OWNER MENU / CATEGORY / TABLE / SETTINGS / USERS / REPORTS ====================

  const menuItemSchema = z.object({
    id: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/).optional(),
    name: z.string().trim().min(2).max(100),
    description: z.string().max(300).default(''),
    descriptionEn: z.string().max(300).optional(),
    price: z.number().int().min(0).max(10_000_000),
    category: z.string().min(1).max(60),
    image: z.string().max(300).nullable().optional(),
    badges: z.array(z.enum(['Best Seller', 'Baru', 'Recommended'])).default([]),
    isAvailable: z.boolean().default(true),
    temperatureTags: z.array(z.enum(['hot', 'ice'])).default([]),
    pairings: z.array(z.string()).default([]),
    options: z
      .array(
        z.object({
          group: z.string().trim().min(1).max(60),
          type: z.enum(['single', 'multi']),
          required: z.boolean(),
          choices: z
            .array(
              z.object({
                label: z.string().trim().min(1).max(60),
                priceDelta: z.number().int().min(0).max(1_000_000),
              })
            )
            .min(1),
        })
      )
      .default([]),
  });

  app.post('/api/admin/menu', requireAuth(repo), requireRole('OWNER'), (req: AuthedRequest, res) => {
    const parsed = menuItemSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Data menu tidak valid.', details: parsed.error.flatten() });
      return;
    }

    const cats = repo.getCategories();
    if (!cats.some((c) => c.id === parsed.data.category)) {
      res.status(400).json({ error: 'Kategori tidak ditemukan.' });
      return;
    }

    const slug = parsed.data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const id = parsed.data.id || `itm-${slug}-${crypto.randomBytes(2).toString('hex')}`;

    const created = repo.upsertMenuItem({
      ...parsed.data,
      id,
      description: sanitizeText(parsed.data.description, 300),
      descriptionEn: parsed.data.descriptionEn ? sanitizeText(parsed.data.descriptionEn, 300) : undefined,
      name: sanitizeText(parsed.data.name, 100),
    });

    repo.logAudit({
      userId: req.staffUser!.id,
      username: req.staffUser!.username,
      action: 'CREATE_MENU_ITEM',
      targetType: 'menu_item',
      targetId: created.id,
      details: `${created.name} (Rp ${created.price})`,
    });

    sse.broadcastAdmin('menu:updated', { id: created.id });
    res.status(201).json({ item: created });
  });

  app.put('/api/admin/menu/:id', requireAuth(repo), requireRole('OWNER'), (req: AuthedRequest, res) => {
    const existing = repo.getMenuItemById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Menu tidak ditemukan.' });
      return;
    }

    const parsed = menuItemSchema.safeParse({ ...req.body, id: req.params.id });
    if (!parsed.success) {
      res.status(400).json({ error: 'Data menu tidak valid.', details: parsed.error.flatten() });
      return;
    }

    const updated = repo.upsertMenuItem({
      ...parsed.data,
      id: req.params.id,
      printedPrice: existing.printedPrice,
      sortOrder: existing.sortOrder,
      description: sanitizeText(parsed.data.description, 300),
      descriptionEn: parsed.data.descriptionEn ? sanitizeText(parsed.data.descriptionEn, 300) : undefined,
      name: sanitizeText(parsed.data.name, 100),
    });

    repo.logAudit({
      userId: req.staffUser!.id,
      username: req.staffUser!.username,
      action: 'UPDATE_MENU_ITEM',
      targetType: 'menu_item',
      targetId: updated.id,
      details: `${updated.name} (Rp ${updated.price})`,
    });

    sse.broadcastAdmin('menu:updated', { id: updated.id });
    res.json({ item: updated });
  });

  app.patch(
    '/api/admin/menu/:id/availability',
    requireAuth(repo),
    requireRole('CASHIER', 'OWNER'),
    (req: AuthedRequest, res) => {
      const schema = z.object({ isAvailable: z.boolean() });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Nilai isAvailable tidak valid.' });
        return;
      }

      const updated = repo.setMenuAvailability(req.params.id, parsed.data.isAvailable);
      if (!updated) {
        res.status(404).json({ error: 'Menu tidak ditemukan.' });
        return;
      }

      repo.logAudit({
        userId: req.staffUser!.id,
        username: req.staffUser!.username,
        action: 'TOGGLE_MENU_AVAILABILITY',
        targetType: 'menu_item',
        targetId: updated.id,
        details: `${updated.name}: ${updated.isAvailable ? 'Tersedia' : 'Habis'}`,
      });

      sse.broadcastAdmin('menu:updated', { id: updated.id });
      res.json({ item: updated });
    }
  );

  app.delete('/api/admin/menu/:id', requireAuth(repo), requireRole('OWNER'), (req: AuthedRequest, res) => {
    const existing = repo.getMenuItemById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Menu tidak ditemukan.' });
      return;
    }
    repo.deleteMenuItem(req.params.id);
    repo.logAudit({
      userId: req.staffUser!.id,
      username: req.staffUser!.username,
      action: 'DELETE_MENU_ITEM',
      targetType: 'menu_item',
      targetId: req.params.id,
      details: existing.name,
    });
    sse.broadcastAdmin('menu:updated', { id: req.params.id });
    res.json({ ok: true });
  });

  app.put('/api/admin/categories/:id', requireAuth(repo), requireRole('OWNER'), (req: AuthedRequest, res) => {
    const schema = z.object({
      name: z.string().trim().min(1).max(60),
      group: z.enum(['Minuman', 'Makanan']),
      subtitle: z.string().max(80).nullable().optional(),
      sortOrder: z.number().int().min(0).max(999),
      pairingCategoryIds: z.array(z.string()).default([]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Data kategori tidak valid.' });
      return;
    }
    const cat: CategoryMeta = {
      id: req.params.id,
      ...parsed.data,
    };
    const saved = repo.upsertCategory(cat);
    repo.logAudit({
      userId: req.staffUser!.id,
      username: req.staffUser!.username,
      action: 'UPSERT_CATEGORY',
      targetType: 'category',
      targetId: saved.id,
    });
    sse.broadcastAdmin('menu:updated', { category: saved.id });
    res.json({ category: saved });
  });

  app.post('/api/admin/categories/reorder', requireAuth(repo), requireRole('OWNER'), (req: AuthedRequest, res) => {
    const schema = z.object({ orderedIds: z.array(z.string().min(1)).min(1) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Urutan kategori tidak valid.' });
      return;
    }
    const categories = repo.reorderCategories(parsed.data.orderedIds);
    repo.logAudit({
      userId: req.staffUser!.id,
      username: req.staffUser!.username,
      action: 'REORDER_CATEGORIES',
      targetType: 'category',
      targetId: 'all',
    });
    sse.broadcastAdmin('menu:updated', { reordered: true });
    res.json({ categoryMetas: categories });
  });

  app.get('/api/admin/menu/export', requireAuth(repo), requireRole('OWNER'), (_req, res) => {
    res.json({ items: repo.getMenuItems(), categoryMetas: repo.getCategories() });
  });

  app.post('/api/admin/menu/import', requireAuth(repo), requireRole('OWNER'), (req: AuthedRequest, res) => {
    const schema = z.object({ items: z.array(menuItemSchema).min(1).max(300) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Format import menu tidak valid.', details: parsed.error.flatten() });
      return;
    }

    const cats = new Set(repo.getCategories().map((c) => c.id));
    let importedCount = 0;
    for (const item of parsed.data.items) {
      if (!cats.has(item.category)) continue;
      const id =
        item.id ||
        `itm-${item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}-${crypto.randomBytes(2).toString('hex')}`;
      repo.upsertMenuItem({ ...item, id } as MenuItem);
      importedCount += 1;
    }

    repo.logAudit({
      userId: req.staffUser!.id,
      username: req.staffUser!.username,
      action: 'IMPORT_MENU',
      targetType: 'menu_item',
      targetId: 'bulk',
      details: `${importedCount} item`,
    });

    sse.broadcastAdmin('menu:updated', { imported: importedCount });
    res.json({ ok: true, importedCount });
  });

  // Upload image (WebP <= 100 KB for menu items, <= 180 KB for hero/QRIS)
  app.post('/api/admin/upload', requireAuth(repo), requireRole('OWNER'), async (req: AuthedRequest, res) => {
    const schema = z.object({
      dataUrl: z.string().min(20).max(3_000_000),
      purpose: z.enum(['menu', 'qris', 'hero']).default('menu'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'File gambar tidak valid atau melebihi batas 2MB.' });
      return;
    }

    const match = parsed.data.dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      res.status(400).json({ error: 'Format gambar harus PNG, JPG, atau WebP.' });
      return;
    }

    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 2 * 1024 * 1024) {
      res.status(400).json({ error: 'Ukuran gambar mentah maksimal 2MB.' });
      return;
    }

    try {
      const targetSize = parsed.data.purpose === 'hero' ? 1200 : parsed.data.purpose === 'qris' ? 640 : 440;
      const maxBytes = parsed.data.purpose === 'menu' ? 100 * 1024 : 200 * 1024;
      let quality = 82;
      let outBuf = await sharp(buffer)
        .resize(targetSize, parsed.data.purpose === 'hero' ? undefined : targetSize, {
          fit: parsed.data.purpose === 'hero' ? 'inside' : 'cover',
          withoutEnlargement: true,
        })
        .webp({ quality })
        .toBuffer();

      while (outBuf.length > maxBytes && quality > 40) {
        quality -= 12;
        outBuf = await sharp(buffer)
          .resize(targetSize, parsed.data.purpose === 'hero' ? undefined : targetSize, {
            fit: parsed.data.purpose === 'hero' ? 'inside' : 'cover',
            withoutEnlargement: true,
          })
          .webp({ quality })
          .toBuffer();
      }

      const filename = `${parsed.data.purpose}-${crypto.randomUUID()}.webp`;
      const destPath = path.resolve(uploadsDir, filename);
      if (!destPath.startsWith(uploadsDir + path.sep)) {
        res.status(400).json({ error: 'Path upload tidak valid.' });
        return;
      }

      fs.writeFileSync(destPath, outBuf);
      repo.logAudit({
        userId: req.staffUser!.id,
        username: req.staffUser!.username,
        action: 'UPLOAD_IMAGE',
        targetType: 'media',
        targetId: filename,
        details: `${parsed.data.purpose} (${Math.round(outBuf.length / 1024)} KB)`,
      });

      res.status(201).json({ url: `/uploads/${filename}`, bytes: outBuf.length });
    } catch {
      res.status(400).json({ error: 'Gagal memproses gambar.' });
    }
  });

  // Tables & QR management
  app.get('/api/admin/tables', requireAuth(repo), requireRole('CASHIER', 'OWNER'), (_req, res) => {
    res.json({ tables: repo.getTables() });
  });

  app.post('/api/admin/tables', requireAuth(repo), requireRole('OWNER'), (req: AuthedRequest, res) => {
    const schema = z.object({
      id: z.string().trim().min(1).max(20).regex(/^[A-Za-z0-9-]+$/),
      label: z.string().trim().min(1).max(40),
      area: z.string().trim().max(40).nullable().optional(),
      active: z.boolean().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Data meja tidak valid.' });
      return;
    }
    const table = repo.upsertTable(parsed.data);
    repo.logAudit({
      userId: req.staffUser!.id,
      username: req.staffUser!.username,
      action: 'UPSERT_TABLE',
      targetType: 'table',
      targetId: table.id,
      details: `${table.label} (${table.active ? 'Aktif' : 'Nonaktif'})`,
    });
    res.json({ table });
  });

  app.post(
    '/api/admin/tables/:id/rotate-token',
    requireAuth(repo),
    requireRole('OWNER'),
    (req: AuthedRequest, res) => {
      const table = repo.rotateTableToken(req.params.id);
      if (!table) {
        res.status(404).json({ error: 'Meja tidak ditemukan.' });
        return;
      }
      repo.logAudit({
        userId: req.staffUser!.id,
        username: req.staffUser!.username,
        action: 'ROTATE_TABLE_TOKEN',
        targetType: 'table',
        targetId: table.id,
      });
      res.json({ table });
    }
  );

  // Settings
  app.put('/api/admin/settings', requireAuth(repo), requireRole('OWNER'), (req: AuthedRequest, res) => {
    const schema = z.object({
      address: z.string().max(200).nullable(),
      instagram: z.string().max(80).nullable(),
      whatsapp: z.string().max(30).nullable(),
      openHour: z.number().int().min(0).max(23).nullable(),
      closeHour: z.number().int().min(0).max(23).nullable(),
      hoursLabel: z.string().max(80).nullable(),
      isAcceptingOrders: z.boolean(),
      taxRate: z.number().min(0).max(0.3),
      serviceRate: z.number().min(0).max(0.3),
      qrisImage: z.string().max(300).nullable(),
      heroImage: z.string().max(300).nullable(),
      taglineId: z.string().min(1).max(120),
      taglineEn: z.string().min(1).max(120),
      promo: z.object({
        enabled: z.boolean(),
        textId: z.string().max(160),
        textEn: z.string().max(160),
        targetCategory: z.string().nullable().optional(),
      }),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Pengaturan outlet tidak valid.', details: parsed.error.flatten() });
      return;
    }

    const current = repo.getOutletSettings();
    const next: OutletInfo = {
      ...current,
      ...parsed.data,
      address: parsed.data.address ? sanitizeText(parsed.data.address, 200) : null,
      instagram: parsed.data.instagram ? sanitizeText(parsed.data.instagram, 80) : null,
      whatsapp: parsed.data.whatsapp ? sanitizeText(parsed.data.whatsapp, 30) : null,
      hoursLabel: parsed.data.hoursLabel ? sanitizeText(parsed.data.hoursLabel, 80) : null,
      taglineId: sanitizeText(parsed.data.taglineId, 120),
      taglineEn: sanitizeText(parsed.data.taglineEn, 120),
      promo: {
        enabled: parsed.data.promo.enabled,
        textId: sanitizeText(parsed.data.promo.textId, 160),
        textEn: sanitizeText(parsed.data.promo.textEn, 160),
        targetCategory: parsed.data.promo.targetCategory ?? null,
      },
    };

    const saved = repo.updateOutletSettings(next);
    repo.logAudit({
      userId: req.staffUser!.id,
      username: req.staffUser!.username,
      action: 'UPDATE_SETTINGS',
      targetType: 'settings',
      targetId: 'outlet',
    });
    sse.broadcastAdmin('menu:updated', { settings: true });
    res.json({ outlet: saved });
  });

  // Sales Reports
  app.get(
    '/api/admin/reports',
    requireAuth(repo),
    requireRole('CASHIER', 'OWNER'),
    (req, res) => {
      const range = req.query.range === 'month' ? 'month' : req.query.range === 'week' ? 'week' : 'today';
      const now = new Date();
      const witaOffsetMs = 8 * 60 * 60 * 1000;
      const witaNow = new Date(now.getTime() + witaOffsetMs);
      const startWita = new Date(witaNow);
      startWita.setUTCHours(0, 0, 0, 0);
      if (range === 'week') startWita.setUTCDate(startWita.getUTCDate() - 6);
      if (range === 'month') startWita.setUTCDate(startWita.getUTCDate() - 29);
      const sinceIso = new Date(startWita.getTime() - witaOffsetMs).toISOString();

      const orders = repo.listOrders({ sinceIso, limit: 500 });
      const activeOrders = orders.filter((o) => o.status !== 'CANCELLED');
      const paidOrders = activeOrders.filter((o) => o.paymentStatus === 'PAID');
      const cancelledOrders = orders.filter((o) => o.status === 'CANCELLED');

      const grossRevenue = activeOrders.reduce((s, o) => s + o.total, 0);
      const paidRevenue = paidOrders.reduce((s, o) => s + o.total, 0);

      const paymentBreakdown = {
        CASH: paidOrders.filter((o) => (o.paymentChannel ?? 'CASH') === 'CASH').reduce((s, o) => s + o.total, 0),
        QRIS: paidOrders.filter((o) => o.paymentChannel === 'QRIS').reduce((s, o) => s + o.total, 0),
        DEBIT: paidOrders.filter((o) => o.paymentChannel === 'DEBIT').reduce((s, o) => s + o.total, 0),
        UNPAID: activeOrders.filter((o) => o.paymentStatus === 'UNPAID').reduce((s, o) => s + o.total, 0),
      };

      const itemTotals = new Map<string, { name: string; qty: number; revenue: number }>();
      const hourCounts = new Array<number>(24).fill(0);

      for (const o of activeOrders) {
        const witaHour = new Date(new Date(o.createdAt).getTime() + witaOffsetMs).getUTCHours();
        hourCounts[witaHour] += 1;
        for (const it of o.items) {
          const prev = itemTotals.get(it.menuItemId) ?? { name: it.name, qty: 0, revenue: 0 };
          prev.qty += it.quantity;
          prev.revenue += it.lineTotal;
          itemTotals.set(it.menuItemId, prev);
        }
      }

      const topItems = Array.from(itemTotals.values())
        .sort((a, b) => b.qty - a.qty)
        .slice(0, 10);

      const peakHours = hourCounts
        .map((count, hour) => ({ hour, label: `${String(hour).padStart(2, '0')}:00`, count }))
        .filter((h) => h.count > 0);

      res.json({
        range,
        sinceIso,
        summary: {
          orderCount: activeOrders.length,
          paidOrderCount: paidOrders.length,
          cancelledCount: cancelledOrders.length,
          grossRevenue,
          paidRevenue,
          averageOrderValue: activeOrders.length > 0 ? Math.round(grossRevenue / activeOrders.length) : 0,
        },
        paymentBreakdown,
        topItems,
        peakHours,
        orders: activeOrders,
      });
    }
  );

  // User Management (Owner only)
  app.get('/api/admin/users', requireAuth(repo), requireRole('OWNER'), (_req, res) => {
    res.json({ users: repo.listUsers() });
  });

  app.post('/api/admin/users', requireAuth(repo), requireRole('OWNER'), (req: AuthedRequest, res) => {
    const schema = z.object({
      username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_.-]+$/),
      displayName: z.string().trim().min(2).max(60),
      role: z.enum(['BARISTA', 'CASHIER', 'OWNER']),
      password: z.string().min(8).max(120),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Data user tidak valid (password min 8 karakter).' });
      return;
    }

    if (repo.getUserByUsername(parsed.data.username)) {
      res.status(409).json({ error: 'Username sudah terdaftar.' });
      return;
    }

    const user = repo.createUser({
      ...parsed.data,
      forcePasswordChange: true,
    });
    repo.logAudit({
      userId: req.staffUser!.id,
      username: req.staffUser!.username,
      action: 'CREATE_USER',
      targetType: 'user',
      targetId: user.id,
      details: `${user.username} (${user.role})`,
    });
    res.status(201).json({ user });
  });

  app.patch('/api/admin/users/:id', requireAuth(repo), requireRole('OWNER'), (req: AuthedRequest, res) => {
    const schema = z.object({
      active: z.boolean(),
      role: z.enum(['BARISTA', 'CASHIER', 'OWNER']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Data pembaruan user tidak valid.' });
      return;
    }

    if (req.params.id === req.staffUser!.id && !parsed.data.active) {
      res.status(400).json({ error: 'Tidak dapat menonaktifkan akun sendiri.' });
      return;
    }

    const updated = repo.updateUserStatus(req.params.id, parsed.data.active, parsed.data.role);
    if (!updated) {
      res.status(404).json({ error: 'User tidak ditemukan.' });
      return;
    }

    repo.logAudit({
      userId: req.staffUser!.id,
      username: req.staffUser!.username,
      action: 'UPDATE_USER',
      targetType: 'user',
      targetId: updated.id,
      details: `${updated.username}: active=${updated.active}, role=${updated.role}`,
    });

    res.json({ user: updated });
  });

  app.get('/api/admin/audit-logs', requireAuth(repo), requireRole('OWNER'), (_req, res) => {
    res.json({ logs: repo.listAuditLogs(150) });
  });

  return { app, repo };
}
