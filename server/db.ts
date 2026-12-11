import { DatabaseSync } from 'node:sqlite';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  AuditLogRecord,
  CategoryMeta,
  MenuCatalogResponse,
  MenuItem,
  OrderLineItem,
  OrderRecord,
  OrderSource,
  OrderStatus,
  OutletInfo,
  PaymentChannel,
  PaymentMethod,
  PaymentStatus,
  StaffCallRecord,
  StaffRole,
  StaffUser,
  TableRecord,
} from '../src/types/menu.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface DbUserRow extends StaffUser {
  passwordHash: string;
  failedAttempts: number;
  lockedUntil: string | null;
}

export interface RegisterCloseRecord {
  id: string;
  closedBy: string;
  cashExpected: number;
  cashCounted: number;
  variance: number;
  qrisTotal: number;
  debitTotal: number;
  orderCount: number;
  note: string | null;
  createdAt: string;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hashHex] = stored.split(':');
  if (!salt || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function sanitizeText(input: string, maxLen = 300): string {
  return input
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function isOutletCurrentlyOpen(outlet: OutletInfo, now = new Date()): boolean {
  if (!outlet.isAcceptingOrders) return false;
  if (outlet.openHour === null || outlet.closeHour === null) return true;
  // Makassar WITA (UTC+8)
  const witaHour = (now.getUTCHours() + 8) % 24;
  if (outlet.openHour < outlet.closeHour) {
    return witaHour >= outlet.openHour && witaHour < outlet.closeHour;
  }
  // Overnight window e.g. 10 -> 02
  return witaHour >= outlet.openHour || witaHour < outlet.closeHour;
}

export class AppRepository {
  public readonly db: DatabaseSync;

  constructor(dbPath?: string) {
    const resolvedPath =
      dbPath ??
      process.env.SQLITE_DB_PATH ??
      path.resolve(__dirname, '../data/nolimit.db');

    if (resolvedPath !== ':memory:') {
      fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
    }

    this.db = new DatabaseSync(resolvedPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initSchema();
    this.seedInitialData();
  }

  private initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        group_name TEXT NOT NULL,
        subtitle TEXT,
        sort_order INTEGER NOT NULL,
        pairing_categories_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS menu_items (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        description_en TEXT,
        price INTEGER NOT NULL,
        printed_price INTEGER,
        category_id TEXT NOT NULL,
        image TEXT,
        badges_json TEXT NOT NULL,
        is_available INTEGER NOT NULL DEFAULT 1,
        temp_tags_json TEXT NOT NULL,
        pairings_json TEXT NOT NULL,
        options_json TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (category_id) REFERENCES categories(id) ON UPDATE CASCADE
      );

      CREATE TABLE IF NOT EXISTS tables (
        id TEXT PRIMARY KEY,
        label TEXT NOT NULL,
        area TEXT,
        token TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        order_code TEXT NOT NULL,
        order_token TEXT NOT NULL,
        client_order_id TEXT NOT NULL UNIQUE,
        source TEXT NOT NULL,
        table_id TEXT,
        table_label TEXT NOT NULL,
        customer_name TEXT NOT NULL,
        whatsapp TEXT,
        order_note TEXT,
        payment_method TEXT NOT NULL,
        payment_status TEXT NOT NULL,
        payment_channel TEXT,
        subtotal INTEGER NOT NULL,
        service_fee INTEGER NOT NULL,
        tax_amount INTEGER NOT NULL,
        total INTEGER NOT NULL,
        status TEXT NOT NULL,
        cancel_reason TEXT,
        estimated_minutes INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS order_items (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        menu_item_id TEXT NOT NULL,
        name TEXT NOT NULL,
        quantity INTEGER NOT NULL,
        unit_price INTEGER NOT NULL,
        line_total INTEGER NOT NULL,
        selected_options_json TEXT NOT NULL,
        note TEXT,
        FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS staff_calls (
        id TEXT PRIMARY KEY,
        table_id TEXT NOT NULL,
        table_label TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        acked_at TEXT,
        acked_by TEXT
      );

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        role TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        force_password_change INTEGER NOT NULL DEFAULT 0,
        failed_attempts INTEGER NOT NULL DEFAULT 0,
        locked_until TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        username TEXT NOT NULL,
        action TEXT NOT NULL,
        target_type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        details TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS register_closes (
        id TEXT PRIMARY KEY,
        closed_by TEXT NOT NULL,
        cash_expected INTEGER NOT NULL,
        cash_counted INTEGER NOT NULL,
        variance INTEGER NOT NULL,
        qris_total INTEGER NOT NULL,
        debit_total INTEGER NOT NULL,
        order_count INTEGER NOT NULL,
        note TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
      CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
      CREATE INDEX IF NOT EXISTS idx_staff_calls_status ON staff_calls(status, created_at DESC);
    `);
  }

  private seedInitialData() {
    const menuPath = path.resolve(__dirname, '../src/data/menu.json');
    const seed = JSON.parse(fs.readFileSync(menuPath, 'utf-8')) as MenuCatalogResponse;

    const catCount = (this.db.prepare('SELECT COUNT(*) as c FROM categories').get() as { c: number }).c;
    if (catCount === 0) {
      const insertCat = this.db.prepare(
        'INSERT INTO categories (id, name, group_name, subtitle, sort_order, pairing_categories_json) VALUES (?, ?, ?, ?, ?, ?)'
      );
      for (const cat of seed.categoryMetas) {
        insertCat.run(
          cat.id,
          cat.name,
          cat.group,
          cat.subtitle ?? null,
          cat.sortOrder,
          JSON.stringify(cat.pairingCategoryIds ?? [])
        );
      }
    }

    const itemCount = (this.db.prepare('SELECT COUNT(*) as c FROM menu_items').get() as { c: number }).c;
    if (itemCount === 0) {
      const insertItem = this.db.prepare(`
        INSERT INTO menu_items (
          id, name, description, description_en, price, printed_price, category_id,
          image, badges_json, is_available, temp_tags_json, pairings_json, options_json,
          sort_order, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const now = new Date().toISOString();
      seed.items.forEach((item, idx) => {
        insertItem.run(
          item.id,
          item.name,
          item.description ?? '',
          item.descriptionEn ?? null,
          item.price,
          item.printedPrice ?? item.price,
          item.category,
          item.image ?? null,
          JSON.stringify(item.badges ?? []),
          item.isAvailable ? 1 : 0,
          JSON.stringify(item.temperatureTags ?? []),
          JSON.stringify(item.pairings ?? []),
          JSON.stringify(item.options ?? []),
          idx + 1,
          now
        );
      });
    }

    const tableCount = (this.db.prepare('SELECT COUNT(*) as c FROM tables').get() as { c: number }).c;
    if (tableCount === 0) {
      const insertTable = this.db.prepare(
        'INSERT INTO tables (id, label, area, token, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      );
      const now = new Date().toISOString();
      const qrSecret = process.env.QR_TOKEN_SECRET || 'nolimit-dev-qr-secret';
      for (let i = 1; i <= 15; i += 1) {
        const id = String(i).padStart(2, '0');
        // Deterministic dev token when QR_TOKEN_SECRET is unset, cryptographic HMAC when set
        const token = crypto
          .createHmac('sha256', qrSecret)
          .update(`table:${id}:v1`)
          .digest('hex')
          .slice(0, 16);
        const area = i <= 6 ? 'Indoor' : 'Courtyard';
        insertTable.run(id, `Meja ${id}`, area, token, 1, now, now);
      }
    }

    const outletSetting = this.db
      .prepare('SELECT value_json FROM settings WHERE key = ?')
      .get('outlet') as { value_json: string } | undefined;
    if (!outletSetting) {
      this.db
        .prepare('INSERT INTO settings (key, value_json) VALUES (?, ?)')
        .run('outlet', JSON.stringify(seed.outlet));
    } else {
      try {
        const parsed = JSON.parse(outletSetting.value_json) as OutletInfo;
        if (parsed.heroImage === '/assets/aistudio/image_ec2d342b.png') {
          parsed.heroImage = '/assets/hero-day.webp';
          this.db
            .prepare('UPDATE settings SET value_json = ? WHERE key = ?')
            .run(JSON.stringify(parsed), 'outlet');
        }
      } catch {
        // Ignore malformed legacy settings JSON
      }
    }

    // Bootstrap owner from env if ADMIN_BOOTSTRAP_PASS is provided
    const bootPass = process.env.ADMIN_BOOTSTRAP_PASS?.trim();
    const bootUser = (process.env.ADMIN_BOOTSTRAP_USER?.trim() || 'owner').toLowerCase();
    if (bootPass && bootPass.length >= 6) {
      const existing = this.getUserByUsername(bootUser);
      if (!existing) {
        this.createUser({
          username: bootUser,
          displayName: 'Owner',
          role: 'OWNER',
          password: bootPass,
          forcePasswordChange: true,
        });
      }
    }
  }

  // ==================== SETTINGS & CATALOG ====================

  getOutletSettings(): OutletInfo {
    const row = this.db
      .prepare('SELECT value_json FROM settings WHERE key = ?')
      .get('outlet') as { value_json: string } | undefined;
    if (!row) {
      throw new Error('Outlet settings missing');
    }
    return JSON.parse(row.value_json) as OutletInfo;
  }

  updateOutletSettings(next: OutletInfo): OutletInfo {
    this.db
      .prepare('INSERT OR REPLACE INTO settings (key, value_json) VALUES (?, ?)')
      .run('outlet', JSON.stringify(next));
    return next;
  }

  getCategories(): CategoryMeta[] {
    const rows = this.db
      .prepare('SELECT * FROM categories ORDER BY sort_order ASC, name ASC')
      .all() as Array<{
      id: string;
      name: string;
      group_name: 'Minuman' | 'Makanan';
      subtitle: string | null;
      sort_order: number;
      pairing_categories_json: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      group: r.group_name,
      subtitle: r.subtitle,
      sortOrder: r.sort_order,
      pairingCategoryIds: JSON.parse(r.pairing_categories_json) as string[],
    }));
  }

  upsertCategory(cat: CategoryMeta): CategoryMeta {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO categories (id, name, group_name, subtitle, sort_order, pairing_categories_json)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        cat.id,
        cat.name,
        cat.group,
        cat.subtitle ?? null,
        cat.sortOrder,
        JSON.stringify(cat.pairingCategoryIds ?? [])
      );
    return cat;
  }

  reorderCategories(orderedIds: string[]): CategoryMeta[] {
    const stmt = this.db.prepare('UPDATE categories SET sort_order = ? WHERE id = ?');
    this.db.exec('BEGIN');
    try {
      orderedIds.forEach((id, idx) => {
        stmt.run(idx + 1, id);
      });
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    return this.getCategories();
  }

  getMenuItems(): MenuItem[] {
    const rows = this.db
      .prepare('SELECT * FROM menu_items ORDER BY sort_order ASC, name ASC')
      .all() as Array<{
      id: string;
      name: string;
      description: string;
      description_en: string | null;
      price: number;
      printed_price: number | null;
      category_id: string;
      image: string | null;
      badges_json: string;
      is_available: number;
      temp_tags_json: string;
      pairings_json: string;
      options_json: string;
      sort_order: number;
    }>;

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      descriptionEn: r.description_en ?? undefined,
      price: r.price,
      printedPrice: r.printed_price,
      category: r.category_id,
      image: r.image,
      badges: JSON.parse(r.badges_json),
      isAvailable: Boolean(r.is_available),
      temperatureTags: JSON.parse(r.temp_tags_json),
      pairings: JSON.parse(r.pairings_json),
      options: JSON.parse(r.options_json),
      sortOrder: r.sort_order,
    }));
  }

  getMenuItemById(id: string): MenuItem | null {
    const row = this.db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id) as
      | {
          id: string;
          name: string;
          description: string;
          description_en: string | null;
          price: number;
          printed_price: number | null;
          category_id: string;
          image: string | null;
          badges_json: string;
          is_available: number;
          temp_tags_json: string;
          pairings_json: string;
          options_json: string;
          sort_order: number;
        }
      | undefined;
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      descriptionEn: row.description_en ?? undefined,
      price: row.price,
      printedPrice: row.printed_price,
      category: row.category_id,
      image: row.image,
      badges: JSON.parse(row.badges_json),
      isAvailable: Boolean(row.is_available),
      temperatureTags: JSON.parse(row.temp_tags_json),
      pairings: JSON.parse(row.pairings_json),
      options: JSON.parse(row.options_json),
      sortOrder: row.sort_order,
    };
  }

  upsertMenuItem(item: MenuItem): MenuItem {
    const now = new Date().toISOString();
    const existing = this.getMenuItemById(item.id);
    const sortOrder = item.sortOrder ?? existing?.sortOrder ?? 999;
    this.db
      .prepare(
        `INSERT OR REPLACE INTO menu_items (
          id, name, description, description_en, price, printed_price, category_id,
          image, badges_json, is_available, temp_tags_json, pairings_json, options_json,
          sort_order, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        item.id,
        item.name,
        item.description ?? '',
        item.descriptionEn ?? null,
        item.price,
        item.printedPrice ?? existing?.printedPrice ?? null,
        item.category,
        item.image ?? null,
        JSON.stringify(item.badges ?? []),
        item.isAvailable ? 1 : 0,
        JSON.stringify(item.temperatureTags ?? []),
        JSON.stringify(item.pairings ?? []),
        JSON.stringify(item.options ?? []),
        sortOrder,
        now
      );
    return this.getMenuItemById(item.id)!;
  }

  setMenuAvailability(id: string, isAvailable: boolean): MenuItem | null {
    const now = new Date().toISOString();
    const info = this.db
      .prepare('UPDATE menu_items SET is_available = ?, updated_at = ? WHERE id = ?')
      .run(isAvailable ? 1 : 0, now, id);
    if (info.changes === 0) return null;
    return this.getMenuItemById(id);
  }

  deleteMenuItem(id: string): boolean {
    const info = this.db.prepare('DELETE FROM menu_items WHERE id = ?').run(id);
    return info.changes > 0;
  }

  getFullCatalog(): MenuCatalogResponse {
    const outlet = this.getOutletSettings();
    const categoryMetas = this.getCategories();
    const items = this.getMenuItems();
    return {
      outlet,
      categories: categoryMetas.map((c) => c.id),
      categoryMetas,
      items,
    };
  }

  // ==================== TABLES ====================

  getTables(): TableRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM tables ORDER BY id ASC')
      .all() as Array<{
      id: string;
      label: string;
      area: string | null;
      token: string;
      active: number;
      created_at: string;
      updated_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      label: r.label,
      area: r.area,
      token: r.token,
      active: Boolean(r.active),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  getTableById(id: string): TableRecord | null {
    const r = this.db.prepare('SELECT * FROM tables WHERE id = ?').get(id) as
      | {
          id: string;
          label: string;
          area: string | null;
          token: string;
          active: number;
          created_at: string;
          updated_at: string;
        }
      | undefined;
    if (!r) return null;
    return {
      id: r.id,
      label: r.label,
      area: r.area,
      token: r.token,
      active: Boolean(r.active),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }

  verifyTableToken(tableId: string, token: string): TableRecord | null {
    const table = this.getTableById(tableId);
    if (!table || !table.active) return null;
    const expectedBuf = Buffer.from(table.token);
    const actualBuf = Buffer.from(token);
    if (expectedBuf.length !== actualBuf.length) return null;
    if (!crypto.timingSafeEqual(expectedBuf, actualBuf)) return null;
    return table;
  }

  upsertTable(input: { id: string; label: string; area?: string | null; active: boolean }): TableRecord {
    const existing = this.getTableById(input.id);
    const now = new Date().toISOString();
    const token = existing?.token ?? crypto.randomBytes(8).toString('hex');
    const createdAt = existing?.createdAt ?? now;
    this.db
      .prepare(
        'INSERT OR REPLACE INTO tables (id, label, area, token, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(input.id, input.label, input.area ?? null, token, input.active ? 1 : 0, createdAt, now);
    return this.getTableById(input.id)!;
  }

  rotateTableToken(tableId: string): TableRecord | null {
    const existing = this.getTableById(tableId);
    if (!existing) return null;
    const nextToken = crypto.randomBytes(8).toString('hex');
    const now = new Date().toISOString();
    this.db
      .prepare('UPDATE tables SET token = ?, updated_at = ? WHERE id = ?')
      .run(nextToken, now, tableId);
    return this.getTableById(tableId);
  }

  // ==================== ORDERS ====================

  private hydrateOrder(row: {
    id: string;
    order_code: string;
    order_token: string;
    client_order_id: string;
    source: string;
    table_id: string | null;
    table_label: string;
    customer_name: string;
    whatsapp: string | null;
    order_note: string | null;
    payment_method: string;
    payment_status: string;
    payment_channel: string | null;
    subtotal: number;
    service_fee: number;
    tax_amount: number;
    total: number;
    status: string;
    cancel_reason: string | null;
    estimated_minutes: number;
    created_at: string;
    updated_at: string;
  }, includeOrderToken = false): OrderRecord {
    const itemRows = this.db
      .prepare('SELECT * FROM order_items WHERE order_id = ?')
      .all(row.id) as Array<{
      id: string;
      menu_item_id: string;
      name: string;
      quantity: number;
      unit_price: number;
      line_total: number;
      selected_options_json: string;
      note: string | null;
    }>;

    const items: OrderLineItem[] = itemRows.map((it) => ({
      id: it.id,
      menuItemId: it.menu_item_id,
      name: it.name,
      quantity: it.quantity,
      unitPrice: it.unit_price,
      lineTotal: it.line_total,
      selectedOptions: JSON.parse(it.selected_options_json),
      note: it.note ?? undefined,
    }));

    return {
      id: row.id,
      orderCode: row.order_code,
      ...(includeOrderToken ? { orderToken: row.order_token } : {}),
      clientOrderId: row.client_order_id,
      source: row.source as OrderSource,
      tableId: row.table_id,
      tableLabel: row.table_label,
      customerName: row.customer_name,
      whatsapp: row.whatsapp,
      orderNote: row.order_note,
      paymentMethod: row.payment_method as PaymentMethod,
      paymentStatus: row.payment_status as PaymentStatus,
      paymentChannel: row.payment_channel as PaymentChannel | null,
      items,
      subtotal: row.subtotal,
      serviceFee: row.service_fee,
      taxAmount: row.tax_amount,
      total: row.total,
      status: row.status as OrderStatus,
      cancelReason: row.cancel_reason,
      estimatedMinutes: row.estimated_minutes,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  getOrderByClientOrderId(clientOrderId: string, includeOrderToken = false): OrderRecord | null {
    const row = this.db
      .prepare('SELECT * FROM orders WHERE client_order_id = ?')
      .get(clientOrderId) as Parameters<AppRepository['hydrateOrder']>[0] | undefined;
    if (!row) return null;
    return this.hydrateOrder(row, includeOrderToken);
  }

  getOrderById(id: string, includeOrderToken = false): OrderRecord | null {
    const row = this.db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as
      | Parameters<AppRepository['hydrateOrder']>[0]
      | undefined;
    if (!row) return null;
    return this.hydrateOrder(row, includeOrderToken);
  }

  getOrderByIdAndToken(id: string, token: string): OrderRecord | null {
    const row = this.db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as
      | Parameters<AppRepository['hydrateOrder']>[0]
      | undefined;
    if (!row) return null;
    const expected = Buffer.from(row.order_token);
    const actual = Buffer.from(token);
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      return null;
    }
    return this.hydrateOrder(row, false);
  }

  listOrders(filters?: { status?: OrderStatus; limit?: number; sinceIso?: string; untilIso?: string }): OrderRecord[] {
    const clauses: string[] = [];
    const params: Array<string | number> = [];
    if (filters?.status) {
      clauses.push('status = ?');
      params.push(filters.status);
    }
    if (filters?.sinceIso) {
      clauses.push('created_at >= ?');
      params.push(filters.sinceIso);
    }
    if (filters?.untilIso) {
      clauses.push('created_at <= ?');
      params.push(filters.untilIso);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const limit = filters?.limit ? `LIMIT ${Math.min(500, Math.max(1, filters.limit))}` : 'LIMIT 200';
    const rows = this.db
      .prepare(`SELECT * FROM orders ${where} ORDER BY created_at DESC ${limit}`)
      .all(...params) as Array<Parameters<AppRepository['hydrateOrder']>[0]>;
    return rows.map((r) => this.hydrateOrder(r, false));
  }

  createOrder(input: {
    clientOrderId: string;
    source: OrderSource;
    tableId: string | null;
    tableLabel: string;
    customerName: string;
    whatsapp?: string | null;
    orderNote?: string | null;
    paymentMethod: PaymentMethod;
    paymentStatus?: PaymentStatus;
    paymentChannel?: PaymentChannel | null;
    items: OrderLineItem[];
    subtotal: number;
    serviceFee: number;
    taxAmount: number;
    total: number;
  }): OrderRecord {
    const id = `ord_${crypto.randomUUID()}`;
    const orderCode = `NLC-${crypto.randomInt(1000, 9999)}`;
    const orderToken = crypto.randomBytes(16).toString('hex');
    const now = new Date().toISOString();

    this.db.exec('BEGIN');
    try {
      this.db
        .prepare(
          `INSERT INTO orders (
            id, order_code, order_token, client_order_id, source, table_id, table_label,
            customer_name, whatsapp, order_note, payment_method, payment_status, payment_channel,
            subtotal, service_fee, tax_amount, total, status, cancel_reason, estimated_minutes,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          orderCode,
          orderToken,
          input.clientOrderId,
          input.source,
          input.tableId,
          input.tableLabel,
          input.customerName,
          input.whatsapp ?? null,
          input.orderNote ?? null,
          input.paymentMethod,
          input.paymentStatus ?? 'UNPAID',
          input.paymentChannel ?? null,
          input.subtotal,
          input.serviceFee,
          input.taxAmount,
          input.total,
          'NEW',
          null,
          12,
          now,
          now
        );

      const insertItem = this.db.prepare(
        `INSERT INTO order_items (
          id, order_id, menu_item_id, name, quantity, unit_price, line_total, selected_options_json, note
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const item of input.items) {
        insertItem.run(
          `oi_${crypto.randomUUID()}`,
          id,
          item.menuItemId,
          item.name,
          item.quantity,
          item.unitPrice,
          item.lineTotal,
          JSON.stringify(item.selectedOptions ?? []),
          item.note ?? null
        );
      }

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return this.getOrderById(id, true)!;
  }

  updateOrderStatus(
    orderId: string,
    nextStatus: OrderStatus,
    cancelReason?: string
  ): { order?: OrderRecord; error?: string } {
    const existing = this.getOrderById(orderId, true);
    if (!existing) return { error: 'NOT_FOUND' };

    const allowedMap: Record<OrderStatus, OrderStatus[]> = {
      NEW: ['PREPARING', 'CANCELLED'],
      PREPARING: ['READY', 'CANCELLED'],
      READY: ['SERVED', 'CANCELLED'],
      SERVED: [],
      CANCELLED: [],
    };

    if (!allowedMap[existing.status].includes(nextStatus)) {
      return { error: `Transisi status tidak valid dari ${existing.status} ke ${nextStatus}` };
    }

    if (nextStatus === 'CANCELLED' && (!cancelReason || cancelReason.trim().length < 2)) {
      return { error: 'Alasan pembatalan wajib diisi' };
    }

    const estMap: Record<OrderStatus, number> = {
      NEW: 12,
      PREPARING: 7,
      READY: 1,
      SERVED: 0,
      CANCELLED: 0,
    };

    const now = new Date().toISOString();
    this.db
      .prepare(
        'UPDATE orders SET status = ?, cancel_reason = ?, estimated_minutes = ?, updated_at = ? WHERE id = ?'
      )
      .run(
        nextStatus,
        nextStatus === 'CANCELLED' ? sanitizeText(cancelReason!, 200) : existing.cancelReason ?? null,
        estMap[nextStatus],
        now,
        orderId
      );

    return { order: this.getOrderById(orderId, false)! };
  }

  updateOrderPayment(
    orderId: string,
    paymentStatus: PaymentStatus,
    paymentChannel: PaymentChannel
  ): OrderRecord | null {
    const existing = this.getOrderById(orderId);
    if (!existing) return null;
    const now = new Date().toISOString();
    this.db
      .prepare(
        'UPDATE orders SET payment_status = ?, payment_channel = ?, updated_at = ? WHERE id = ?'
      )
      .run(paymentStatus, paymentChannel, now, orderId);
    return this.getOrderById(orderId, false);
  }

  // ==================== STAFF CALLS ====================

  createStaffCall(tableId: string, tableLabel: string): StaffCallRecord {
    const id = `call_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    this.db
      .prepare(
        'INSERT INTO staff_calls (id, table_id, table_label, status, created_at) VALUES (?, ?, ?, ?, ?)'
      )
      .run(id, tableId, tableLabel, 'PENDING', now);
    return {
      id,
      tableId,
      tableLabel,
      status: 'PENDING',
      createdAt: now,
      ackedAt: null,
      ackedBy: null,
    };
  }

  listStaffCalls(onlyPending = false): StaffCallRecord[] {
    const sql = onlyPending
      ? "SELECT * FROM staff_calls WHERE status = 'PENDING' ORDER BY created_at DESC LIMIT 100"
      : 'SELECT * FROM staff_calls ORDER BY created_at DESC LIMIT 100';
    const rows = this.db.prepare(sql).all() as Array<{
      id: string;
      table_id: string;
      table_label: string;
      status: 'PENDING' | 'ACKED';
      created_at: string;
      acked_at: string | null;
      acked_by: string | null;
    }>;

    return rows.map((r) => ({
      id: r.id,
      tableId: r.table_id,
      tableLabel: r.table_label,
      status: r.status,
      createdAt: r.created_at,
      ackedAt: r.acked_at,
      ackedBy: r.acked_by,
    }));
  }

  ackStaffCall(callId: string, username: string): StaffCallRecord | null {
    const now = new Date().toISOString();
    const info = this.db
      .prepare("UPDATE staff_calls SET status = 'ACKED', acked_at = ?, acked_by = ? WHERE id = ?")
      .run(now, username, callId);
    if (info.changes === 0) return null;
    const row = this.db.prepare('SELECT * FROM staff_calls WHERE id = ?').get(callId) as {
      id: string;
      table_id: string;
      table_label: string;
      status: 'PENDING' | 'ACKED';
      created_at: string;
      acked_at: string | null;
      acked_by: string | null;
    };
    return {
      id: row.id,
      tableId: row.table_id,
      tableLabel: row.table_label,
      status: row.status,
      createdAt: row.created_at,
      ackedAt: row.acked_at,
      ackedBy: row.acked_by,
    };
  }

  // ==================== USERS & AUTH ====================

  countUsers(): number {
    return (this.db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  }

  listUsers(): StaffUser[] {
    const rows = this.db
      .prepare(
        'SELECT id, username, display_name, role, active, force_password_change, created_at FROM users ORDER BY created_at ASC'
      )
      .all() as Array<{
      id: string;
      username: string;
      display_name: string;
      role: StaffRole;
      active: number;
      force_password_change: number;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      username: r.username,
      displayName: r.display_name,
      role: r.role,
      active: Boolean(r.active),
      forcePasswordChange: Boolean(r.force_password_change),
      createdAt: r.created_at,
    }));
  }

  getUserById(id: string): DbUserRow | null {
    const r = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id) as
      | {
          id: string;
          username: string;
          display_name: string;
          role: StaffRole;
          password_hash: string;
          active: number;
          force_password_change: number;
          failed_attempts: number;
          locked_until: string | null;
          created_at: string;
        }
      | undefined;
    if (!r) return null;
    return {
      id: r.id,
      username: r.username,
      displayName: r.display_name,
      role: r.role,
      passwordHash: r.password_hash,
      active: Boolean(r.active),
      forcePasswordChange: Boolean(r.force_password_change),
      failedAttempts: r.failed_attempts,
      lockedUntil: r.locked_until,
      createdAt: r.created_at,
    };
  }

  getUserByUsername(username: string): DbUserRow | null {
    const normalized = username.trim().toLowerCase();
    const r = this.db.prepare('SELECT * FROM users WHERE username = ?').get(normalized) as
      | {
          id: string;
          username: string;
          display_name: string;
          role: StaffRole;
          password_hash: string;
          active: number;
          force_password_change: number;
          failed_attempts: number;
          locked_until: string | null;
          created_at: string;
        }
      | undefined;
    if (!r) return null;
    return {
      id: r.id,
      username: r.username,
      displayName: r.display_name,
      role: r.role,
      passwordHash: r.password_hash,
      active: Boolean(r.active),
      forcePasswordChange: Boolean(r.force_password_change),
      failedAttempts: r.failed_attempts,
      lockedUntil: r.locked_until,
      createdAt: r.created_at,
    };
  }

  createUser(input: {
    username: string;
    displayName: string;
    role: StaffRole;
    password: string;
    forcePasswordChange?: boolean;
  }): StaffUser {
    const id = `usr_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const normalized = input.username.trim().toLowerCase();
    const passwordHash = hashPassword(input.password);
    this.db
      .prepare(
        `INSERT INTO users (id, username, display_name, role, password_hash, active, force_password_change, failed_attempts, locked_until, created_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, 0, NULL, ?)`
      )
      .run(
        id,
        normalized,
        sanitizeText(input.displayName, 60),
        input.role,
        passwordHash,
        input.forcePasswordChange ? 1 : 0,
        now
      );

    return {
      id,
      username: normalized,
      displayName: sanitizeText(input.displayName, 60),
      role: input.role,
      active: true,
      forcePasswordChange: Boolean(input.forcePasswordChange),
      createdAt: now,
    };
  }

  recordLoginFailure(userId: string) {
    const user = this.getUserById(userId);
    if (!user) return;
    const nextAttempts = user.failedAttempts + 1;
    const lockedUntil =
      nextAttempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;
    this.db
      .prepare('UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?')
      .run(nextAttempts, lockedUntil, userId);
  }

  resetLoginFailures(userId: string) {
    this.db
      .prepare('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?')
      .run(userId);
  }

  updateUserPassword(userId: string, newPassword: string) {
    const hash = hashPassword(newPassword);
    this.db
      .prepare('UPDATE users SET password_hash = ?, force_password_change = 0 WHERE id = ?')
      .run(hash, userId);
  }

  updateUserStatus(userId: string, active: boolean, role?: StaffRole): StaffUser | null {
    const existing = this.getUserById(userId);
    if (!existing) return null;
    this.db
      .prepare('UPDATE users SET active = ?, role = ? WHERE id = ?')
      .run(active ? 1 : 0, role ?? existing.role, userId);
    const updated = this.getUserById(userId)!;
    return {
      id: updated.id,
      username: updated.username,
      displayName: updated.displayName,
      role: updated.role,
      active: updated.active,
      forcePasswordChange: updated.forcePasswordChange,
      createdAt: updated.createdAt,
    };
  }

  // ==================== AUDIT LOGS & REGISTER CLOSE ====================

  logAudit(entry: {
    userId: string;
    username: string;
    action: string;
    targetType: string;
    targetId: string;
    details?: string | null;
  }) {
    const id = `aud_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO audit_logs (id, user_id, username, action, target_type, target_id, details, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        entry.userId,
        entry.username,
        entry.action,
        entry.targetType,
        entry.targetId,
        entry.details ?? null,
        now
      );
  }

  listAuditLogs(limit = 100): AuditLogRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?')
      .all(Math.min(500, limit)) as Array<{
      id: string;
      user_id: string;
      username: string;
      action: string;
      target_type: string;
      target_id: string;
      details: string | null;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      username: r.username,
      action: r.action,
      targetType: r.target_type,
      targetId: r.target_id,
      details: r.details,
      createdAt: r.created_at,
    }));
  }

  createRegisterClose(input: {
    closedBy: string;
    cashExpected: number;
    cashCounted: number;
    qrisTotal: number;
    debitTotal: number;
    orderCount: number;
    note?: string | null;
  }): RegisterCloseRecord {
    const id = `reg_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const variance = input.cashCounted - input.cashExpected;
    this.db
      .prepare(
        `INSERT INTO register_closes (id, closed_by, cash_expected, cash_counted, variance, qris_total, debit_total, order_count, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.closedBy,
        input.cashExpected,
        input.cashCounted,
        variance,
        input.qrisTotal,
        input.debitTotal,
        input.orderCount,
        input.note ? sanitizeText(input.note, 250) : null,
        now
      );

    return {
      id,
      closedBy: input.closedBy,
      cashExpected: input.cashExpected,
      cashCounted: input.cashCounted,
      variance,
      qrisTotal: input.qrisTotal,
      debitTotal: input.debitTotal,
      orderCount: input.orderCount,
      note: input.note ? sanitizeText(input.note, 250) : null,
      createdAt: now,
    };
  }

  listRegisterCloses(limit = 30): RegisterCloseRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM register_closes ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Array<{
      id: string;
      closed_by: string;
      cash_expected: number;
      cash_counted: number;
      variance: number;
      qris_total: number;
      debit_total: number;
      order_count: number;
      note: string | null;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      closedBy: r.closed_by,
      cashExpected: r.cash_expected,
      cashCounted: r.cash_counted,
      variance: r.variance,
      qrisTotal: r.qris_total,
      debitTotal: r.debit_total,
      orderCount: r.order_count,
      note: r.note,
      createdAt: r.created_at,
    }));
  }
}
