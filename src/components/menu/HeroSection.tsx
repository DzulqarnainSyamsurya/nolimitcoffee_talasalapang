import React, { useEffect, useRef, useState } from 'react';
import { Check, Clock, QrCode, Search, SlidersHorizontal, Tag, X } from 'lucide-react';
import type { Language, OutletInfo } from '@/src/types/menu';
import type { QuickFilter } from '@/src/components/menu/SearchFilterBar';
import { getCopy } from '@/src/lib/i18n';
import { cn, isOutletOpen } from '@/src/lib/format';

const QR_NOTICE_DISMISSED_KEY = 'nl-qr-notice-dismissed';

interface HeroSectionProps {
  outlet: OutletInfo;
  language: Language;
  tableVerified: boolean;
  tableError?: string | null;
  showPromo: boolean;
  searchQuery: string;
  activeFilter: QuickFilter;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onSearchChange: (val: string) => void;
  onFilterChange: (filter: QuickFilter) => void;
  onDismissPromo: () => void;
  onSelectPromoCategory: (cat: string) => void;
  onOpenQrInfo: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  outlet,
  language,
  tableVerified,
  tableError,
  showPromo,
  searchQuery,
  activeFilter,
  searchInputRef,
  onSearchChange,
  onFilterChange,
  onDismissPromo,
  onSelectPromoCategory,
  onOpenQrInfo,
}) => {
  const t = getCopy(language);
  const openNow = isOutletOpen(outlet);
  const promoText = language === 'en' ? outlet.promo.textEn : outlet.promo.textId;

  const popoverRef = useRef<HTMLDivElement>(null);
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);

  const [qrDismissed, setQrDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem(QR_NOTICE_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  const filters: Array<{ id: QuickFilter; label: string }> = [
    { id: 'all', label: t.allFilter },
    { id: 'bestseller', label: t.bestSellerFilter },
    { id: 'new', label: t.newFilter },
    { id: 'ice', label: t.iceFilter },
    { id: 'hot', label: t.hotFilter },
    { id: 'available', label: t.availableFilter },
  ];

  const activeFilterMeta = filters.find((f) => f.id === activeFilter);
  const hasQuickFilter = activeFilter !== 'all';

  useEffect(() => {
    if (!filterMenuOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setFilterMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFilterMenuOpen(false);
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [filterMenuOpen]);

  const handleDismissQr = () => {
    setQrDismissed(true);
    try {
      window.sessionStorage.setItem(QR_NOTICE_DISMISSED_KEY, '1');
    } catch {
      // Ignore storage failures in restricted contexts
    }
  };

  const usesDefaultHero =
    !outlet.heroImage ||
    outlet.heroImage === '/assets/hero-day.webp' ||
    outlet.heroImage === '/assets/aistudio/image_ec2d342b.png';

  return (
    <section className="mx-auto max-w-6xl px-3 pt-4 sm:px-6 sm:pt-6">
      {usesDefaultHero ? (
        /* Centered hero title floating cleanly on top of the cafe photo backdrop */
        <div className="mx-auto max-w-2xl text-center">
          <p className="font-poster text-4xl leading-none tracking-[0.06em] text-[#10332C] drop-shadow-[0_2px_10px_rgba(255,255,255,0.85)] dark:text-[#FBEBD9] dark:drop-shadow-[0_2px_14px_rgba(0,0,0,0.8)] sm:text-5xl">
            {outlet.brand} COFFEE
          </p>
          <h1 className="mt-1 text-xs font-bold tracking-[0.24em] uppercase text-[#17463D] drop-shadow-[0_1px_8px_rgba(255,255,255,0.9)] dark:text-[#FBEBD9]/95 dark:drop-shadow-[0_1px_10px_rgba(0,0,0,0.8)] sm:text-sm">
            {outlet.branch}
          </h1>

          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onOpenQrInfo}
              className={
                openNow
                  ? 'inline-flex items-center gap-1.5 rounded-full bg-[#10332C]/85 px-3 py-1 text-[11px] font-bold text-[#FBEBD9] ring-1 ring-[#FDB913]/65 backdrop-blur-sm tabular-nums transition-colors hover:bg-[#10332C]'
                  : 'inline-flex items-center gap-1.5 rounded-full bg-[#B5463E] px-3 py-1 text-[11px] font-bold text-white tabular-nums'
              }
            >
              <span
                className={
                  openNow
                    ? 'h-1.5 w-1.5 rounded-full bg-[#4ADE80]'
                    : 'h-1.5 w-1.5 rounded-full bg-white/80'
                }
                aria-hidden="true"
              />
              <span>{openNow ? t.openStatus : t.closedStatus}</span>
            </button>
            {outlet.hoursLabel && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2.5 py-1 text-[10px] font-semibold text-[#10332C] backdrop-blur-sm tabular-nums dark:bg-[#0F241D]/75 dark:text-[#FBEBD9]">
                <Clock className="h-3 w-3 text-[#9A6E04] dark:text-[#FDB913]" strokeWidth={2} />
                {outlet.hoursLabel}
              </span>
            )}
          </div>
        </div>
      ) : (
        /* Admin-customized uploaded hero banner with centered title */
        <div className="relative mx-auto h-[112px] max-w-4xl overflow-hidden rounded-[18px] bg-[#10332C] shadow-[var(--shadow-card)] sm:h-[126px]">
          <img
            src={outlet.heroImage ?? '/assets/hero-day.webp'}
            alt={`${outlet.brand} ${outlet.branch}`}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center"
          />
          <div
            className="absolute inset-0 bg-[#0F241D]/60"
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full flex-col items-center justify-center px-4 text-center text-[#FBEBD9]">
            <p className="font-poster text-3xl leading-none tracking-[0.06em] drop-shadow-sm sm:text-4xl">
              {outlet.brand} COFFEE
            </p>
            <h1 className="mt-1 text-xs font-bold tracking-[0.22em] uppercase text-[#FDB913] sm:text-sm">
              {outlet.branch}
            </h1>
            <button
              type="button"
              onClick={onOpenQrInfo}
              className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-[#10332C]/85 px-2.5 py-0.5 text-[10px] font-bold text-[#FBEBD9] ring-1 ring-[#FDB913]/60"
            >
              <span
                className={
                  openNow
                    ? 'h-1.5 w-1.5 rounded-full bg-[#4ADE80]'
                    : 'h-1.5 w-1.5 rounded-full bg-white/80'
                }
                aria-hidden="true"
              />
              <span>{openNow ? t.openStatus : t.closedStatus}</span>
              {outlet.hoursLabel && <span>· {outlet.hoursLabel}</span>}
            </button>
          </div>
          <div className="absolute inset-x-0 bottom-0 h-1 bg-[#FDB913]" aria-hidden="true" />
        </div>
      )}

      {/* Centered symmetrical Search Bar + Filter button directly below Hero Title */}
      <div className="mx-auto mt-3.5 flex max-w-2xl items-center justify-center gap-2">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600 dark:text-[#A9C4BC]"
            strokeWidth={2}
          />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t.searchPlaceholder}
            aria-label={t.searchAria}
            className="h-11 w-full rounded-xl border border-white/60 bg-white/85 pl-10 pr-9 text-sm font-medium text-slate-900 shadow-sm backdrop-blur-md placeholder:text-slate-600 focus:border-[#17463D] focus:outline-none focus:ring-2 focus:ring-[#FDB913]/50 dark:border-white/15 dark:bg-slate-900/75 dark:text-[#FBEBD9] dark:placeholder:text-[#A9C4BC]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Hapus pencarian"
              className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-600 hover:bg-black/5 dark:text-[#A9C4BC] dark:hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
          )}
        </div>

        {/* Filter Trigger + Popover */}
        <div ref={popoverRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setFilterMenuOpen((prev) => !prev)}
            aria-expanded={filterMenuOpen}
            aria-haspopup="menu"
            className={cn(
              'inline-flex h-11 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold shadow-sm backdrop-blur-md transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB913]',
              hasQuickFilter
                ? 'border-[#17463D] bg-[#17463D] text-[#FBEBD9] dark:border-[#FDB913] dark:bg-[#FDB913] dark:text-[#10332C]'
                : 'border-white/60 bg-white/85 text-slate-900 hover:bg-white dark:border-white/15 dark:bg-slate-900/75 dark:text-[#FBEBD9] dark:hover:bg-slate-900/90'
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={2} />
            <span>
              {hasQuickFilter && activeFilterMeta ? activeFilterMeta.label : t.filterButtonLabel}
            </span>
          </button>

          {filterMenuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full z-30 mt-1.5 w-48 overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-white/95 p-1.5 shadow-[var(--shadow-float)] backdrop-blur-md dark:bg-[#14302A]/95"
            >
              {filters.map((f) => {
                const selected = activeFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    onClick={() => {
                      onFilterChange(f.id);
                      setFilterMenuOpen(false);
                    }}
                    className={cn(
                      'flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors',
                      selected
                        ? 'bg-[#17463D] text-[#FBEBD9] dark:bg-[#FDB913] dark:text-[#10332C]'
                        : 'text-slate-900 hover:bg-slate-100 dark:text-[#FBEBD9] dark:hover:bg-white/10'
                    )}
                  >
                    <span>{f.label}</span>
                    {selected && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Centered compact QR notice, opens Scan QR / Info Kafe modal */}
      {!tableVerified && !qrDismissed && (
        <div
          role="status"
          className="mx-auto mt-2 flex h-9 max-h-[40px] max-w-2xl items-center justify-between gap-2 rounded-xl border border-white/50 bg-white/80 pl-3 pr-1 text-xs text-slate-900 shadow-xs backdrop-blur-md dark:border-white/15 dark:bg-slate-900/70 dark:text-[#FBEBD9]"
        >
          <button
            type="button"
            onClick={onOpenQrInfo}
            className="flex min-w-0 flex-1 items-center justify-center gap-2 text-center hover:opacity-85 focus-visible:outline-none"
          >
            <QrCode className="h-3.5 w-3.5 shrink-0 text-[#9A6E04] dark:text-[#FDB913]" />
            <span className="truncate font-semibold">
              {tableError || t.scanQrCompact}
            </span>
          </button>
          <button
            type="button"
            onClick={handleDismissQr}
            aria-label="Tutup pemberitahuan QR"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-black/5 dark:text-[#A9C4BC] dark:hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB913]"
          >
            <X className="h-3.5 w-3.5" strokeWidth={2} />
          </button>
        </div>
      )}

      {/* Closed / paused notice */}
      {!openNow && (
        <div className="mx-auto mt-2 max-w-2xl rounded-xl border border-[#B5463E]/35 bg-[#B5463E]/15 px-3 py-1.5 text-center text-xs font-semibold text-[#8E2F29] backdrop-blur-sm dark:text-[#F6ACA7]">
          {t.closedNotice}
        </div>
      )}

      {/* Admin-configured promo banner */}
      {outlet.promo.enabled && promoText && showPromo && (
        <div className="mx-auto mt-2 flex h-9 max-h-[40px] max-w-2xl items-center justify-between gap-2 rounded-xl border border-white/50 bg-white/85 pl-3 pr-1 text-xs shadow-xs backdrop-blur-md dark:border-white/15 dark:bg-slate-900/75">
          <button
            type="button"
            onClick={() => {
              if (outlet.promo.targetCategory) {
                onSelectPromoCategory(outlet.promo.targetCategory);
              }
            }}
            className="flex min-w-0 flex-1 items-center justify-center gap-2 text-center text-slate-900 hover:opacity-80 dark:text-[#FBEBD9]"
          >
            <Tag className="h-3.5 w-3.5 shrink-0 text-[#9A6E04] dark:text-[#FDB913]" strokeWidth={2} />
            <span className="truncate font-semibold">{promoText}</span>
          </button>
          <button
            type="button"
            onClick={onDismissPromo}
            aria-label="Tutup promo"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-black/5 dark:text-[#A9C4BC] dark:hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>
      )}
    </section>
  );
};
