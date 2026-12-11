import type {
  AuditLogRecord,
  CategoryMeta,
  MenuCatalogResponse,
  MenuItem,
  OrderRecord,
  OrderStatus,
  OutletInfo,
  PaymentChannel,
  PaymentMethod,
  PaymentStatus,
  RegisterCloseRecord,
  SalesReportResponse,
  SelectedOption,
  StaffCallRecord,
  StaffRole,
  StaffUser,
  TableRecord,
} from '@/src/types/menu';

export class AdminApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
    this.code = code;
  }
}

async function adminFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...init,
    headers,
    credentials: 'include',
  });

  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
  };

  if (!res.ok) {
    throw new AdminApiError(
      data.error || `Permintaan gagal (${res.status})`,
      res.status,
      data.code
    );
  }

  return data as T;
}

export const adminApi = {
  getBootstrapStatus(): Promise<{ needsBootstrap: boolean }> {
    return adminFetch('/api/admin/bootstrap-status');
  },

  bootstrapOwner(payload: {
    username: string;
    displayName: string;
    password: string;
  }): Promise<{ user: StaffUser }> {
    return adminFetch('/api/admin/bootstrap', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: { username: string; password: string }): Promise<{ user: StaffUser }> {
    return adminFetch('/api/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  logout(): Promise<{ ok: boolean }> {
    return adminFetch('/api/admin/auth/logout', { method: 'POST' });
  },

  getMe(): Promise<{ user: StaffUser }> {
    return adminFetch('/api/admin/me');
  },

  changePassword(payload: {
    currentPassword: string;
    newPassword: string;
  }): Promise<{ ok: boolean }> {
    return adminFetch('/api/admin/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getCatalog(): Promise<MenuCatalogResponse> {
    return adminFetch('/api/menu');
  },

  // Orders & Kitchen
  listOrders(params?: { status?: OrderStatus; limit?: number }): Promise<{ orders: OrderRecord[] }> {
    const q = new URLSearchParams();
    if (params?.status) q.set('status', params.status);
    if (params?.limit) q.set('limit', String(params.limit));
    const qs = q.toString();
    return adminFetch(`/api/admin/orders${qs ? `?${qs}` : ''}`);
  },

  createManualOrder(payload: {
    clientOrderId: string;
    source: 'POS_WALKIN' | 'POS_TAKEAWAY';
    tableId?: string | null;
    customerName: string;
    orderNote?: string;
    paymentMethod: PaymentMethod;
    markPaid?: boolean;
    paymentChannel?: PaymentChannel;
    items: Array<{
      menuItemId: string;
      quantity: number;
      selectedOptions: SelectedOption[];
      note?: string;
    }>;
  }): Promise<OrderRecord> {
    return adminFetch('/api/admin/orders/manual', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateOrderStatus(
    orderId: string,
    status: OrderStatus,
    cancelReason?: string
  ): Promise<{ order: OrderRecord }> {
    return adminFetch(`/api/admin/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, cancelReason }),
    });
  },

  updateOrderPayment(
    orderId: string,
    paymentStatus: PaymentStatus,
    paymentChannel: PaymentChannel
  ): Promise<{ order: OrderRecord }> {
    return adminFetch(`/api/admin/orders/${encodeURIComponent(orderId)}/payment`, {
      method: 'PATCH',
      body: JSON.stringify({ paymentStatus, paymentChannel }),
    });
  },

  // Staff calls
  listStaffCalls(onlyPending = false): Promise<{ calls: StaffCallRecord[] }> {
    return adminFetch(`/api/admin/staff-calls${onlyPending ? '?pending=true' : ''}`);
  },

  ackStaffCall(callId: string): Promise<{ call: StaffCallRecord }> {
    return adminFetch(`/api/admin/staff-calls/${encodeURIComponent(callId)}/ack`, {
      method: 'POST',
    });
  },

  // Register closing
  listRegisterCloses(): Promise<{ closes: RegisterCloseRecord[] }> {
    return adminFetch('/api/admin/register-closes');
  },

  createRegisterClose(payload: {
    cashCounted: number;
    note?: string;
  }): Promise<{ close: RegisterCloseRecord }> {
    return adminFetch('/api/admin/register-closes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Menu & Categories
  createMenuItem(payload: Omit<MenuItem, 'id' | 'printedPrice' | 'sortOrder'> & { id?: string }): Promise<{ item: MenuItem }> {
    return adminFetch('/api/admin/menu', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateMenuItem(
    id: string,
    payload: Omit<MenuItem, 'id' | 'printedPrice' | 'sortOrder'>
  ): Promise<{ item: MenuItem }> {
    return adminFetch(`/api/admin/menu/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  toggleAvailability(id: string, isAvailable: boolean): Promise<{ item: MenuItem }> {
    return adminFetch(`/api/admin/menu/${encodeURIComponent(id)}/availability`, {
      method: 'PATCH',
      body: JSON.stringify({ isAvailable }),
    });
  },

  deleteMenuItem(id: string): Promise<{ ok: boolean }> {
    return adminFetch(`/api/admin/menu/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  upsertCategory(category: CategoryMeta): Promise<{ category: CategoryMeta }> {
    return adminFetch(`/api/admin/categories/${encodeURIComponent(category.id)}`, {
      method: 'PUT',
      body: JSON.stringify({
        name: category.name,
        group: category.group,
        subtitle: category.subtitle ?? null,
        sortOrder: category.sortOrder,
        pairingCategoryIds: category.pairingCategoryIds ?? [],
      }),
    });
  },

  reorderCategories(orderedIds: string[]): Promise<{ categoryMetas: CategoryMeta[] }> {
    return adminFetch('/api/admin/categories/reorder', {
      method: 'POST',
      body: JSON.stringify({ orderedIds }),
    });
  },

  exportMenu(): Promise<{ items: MenuItem[]; categoryMetas: CategoryMeta[] }> {
    return adminFetch('/api/admin/menu/export');
  },

  importMenu(items: MenuItem[]): Promise<{ ok: boolean; importedCount: number }> {
    return adminFetch('/api/admin/menu/import', {
      method: 'POST',
      body: JSON.stringify({ items }),
    });
  },

  uploadImage(dataUrl: string, purpose: 'menu' | 'qris' | 'hero'): Promise<{ url: string; bytes: number }> {
    return adminFetch('/api/admin/upload', {
      method: 'POST',
      body: JSON.stringify({ dataUrl, purpose }),
    });
  },

  // Tables & QR
  listTables(): Promise<{ tables: TableRecord[] }> {
    return adminFetch('/api/admin/tables');
  },

  upsertTable(payload: {
    id: string;
    label: string;
    area?: string | null;
    active: boolean;
  }): Promise<{ table: TableRecord }> {
    return adminFetch('/api/admin/tables', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  rotateTableToken(tableId: string): Promise<{ table: TableRecord }> {
    return adminFetch(`/api/admin/tables/${encodeURIComponent(tableId)}/rotate-token`, {
      method: 'POST',
    });
  },

  // Settings
  updateSettings(
    payload: Omit<OutletInfo, 'brand' | 'branch' | 'city'>
  ): Promise<{ outlet: OutletInfo }> {
    return adminFetch('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  // Reports
  getReports(range: 'today' | 'week' | 'month'): Promise<SalesReportResponse> {
    return adminFetch(`/api/admin/reports?range=${range}`);
  },

  // Users & Audit
  listUsers(): Promise<{ users: StaffUser[] }> {
    return adminFetch('/api/admin/users');
  },

  createUser(payload: {
    username: string;
    displayName: string;
    role: StaffRole;
    password: string;
  }): Promise<{ user: StaffUser }> {
    return adminFetch('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateUser(
    id: string,
    payload: { active: boolean; role?: StaffRole }
  ): Promise<{ user: StaffUser }> {
    return adminFetch(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  listAuditLogs(): Promise<{ logs: AuditLogRecord[] }> {
    return adminFetch('/api/admin/audit-logs');
  },
};
