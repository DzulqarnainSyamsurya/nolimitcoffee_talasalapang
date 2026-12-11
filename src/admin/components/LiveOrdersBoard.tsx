import { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  CreditCard,
  Printer,
  RefreshCw,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react';
import { adminApi, AdminApiError } from '@/src/admin/adminApi';
import { formatRupiah } from '@/src/lib/format';
import type {
  OrderRecord,
  OrderStatus,
  PaymentChannel,
  StaffCallRecord,
  StaffRole,
} from '@/src/types/menu';

interface LiveOrdersBoardProps {
  orders: OrderRecord[];
  staffCalls: StaffCallRecord[];
  role: StaffRole;
  onRefresh: () => void;
  onOrderUpdated: (order: OrderRecord) => void;
  onCallAcked: (call: StaffCallRecord) => void;
}

const STATUS_LABELS: Record<OrderStatus, string> = {
  NEW: 'Baru',
  PREPARING: 'Diproses',
  READY: 'Siap Antar',
  SERVED: 'Selesai',
  CANCELLED: 'Dibatalkan',
};

const SOURCE_LABELS: Record<OrderRecord['source'], string> = {
  QR_TABLE: 'QR Meja',
  POS_WALKIN: 'Walk-in',
  POS_TAKEAWAY: 'Takeaway',
};

function getOrderAgeMinutes(createdAt: string, nowMs: number): number {
  const diff = nowMs - new Date(createdAt).getTime();
  return Math.max(0, Math.floor(diff / 60000));
}

export function LiveOrdersBoard({
  orders,
  staffCalls,
  role,
  onRefresh,
  onOrderUpdated,
  onCallAcked,
}: LiveOrdersBoardProps) {
  const [filterTab, setFilterTab] = useState<'ALL_ACTIVE' | OrderStatus | 'DONE'>('ALL_ACTIVE');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Payment channel modal
  const [payingOrder, setPayingOrder] = useState<OrderRecord | null>(null);
  const [selectedChannel, setSelectedChannel] = useState<PaymentChannel>('CASH');

  // Cancel reason modal
  const [cancellingOrder, setCancellingOrder] = useState<OrderRecord | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Print receipt state
  const [printingOrder, setPrintingOrder] = useState<OrderRecord | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  const canCashierActions = role === 'CASHIER' || role === 'OWNER';

  const counts = useMemo(() => {
    return {
      NEW: orders.filter((o) => o.status === 'NEW').length,
      PREPARING: orders.filter((o) => o.status === 'PREPARING').length,
      READY: orders.filter((o) => o.status === 'READY').length,
      DONE: orders.filter((o) => o.status === 'SERVED' || o.status === 'CANCELLED').length,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    if (filterTab === 'ALL_ACTIVE') {
      return orders.filter((o) => ['NEW', 'PREPARING', 'READY'].includes(o.status));
    }
    if (filterTab === 'DONE') {
      return orders.filter((o) => o.status === 'SERVED' || o.status === 'CANCELLED');
    }
    return orders.filter((o) => o.status === filterTab);
  }, [orders, filterTab]);

  const pendingCalls = useMemo(
    () => staffCalls.filter((c) => c.status === 'PENDING'),
    [staffCalls]
  );

  const handleStatusChange = async (order: OrderRecord, nextStatus: OrderStatus, reason?: string) => {
    setBusyId(order.id);
    setError(null);
    try {
      const res = await adminApi.updateOrderStatus(order.id, nextStatus, reason);
      onOrderUpdated(res.order);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Gagal memperbarui status pesanan.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmPay = async () => {
    if (!payingOrder) return;
    setBusyId(payingOrder.id);
    setError(null);
    try {
      const res = await adminApi.updateOrderPayment(payingOrder.id, 'PAID', selectedChannel);
      onOrderUpdated(res.order);
      setPayingOrder(null);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Gagal mencatat pembayaran.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancellingOrder) return;
    if (cancelReason.trim().length < 3) {
      setError('Alasan pembatalan wajib diisi (minimal 3 karakter).');
      return;
    }
    await handleStatusChange(cancellingOrder, 'CANCELLED', cancelReason.trim());
    setCancellingOrder(null);
    setCancelReason('');
  };

  const handleAckCall = async (callId: string) => {
    try {
      const res = await adminApi.ackStaffCall(callId);
      onCallAcked(res.call);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Gagal menandai panggilan meja.');
    }
  };

  const triggerPrintReceipt = (order: OrderRecord) => {
    setPrintingOrder(order);
    window.setTimeout(() => {
      window.print();
    }, 80);
  };

  return (
    <div className="space-y-5">
      {/* Staff Call Queue */}
      {pendingCalls.length > 0 && (
        <div
          role="region"
          aria-label="Panggilan pelayan aktif"
          className="rounded-2xl border-2 border-[var(--nl-yellow)] bg-[#FFF5D6] dark:bg-[#3A2D0C] p-4 shadow-sm"
        >
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2 text-[#7B5600] dark:text-[var(--nl-yellow)] font-bold text-sm">
              <BellRing className="w-5 h-5 animate-bounce" />
              <span>Panggilan Pelayan ({pendingCalls.length})</span>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {pendingCalls.map((call) => {
              const age = getOrderAgeMinutes(call.createdAt, nowMs);
              return (
                <div
                  key={call.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-white dark:bg-[var(--bg-surface)] px-3.5 py-2.5 border border-[var(--nl-yellow)]/50"
                >
                  <div>
                    <p className="font-bold text-sm text-[var(--text-primary)]">{call.tableLabel}</p>
                    <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                      {age === 0 ? 'Baru saja' : `${age} menit lalu`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAckCall(call.id)}
                    className="min-h-[40px] px-3 rounded-lg bg-[var(--nl-green)] text-[var(--nl-cream)] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[var(--nl-green-deep)]"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Tangani
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'ALL_ACTIVE' as const, label: `Aktif (${counts.NEW + counts.PREPARING + counts.READY})` },
            { id: 'NEW' as const, label: `Baru (${counts.NEW})` },
            { id: 'PREPARING' as const, label: `Diproses (${counts.PREPARING})` },
            { id: 'READY' as const, label: `Siap (${counts.READY})` },
            { id: 'DONE' as const, label: `Selesai / Batal (${counts.DONE})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id)}
              className={`glass-panel min-h-[42px] px-3.5 rounded-xl text-xs font-semibold transition border ${
                filterTab === tab.id
                  ? 'bg-[var(--nl-green)] text-[var(--nl-cream)] border-[var(--nl-green)] shadow-sm'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:border-[var(--nl-green)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onRefresh}
          className="glass-panel min-h-[42px] px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-muted)]"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Muat Ulang
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-medium text-red-700"
        >
          {error}
        </div>
      )}

      {/* Orders Grid */}
      {filteredOrders.length === 0 ? (
        <div className="glass-panel rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-10 text-center shadow-sm">
          <ChefHat className="w-10 h-10 mx-auto text-[var(--text-secondary)] opacity-80 mb-2.5" />
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Belum ada pesanan di kategori ini
          </p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Pesanan baru dari QR meja maupun kasir akan muncul otomatis secara real-time.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredOrders.map((order) => {
            const ageMin = getOrderAgeMinutes(order.createdAt, nowMs);
            const isOverdue =
              ['NEW', 'PREPARING'].includes(order.status) && ageMin >= 10;

            return (
              <article
                key={order.id}
                className={`glass-panel rounded-2xl bg-[var(--bg-surface)] border p-4 shadow-sm flex flex-col justify-between gap-4 ${
                  order.status === 'NEW'
                    ? 'border-[var(--nl-yellow)] ring-1 ring-[var(--nl-yellow)]/50'
                    : 'border-[var(--border-hairline)]'
                }`}
              >
                <div className="space-y-3">
                  {/* Top Row */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-poster text-xl tracking-wide text-[var(--nl-green)] dark:text-[var(--nl-cream)]">
                          {order.orderCode}
                        </span>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]">
                          {SOURCE_LABELS[order.source]}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-[var(--text-primary)] mt-0.5">
                        {order.tableLabel} · {order.customerName}
                      </p>
                      {order.whatsapp && (
                        <p className="text-[11px] text-[var(--text-muted)]">{order.whatsapp}</p>
                      )}
                    </div>

                    <div className="text-right space-y-1">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold tabular-nums ${
                          isOverdue
                            ? 'bg-red-100 text-red-700'
                            : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        {ageMin}m
                      </span>
                      <div>
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            order.status === 'NEW'
                              ? 'bg-[var(--nl-yellow)] text-[var(--nl-green-deep)]'
                              : order.status === 'PREPARING'
                              ? 'bg-blue-100 text-blue-800'
                              : order.status === 'READY'
                              ? 'bg-emerald-100 text-emerald-800'
                              : order.status === 'CANCELLED'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-gray-100 text-gray-700'
                          }`}
                        >
                          {STATUS_LABELS[order.status]}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Items list */}
                  <ul className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] py-1.5">
                    {order.items.map((item, idx) => (
                      <li key={`${item.menuItemId}-${idx}`} className="py-1.5 text-xs">
                        <div className="flex justify-between gap-2">
                          <span className="font-semibold text-[var(--text-primary)]">
                            <span className="tabular-nums font-bold text-[var(--nl-green)] dark:text-[var(--nl-yellow)] mr-1">
                              {item.quantity}x
                            </span>
                            {item.name}
                          </span>
                          <span className="tabular-nums font-medium text-[var(--text-secondary)] shrink-0">
                            {formatRupiah(item.lineTotal)}
                          </span>
                        </div>
                        {item.selectedOptions.length > 0 && (
                          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                            {item.selectedOptions
                              .map((g) => `${g.group}: ${g.choices.map((c) => c.label).join(', ')}`)
                              .join(' · ')}
                          </p>
                        )}
                        {item.note && (
                          <p className="text-[11px] italic text-amber-700 dark:text-amber-300 mt-0.5">
                            Catatan: "{item.note}"
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>

                  {order.orderNote && (
                    <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-2.5 py-1.5 text-[11px] text-amber-900 dark:text-amber-200">
                      Catatan Pesanan: {order.orderNote}
                    </div>
                  )}

                  {order.cancelReason && (
                    <div className="rounded-lg bg-red-50 border border-red-200 px-2.5 py-1.5 text-[11px] text-red-700">
                      Alasan Batal: {order.cancelReason}
                    </div>
                  )}
                </div>

                {/* Footer & Action Buttons */}
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          order.paymentStatus === 'PAID'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {order.paymentStatus === 'PAID'
                          ? `LUNAS · ${order.paymentChannel || order.paymentMethod}`
                          : `BELUM BAYAR (${order.paymentMethod === 'QRIS' ? 'QRIS' : 'KASIR'})`}
                      </span>
                    </div>
                    <span className="text-sm font-bold tabular-nums text-[var(--text-primary)]">
                      {formatRupiah(order.total)}
                    </span>
                  </div>

                  {/* Primary Workflow Action Buttons */}
                  <div className="flex flex-wrap gap-2">
                    {order.status === 'NEW' && (
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() => handleStatusChange(order, 'PREPARING')}
                        className="flex-1 min-h-[42px] px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                      >
                        <ChefHat className="w-4 h-4" />
                        Mulai Buat
                      </button>
                    )}

                    {order.status === 'PREPARING' && (
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() => handleStatusChange(order, 'READY')}
                        className="flex-1 min-h-[42px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Siap Antar
                      </button>
                    )}

                    {order.status === 'READY' && canCashierActions && (
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() => handleStatusChange(order, 'SERVED')}
                        className="flex-1 min-h-[42px] px-3 rounded-xl bg-[var(--nl-green)] hover:bg-[var(--nl-green-deep)] text-[var(--nl-cream)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                      >
                        <UtensilsCrossed className="w-4 h-4" />
                        Selesai Diantar
                      </button>
                    )}

                    {canCashierActions &&
                      order.paymentStatus === 'UNPAID' &&
                      order.status !== 'CANCELLED' && (
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() => {
                            setSelectedChannel(order.paymentMethod === 'QRIS' ? 'QRIS' : 'CASH');
                            setPayingOrder(order);
                          }}
                          className="min-h-[42px] px-3 rounded-xl bg-[var(--nl-yellow)] hover:brightness-95 text-[var(--nl-green-deep)] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                        >
                          <CreditCard className="w-4 h-4" />
                          Tandai Lunas
                        </button>
                      )}

                    <button
                      type="button"
                      onClick={() => triggerPrintReceipt(order)}
                      title="Cetak Struk Thermal"
                      aria-label={`Cetak struk ${order.orderCode}`}
                      className="min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] inline-flex items-center justify-center gap-1"
                    >
                      <Printer className="w-4 h-4" />
                      Struk
                    </button>

                    {canCashierActions &&
                      !['SERVED', 'CANCELLED'].includes(order.status) && (
                        <button
                          type="button"
                          onClick={() => {
                            setCancelReason('');
                            setCancellingOrder(order);
                          }}
                          title="Batalkan Pesanan"
                          aria-label={`Batalkan ${order.orderCode}`}
                          className="min-h-[42px] px-3 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <XCircle className="w-4 h-4" />
                        </button>
                      )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Payment Confirmation Modal */}
      {payingOrder && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="glass-panel w-full max-w-sm rounded-2xl bg-[var(--bg-surface-elevated)] p-5 shadow-xl border border-[var(--border-hairline)] space-y-4">
            <h2 className="font-poster text-xl text-[var(--nl-green)] dark:text-[var(--nl-cream)]">
              KONFIRMASI PEMBAYARAN
            </h2>
            <div className="text-xs space-y-1 text-[var(--text-secondary)]">
              <p>
                Pesanan: <strong>{payingOrder.orderCode}</strong> ({payingOrder.tableLabel})
              </p>
              <p>
                Tagihan:{' '}
                <strong className="text-base tabular-nums text-[var(--text-primary)]">
                  {formatRupiah(payingOrder.total)}
                </strong>
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-[var(--text-secondary)] mb-2">
                Kanal Pembayaran Diterima:
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(['CASH', 'QRIS', 'DEBIT'] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setSelectedChannel(ch)}
                    className={`min-h-[44px] rounded-xl text-xs font-bold border transition ${
                      selectedChannel === ch
                        ? 'bg-[var(--nl-green)] text-[var(--nl-cream)] border-[var(--nl-green)]'
                        : 'bg-white dark:bg-[var(--bg-surface-elevated)] border-[var(--border-strong)] text-[var(--text-primary)]'
                    }`}
                  >
                    {ch === 'CASH' ? 'Tunai' : ch}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPayingOrder(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-[var(--border-strong)] text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busyId === payingOrder.id}
                onClick={handleConfirmPay}
                className="flex-1 min-h-[44px] rounded-xl bg-[var(--nl-green)] text-[var(--nl-cream)] text-xs font-semibold"
              >
                {busyId === payingOrder.id ? 'Menyimpan...' : 'Simpan Lunas'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Order Modal */}
      {cancellingOrder && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="glass-panel w-full max-w-sm rounded-2xl bg-[var(--bg-surface-elevated)] p-5 shadow-xl border border-[var(--border-hairline)] space-y-4">
            <h2 className="font-poster text-xl text-red-700">BATALKAN PESANAN</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Pesanan <strong>{cancellingOrder.orderCode}</strong> ({cancellingOrder.customerName})
              akan dibatalkan dan tercatat di audit log.
            </p>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Alasan Pembatalan (Wajib)
              </label>
              <textarea
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Contoh: Stok susu habis / tamu membatalkan pesanan"
                className="w-full rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] p-3 text-xs"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCancellingOrder(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-[var(--border-strong)] text-xs font-semibold"
              >
                Kembali
              </button>
              <button
                type="button"
                disabled={busyId === cancellingOrder.id}
                onClick={handleConfirmCancel}
                className="flex-1 min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
              >
                Batalkan Pesanan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hidden Thermal 58/80mm Receipt Area for @media print */}
      {printingOrder && (
        <div className="print-receipt hidden print:block">
          <div className="text-center border-b border-dashed border-black pb-2 mb-2">
            <div className="font-bold text-sm">NO LIMIT COFFEE</div>
            <div>Talasalapang, Makassar</div>
          </div>
          <div className="mb-2 space-y-0.5">
            <div>No: {printingOrder.orderCode}</div>
            <div>Meja/Tipe: {printingOrder.tableLabel}</div>
            <div>Pelanggan: {printingOrder.customerName}</div>
            <div>
              Waktu:{' '}
              {new Date(printingOrder.createdAt).toLocaleString('id-ID', {
                timeZone: 'Asia/Makassar',
              })}
            </div>
          </div>
          <div className="border-t border-b border-dashed border-black py-1.5 my-1.5 space-y-1">
            {printingOrder.items.map((it, idx) => (
              <div key={idx}>
                <div className="flex justify-between">
                  <span>
                    {it.quantity}x {it.name}
                  </span>
                  <span>{formatRupiah(it.lineTotal)}</span>
                </div>
                {it.selectedOptions.length > 0 && (
                  <div className="pl-2 text-[10px]">
                    {it.selectedOptions
                      .map((g) => g.choices.map((c) => c.label).join(', '))
                      .join(', ')}
                  </div>
                )}
                {it.note && <div className="pl-2 text-[10px]">* {it.note}</div>}
              </div>
            ))}
          </div>
          {printingOrder.orderNote && (
            <div className="mb-1.5 text-[10px]">Catatan: {printingOrder.orderNote}</div>
          )}
          <div className="space-y-0.5">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{formatRupiah(printingOrder.subtotal)}</span>
            </div>
            {printingOrder.serviceFee > 0 && (
              <div className="flex justify-between">
                <span>Service</span>
                <span>{formatRupiah(printingOrder.serviceFee)}</span>
              </div>
            )}
            {printingOrder.taxAmount > 0 && (
              <div className="flex justify-between">
                <span>Pajak</span>
                <span>{formatRupiah(printingOrder.taxAmount)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-xs pt-1 border-t border-black">
              <span>TOTAL</span>
              <span>{formatRupiah(printingOrder.total)}</span>
            </div>
            <div className="pt-1">
              Status:{' '}
              {printingOrder.paymentStatus === 'PAID'
                ? `LUNAS (${printingOrder.paymentChannel || printingOrder.paymentMethod})`
                : 'BELUM BAYAR'}
            </div>
          </div>
          <div className="text-center border-t border-dashed border-black mt-2 pt-2">
            Terima kasih — Coffee Without Limits
          </div>
        </div>
      )}
    </div>
  );
}
