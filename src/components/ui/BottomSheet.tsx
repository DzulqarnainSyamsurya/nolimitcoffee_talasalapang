import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '@/src/lib/format';

interface BottomSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}

/**
 * Responsive Bottom Sheet on mobile viewports and centered luxury modal on desktop.
 * Built on Radix Dialog for complete keyboard navigation, focus trapping, and ARIA compliance.
 */
export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  onOpenChange,
  title,
  description,
  children,
  maxWidthClass = 'md:max-w-xl',
}) => {
  const prefersReducedMotion = useReducedMotion();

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
                className="fixed inset-0 z-50 bg-[#0A1711]/62 backdrop-blur-[3px]"
              />
            </Dialog.Overlay>

            <Dialog.Content asChild>
              <motion.div
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: 28 }
                }
                animate={{ opacity: 1, y: 0 }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: 24 }
                }
                transition={{
                  duration: prefersReducedMotion ? 0 : 0.24,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className={cn(
                  'glass-panel fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] shadow-2xl outline-none',
                  'md:inset-auto md:left-1/2 md:top-1/2 md:w-full md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[24px] md:max-h-[88vh]',
                  maxWidthClass
                )}
              >
                {/* Mobile drag handle */}
                <div className="flex justify-center pt-3 pb-1 md:hidden">
                  <div className="h-1 w-10 rounded-full bg-[var(--border-strong)]" />
                </div>

                {/* Accessible header */}
                <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
                  <div className="min-w-0 pr-3">
                    <Dialog.Title className="font-display text-lg font-semibold leading-snug truncate">
                      {title}
                    </Dialog.Title>
                    {description && (
                      <Dialog.Description className="mt-0.5 text-xs text-[var(--text-muted)] truncate">
                        {description}
                      </Dialog.Description>
                    )}
                  </div>
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      aria-label="Tutup"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--caramel)]"
                    >
                      <X className="h-5 w-5" strokeWidth={1.75} />
                    </button>
                  </Dialog.Close>
                </div>

                {children}
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
};
