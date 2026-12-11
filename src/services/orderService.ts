import type { CreateOrderPayload, OrderRecord } from '@/src/types/menu';

export interface TableVerificationResult {
  valid: boolean;
  table?: { id: string; label: string; area: string | null };
  error?: string;
}

export interface OrderService {
  verifyTable(tableId: string, tableToken: string): Promise<TableVerificationResult>;
  createOrder(payload: CreateOrderPayload): Promise<OrderRecord>;
  getOrderStatus(orderId: string, orderToken: string): Promise<OrderRecord>;
  callWaiter(tableId: string, tableToken: string): Promise<{ ok: boolean; message: string }>;
}

class ApiOrderService implements OrderService {
  async verifyTable(tableId: string, tableToken: string): Promise<TableVerificationResult> {
    const res = await fetch(
      `/api/tables/verify?tableId=${encodeURIComponent(tableId)}&token=${encodeURIComponent(tableToken)}`,
      { headers: { Accept: 'application/json' } }
    );
    const data = (await res.json().catch(() => ({}))) as TableVerificationResult;
    if (!res.ok) {
      return { valid: false, error: data.error || 'Meja tidak valid' };
    }
    return data;
  }

  async createOrder(payload: CreateOrderPayload): Promise<OrderRecord> {
    const response = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = (await response.json().catch(() => ({}))) as OrderRecord & { error?: string };
    if (!response.ok) {
      throw new Error(data.error || `Gagal mengirim pesanan (${response.status})`);
    }
    return data;
  }

  async getOrderStatus(orderId: string, orderToken: string): Promise<OrderRecord> {
    const response = await fetch(
      `/api/orders/${encodeURIComponent(orderId)}?token=${encodeURIComponent(orderToken)}`,
      { headers: { Accept: 'application/json' } }
    );
    if (!response.ok) {
      const err = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || `Pesanan tidak ditemukan (${response.status})`);
    }
    return (await response.json()) as OrderRecord;
  }

  async callWaiter(tableId: string, tableToken: string): Promise<{ ok: boolean; message: string }> {
    const response = await fetch('/api/waiter-call', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tableId, tableToken }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      message?: string;
      error?: string;
    };
    if (!response.ok) {
      throw new Error(data.error || 'Gagal memanggil pelayan.');
    }
    return { ok: true, message: data.message || 'Pelayan sedang menuju meja Anda.' };
  }
}

export const orderService: OrderService = new ApiOrderService();
