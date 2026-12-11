import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.ts';

describe('No Limit Coffee Server Security & Integrity Suite', () => {
  let tmpDir: string;
  let dbPath: string;
  let validTableToken: string;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nlc-test-'));
    dbPath = path.join(tmpDir, 'test.db');
    process.env.ADMIN_BOOTSTRAP_USER = 'owner';
    process.env.ADMIN_BOOTSTRAP_PASS = 'InitialPass123!';
    process.env.SESSION_SECRET = 'test-session-secret-0123456789abcdef';
    process.env.QR_TOKEN_SECRET = 'test-qr-secret-0123456789abcdef';
  });

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    delete process.env.ADMIN_BOOTSTRAP_PASS;
  });

  it('loads 72 authentic menu items and zero fabricated fees/info by default', async () => {
    const { app, repo } = createApp({ dbPath, disableRateLimit: true, uploadsDir: path.join(tmpDir, 'uploads') });
    const res = await request(app).get('/api/menu');
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(72);
    expect(res.body.categories).toHaveLength(12);
    expect(res.body.outlet.taxRate).toBe(0);
    expect(res.body.outlet.serviceRate).toBe(0);
    expect(res.body.outlet.address).toBeNull();
    expect(res.body.outlet.instagram).toBeNull();

    const table01 = repo.getTableById('01');
    expect(table01).toBeTruthy();
    validTableToken = table01!.token;
  });

  it('ignores manipulated client prices and computes server-authoritative totals', async () => {
    const { app } = createApp({ dbPath, disableRateLimit: true, uploadsDir: path.join(tmpDir, 'uploads') });
    const res = await request(app)
      .post('/api/orders')
      .send({
        clientOrderId: 'cli-order-price-test-1',
        tableId: '01',
        tableToken: validTableToken,
        customerName: 'Andi',
        paymentMethod: 'CASHIER',
        items: [
          {
            menuItemId: 'sig-coffee-limit',
            quantity: 1,
            unitPrice: 1,
            selectedOptions: [],
          },
          {
            menuItemId: 'cof-espresso',
            quantity: 2,
            selectedOptions: [{ group: 'Shot', choices: [{ label: 'Double', priceDelta: -10000 }] }],
          },
        ],
      });

    expect(res.status).toBe(201);
    // Coffee Limit (28.000) + 2 * Espresso Double (11.000 + 6.000 = 17.000 -> 34.000) = 62.000
    expect(res.body.subtotal).toBe(62000);
    expect(res.body.total).toBe(62000);
    expect(res.body.status).toBe('NEW');
    expect(res.body.orderToken).toBeTruthy();
  });

  it('supports clientOrderId idempotency without duplicating orders', async () => {
    const { app } = createApp({ dbPath, disableRateLimit: true, uploadsDir: path.join(tmpDir, 'uploads') });
    const first = await request(app)
      .post('/api/orders')
      .send({
        clientOrderId: 'cli-idemp-999',
        tableId: '01',
        tableToken: validTableToken,
        customerName: 'Budi',
        paymentMethod: 'QRIS',
        items: [{ menuItemId: 'sig-matchiato', quantity: 1, selectedOptions: [] }],
      });
    expect(first.status).toBe(201);

    const second = await request(app)
      .post('/api/orders')
      .send({
        clientOrderId: 'cli-idemp-999',
        tableId: '01',
        tableToken: validTableToken,
        customerName: 'Budi',
        paymentMethod: 'QRIS',
        items: [{ menuItemId: 'sig-matchiato', quantity: 1, selectedOptions: [] }],
      });
    expect(second.status).toBe(200);
    expect(second.body.id).toBe(first.body.id);
  });

  it('rejects fake menuItemId, missing required option, >1 single choice, qty > 20, and invalid tableToken', async () => {
    const { app } = createApp({ dbPath, disableRateLimit: true, uploadsDir: path.join(tmpDir, 'uploads') });

    const badTable = await request(app)
      .post('/api/orders')
      .send({
        clientOrderId: 'cli-bad-table-1',
        tableId: '999',
        tableToken: 'fake-token',
        customerName: 'Andi',
        paymentMethod: 'CASHIER',
        items: [{ menuItemId: 'sig-coffee-limit', quantity: 1, selectedOptions: [] }],
      });
    expect(badTable.status).toBe(403);

    const fakeMenu = await request(app)
      .post('/api/orders')
      .send({
        clientOrderId: 'cli-fake-item-1',
        tableId: '01',
        tableToken: validTableToken,
        customerName: 'Andi',
        paymentMethod: 'CASHIER',
        items: [{ menuItemId: 'does-not-exist', quantity: 1, selectedOptions: [] }],
      });
    expect(fakeMenu.status).toBe(400);

    const missingReqOption = await request(app)
      .post('/api/orders')
      .send({
        clientOrderId: 'cli-missing-req-1',
        tableId: '01',
        tableToken: validTableToken,
        customerName: 'Andi',
        paymentMethod: 'CASHIER',
        items: [{ menuItemId: 'cof-espresso', quantity: 1, selectedOptions: [] }],
      });
    expect(missingReqOption.status).toBe(400);

    const multiSingleOption = await request(app)
      .post('/api/orders')
      .send({
        clientOrderId: 'cli-multi-single-1',
        tableId: '01',
        tableToken: validTableToken,
        customerName: 'Andi',
        paymentMethod: 'CASHIER',
        items: [
          {
            menuItemId: 'cof-espresso',
            quantity: 1,
            selectedOptions: [
              { group: 'Shot', choices: [{ label: 'Single' }, { label: 'Double' }] },
            ],
          },
        ],
      });
    expect(multiSingleOption.status).toBe(400);

    const excessiveQty = await request(app)
      .post('/api/orders')
      .send({
        clientOrderId: 'cli-excess-qty-1',
        tableId: '01',
        tableToken: validTableToken,
        customerName: 'Andi',
        paymentMethod: 'CASHIER',
        items: [{ menuItemId: 'sig-coffee-limit', quantity: 50, selectedOptions: [] }],
      });
    expect(excessiveQty.status).toBe(400);
  });

  it('protects GET /api/orders/:id with orderToken', async () => {
    const { app } = createApp({ dbPath, disableRateLimit: true, uploadsDir: path.join(tmpDir, 'uploads') });
    const created = await request(app)
      .post('/api/orders')
      .send({
        clientOrderId: 'cli-token-check-1',
        tableId: '01',
        tableToken: validTableToken,
        customerName: 'Siti',
        paymentMethod: 'CASHIER',
        items: [{ menuItemId: 'sig-es-kopi-pandan', quantity: 1, selectedOptions: [] }],
      });
    expect(created.status).toBe(201);

    const noToken = await request(app).get(`/api/orders/${created.body.id}`);
    expect(noToken.status).toBe(404);

    const wrongToken = await request(app).get(`/api/orders/${created.body.id}?token=wrong`);
    expect(wrongToken.status).toBe(404);

    const valid = await request(app).get(
      `/api/orders/${created.body.id}?token=${created.body.orderToken}`
    );
    expect(valid.status).toBe(200);
    expect(valid.body.orderCode).toBe(created.body.orderCode);
  });

  it('enforces admin auth, forced password change, RBAC, order state machine, 409 unavailable, and DB persistence', async () => {
    const { app } = createApp({ dbPath, disableRateLimit: true, uploadsDir: path.join(tmpDir, 'uploads') });

    // Unauthenticated admin request -> 401
    const unauth = await request(app).get('/api/admin/orders');
    expect(unauth.status).toBe(401);

    // Owner login with bootstrap password
    const ownerAgent = request.agent(app);
    const loginRes = await ownerAgent
      .post('/api/admin/auth/login')
      .send({ username: 'owner', password: 'InitialPass123!' });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.forcePasswordChange).toBe(true);

    // Blocked until password changed
    const blockedRes = await ownerAgent.get('/api/admin/orders');
    expect(blockedRes.status).toBe(403);
    expect(blockedRes.body.code).toBe('PASSWORD_CHANGE_REQUIRED');

    // Change password
    const chRes = await ownerAgent
      .post('/api/admin/auth/change-password')
      .send({ currentPassword: 'InitialPass123!', newPassword: 'OwnerSecure999!' });
    expect(chRes.status).toBe(200);

    // Owner marks Coffee Limit unavailable -> customer order gets 409
    const unavailRes = await ownerAgent
      .patch('/api/admin/menu/sig-coffee-limit/availability')
      .send({ isAvailable: false });
    expect(unavailRes.status).toBe(200);

    const orderFail = await request(app)
      .post('/api/orders')
      .send({
        clientOrderId: 'cli-unavail-1',
        tableId: '01',
        tableToken: validTableToken,
        customerName: 'Dina',
        paymentMethod: 'CASHIER',
        items: [{ menuItemId: 'sig-coffee-limit', quantity: 1, selectedOptions: [] }],
      });
    expect(orderFail.status).toBe(409);

    // Restore availability
    await ownerAgent
      .patch('/api/admin/menu/sig-coffee-limit/availability')
      .send({ isAvailable: true });

    // Owner creates Barista user
    const createBarista = await ownerAgent.post('/api/admin/users').send({
      username: 'barista1',
      displayName: 'Barista Satu',
      role: 'BARISTA',
      password: 'BaristaInit123!',
    });
    expect(createBarista.status).toBe(201);

    const baristaAgent = request.agent(app);
    await baristaAgent
      .post('/api/admin/auth/login')
      .send({ username: 'barista1', password: 'BaristaInit123!' });
    await baristaAgent
      .post('/api/admin/auth/change-password')
      .send({ currentPassword: 'BaristaInit123!', newPassword: 'BaristaNew123!' });

    // Barista cannot delete menu or edit settings -> 403
    const baristaDel = await baristaAgent.delete('/api/admin/menu/sig-coffee-limit');
    expect(baristaDel.status).toBe(403);
    const baristaSettings = await baristaAgent.put('/api/admin/settings').send({});
    expect(baristaSettings.status).toBe(403);

    // Barista advances existing NEW order to PREPARING -> READY, cannot mark SERVED
    const ordersRes = await baristaAgent.get('/api/admin/orders');
    const newOrder = ordersRes.body.orders.find((o: { status: string }) => o.status === 'NEW');
    expect(newOrder).toBeTruthy();

    const step1 = await baristaAgent
      .patch(`/api/admin/orders/${newOrder.id}/status`)
      .send({ status: 'PREPARING' });
    expect(step1.status).toBe(200);
    expect(step1.body.order.status).toBe('PREPARING');

    const step2 = await baristaAgent
      .patch(`/api/admin/orders/${newOrder.id}/status`)
      .send({ status: 'READY' });
    expect(step2.status).toBe(200);

    const step3Forbidden = await baristaAgent
      .patch(`/api/admin/orders/${newOrder.id}/status`)
      .send({ status: 'SERVED' });
    expect(step3Forbidden.status).toBe(403);

    // Owner marks SERVED, then tries invalid transition SERVED -> NEW (400)
    const ownerServed = await ownerAgent
      .patch(`/api/admin/orders/${newOrder.id}/status`)
      .send({ status: 'SERVED' });
    expect(ownerServed.status).toBe(200);

    const invalidBackward = await ownerAgent
      .patch(`/api/admin/orders/${newOrder.id}/status`)
      .send({ status: 'NEW' });
    expect(invalidBackward.status).toBe(400);

    // Cancel without reason -> 400
    const anotherNew = ordersRes.body.orders.find(
      (o: { id: string; status: string }) => o.status === 'NEW' && o.id !== newOrder.id
    );
    const cancelNoReason = await ownerAgent
      .patch(`/api/admin/orders/${anotherNew.id}/status`)
      .send({ status: 'CANCELLED' });
    expect(cancelNoReason.status).toBe(400);

    // Outlet paused -> customer order rejected with 403
    const currentMenu = (await request(app).get('/api/menu')).body;
    await ownerAgent.put('/api/admin/settings').send({
      ...currentMenu.outlet,
      isAcceptingOrders: false,
    });
    const closedOrder = await request(app)
      .post('/api/orders')
      .send({
        clientOrderId: 'cli-closed-1',
        tableId: '01',
        tableToken: validTableToken,
        customerName: 'Rina',
        paymentMethod: 'CASHIER',
        items: [{ menuItemId: 'sig-coffee-limit', quantity: 1, selectedOptions: [] }],
      });
    expect(closedOrder.status).toBe(403);

    // Re-open outlet and test persistence across new createApp() instance
    await ownerAgent.put('/api/admin/settings').send({
      ...currentMenu.outlet,
      isAcceptingOrders: true,
    });

    const { app: appRestarted } = createApp({ dbPath, disableRateLimit: true, uploadsDir: path.join(tmpDir, 'uploads') });
    const ownerRestarted = request.agent(appRestarted);
    await ownerRestarted
      .post('/api/admin/auth/login')
      .send({ username: 'owner', password: 'OwnerSecure999!' });
    const persistedOrders = await ownerRestarted.get('/api/admin/orders');
    expect(
      persistedOrders.body.orders.some(
        (o: { id: string; status: string }) => o.id === newOrder.id && o.status === 'SERVED'
      )
    ).toBe(true);
  });

  it('supports cashier manual POS order, payment marking, register close reconciliation, and table token rotation', async () => {
    const { app } = createApp({ dbPath, disableRateLimit: true, uploadsDir: path.join(tmpDir, 'uploads') });
    const ownerAgent = request.agent(app);
    await ownerAgent
      .post('/api/admin/auth/login')
      .send({ username: 'owner', password: 'OwnerSecure999!' });

    // Create manual walk-in order marked paid in CASH
    const manualRes = await ownerAgent.post('/api/admin/orders/manual').send({
      clientOrderId: 'pos-manual-test-1',
      source: 'POS_WALKIN',
      tableId: '02',
      customerName: 'Tamu Walk-in',
      paymentMethod: 'CASHIER',
      markPaid: true,
      paymentChannel: 'CASH',
      items: [{ menuItemId: 'sig-coffee-limit', quantity: 1, selectedOptions: [] }],
    });
    expect(manualRes.status).toBe(201);
    expect(manualRes.body.paymentStatus).toBe('PAID');
    expect(manualRes.body.paymentChannel).toBe('CASH');
    expect(manualRes.body.total).toBe(28000);

    // Close register and check expected cash includes the 28.000 order
    const closeRes = await ownerAgent.post('/api/admin/register-closes').send({
      cashCounted: 30000,
      note: 'Shift test',
    });
    expect(closeRes.status).toBe(201);
    expect(closeRes.body.close.cashExpected).toBeGreaterThanOrEqual(28000);
    expect(closeRes.body.close.variance).toBe(30000 - closeRes.body.close.cashExpected);

    // Rotate table 02 token and verify old token fails while new token succeeds
    const tablesBefore = await ownerAgent.get('/api/admin/tables');
    const oldToken = tablesBefore.body.tables.find((t: { id: string }) => t.id === '02').token;

    const rotated = await ownerAgent.post('/api/admin/tables/02/rotate-token');
    expect(rotated.status).toBe(200);
    const newToken = rotated.body.table.token;
    expect(newToken).not.toBe(oldToken);

    const oldVerify = await request(app).get(`/api/tables/verify?tableId=02&token=${oldToken}`);
    expect(oldVerify.status).toBe(404);

    const newVerify = await request(app).get(`/api/tables/verify?tableId=02&token=${newToken}`);
    expect(newVerify.status).toBe(200);
    expect(newVerify.body.valid).toBe(true);
  });
});

