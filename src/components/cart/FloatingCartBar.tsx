import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, ShoppingBag } from 'lucide-react';
import type { Language } from '@/src/types/menu';
import { formatRupiah } from '@/src/lib/format';
import { getCopy } from '@/src/lib/i18n';

interface FloatingCartBarProps {
  totalCount: number;
  subtotal: number;
  tableLabel: string | null;
  language: Language;
  onOpenCart: () => void;
}

export const FloatingCartBar: React.FC<FloatingCartBarProps> = ({
  totalCount,
  subtotal,
  tableLabel,
  language,
  onOpenCart,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const t = getCopy(language);

  return (
    <AnimatePresence>
      {totalCount > 0 && (
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto max-w-6xl px-3 pb-safe sm:px-6"
        >
          <div className="pb-2 sm:pb-4">
            <button
              type="button"
              onClick={onOpenCart}
              className="pointer-events-auto flex h-13 w-full items-center justify-between gap-3 rounded-2xl border border-[#FDB913]/25 bg-[#17463D]/95 px-4 text-[#FBEBD9] shadow-[var(--shadow-float)] backdrop-blur-md transition-transform hover:bg-[#1F5A4E] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB913] sm:mx-auto sm:max-w-lg"
            >
              <div className="flex items-center gap-3 min-w-0">
                <motion.span
                  key={totalCount}
                  initial={prefersReducedMotion ? false : { scale: 1.25 }}
                  animate={{ scale: 1 }}
                  transition={{ duration: 0.2 }}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FDB913] text-[#10332C]"
                >
                  <ShoppingBag className="h-4 w-4" strokeWidth={2.2} />
                </motion.span>
                <div className="flex items-center gap-1.5 text-sm font-bold tabular-nums truncate">
                  {tableLabel && (
                    <>
                      <span className="text-[#FDB913]">{tableLabel}</span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span>
                    {totalCount} {totalCount === 1 ? t.itemSingular : t.itemsPlural}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{formatRupiah(subtotal)}</span>
                </div>
              </div>

              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#FDB913] px-2.5 py-1 text-xs font-bold text-[#10332C] whitespace-nowrap">
                {t.viewOrder}
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.4} />
              </span>
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
