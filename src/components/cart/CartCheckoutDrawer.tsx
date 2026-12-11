import React, { useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertTriangle,
  Banknote,
  Loader2,
  Minus,
  Plus,
  QrCode,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import type {
  CartItem,
  CreateOrderPayload,
  Language,
  OutletInfo,
  PaymentMethod,
} from '@/src/types/menu';
import { BottomSheet } from '@/src/components/ui/BottomSheet';
import { MenuThumbnail } from '@/src/components/menu/MenuThumbnail';
import { useOnlineStatus } from '@/src/components/ui/OfflineIndicator';
import { cn, formatRupiah, isOutletOpen } from '@/src/lib/format';
import { getCopy } from '@/src/lib/i18n';

interface CartCheckoutDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tableId: string | null;
  tableToken: string | null;
  tableLabel: string | null;
  tableVerified: boolean;
  items: CartItem[];
  outlet: OutletInfo;
  language: Language;
  onUpdateQuantity: (cartItemId: string, delta: number) => void;
  onUpdateNote: (cartItemId: string, note: string) => void;
  onRemoveItem: (cartItemId: string) => void;
  onSubmitOrder: (payload: CreateOrderPayload) => Promise<void>;
}

interface FormValues {
  customerName: string;
  whatsapp?: string;
  orderNote?: string;
  paymentMethod: PaymentMethod;
}

export const CartCheckoutDrawer: React.FC<CartCheckoutDrawerProps> = ({
  open,
  onOpenChange,
  tableId,
  tableToken,
  tableLabel,
  tableVerified,
  items,
  outlet,
  language,
  onUpdateQuantity,
  onUpdateNote,
  onRemoveItem,
  onSubmitOrder,
}) => {
  const t = getCopy(language);
  const isOnline = useOnlineStatus();
  const outletOpen = isOutletOpen(outlet);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const clientOrderIdRef = useRef<string>(
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `cli_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );

  const schema = useMemo(
    () =>
      z.object({
        customerName: z.string().trim().min(2, t.nameRequired),
        whatsapp: z
          .string()
          .trim()
          .refine(
            (val) => val === '' || /^[0-9+\s-]{9,15}$/.test(val),
            t.whatsappInvalid
          )
          .optional(),
        orderNote: z.string().trim().max(300).optional(),
        paymentMethod: z.enum(['CASHIER', 'QRIS']),
      }),
    [t.nameRequired, t.whatsappInvalid]
  );

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      customerName: '',
      whatsapp: '',
      orderNote: '',
      paymentMethod: 'CASHIER',
    },
  });

  const paymentMethod = watch('paymentMethod');

  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const serviceFee = Math.round(subtotal * (outlet.serviceRate || 0));
  const taxAmount = Math.round((subtotal + serviceFee) * (outlet.taxRate || 0));
  const total = subtotal + serviceFee + taxAmount;

  const canCheckout = tableVerified && Boolean(tableId) && Boolean(tableToken) && isOnline && outletOpen;

  const handleFormSubmit = async (data: FormValues) => {
    if (!canCheckout || !tableId || !tableToken) return;
    setSubmitError(null);
    try {
      await onSubmitOrder({
        clientOrderId: clientOrderIdRef.current,
        tableId,
        tableToken,
        customerName: data.customerName,
        whatsapp: data.whatsapp?.trim() || undefined,
        orderNote: data.orderNote?.trim() || undefined,
        paymentMethod: data.paymentMethod,
        items: items.map((item) => ({
          menuItemId: item.menuItemId,
          quantity: item.quantity,
          selectedOptions: item.selectedOptions,
          note: item.note || undefined,
        })),
      });
      // Reset idempotency key only after order succeeds
      clientOrderIdRef.current =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `cli_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Terjadi kesalahan saat mengirim pesanan.'
      );
    }
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t.cartTitle}
      description={`${tableLabel || t.browseModeLabel} · ${outlet.brand} ${outlet.branch}`}
      maxWidthClass="md:max-w-2xl"
    >
      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--bg-surface-muted)] text-[var(--text-muted)]">
            <ShoppingBag className="h-6 w-6" strokeWidth={1.75} />
          </div>
          <h3 className="mt-4 text-lg font-bold text-[var(--text-primary)]">
            {t.emptyCartTitle}
          </h3>
          <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[var(--text-muted)]">
            {t.emptyCartDesc}
          </p>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="mt-5 h-11 rounded-xl bg-[#17463D] px-5 text-xs font-bold text-[#FBEBD9] dark:bg-[#FDB913] dark:text-[#10332C]"
          >
            {t.browseMenu}
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit(handleFormSubmit)}
          className="flex flex-1 flex-col overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
            {/* Blockers */}
            {!tableVerified && (
              <div className="flex items-start gap-2.5 rounded-xl border border-[#B5463E]/35 bg-[#B5463E]/10 px-3.5 py-2.5 text-xs font-semibold text-[#8E2F29] dark:text-[#F6ACA7]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{t.scanQrTitle} — {t.scanQrDesc}</span>
              </div>
            )}

            {!isOnline && (
              <div className="flex items-start gap-2.5 rounded-xl border border-[#B5463E]/35 bg-[#B5463E]/10 px-3.5 py-2.5 text-xs font-semibold text-[#8E2F29] dark:text-[#F6ACA7]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{t.offlineCheckoutBlocked}</span>
              </div>
            )}

            {!outletOpen && (
              <div className="flex items-start gap-2.5 rounded-xl border border-[#B5463E]/35 bg-[#B5463E]/10 px-3.5 py-2.5 text-xs font-semibold text-[#8E2F29] dark:text-[#F6ACA7]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{t.closedNotice}</span>
              </div>
            )}

            {/* Cart items list */}
            <div className="space-y-3">
              {items.map((item) => {
                const optionsText = item.selectedOptions
                  .flatMap((g) => g.choices.map((c) => c.label))
                  .join(' · ');

                return (
                  <div
                    key={item.cartItemId}
                    className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5"
                  >
                    <div className="flex gap-3">
                      <MenuThumbnail
                        name={item.name}
                        image={item.image}
                        isAvailable
                        className="h-16 w-16 shrink-0 rounded-xl"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-sm font-bold leading-snug text-[var(--text-primary)]">
                            {item.name}
                          </h4>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.cartItemId)}
                            aria-label={`Hapus ${item.name}`}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[#B5463E]"
                          >
                            <Trash2 className="h-4 w-4" strokeWidth={1.8} />
                          </button>
                        </div>

                        {optionsText && (
                          <p className="mt-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                            {optionsText}
                          </p>
                        )}

                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[var(--text-primary)] tabular-nums">
                            {formatRupiah(item.unitPrice * item.quantity)}
                          </span>

                          <div className="inline-flex items-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5">
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(item.cartItemId, -1)}
                              aria-label="Kurangi jumlah"
                              className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                            >
                              <Minus className="h-3.5 w-3.5" strokeWidth={2.2} />
                            </button>
                            <span className="min-w-[22px] text-center text-xs font-bold tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(item.cartItemId, 1)}
                              aria-label="Tambah jumlah"
                              className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                            >
                              <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={item.note}
                      onChange={(e) => onUpdateNote(item.cartItemId, e.target.value)}
                      placeholder={t.specialNotePlaceholder}
                      aria-label={`Catatan untuk ${item.name}`}
                      className="mt-2.5 h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#17463D] focus:outline-none"
                    />
                  </div>
                );
              })}
            </div>

            {/* Guest details */}
            <div className="space-y-3 border-t border-[var(--border-hairline)] pt-4">
              <div>
                <label
                  htmlFor="checkout-customer-name"
                  className="mb-1 block text-xs font-bold text-[var(--text-primary)]"
                >
                  {t.customerNameLabel} <span className="text-[#B5463E]">*</span>
                </label>
                <input
                  id="checkout-customer-name"
                  type="text"
                  {...register('customerName')}
                  placeholder={t.customerNamePlaceholder}
                  className="h-11 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#17463D] focus:outline-none focus:ring-2 focus:ring-[#FDB913]/40"
                />
                {errors.customerName && (
                  <p className="mt-1 text-xs font-semibold text-[#B5463E]">
                    {errors.customerName.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="checkout-whatsapp"
                  className="mb-1 block text-xs font-bold text-[var(--text-primary)]"
                >
                  {t.whatsappLabel}
                </label>
                <input
                  id="checkout-whatsapp"
                  type="tel"
                  inputMode="tel"
                  {...register('whatsapp')}
                  placeholder={t.whatsappPlaceholder}
                  className="h-11 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#17463D] focus:outline-none focus:ring-2 focus:ring-[#FDB913]/40"
                />
                {errors.whatsapp && (
                  <p className="mt-1 text-xs font-semibold text-[#B5463E]">
                    {errors.whatsapp.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="checkout-order-note"
                  className="mb-1 block text-xs font-bold text-[var(--text-primary)]"
                >
                  {t.orderNoteLabel}
                </label>
                <textarea
                  id="checkout-order-note"
                  rows={2}
                  {...register('orderNote')}
                  placeholder={t.orderNotePlaceholder}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#17463D] focus:outline-none focus:ring-2 focus:ring-[#FDB913]/40"
                />
              </div>
            </div>

            {/* Payment method: Bayar di Kasir default, QRIS toko opsional */}
            <div className="border-t border-[var(--border-hairline)] pt-4">
              <p className="mb-2.5 text-xs font-bold text-[var(--text-primary)]">
                {t.paymentMethodLabel}
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setValue('paymentMethod', 'CASHIER')}
                  className={cn(
                    'flex min-h-[60px] items-start gap-3 rounded-2xl border p-3.5 text-left transition-all',
                    paymentMethod === 'CASHIER'
                      ? 'border-[#17463D] bg-[#17463D]/10 dark:border-[#FDB913] dark:bg-[#FDB913]/15'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                  )}
                >
                  <Banknote className="mt-0.5 h-5 w-5 shrink-0 text-[#17463D] dark:text-[#FDB913]" />
                  <div>
                    <p className="text-xs font-bold text-[var(--text-primary)]">{t.payCashier}</p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-muted)]">
                      {t.payCashierDesc}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setValue('paymentMethod', 'QRIS')}
                  className={cn(
                    'flex min-h-[60px] items-start gap-3 rounded-2xl border p-3.5 text-left transition-all',
                    paymentMethod === 'QRIS'
                      ? 'border-[#17463D] bg-[#17463D]/10 dark:border-[#FDB913] dark:bg-[#FDB913]/15'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                  )}
                >
                  <QrCode className="mt-0.5 h-5 w-5 shrink-0 text-[#17463D] dark:text-[#FDB913]" />
                  <div>
                    <p className="text-xs font-bold text-[var(--text-primary)]">{t.payQris}</p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-muted)]">
                      {t.payQrisDesc}
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Billing summary: hide 0-fee lines */}
            <div className="space-y-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 text-xs">
              <div className="flex justify-between text-[var(--text-secondary)]">
                <span>{t.subtotalLabel}</span>
                <span className="font-semibold tabular-nums">{formatRupiah(subtotal)}</span>
              </div>
              {outlet.serviceRate > 0 && (
                <div className="flex justify-between text-[var(--text-secondary)]">
                  <span>
                    {t.serviceLabel} ({Math.round(outlet.serviceRate * 100)}%)
                  </span>
                  <span className="font-semibold tabular-nums">{formatRupiah(serviceFee)}</span>
                </div>
              )}
              {outlet.taxRate > 0 && (
                <div className="flex justify-between text-[var(--text-secondary)]">
                  <span>
                    {t.taxLabel} ({Math.round(outlet.taxRate * 100)}%)
                  </span>
                  <span className="font-semibold tabular-nums">{formatRupiah(taxAmount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-[var(--border-hairline)] pt-2.5 text-sm font-bold text-[var(--text-primary)]">
                <span>{t.totalLabel}</span>
                <span className="tabular-nums">{formatRupiah(total)}</span>
              </div>
            </div>

            {submitError && (
              <div className="rounded-xl border border-[#B5463E]/35 bg-[#B5463E]/10 px-3.5 py-2.5 text-xs font-semibold text-[#B5463E]">
                {submitError}
              </div>
            )}
          </div>

          {/* Sticky checkout action */}
          <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-3.5 pb-safe">
            <button
              type="submit"
              disabled={!canCheckout || isSubmitting}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#17463D] px-5 text-sm font-bold text-[#FBEBD9] shadow-md transition-all hover:bg-[#1F5A4E] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#FDB913] dark:text-[#10332C]"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{t.submittingOrder}</span>
                </>
              ) : (
                <span>
                  {t.submitOrder} · {formatRupiah(total)}
                </span>
              )}
            </button>
          </div>
        </form>
      )}
    </BottomSheet>
  );
};
