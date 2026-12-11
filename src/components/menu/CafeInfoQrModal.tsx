import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  CheckCircle2,
  Clock,
  Instagram,
  MapPin,
  Phone,
  QrCode,
  Sparkles,
  X,
} from 'lucide-react';
import type { Language, OutletInfo } from '@/src/types/menu';
import { CAFE_PHOTOS } from '@/src/components/ui/CafeBackdrop';
import { isOutletOpen } from '@/src/lib/format';
import { getCopy } from '@/src/lib/i18n';

interface CafeInfoQrModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  outlet: OutletInfo;
  language: Language;
  tableVerified: boolean;
  tableLabel: string | null;
  tableError?: string | null;
}

export const CafeInfoQrModal: React.FC<CafeInfoQrModalProps> = ({
  open,
  onOpenChange,
  outlet,
  language,
  tableVerified,
  tableLabel,
  tableError,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const t = getCopy(language);
  const openNow = isOutletOpen(outlet);
  const isEn = language === 'en';

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
                className="fixed inset-0 z-50 bg-[#0A1711]/70 backdrop-blur-[4px]"
              />
            </Dialog.Overlay>

            <Dialog.Content asChild>
              <motion.div
                initial={
                  prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.98 }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={
                  prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }
                }
                transition={{
                  duration: prefersReducedMotion ? 0 : 0.22,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="fixed inset-x-3 top-1/2 z-50 mx-auto max-h-[88dvh] max-w-lg -translate-y-1/2 overflow-hidden rounded-[24px] border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] text-[var(--text-primary)] shadow-2xl outline-none sm:inset-x-auto sm:left-1/2 sm:w-full sm:-translate-x-1/2"
              >
                {/* Foto 03 Interior Showcase Header */}
                <div className="relative h-44 w-full overflow-hidden bg-[#10332C]">
                  <img
                    src={CAFE_PHOTOS.interiorSofas}
                    alt={`${outlet.brand} ${outlet.branch} Interior`}
                    className="h-full w-full object-cover object-center"
                  />
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-[#0F241D]/92 via-[#0F241D]/45 to-[#0F241D]/20"
                    aria-hidden="true"
                  />

                  <Dialog.Close asChild>
                    <button
                      type="button"
                      aria-label="Tutup info kafe"
                      className="glass-panel absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-[#0F241D]/70 text-[#FBEBD9] transition-colors hover:bg-[#0F241D]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB913]"
                    >
                      <X className="h-5 w-5" strokeWidth={2} />
                    </button>
                  </Dialog.Close>

                  <div className="absolute inset-x-4 bottom-3.5 text-[#FBEBD9]">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#FDB913]">
                      {isEn ? 'Dine-In QR & Cafe Info' : 'Info Kafe & Scan QR Meja'}
                    </p>
                    <Dialog.Title className="font-poster text-2xl leading-tight tracking-wider">
                      {outlet.brand} COFFEE · {outlet.branch.toUpperCase()}
                    </Dialog.Title>
                    <Dialog.Description className="text-xs text-[#FBEBD9]/85">
                      {isEn ? outlet.taglineEn : outlet.taglineId}
                    </Dialog.Description>
                  </div>
                </div>

                {/* Glassmorphism Modal Body */}
                <div className="max-h-[calc(88dvh-11rem)] space-y-3.5 overflow-y-auto p-4 sm:p-5">
                  {/* Table QR Verification Card */}
                  <div className="glass-panel rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
                    <div className="flex items-start gap-3">
                      <div
                        className={
                          tableVerified
                            ? 'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#17463D] text-[#FDB913]'
                            : 'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDB913]/20 text-[#9A6E04] dark:text-[#FDB913]'
                        }
                      >
                        {tableVerified ? (
                          <CheckCircle2 className="h-5 w-5" />
                        ) : (
                          <QrCode className="h-5 w-5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-[var(--text-primary)]">
                          {tableVerified && tableLabel
                            ? isEn
                              ? `Connected to ${tableLabel}`
                              : `Terhubung ke ${tableLabel}`
                            : t.scanQrTitle}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                          {tableVerified
                            ? isEn
                              ? 'Your table QR is verified. Add drinks or dishes to your cart and send your order straight to our bar & kitchen.'
                              : 'QR meja Anda sudah terverifikasi. Pilih minuman atau makanan, lalu kirim pesanan langsung ke bar & dapur.'
                            : tableError || t.scanQrDesc}
                        </p>
                      </div>
                    </div>

                    {!tableVerified && (
                      <ol className="mt-3 space-y-1.5 border-t border-[var(--border-hairline)] pt-3 text-xs text-[var(--text-secondary)]">
                        <li className="flex items-center gap-2">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#17463D] text-[10px] font-bold text-[#FBEBD9] tabular-nums">
                            1
                          </span>
                          <span>
                            {isEn
                              ? 'Open your phone camera or QR scanner.'
                              : 'Buka kamera HP atau aplikasi pemindai QR.'}
                          </span>
                        </li>
                        <li className="flex items-center gap-2">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#17463D] text-[10px] font-bold text-[#FBEBD9] tabular-nums">
                            2
                          </span>
                          <span>
                            {isEn
                              ? 'Scan the official No Limit Coffee QR sticker on your table.'
                              : 'Arahkan ke stiker QR resmi No Limit Coffee di meja Anda.'}
                          </span>
                        </li>
                        <li className="flex items-center gap-2">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#17463D] text-[10px] font-bold text-[#FBEBD9] tabular-nums">
                            3
                          </span>
                          <span>
                            {isEn
                              ? 'Confirm your table number in the header, then submit your order.'
                              : 'Pastikan nomor meja muncul di header, lalu kirim pesanan.'}
                          </span>
                        </li>
                      </ol>
                    )}
                  </div>

                  {/* Cafe Location & Hours Card */}
                  <div className="glass-panel space-y-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
                        <Sparkles className="h-3.5 w-3.5 text-[#9A6E04] dark:text-[#FDB913]" />
                        {outlet.branch}, {outlet.city}
                      </span>
                      <span
                        className={
                          openNow
                            ? 'rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
                            : 'rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-700 dark:bg-red-900/50 dark:text-red-200'
                        }
                      >
                        {openNow ? t.openStatus : t.closedStatus}
                      </span>
                    </div>

                    <div className="space-y-1.5 text-[var(--text-secondary)]">
                      <p className="flex items-start gap-2">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                        <span>
                          {outlet.address
                            ? outlet.address
                            : `${outlet.branch}, ${outlet.city}`}
                        </span>
                      </p>

                      {outlet.hoursLabel && (
                        <p className="flex items-center gap-2 tabular-nums">
                          <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                          <span>{outlet.hoursLabel}</span>
                        </p>
                      )}

                      {outlet.instagram && (
                        <p className="flex items-center gap-2">
                          <Instagram className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                          <a
                            href={`https://instagram.com/${outlet.instagram.replace('@', '')}`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-semibold hover:underline"
                          >
                            {outlet.instagram}
                          </a>
                        </p>
                      )}

                      {outlet.whatsapp && (
                        <p className="flex items-center gap-2 tabular-nums">
                          <Phone className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                          <span>{outlet.whatsapp}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenChange(false)}
                    className="flex h-11 w-full items-center justify-center rounded-xl bg-[#17463D] px-4 text-xs font-bold text-[#FBEBD9] transition-colors hover:bg-[#1F5A4E] dark:bg-[#FDB913] dark:text-[#10332C]"
                  >
                    {isEn ? 'Back to Menu' : 'Kembali ke Daftar Menu'}
                  </button>
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
};
