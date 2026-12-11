import { useEffect, useState } from 'react';
import { BarChart3, Download, TrendingUp } from 'lucide-react';
import { adminApi, AdminApiError } from '@/src/admin/adminApi';
import { formatRupiah } from '@/src/lib/format';
import type { SalesReportResponse } from '@/src/types/menu';

export function ReportsTab() {
  const [range, setRange] = useState<'today' | 'week' | 'month'>('today');
  const [report, setReport] = useState<SalesReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    adminApi
      .getReports(range)
      .then((res) => {
        if (active) setReport(res);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof AdminApiError ? err.message : 'Gagal memuat laporan.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range]);

  const handleExportCsv = () => {
    if (!report) return;
    const headers = [
      'Kode Pesanan',
      'Waktu (WITA)',
      'Sumber',
      'Meja/Tipe',
      'Pelanggan',
      'Status',
      'Status Bayar',
      'Kanal Bayar',
      'Subtotal',
      'Service',
      'Pajak',
      'Total',
    ];
    const escapeCsv = (val: unknown) => {
      const s = String(val ?? '');
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = report.orders.map((o) => [
      o.orderCode,
      new Date(o.createdAt).toLocaleString('id-ID', { timeZone: 'Asia/Makassar' }),
      o.source,
      o.tableLabel,
      o.customerName,
      o.status,
      o.paymentStatus,
      o.paymentChannel || o.paymentMethod,
      o.subtotal,
      o.serviceFee,
      o.taxAmount,
      o.total,
    ]);
    const csv = [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join(
      '\n'
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `laporan-penjualan-${range}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const maxHourCount = report
    ? Math.max(1, ...report.peakHours.map((h) => h.count))
    : 1;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {[
            { id: 'today' as const, label: 'Hari Ini' },
            { id: 'week' as const, label: '7 Hari' },
            { id: 'month' as const, label: '30 Hari' },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setRange(btn.id)}
              className={`glass-panel min-h-[42px] px-4 rounded-xl text-xs font-semibold border ${
                range === btn.id
                  ? 'bg-[var(--nl-green)] text-[var(--nl-cream)] border-[var(--nl-green)]'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={!report || report.orders.length === 0}
          onClick={handleExportCsv}
          className="min-h-[42px] px-4 rounded-xl bg-[var(--nl-yellow)] text-[var(--nl-green-deep)] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          <Download className="w-4 h-4" />
          Ekspor CSV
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

      {loading || !report ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 rounded-2xl skeleton-shimmer" />
          ))}
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="glass-panel rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4">
              <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                Omzet Pesanan Aktif
              </p>
              <p className="font-poster text-3xl text-[var(--nl-green)] dark:text-[var(--nl-yellow)] tabular-nums mt-1">
                {formatRupiah(report.summary.grossRevenue)}
              </p>
              <p className="text-[11px] text-[var(--text-muted)] mt-1 tabular-nums">
                Lunas: {formatRupiah(report.summary.paidRevenue)}
              </p>
            </div>

            <div className="glass-panel rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4">
              <p className="text-[11px] font-semibold text-[var(--text-muted)]">Jumlah Pesanan</p>
              <p className="font-poster text-3xl text-[var(--text-primary)] tabular-nums mt-1">
                {report.summary.orderCount}
              </p>
              <p className="text-[11px] text-[var(--text-muted)] mt-1 tabular-nums">
                Lunas: {report.summary.paidOrderCount} · Batal: {report.summary.cancelledCount}
              </p>
            </div>

            <div className="glass-panel rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4">
              <p className="text-[11px] font-semibold text-[var(--text-muted)]">Rata-rata Order</p>
              <p className="font-poster text-3xl text-[var(--text-primary)] tabular-nums mt-1">
                {formatRupiah(report.summary.averageOrderValue)}
              </p>
              <p className="text-[11px] text-[var(--text-muted)] mt-1">Per transaksi valid</p>
            </div>

            <div className="glass-panel rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4">
              <p className="text-[11px] font-semibold text-[var(--text-muted)] mb-1.5">
                Rincian Pembayaran
              </p>
              <div className="space-y-1 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span>Tunai</span>
                  <strong>{formatRupiah(report.paymentBreakdown.CASH)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>QRIS</span>
                  <strong>{formatRupiah(report.paymentBreakdown.QRIS)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Debit</span>
                  <strong>{formatRupiah(report.paymentBreakdown.DEBIT)}</strong>
                </div>
                <div className="flex justify-between text-amber-700 dark:text-amber-300">
                  <span>Belum Bayar</span>
                  <strong>{formatRupiah(report.paymentBreakdown.UNPAID)}</strong>
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            {/* Top 10 Menu Items */}
            <div className="glass-panel rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[var(--nl-green)]" />
                <h3 className="font-poster text-xl text-[var(--nl-green)] dark:text-[var(--nl-cream)]">
                  TOP 10 MENU TERLARIS
                </h3>
              </div>
              {report.topItems.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  Belum ada data penjualan pada rentang waktu ini.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border-hairline)] text-xs">
                  {report.topItems.map((it, idx) => (
                    <li key={it.name} className="py-2 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-6 h-6 rounded-lg bg-[var(--bg-surface-muted)] font-bold text-[11px] flex items-center justify-center tabular-nums shrink-0">
                          {idx + 1}
                        </span>
                        <span className="font-semibold truncate">{it.name}</span>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <span className="font-bold text-[var(--nl-green)] dark:text-[var(--nl-yellow)] mr-3">
                          {it.qty} cup/porsi
                        </span>
                        <span className="text-[var(--text-muted)]">{formatRupiah(it.revenue)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Peak Hours */}
            <div className="glass-panel rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[var(--nl-green)]" />
                <h3 className="font-poster text-xl text-[var(--nl-green)] dark:text-[var(--nl-cream)]">
                  JAM RAMAI (WITA)
                </h3>
              </div>
              {report.peakHours.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  Belum ada distribusi jam transaksi pada rentang waktu ini.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {report.peakHours.map((h) => (
                    <div key={h.hour} className="flex items-center gap-3 text-xs tabular-nums">
                      <span className="w-12 font-semibold text-[var(--text-secondary)]">
                        {h.label}
                      </span>
                      <div className="flex-1 h-4 rounded-full bg-[var(--bg-surface-muted)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--nl-green)]"
                          style={{ width: `${Math.max(8, (h.count / maxHourCount) * 100)}%` }}
                        />
                      </div>
                      <span className="w-14 text-right font-bold">{h.count} order</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
