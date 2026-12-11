export type Language = 'id' | 'en';

export type MenuBadge = 'Best Seller' | 'Baru' | 'Recommended';

export type CategoryGroup = 'Minuman' | 'Makanan';

export type MenuCategory = string;

export interface CategoryMeta {
  id: string;
  name: string;
  group: CategoryGroup;
  subtitle?: string | null;
  sortOrder: number;
  pairingCategoryIds?: string[];
}

export type TemperatureTag = 'hot' | 'ice';

export interface MenuChoice {
  label: string;
  priceDelta: number;
}

export interface MenuOptionGroup {
  group: string;
  type: 'single' | 'multi';
  required: boolean;
  choices: MenuChoice[];
}

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  descriptionEn?: string;
  price: number;
  printedPrice?: number | null;
  category: MenuCategory;
  image?: string | null;
  badges: MenuBadge[];
  isAvailable: boolean;
  temperatureTags: TemperatureTag[];
  pairings: string[];
  options: MenuOptionGroup[];
  sortOrder?: number;
}

export interface PromoBannerConfig {
  enabled: boolean;
  textId: string;
  textEn: string;
  targetCategory?: string | null;
}

export interface OutletInfo {
  brand: string;
  branch: string;
  city: string;
  address: string | null;
  instagram: string | null;
  whatsapp: string | null;
  openHour: number | null;
  closeHour: number | null;
  hoursLabel: string | null;
  isAcceptingOrders: boolean;
  taxRate: number;
  serviceRate: number;
  qrisImage: string | null;
  heroImage: string | null;
  taglineId: string;
  taglineEn: string;
  promo: PromoBannerConfig;
}

export interface MenuCatalogResponse {
  outlet: OutletInfo;
  categories: MenuCategory[];
  categoryMetas: CategoryMeta[];
  items: MenuItem[];
}

export interface SelectedOption {
  group: string;
  choices: MenuChoice[];
}

export interface CartItem {
  cartItemId: string;
  menuItemId: string;
  name: string;
  image?: string | null;
  basePrice: number;
  unitPrice: number;
  quantity: number;
  selectedOptions: SelectedOption[];
  note: string;
}

export type PaymentMethod = 'CASHIER' | 'QRIS';
export type PaymentChannel = 'CASH' | 'QRIS' | 'DEBIT';
export type PaymentStatus = 'UNPAID' | 'PAID';

export type OrderStatus = 'NEW' | 'PREPARING' | 'READY' | 'SERVED' | 'CANCELLED';
export type OrderSource = 'QR_TABLE' | 'POS_WALKIN' | 'POS_TAKEAWAY';

export interface CreateOrderPayload {
  clientOrderId: string;
  tableId: string;
  tableToken: string;
  customerName: string;
  whatsapp?: string;
  orderNote?: string;
  paymentMethod: PaymentMethod;
  items: Array<{
    menuItemId: string;
    quantity: number;
    selectedOptions: SelectedOption[];
    note?: string;
  }>;
}

export interface OrderLineItem {
  id?: string;
  menuItemId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  selectedOptions: SelectedOption[];
  note?: string;
}

export interface OrderRecord {
  id: string;
  orderCode: string;
  orderToken?: string;
  clientOrderId: string;
  source: OrderSource;
  tableId: string | null;
  tableLabel: string;
  customerName: string;
  whatsapp?: string | null;
  orderNote?: string | null;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentChannel?: PaymentChannel | null;
  items: OrderLineItem[];
  subtotal: number;
  serviceFee: number;
  taxAmount: number;
  total: number;
  status: OrderStatus;
  cancelReason?: string | null;
  estimatedMinutes: number;
  createdAt: string;
  updatedAt: string;
}

export type StaffRole = 'BARISTA' | 'CASHIER' | 'OWNER';

export interface StaffUser {
  id: string;
  username: string;
  displayName: string;
  role: StaffRole;
  active: boolean;
  forcePasswordChange: boolean;
  createdAt: string;
}

export interface TableRecord {
  id: string;
  label: string;
  area?: string | null;
  token: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StaffCallRecord {
  id: string;
  tableId: string;
  tableLabel: string;
  status: 'PENDING' | 'ACKED';
  createdAt: string;
  ackedAt?: string | null;
  ackedBy?: string | null;
}

export interface AuditLogRecord {
  id: string;
  userId: string;
  username: string;
  action: string;
  targetType: string;
  targetId: string;
  details?: string | null;
  createdAt: string;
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

export interface SalesReportResponse {
  range: 'today' | 'week' | 'month';
  sinceIso: string;
  summary: {
    orderCount: number;
    paidOrderCount: number;
    cancelledCount: number;
    grossRevenue: number;
    paidRevenue: number;
    averageOrderValue: number;
  };
  paymentBreakdown: {
    CASH: number;
    QRIS: number;
    DEBIT: number;
    UNPAID: number;
  };
  topItems: Array<{
    name: string;
    qty: number;
    revenue: number;
  }>;
  peakHours: Array<{
    hour: number;
    label: string;
    count: number;
  }>;
  orders: OrderRecord[];
}

