import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'motion/react';
import {
  BellRing,
  Check,
  ChefHat,
  Clock,
  Coffee,
  QrCode,
  RefreshCw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { Language, OrderRecord, OrderStatus, OutletInfo } from '@/src/types/menu';
import { orderService } from '@/src/services/orderService';
import { cn, formatRupiah } from '@/src/lib/format';
import { getCopy } from '@/src/lib/i18n';

interface OrderStatusViewProps {
  orderId: string;
  orderToken: string;
  initialOrder: OrderRecord | null;
  outlet: OutletInfo;
  tableVerified: boolean;
  language: Language;
  onOrderAgain: () => void;
  onCallWaiter: () => Promise<void>;
}

const STEPS: Array<'NEW' | 'PREPARING' | 'READY' | 'SERVED'> = [
  'NEW',
  'PREPARING',
  'READY',
  'SERVED',
];

function getStepIcon(status: OrderStatus) {
  switch (status) {
    case 'NEW':
      return Sparkles;
    case 'PREPARING':
      return ChefHat;
    case 'READY':
      return Coffee;
    case 'SERVED':
      return Check;
    case 'CANCELLED':
      return XCircle;
  }
}

export const OrderStatusView: React.FC<OrderStatusViewProps> = ({
  orderId,
  orderToken,
  initialOrder,
  outlet,
  tableVerified,
  language,
  onOrderAgain,
  onCallWaiter,
}) => {
  const t = getCopy(language);
  const prefersReducedMotion = useReducedMotion();
  const queryClient = useQueryClient();
  const [callingWaiter, setCallingWaiter] = useState(false);

  const { data: order, isLoading, isError, refetch } = useQuery({
    queryKey: ['order-status', orderId, orderToken],
    queryFn: () => orderService.getOrderStatus(orderId, orderToken),
    initialData: initialOrder ?? undefined,
    refetchInterval: (query) => {
      const current = query.state.data;
      if (current?.status === 'SERVED' || current?.status === 'CANCELLED') return false;
      return 6000;
    },
  });

  // Real-time SSE listener for instant status push from barista/cashier
  useEffect(() => {
    if (!orderId || !orderToken) return;
    const es = new EventSource(
      `/api/orders/${encodeURIComponent(orderId)}/stream?token=${encodeURIComponent(orderToken)}`
    );
    es.addEventListener('order:updated', (ev) => {
      try {
        const next = JSON.parse((ev as MessageEvent).data) as OrderRecord;
        queryClient.setQueryData(['order-status', orderId, orderToken], next);
      } catch {
        // ignore parse errors
      }
    });
    return () => es.close();
  }, [orderId, orderToken, queryClient]);

  if (isLoading && !order) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-8 space-y-4">
        <div className="skeleton-shimmer h-36 rounded-3xl" />
        <div className="skeleton-shimmer h-64 rounded-3xl" />
      </div>
    );
  }

  if (isError || !order) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center">
        <p className="text-sm text-[var(--text-secondary)]">
          Status pesanan tidak dapat dimuat saat ini.
        </p>
        <div className="mt-4 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-[var(--border-strong)] px-4 text-xs font-bold"
          >
            <RefreshCw className="h-4 w-4" />
            {t.retryLabel}
          </button>
          <button
            type="button"
            onClick={onOrderAgain}
            className="inline-flex h-11 items-center rounded-xl bg-[#17463D] px-5 text-xs font-bold text-[#FBEBD9] dark:bg-[#FDB913] dark:text-[#10332C]"
          >
            {t.orderAgain}
          </button>
        </div>
      </div>
    );
  }

  const isCancelled = order.status === 'CANCELLED';
  const activeIndex = isCancelled ? -1 : Math.max(0, STEPS.indexOf(order.status as 'NEW'));

  const handleWaiterClick = async () => {
    if (callingWaiter) return;
    setCallingWaiter(true);
    try {
      await onCallWaiter();
    } finally {
      setCallingWaiter(false);
    }
  };

  return (
    <motion.section
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.25 }}
      className="mx-auto max-w-2xl px-4 py-6 pb-20 sm:px-6"
    >
      <div className="glass-panel rounded-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
          <div>
            <p className="text-xs font-semibold text-[var(--text-muted)]">
              {t.orderNumberLabel} · {order.tableLabel}
            </p>
            <h1 className="font-poster mt-0.5 text-3xl tracking-wider text-[var(--text-primary)] tabular-nums">
              {order.orderCode}
            </h1>
            <p className="mt-0.5 text-xs font-semibold text-[var(--text-secondary)]">
              {order.customerName} ·{' '}
              <span
                className={
                  order.paymentStatus === 'PAID'
                    ? 'text-[#17463D] dark:text-[#FDB913]'
                    : 'text-[var(--text-muted)]'
                }
              >
                {order.paymentStatus === 'PAID' ? 'Lunas' : 'Belum Dibayar'}
              </span>
            </p>
          </div>

          {isCancelled ? (
            <div className="rounded-xl bg-[#B5463E]/15 px-3 py-2 text-xs font-bold text-[#B5463E]">
              {t.cancelledTitle}
            </div>
          ) : order.estimatedMinutes > 0 ? (
            <div className="flex items-center gap-1.5 rounded-xl bg-[#FDB913]/25 px-3 py-2 text-xs font-bold text-[#10332C] tabular-nums dark:text-[#FDB913]">
              <Clock className="h-3.5 w-3.5" />
              <span>
                {t.estimatedTime} ~{order.estimatedMinutes} {t.minutes}
              </span>
            </div>
          ) : (
            <div className="rounded-xl bg-[#17463D] px-3 py-2 text-xs font-bold text-[#FBEBD9]">
              {t.statuses.SERVED.title}
            </div>
          )}
        </div>

        {isCancelled ? (
          <div className="mt-5 rounded-2xl border border-[#B5463E]/30 bg-[#B5463E]/10 p-4">
            <div className="flex items-start gap-3">
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#B5463E]" />
              <div>
                <p className="text-sm font-bold text-[#B5463E]">{t.cancelledTitle}</p>
                {order.cancelReason && (
                  <p className="mt-1 text-xs text-[var(--text-primary)]">
                    Alasan: {order.cancelReason}
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {STEPS.map((step, index) => {
              const Icon = getStepIcon(step);
              const isCompleted = index < activeIndex || order.status === 'SERVED';
              const isCurrent = index === activeIndex && order.status !== 'SERVED';
              const stepCopy = t.statuses[step];

              return (
                <div key={step} className="relative flex gap-3.5">
                  {index < STEPS.length - 1 && (
                    <div
                      aria-hidden="true"
                      className={cn(
                        'absolute left-5 top-10 h-[calc(100%-12px)] w-[2px] -translate-x-1/2 transition-colors duration-300',
                        index < activeIndex ? 'bg-[#FDB913]' : 'bg-[var(--border-hairline)]'
                      )}
                    />
                  )}

                  <div
                    className={cn(
                      'relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-all duration-300',
                      isCompleted
                        ? 'border-[#FDB913] bg-[#FDB913] text-[#10332C]'
                        : isCurrent
                        ? 'border-[#17463D] bg-[#17463D] text-[#FBEBD9]'
                        : 'border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-muted)]'
                    )}
                  >
                    <Icon className="h-4 w-4" strokeWidth={2.2} />
                  </div>

                  <div className="pb-2 pt-0.5">
                    <p
                      className={cn(
                        'text-sm font-bold',
                        isCompleted || isCurrent
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)]'
                      )}
                    >
                      {stepCopy.title}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
                      {stepCopy.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Store QRIS image if uploaded by admin and QRIS chosen */}
      {order.paymentMethod === 'QRIS' && order.paymentStatus === 'UNPAID' && !isCancelled && (
        <div className="glass-panel mt-4 rounded-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 text-center shadow-[var(--shadow-card)]">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--bg-surface-muted)] text-[#17463D] dark:text-[#FDB913]">
            <QrCode className="h-5 w-5" />
          </div>
          <h2 className="mt-2 text-base font-bold text-[var(--text-primary)]">{t.qrisTitle}</h2>
          <p className="mt-1 text-lg font-bold tabular-nums text-[var(--text-primary)]">
            {formatRupiah(order.total)}
          </p>

          {outlet.qrisImage ? (
            <>
              <div className="mx-auto mt-3 inline-block overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-white p-2">
                <img
                  src={outlet.qrisImage}
                  alt="QRIS No Limit Coffee"
                  referrerPolicy="no-referrer"
                  className="h-52 w-52 object-contain"
                />
              </div>
              <p className="mx-auto mt-3 max-w-xs text-xs leading-relaxed text-[var(--text-muted)]">
                {t.qrisInstruction}
              </p>
            </>
          ) : (
            <p className="mx-auto mt-2 max-w-xs text-xs leading-relaxed text-[var(--text-muted)]">
              {t.qrisAtCounter}
            </p>
          )}
        </div>
      )}

      {/* Receipt Breakdown */}
      <div className="glass-panel mt-4 rounded-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
        <h2 className="text-base font-bold text-[var(--text-primary)]">{t.cartTitle}</h2>
        <ul className="mt-3 divide-y divide-[var(--border-hairline)] text-xs">
          {order.items.map((item, idx) => (
            <li key={`${item.menuItemId}-${idx}`} className="flex justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="font-bold text-[var(--text-primary)]">
                  {item.quantity}x {item.name}
                </p>
                {item.selectedOptions.length > 0 && (
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    {item.selectedOptions
                      .flatMap((g) => g.choices.map((c) => c.label))
                      .join(' · ')}
                  </p>
                )}
                {item.note && (
                  <p className="mt-0.5 italic text-[11px] text-[var(--text-muted)]">
                    “{item.note}”
                  </p>
                )}
              </div>
              <span className="shrink-0 font-bold tabular-nums text-[var(--text-primary)]">
                {formatRupiah(item.lineTotal)}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-3 space-y-1.5 border-t border-[var(--border-hairline)] pt-3 text-xs">
          <div className="flex justify-between text-[var(--text-secondary)]">
            <span>{t.subtotalLabel}</span>
            <span className="tabular-nums">{formatRupiah(order.subtotal)}</span>
          </div>
          {order.serviceFee > 0 && (
            <div className="flex justify-between text-[var(--text-secondary)]">
              <span>{t.serviceLabel}</span>
              <span className="tabular-nums">{formatRupiah(order.serviceFee)}</span>
            </div>
          )}
          {order.taxAmount > 0 && (
            <div className="flex justify-between text-[var(--text-secondary)]">
              <span>{t.taxLabel}</span>
              <span className="tabular-nums">{formatRupiah(order.taxAmount)}</span>
            </div>
          )}
          <div className="flex justify-between pt-1.5 text-sm font-bold text-[var(--text-primary)]">
            <span>{t.totalLabel}</span>
            <span className="tabular-nums">{formatRupiah(order.total)}</span>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
        {tableVerified && (
          <button
            type="button"
            disabled={callingWaiter}
            onClick={handleWaiterClick}
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-sm font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-60"
          >
            <BellRing className="h-4 w-4 text-[#9A6E04] dark:text-[#FDB913]" />
            <span>{t.callWaiter}</span>
          </button>
        )}
        <button
          type="button"
          onClick={onOrderAgain}
          className="flex h-12 flex-1 items-center justify-center rounded-2xl bg-[#17463D] text-sm font-bold text-[#FBEBD9] shadow-md transition-all hover:bg-[#1F5A4E] active:scale-[0.99] dark:bg-[#FDB913] dark:text-[#10332C]"
        >
          {t.orderAgain}
        </button>
      </div>
    </motion.section>
  );
};
