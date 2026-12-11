import type { MenuService } from '@/src/services/menuService';
import type { OrderService, TableVerificationResult } from '@/src/services/orderService';
import type {
  CreateOrderPayload,
  MenuCatalogResponse,
  MenuCategory,
  MenuItem,
  OrderRecord,
} from '@/src/types/menu';
import bundledMenu from '@/src/data/menu.json';

/**
 * Adapter opsional untuk menghubungkan POS eksternal (contoh: GoStore)
 * tanpa mengubah komponen React UI.
 */
interface PosProductDTO {
  sku: string;
  title: string;
  short_desc?: string;
  base_price: number;
  category_name: string;
  photo_url?: string;
  stock_status: 'IN_STOCK' | 'OUT_OF_STOCK';
  tags?: string[];
  modifiers?: Array<{
    group_name: string;
    selection_type: 'SINGLE' | 'MULTI';
    is_required: boolean;
    items: Array<{ name: string; extra_price: number }>;
  }>;
}

export class GoStorePosAdapter implements MenuService, OrderService {
  private readonly baseUrl: string;
  private readonly outletCode: string;

  constructor(config: { baseUrl: string; outletCode?: string }) {
    this.baseUrl = config.baseUrl.replace(/\/$/, '');
    this.outletCode = config.outletCode ?? 'TALASALAPANG-MKS';
  }

  async getMenu(): Promise<MenuCatalogResponse> {
    const res = await fetch(`${this.baseUrl}/v1/outlets/${this.outletCode}/catalog`);
    if (!res.ok) throw new Error('POS catalog fetch failed');
    const raw = (await res.json()) as { products: PosProductDTO[] };

    const items: MenuItem[] = raw.products.map((p) => ({
      id: p.sku,
      name: p.title,
      description: p.short_desc ?? '',
      price: p.base_price,
      category: (p.category_name as MenuCategory) || 'Coffee',
      image: p.photo_url ?? null,
      badges: (p.tags ?? []).filter((t): t is MenuItem['badges'][number] =>
        ['Best Seller', 'Baru', 'Recommended'].includes(t)
      ),
      isAvailable: p.stock_status === 'IN_STOCK',
      temperatureTags: ['ice'],
      pairings: [],
      options: (p.modifiers ?? []).map((m) => ({
        group: m.group_name,
        type: m.selection_type === 'MULTI' ? 'multi' : 'single',
        required: m.is_required,
        choices: m.items.map((c) => ({ label: c.name, priceDelta: c.extra_price })),
      })),
    }));

    const seed = bundledMenu as unknown as MenuCatalogResponse;
    return {
      outlet: seed.outlet,
      categories: seed.categories,
      categoryMetas: seed.categoryMetas,
      items,
    };
  }

  async verifyTable(tableId: string, tableToken: string): Promise<TableVerificationResult> {
    const res = await fetch(
      `${this.baseUrl}/v1/outlets/${this.outletCode}/tables/${encodeURIComponent(tableId)}?token=${encodeURIComponent(tableToken)}`
    );
    if (!res.ok) return { valid: false, error: 'Table verification failed' };
    return (await res.json()) as TableVerificationResult;
  }

  async createOrder(payload: CreateOrderPayload): Promise<OrderRecord> {
    const res = await fetch(`${this.baseUrl}/v1/outlets/${this.outletCode}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_order_id: payload.clientOrderId,
        table_number: payload.tableId,
        table_token: payload.tableToken,
        guest_name: payload.customerName,
        guest_phone: payload.whatsapp,
        notes: payload.orderNote,
        payment_channel: payload.paymentMethod,
        line_items: payload.items,
      }),
    });
    if (!res.ok) throw new Error('POS order submission failed');
    return (await res.json()) as OrderRecord;
  }

  async getOrderStatus(orderId: string, orderToken: string): Promise<OrderRecord> {
    const res = await fetch(
      `${this.baseUrl}/v1/orders/${encodeURIComponent(orderId)}?token=${encodeURIComponent(orderToken)}`
    );
    if (!res.ok) throw new Error('POS order lookup failed');
    return (await res.json()) as OrderRecord;
  }

  async callWaiter(tableId: string, tableToken: string): Promise<{ ok: boolean; message: string }> {
    const res = await fetch(`${this.baseUrl}/v1/outlets/${this.outletCode}/table-call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ table_number: tableId, table_token: tableToken }),
    });
    if (!res.ok) throw new Error('POS table call failed');
    return { ok: true, message: `Staff notified for table ${tableId}` };
  }
}
