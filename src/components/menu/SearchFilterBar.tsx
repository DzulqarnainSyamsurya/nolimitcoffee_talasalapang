import React from 'react';
import { Search, X } from 'lucide-react';
import type { Language } from '@/src/types/menu';
import { getCopy } from '@/src/lib/i18n';
import { cn } from '@/src/lib/format';

export type QuickFilter = 'all' | 'bestseller' | 'new' | 'ice' | 'hot' | 'available';

interface SearchFilterBarProps {
  isSearchOpen: boolean;
  searchQuery: string;
  activeFilter: QuickFilter;
  language: Language;
  onSearchChange: (val: string) => void;
  onFilterChange: (filter: QuickFilter) => void;
}

export const SearchFilterBar: React.FC<SearchFilterBarProps> = ({
  isSearchOpen,
  searchQuery,
  activeFilter,
  language,
  onSearchChange,
  onFilterChange,
}) => {
  const t = getCopy(language);

  const filters: Array<{ id: QuickFilter; label: string }> = [
    { id: 'all', label: t.allFilter },
    { id: 'bestseller', label: t.bestSellerFilter },
    { id: 'new', label: t.newFilter },
    { id: 'ice', label: t.iceFilter },
    { id: 'hot', label: t.hotFilter },
    { id: 'available', label: t.availableFilter },
  ];

  return (
    <div className="mx-auto max-w-6xl px-3 pt-3 sm:px-6">
      {isSearchOpen && (
        <div className="relative mb-3">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            strokeWidth={1.8}
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t.searchPlaceholder}
            aria-label={t.searchAria}
            autoFocus
            className="h-11 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-10 pr-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#17463D] focus:outline-none focus:ring-2 focus:ring-[#FDB913]/40"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Hapus pencarian"
              className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)]"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}
        </div>
      )}

      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
        {filters.map((f) => {
          const active = activeFilter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => onFilterChange(f.id)}
              className={cn(
                'min-h-[36px] shrink-0 rounded-lg px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB913]',
                active
                  ? 'bg-[#17463D] text-[#FBEBD9]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]'
              )}
            >
              {f.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
