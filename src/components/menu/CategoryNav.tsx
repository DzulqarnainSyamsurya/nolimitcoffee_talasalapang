import React, { useEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';
import { Coffee, Heart, UtensilsCrossed } from 'lucide-react';
import type { CategoryGroup, CategoryMeta, Language } from '@/src/types/menu';
import { getCopy } from '@/src/lib/i18n';
import { cn } from '@/src/lib/format';

interface CategoryNavProps {
  navRef?: React.Ref<HTMLElement>;
  categoryMetas: CategoryMeta[];
  activeGroup: CategoryGroup;
  activeCategory: string;
  hasFavorites: boolean;
  isSearching?: boolean;
  language: Language;
  onSelectGroup: (group: CategoryGroup) => void;
  onSelectCategory: (category: string) => void;
}

export const CategoryNav: React.FC<CategoryNavProps> = ({
  navRef,
  categoryMetas,
  activeGroup,
  activeCategory,
  hasFavorites,
  isSearching = false,
  language,
  onSelectGroup,
  onSelectCategory,
}) => {
  const t = getCopy(language);
  const prefersReducedMotion = useReducedMotion();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Auto-scroll horizontal category chip bar to keep active chip visible (no vertical scroll)
  useEffect(() => {
    const container = scrollContainerRef.current;
    const activeEl = tabRefs.current[activeCategory];
    if (activeEl && container) {
      const targetLeft =
        activeEl.offsetLeft - container.clientWidth / 2 + activeEl.clientWidth / 2;
      container.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      });
    }
  }, [activeCategory, activeGroup, hasFavorites, prefersReducedMotion]);

  const groupCategories = categoryMetas
    .filter((c) => c.group === activeGroup)
    .map((c) => c.id);

  const allTabs = hasFavorites ? ['Favorit', ...groupCategories] : groupCategories;

  return (
    <nav
      ref={navRef}
      aria-label="Navigasi kategori menu"
      className="glass-nav-subtle sticky top-[48px] z-20 border-b border-[var(--border-hairline)] bg-[var(--bg-glass-nav)]"
    >
      <div className="mx-auto max-w-6xl px-3 py-2 sm:px-6">
        {/* Row 1: Centered Primary Group Segmented Toggle (Minuman | Makanan) */}
        <div className="flex justify-center">
          <div className="grid w-full max-w-[300px] grid-cols-2 gap-1 rounded-xl border border-white/50 bg-white/80 p-0.5 shadow-xs backdrop-blur-md dark:border-white/15 dark:bg-slate-900/70">
            <button
              type="button"
              onClick={() => onSelectGroup('Minuman')}
              className={cn(
                'flex h-9 items-center justify-center gap-1.5 rounded-[10px] px-3 text-xs font-bold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB913]',
                activeGroup === 'Minuman'
                  ? 'bg-[#17463D] text-[#FBEBD9] shadow-xs'
                  : 'text-slate-700 hover:text-slate-950 dark:text-[#E4D2BE] dark:hover:text-white'
              )}
            >
              <Coffee className="h-3.5 w-3.5" strokeWidth={2} />
              <span>{t.groupDrinks}</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectGroup('Makanan')}
              className={cn(
                'flex h-9 items-center justify-center gap-1.5 rounded-[10px] px-3 text-xs font-bold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB913]',
                activeGroup === 'Makanan'
                  ? 'bg-[#17463D] text-[#FBEBD9] shadow-xs'
                  : 'text-slate-700 hover:text-slate-950 dark:text-[#E4D2BE] dark:hover:text-white'
              )}
            >
              <UtensilsCrossed className="h-3.5 w-3.5" strokeWidth={2} />
              <span>{t.groupFood}</span>
            </button>
          </div>
        </div>

        {/* Row 2: Horizontal Category Chips (centered on desktop, scrollable on mobile) */}
        <div
          ref={scrollContainerRef}
          className={cn(
            'no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5 transition-opacity sm:justify-center',
            isSearching && 'opacity-65'
          )}
        >
          {allTabs.map((cat) => {
            const isActive = !isSearching && activeCategory === cat;
            const label = cat === 'Favorit' ? t.favoritesTab : cat;

            return (
              <button
                key={cat}
                ref={(el) => {
                  tabRefs.current[cat] = el;
                }}
                type="button"
                onClick={() => onSelectCategory(cat)}
                aria-current={isActive ? 'true' : undefined}
                className={cn(
                  'inline-flex h-[34px] shrink-0 items-center gap-1 rounded-xl px-3 text-xs font-semibold transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB913]',
                  isActive
                    ? 'bg-[#FDB913] text-[#10332C] shadow-xs'
                    : 'border border-white/50 bg-white/80 text-slate-800 backdrop-blur-md hover:bg-white dark:border-white/15 dark:bg-slate-900/70 dark:text-[#E4D2BE] dark:hover:bg-slate-900/90'
                )}
              >
                {cat === 'Favorit' && (
                  <Heart
                    className={cn('h-3 w-3', isActive && 'fill-current')}
                    strokeWidth={2}
                  />
                )}
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
};
