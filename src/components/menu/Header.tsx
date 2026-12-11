import React from 'react';
import { Globe, Moon, ReceiptText, Search, Sun, X } from 'lucide-react';
import type { Language } from '@/src/types/menu';
import type { ThemePreference } from '@/src/store/useCartStore';
import { getCopy } from '@/src/lib/i18n';

interface HeaderProps {
  tableId: string | null;
  tableLabel: string | null;
  tableVerified: boolean;
  language: Language;
  theme: ThemePreference;
  isSearchOpen: boolean;
  activeOrderId: string | null;
  onBrandClick?: () => void;
  onOpenCafeInfo: () => void;
  onToggleSearch: () => void;
  onToggleLanguage: () => void;
  onCycleTheme: () => void;
  onOpenOrderStatus: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  tableId,
  tableLabel,
  tableVerified,
  language,
  theme,
  isSearchOpen,
  activeOrderId,
  onBrandClick,
  onOpenCafeInfo,
  onToggleSearch,
  onToggleLanguage,
  onCycleTheme,
  onOpenOrderStatus,
}) => {
  const t = getCopy(language);
  const badgeText =
    tableVerified && (tableLabel || tableId)
      ? tableLabel || `${t.tablePrefix} ${tableId}`
      : t.browseModeLabel;

  return (
    <header className="glass-panel sticky top-0 z-30 border-b border-[#FBEBD9]/18 bg-[#17463D]/92 text-[#FBEBD9] shadow-xs">
      <div className="mx-auto flex h-12 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
        {/* Brand lockup with circular arrow mark */}
        <a
          href={tableId ? `/?tableId=${encodeURIComponent(tableId)}` : '/'}
          onClick={(e) => {
            if (onBrandClick) {
              e.preventDefault();
              onBrandClick();
            }
          }}
          className="flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB913] rounded-md"
        >
          <span
            className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FBEBD9] text-[#17463D] font-bold"
            aria-hidden="true"
          >
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none">
              <path
                d="M18.5 12A6.5 6.5 0 1 1 16.2 7"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <path
                d="M18.5 4.2V8.8H13.9"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="font-poster text-xl tracking-[0.06em] text-[#FBEBD9] sm:text-2xl">
            NO LIMIT
          </span>
        </a>

        {/* Table indicator & actions */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenCafeInfo}
            title={language === 'en' ? 'Cafe info & QR guide' : 'Info kafe & panduan scan QR'}
            className={
              tableVerified
                ? 'inline-flex items-center rounded-lg bg-[#FDB913] px-2.5 py-1 text-[11px] font-bold tracking-tight text-[#10332C] tabular-nums whitespace-nowrap shrink-0 transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FBEBD9]'
                : 'inline-flex items-center rounded-lg border border-[#FBEBD9]/30 px-2 py-1 text-[11px] font-medium text-[#FBEBD9]/90 whitespace-nowrap shrink-0 transition-colors hover:bg-[#1F5A4E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB913]'
            }
            aria-label={badgeText}
          >
            {badgeText}
          </button>

          {activeOrderId && (
            <button
              type="button"
              onClick={onOpenOrderStatus}
              className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-[#10332C] px-2.5 text-xs font-semibold text-[#FDB913] transition-colors hover:bg-[#0B241F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB913] whitespace-nowrap shrink-0"
            >
              <ReceiptText className="h-4 w-4" strokeWidth={1.9} />
              <span className="hidden sm:inline">{t.orderStatusTitle}</span>
              <span className="sm:hidden">Status</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleLanguage}
            aria-label="Ganti bahasa"
            title={language === 'id' ? 'Switch to English' : 'Ganti ke Bahasa Indonesia'}
            className="flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold text-[#FBEBD9]/90 transition-colors hover:bg-[#1F5A4E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB913] whitespace-nowrap shrink-0"
          >
            <Globe className="h-4 w-4" strokeWidth={1.8} />
            <span className="uppercase">{language}</span>
          </button>

          <button
            type="button"
            onClick={onCycleTheme}
            aria-label="Ubah tema warna"
            title={`Theme: ${theme}`}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-[#FBEBD9]/90 transition-colors hover:bg-[#1F5A4E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB913] shrink-0"
          >
            {theme === 'dark' ? (
              <Moon className="h-4 w-4" strokeWidth={1.8} />
            ) : (
              <Sun className="h-4 w-4" strokeWidth={1.8} />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleSearch}
            aria-label={t.searchAria}
            aria-expanded={isSearchOpen}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-[#FBEBD9] transition-colors hover:bg-[#1F5A4E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB913] shrink-0"
          >
            {isSearchOpen ? (
              <X className="h-5 w-5" strokeWidth={2} />
            ) : (
              <Search className="h-5 w-5" strokeWidth={2} />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
