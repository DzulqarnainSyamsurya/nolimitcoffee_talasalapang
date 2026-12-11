import { useMemo, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { adminApi, AdminApiError } from '@/src/admin/adminApi';
import { formatRupiah } from '@/src/lib/format';
import type {
  MenuCatalogResponse,
  MenuItem,
  OrderRecord,
  PaymentChannel,
  RegisterCloseRecord,
  SelectedOption,
  TableRecord,
} from '@/src/types/menu';

interface CashierPosTabProps {
  catalog: MenuCatalogResponse;
  tables: TableRecord[];
  closes: RegisterCloseRecord[];
  onOrderCreated: (order: OrderRecord) => void;
  onRegisterClosed: (close: RegisterCloseRecord) => void;
}

interface PosDraftItem {
  draftId: string;
  menuItem: MenuItem;
  quantity: number;
  selectedOptions: SelectedOption[];
  unitPrice: number;
  note: string;
}

export function CashierPosTab({
  catalog,
  tables,
  closes,
  onOrderCreated,
  onRegisterClosed,
}: CashierPosTabProps) {
  const [subView, setSubView] = useState<'POS' | 'REGISTER'>('POS');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  // Draft Order State
  const [source, setSource] = useState<'POS_WALKIN' | 'POS_TAKEAWAY'>('POS_WALKIN');
  const [tableId, setTableId] = useState<string>('');
  const [customerName, setCustomerName] = useState('Tamu Kasir');
  const [orderNote, setOrderNote] = useState('');
  const [markPaid, setMarkPaid] = useState(true);
  const [paymentChannel, setPaymentChannel] = useState<PaymentChannel>('CASH');
  const [cart, setCart] = useState<PosDraftItem[]>([]);
  const [optionTarget, setOptionTarget] = useState<MenuItem | null>(null);
  const [pendingOptions, setPendingOptions] = useState<Record<string, string[]>>({});
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Register close state
  const [cashCounted, setCashCounted] = useState('');
  const [closeNote, setCloseNote] = useState('');
  const [closingBusy, setClosingBusy] = useState(false);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.items.filter((it) => {
      if (selectedCategory !== 'ALL' && it.category !== selectedCategory) return false;
      if (q && !it.name.toLowerCase().includes(q) && !it.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [catalog.items, search, selectedCategory]);

  const subtotal = useMemo(
    () => cart.reduce((s, it) => s + it.unitPrice * it.quantity, 0),
    [cart]
  );
  const serviceFee = Math.round(subtotal * (catalog.outlet.serviceRate || 0));
  const taxAmount = Math.round((subtotal + serviceFee) * (catalog.outlet.taxRate || 0));
  const total = subtotal + serviceFee + taxAmount;

  const addItemToCart = (item: MenuItem, chosen: SelectedOption[]) => {
    const delta = chosen.reduce(
      (s, g) => s + g.choices.reduce((cs, c) => cs + c.priceDelta, 0),
      0
    );
    const unitPrice = item.price + delta;
    const key = `${item.id}:${JSON.stringify(chosen)}`;

    setCart((prev) => {
      const idx = prev.findIndex((p) => `${p.menuItem.id}:${JSON.stringify(p.selectedOptions)}` === key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: Math.min(20, next[idx].quantity + 1) };
        return next;
      }
      return [
        ...prev,
        {
          draftId: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          menuItem: item,
          quantity: 1,
          selectedOptions: chosen,
          unitPrice,
          note: '',
        },
      ];
    });
  };

  const handleQuickTapItem = (item: MenuItem) => {
    if (!item.isAvailable) return;
    if (item.options.length === 0) {
      addItemToCart(item, []);
      return;
    }
    const defaults: Record<string, string[]> = {};
    for (const g of item.options) {
      if (g.required && g.choices[0]) {
        defaults[g.group] = [g.choices[0].label];
      } else {
        defaults[g.group] = [];
      }
    }
    setPendingOptions(defaults);
    setOptionTarget(item);
  };

  const confirmOptionItem = () => {
    if (!optionTarget) return;
    const chosen: SelectedOption[] = [];
    for (const g of optionTarget.options) {
      const labels = pendingOptions[g.group] || [];
      if (g.required && labels.length === 0) {
        setFeedback({ type: 'err', text: `Pilih opsi wajib "${g.group}" terlebih dahulu.` });
        return;
      }
      if (labels.length > 0) {
        chosen.push({
          group: g.group,
          choices: g.choices.filter((c) => labels.includes(c.label)),
        });
      }
    }
    addItemToCart(optionTarget, chosen);
    setOptionTarget(null);
  };

  const handleCreateOrder = async () => {
    if (cart.length === 0) {
      setFeedback({ type: 'err', text: 'Keranjang kasir masih kosong.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const clientOrderId = `pos-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const created = await adminApi.createManualOrder({
        clientOrderId,
        source,
        tableId: source === 'POS_WALKIN' && tableId ? tableId : null,
        customerName: customerName.trim() || 'Tamu Kasir',
        orderNote: orderNote.trim() || undefined,
        paymentMethod: paymentChannel === 'QRIS' ? 'QRIS' : 'CASHIER',
        markPaid,
        paymentChannel: markPaid ? paymentChannel : undefined,
        items: cart.map((c) => ({
          menuItemId: c.menuItem.id,
          quantity: c.quantity,
          selectedOptions: c.selectedOptions,
          note: c.note.trim() || undefined,
        })),
      });
      onOrderCreated(created);
      setCart([]);
      setOrderNote('');
      setFeedback({
        type: 'ok',
        text: `Pesanan ${created.orderCode} berhasil dibuat (${formatRupiah(created.total)}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof AdminApiError ? err.message : 'Gagal membuat pesanan manual.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(cashCounted.replace(/[^\d]/g, ''));
    if (Number.isNaN(numeric) || numeric < 0) {
      setFeedback({ type: 'err', text: 'Masukkan nominal kas fisik yang valid.' });
      return;
    }
    setClosingBusy(true);
    setFeedback(null);
    try {
      const res = await adminApi.createRegisterClose({
        cashCounted: numeric,
        note: closeNote.trim() || undefined,
      });
      onRegisterClosed(res.close);
      setCashCounted('');
      setCloseNote('');
      setFeedback({
        type: 'ok',
        text: `Tutup kasir tercatat. Selisih kas: ${formatRupiah(res.close.variance)}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof AdminApiError ? err.message : 'Gagal mencatat tutup kasir.',
      });
    } finally {
      setClosingBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSubView('POS')}
          className={`glass-panel min-h-[42px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border ${
            subView === 'POS'
              ? 'bg-[var(--nl-green)] text-[var(--nl-cream)] border-[var(--nl-green)]'
              : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
          }`}
        >
          <ShoppingBag className="w-4 h-4" />
          Input Pesanan Walk-in / Takeaway
        </button>
        <button
          type="button"
          onClick={() => setSubView('REGISTER')}
          className={`glass-panel min-h-[42px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border ${
            subView === 'REGISTER'
              ? 'bg-[var(--nl-green)] text-[var(--nl-cream)] border-[var(--nl-green)]'
              : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
          }`}
        >
          <Calculator className="w-4 h-4" />
          Tutup Kasir Harian ({closes.length})
        </button>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`rounded-xl px-4 py-3 text-xs font-semibold border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {subView === 'POS' ? (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: Catalog Picker */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari menu untuk pesanan kasir..."
                  className="glass-panel w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs"
                />
              </div>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                aria-label="Filter kategori POS"
                className="glass-panel min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-semibold"
              >
                <option value="ALL">Semua Kategori ({catalog.items.length})</option>
                {catalog.categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 max-h-[60vh] overflow-y-auto pr-1">
              {filteredItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={!item.isAvailable}
                  onClick={() => handleQuickTapItem(item)}
                  className={`glass-panel text-left rounded-xl p-3 border transition flex items-center justify-between gap-3 ${
                    item.isAvailable
                      ? 'bg-[var(--bg-surface)] border-[var(--border-hairline)] hover:border-[var(--nl-green)] active:scale-[0.99]'
                      : 'bg-[var(--bg-surface-muted)] border-dashed border-[var(--border-hairline)] opacity-55 cursor-not-allowed'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                      {item.name}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">{item.category}</p>
                    <p className="text-xs font-bold tabular-nums text-[var(--nl-green)] dark:text-[var(--nl-yellow)] mt-1">
                      {formatRupiah(item.price)}
                    </p>
                  </div>
                  <span className="w-9 h-9 rounded-lg bg-[var(--nl-green)] text-[var(--nl-cream)] flex items-center justify-center shrink-0">
                    {item.isAvailable ? <Plus className="w-4 h-4" /> : <span className="text-[9px] font-bold">HABIS</span>}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Right: POS Cart & Checkout */}
          <div className="glass-panel lg:col-span-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4 space-y-4 h-fit shadow-sm">
            <h2 className="font-poster text-xl text-[var(--nl-green)] dark:text-[var(--nl-cream)]">
              KERANJANG KASIR
            </h2>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSource('POS_WALKIN')}
                className={`min-h-[40px] rounded-xl text-xs font-semibold border ${
                  source === 'POS_WALKIN'
                    ? 'bg-[var(--nl-green)] text-[var(--nl-cream)] border-[var(--nl-green)]'
                    : 'border-[var(--border-strong)] text-[var(--text-secondary)]'
                }`}
              >
                Dine-in / Walk-in
              </button>
              <button
                type="button"
                onClick={() => setSource('POS_TAKEAWAY')}
                className={`min-h-[40px] rounded-xl text-xs font-semibold border ${
                  source === 'POS_TAKEAWAY'
                    ? 'bg-[var(--nl-green)] text-[var(--nl-cream)] border-[var(--nl-green)]'
                    : 'border-[var(--border-strong)] text-[var(--text-secondary)]'
                }`}
              >
                Takeaway / Bungkus
              </button>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                  Nama Tamu
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs"
                />
              </div>
              {source === 'POS_WALKIN' && (
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                    Meja (Opsional)
                  </label>
                  <select
                    value={tableId}
                    onChange={(e) => setTableId(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs"
                  >
                    <option value="">Walk-in (Tanpa Meja)</option>
                    {tables
                      .filter((t) => t.active)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                  </select>
                </div>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-strong)] p-5 text-center text-xs text-[var(--text-muted)]">
                Pilih item menu di sebelah kiri untuk ditambahkan.
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)] max-h-64 overflow-y-auto">
                {cart.map((it) => (
                  <li key={it.draftId} className="py-2.5 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-[var(--text-primary)]">
                          {it.menuItem.name}
                        </p>
                        {it.selectedOptions.length > 0 && (
                          <p className="text-[11px] text-[var(--text-muted)]">
                            {it.selectedOptions
                              .map((g) => g.choices.map((c) => c.label).join(', '))
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setCart((prev) => prev.filter((p) => p.draftId !== it.draftId))
                        }
                        aria-label={`Hapus ${it.menuItem.name}`}
                        className="text-red-500 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) =>
                              prev
                                .map((p) =>
                                  p.draftId === it.draftId
                                    ? { ...p, quantity: p.quantity - 1 }
                                    : p
                                )
                                .filter((p) => p.quantity > 0)
                            )
                          }
                          className="w-8 h-8 rounded-lg border border-[var(--border-strong)] flex items-center justify-center"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-6 text-center text-xs font-bold tabular-nums">
                          {it.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) =>
                              prev.map((p) =>
                                p.draftId === it.draftId
                                  ? { ...p, quantity: Math.min(20, p.quantity + 1) }
                                  : p
                              )
                            )
                          }
                          className="w-8 h-8 rounded-lg border border-[var(--border-strong)] flex items-center justify-center"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <span className="text-xs font-bold tabular-nums">
                        {formatRupiah(it.unitPrice * it.quantity)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div>
              <input
                type="text"
                value={orderNote}
                onChange={(e) => setOrderNote(e.target.value)}
                placeholder="Catatan pesanan (opsional)..."
                className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs"
              />
            </div>

            <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={markPaid}
                  onChange={(e) => setMarkPaid(e.target.checked)}
                  className="w-4 h-4 accent-[var(--nl-green)]"
                />
                Langsung tandai LUNAS saat dibuat
              </label>

              {markPaid && (
                <div className="grid grid-cols-3 gap-1.5">
                  {(['CASH', 'QRIS', 'DEBIT'] as const).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => setPaymentChannel(ch)}
                      className={`min-h-[38px] rounded-lg text-xs font-bold border ${
                        paymentChannel === ch
                          ? 'bg-[var(--nl-yellow)] text-[var(--nl-green-deep)] border-[var(--nl-yellow)]'
                          : 'border-[var(--border-strong)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {ch === 'CASH' ? 'Tunai' : ch}
                    </button>
                  ))}
                </div>
              )}

              <div className="space-y-1 text-xs pt-1">
                <div className="flex justify-between text-[var(--text-muted)]">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatRupiah(subtotal)}</span>
                </div>
                {serviceFee > 0 && (
                  <div className="flex justify-between text-[var(--text-muted)]">
                    <span>Service</span>
                    <span className="tabular-nums">{formatRupiah(serviceFee)}</span>
                  </div>
                )}
                {taxAmount > 0 && (
                  <div className="flex justify-between text-[var(--text-muted)]">
                    <span>Pajak</span>
                    <span className="tabular-nums">{formatRupiah(taxAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold pt-1">
                  <span>Total</span>
                  <span className="tabular-nums">{formatRupiah(total)}</span>
                </div>
              </div>

              <button
                type="button"
                disabled={submitting || cart.length === 0}
                onClick={handleCreateOrder}
                className="w-full min-h-[46px] rounded-xl bg-[var(--nl-green)] hover:bg-[var(--nl-green-deep)] text-[var(--nl-cream)] font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                {submitting ? 'Memproses...' : 'Kirim ke Antrean Barista'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          <form
            onSubmit={handleCloseRegister}
            className="glass-panel lg:col-span-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 space-y-4 h-fit"
          >
            <div>
              <h2 className="font-poster text-xl text-[var(--nl-green)] dark:text-[var(--nl-cream)]">
                TUTUP KASIR HARIAN
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Server otomatis menghitung total transaksi tunai, QRIS, dan Debit hari ini (WITA)
                lalu membandingkan dengan uang fisik di laci.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Jumlah Uang Tunai Fisik di Laci (Rp)
              </label>
              <input
                type="number"
                min={0}
                required
                value={cashCounted}
                onChange={(e) => setCashCounted(e.target.value)}
                placeholder="Contoh: 450000"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Catatan Shift / Selisih (Opsional)
              </label>
              <textarea
                rows={3}
                value={closeNote}
                onChange={(e) => setCloseNote(e.target.value)}
                placeholder="Contoh: Shift malam, uang kembalian Rp 100.000 disisakan"
                className="w-full p-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={closingBusy}
              className="w-full min-h-[46px] rounded-xl bg-[var(--nl-green)] hover:bg-[var(--nl-green-deep)] text-[var(--nl-cream)] text-sm font-semibold"
            >
              {closingBusy ? 'Menyimpan...' : 'Simpan Laporan Tutup Kasir'}
            </button>
          </form>

          <div className="glass-panel lg:col-span-7 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 space-y-3">
            <h3 className="font-poster text-xl text-[var(--nl-green)] dark:text-[var(--nl-cream)]">
              RIWAYAT TUTUP KASIR
            </h3>
            {closes.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">Belum ada riwayat tutup kasir.</p>
            ) : (
              <div className="space-y-2.5 max-h-[60vh] overflow-y-auto">
                {closes.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-[var(--border-hairline)] p-3.5 text-xs space-y-1.5"
                  >
                    <div className="flex justify-between font-bold">
                      <span>Oleh: {c.closedBy}</span>
                      <span className="text-[var(--text-muted)] font-normal">
                        {new Date(c.createdAt).toLocaleString('id-ID', {
                          timeZone: 'Asia/Makassar',
                        })}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 tabular-nums">
                      <div>
                        <span className="text-[10px] text-[var(--text-muted)] block">
                          Kas Sistem
                        </span>
                        <strong>{formatRupiah(c.cashExpected)}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-[var(--text-muted)] block">
                          Kas Fisik
                        </span>
                        <strong>{formatRupiah(c.cashCounted)}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-[var(--text-muted)] block">Selisih</span>
                        <strong
                          className={
                            c.variance === 0
                              ? 'text-emerald-700'
                              : c.variance > 0
                              ? 'text-blue-700'
                              : 'text-red-600'
                          }
                        >
                          {c.variance > 0 ? `+${formatRupiah(c.variance)}` : formatRupiah(c.variance)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-[var(--text-muted)] block">
                          QRIS / Debit
                        </span>
                        <strong>{formatRupiah(c.qrisTotal + c.debitTotal)}</strong>
                      </div>
                    </div>
                    {c.note && <p className="text-[11px] text-[var(--text-muted)]">Catatan: {c.note}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Option Picker Modal for POS Item */}
      {optionTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="glass-panel w-full max-w-md rounded-2xl bg-[var(--bg-surface-elevated)] p-5 shadow-xl border border-[var(--border-hairline)] space-y-4">
            <h3 className="font-poster text-xl text-[var(--nl-green)] dark:text-[var(--nl-cream)]">
              PILIH OPSI: {optionTarget.name}
            </h3>
            <div className="space-y-3 max-h-72 overflow-y-auto">
              {optionTarget.options.map((grp) => (
                <div key={grp.group} className="space-y-1.5">
                  <p className="text-xs font-bold">
                    {grp.group}{' '}
                    {grp.required && <span className="text-red-600 text-[10px]">(Wajib)</span>}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {grp.choices.map((c) => {
                      const active = (pendingOptions[grp.group] || []).includes(c.label);
                      return (
                        <button
                          key={c.label}
                          type="button"
                          onClick={() => {
                            setPendingOptions((prev) => {
                              const current = prev[grp.group] || [];
                              if (grp.type === 'single') {
                                return { ...prev, [grp.group]: [c.label] };
                              }
                              const exists = current.includes(c.label);
                              return {
                                ...prev,
                                [grp.group]: exists
                                  ? current.filter((x) => x !== c.label)
                                  : [...current, c.label],
                              };
                            });
                          }}
                          className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border ${
                            active
                              ? 'bg-[var(--nl-green)] text-[var(--nl-cream)] border-[var(--nl-green)]'
                              : 'border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)]'
                          }`}
                        >
                          {c.label}
                          {c.priceDelta > 0 ? ` (+${formatRupiah(c.priceDelta)})` : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setOptionTarget(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-[var(--border-strong)] text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmOptionItem}
                className="flex-1 min-h-[44px] rounded-xl bg-[var(--nl-green)] text-[var(--nl-cream)] text-xs font-semibold"
              >
                Tambahkan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
