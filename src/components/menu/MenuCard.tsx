import React from 'react';
import { Heart, Minus, Plus } from 'lucide-react';
import type { Language, MenuItem } from '@/src/types/menu';
import { getCopy } from '@/src/lib/i18n';
import { cn, formatRupiah } from '@/src/lib/format';
import { MenuThumbnail } from '@/src/components/menu/MenuThumbnail';

interface MenuCardProps {
  item: MenuItem;
  language: Language;
  quantityInCart: number;
  isFavorite: boolean;
  categoryBadge?: string;
  onOpenDetail: (item: MenuItem) => void;
  onQuickAdd: (item: MenuItem) => void;
  onIncrementDefault: (item: MenuItem) => void;
  onDecrementDefault: (item: MenuItem) => void;
  onToggleFavorite: (menuItemId: string) => void;
}

export const MenuCard: React.FC<MenuCardProps> = ({
  item,
  language,
  quantityInCart,
  isFavorite,
  categoryBadge,
  onOpenDetail,
  onQuickAdd,
  onIncrementDefault,
  onDecrementDefault,
  onToggleFavorite,
}) => {
  const t = getCopy(language);
  const description =
    language === 'en' && item.descriptionEn ? item.descriptionEn : item.description;
  const hasRequiredChoices = item.options.some((g) => g.required);
  const badgeLine = item.badges.join(' · ');

  return (
    <article
      className={cn(
        'group relative flex flex-col rounded-[16px] border border-white/55 bg-white/85 p-2.5 shadow-[var(--shadow-card)] backdrop-blur-md transition-transform duration-150 dark:border-white/15 dark:bg-[#10261F]/80 sm:rounded-[18px] sm:p-3.5',
        item.isAvailable && 'active:scale-[0.99] hover:-translate-y-0.5'
      )}
    >
      {/* Square 1:1 WebP photo */}
      <div className="relative">
        <button
          type="button"
          onClick={() => onOpenDetail(item)}
          aria-label={`Lihat detail ${item.name}`}
          className="relative block aspect-square w-full overflow-hidden rounded-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB913] sm:rounded-[14px]"
        >
          <MenuThumbnail
            name={item.name}
            image={item.image}
            isAvailable={item.isAvailable}
            className="h-full w-full"
          />

          {!item.isAvailable && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#10332C]/65">
              <span className="rounded-lg bg-[#17463D] px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#FBEBD9] sm:text-[11px]">
                {t.soldOut}
              </span>
            </div>
          )}
        </button>

        {/* Favorite toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(item.id);
          }}
          aria-label={isFavorite ? `Hapus ${item.name} dari favorit` : `Simpan ${item.name} ke favorit`}
          className="absolute right-1.5 top-1.5 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white/85 text-slate-600 backdrop-blur-xs transition-colors hover:text-[#B5463E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB913] dark:bg-[#10261F]/85 dark:text-[#A9C4BC] sm:h-9 sm:w-9"
        >
          <Heart
            className={cn('h-3.5 w-3.5 sm:h-4 sm:w-4', isFavorite && 'fill-[#B5463E] text-[#B5463E]')}
            strokeWidth={1.8}
          />
        </button>

        {/* Small category label shown in cross-category search results */}
        {categoryBadge && (
          <span className="pointer-events-none absolute bottom-1.5 left-1.5 z-10 rounded-md bg-[#10332C]/85 px-1.5 py-0.5 text-[10px] font-semibold text-[#FBEBD9] backdrop-blur-xs">
            {categoryBadge}
          </span>
        )}
      </div>

      {/* Details & Action Row */}
      <div className="mt-2 flex min-w-0 flex-1 flex-col justify-between">
        <button
          type="button"
          onClick={() => onOpenDetail(item)}
          className="text-left focus-visible:outline-none"
        >
          {badgeLine && (
            <p className="mb-0.5 truncate text-[10px] font-bold tracking-wide text-[var(--nl-yellow-deep)] dark:text-[#FDB913] sm:text-[11px]">
              {badgeLine}
            </p>
          )}
          <h3 className="text-[13px] font-bold leading-snug text-[var(--text-primary)] line-clamp-2 sm:text-[15px]">
            {item.name}
          </h3>
          {description && (
            <p className="mt-0.5 hidden text-xs leading-relaxed text-[var(--text-muted)] sm:line-clamp-2">
              {description}
            </p>
          )}
        </button>

        <div className="mt-2.5 flex items-center justify-between gap-1.5">
          <span className="inline-flex items-center rounded-full bg-[#17463D] px-2 py-0.5 text-[11px] font-bold text-[#FBEBD9] tabular-nums dark:bg-[#FDB913] dark:text-[#10332C] sm:px-2.5 sm:py-1 sm:text-xs">
            {formatRupiah(item.price)}
          </span>

          {!item.isAvailable ? (
            <span className="text-[11px] font-semibold text-[var(--text-muted)] sm:text-xs">
              {t.soldOut}
            </span>
          ) : quantityInCart > 0 && !hasRequiredChoices ? (
            <div className="inline-flex items-center rounded-xl border border-[var(--border-strong)] bg-white/80 p-0.5 backdrop-blur-xs dark:bg-[#14302A]/85">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDecrementDefault(item);
                }}
                aria-label={`Kurangi ${item.name}`}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB913] sm:h-8 sm:w-8"
              >
                <Minus className="h-3 w-3 sm:h-3.5 sm:w-3.5" strokeWidth={2.2} />
              </button>
              <span className="min-w-[18px] text-center text-[11px] font-bold tabular-nums text-[var(--text-primary)] sm:min-w-[22px] sm:text-xs">
                {quantityInCart}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onIncrementDefault(item);
                }}
                aria-label={`Tambah ${item.name}`}
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#17463D] text-[#FBEBD9] transition-colors hover:bg-[#1F5A4E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB913] dark:bg-[#FDB913] dark:text-[#10332C] sm:h-8 sm:w-8"
              >
                <Plus className="h-3 w-3 sm:h-3.5 sm:w-3.5" strokeWidth={2.2} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (hasRequiredChoices) {
                  onOpenDetail(item);
                } else {
                  onQuickAdd(item);
                }
              }}
              aria-label={`Tambah ${item.name} ke keranjang`}
              className="flex h-9 min-w-[36px] items-center justify-center rounded-xl bg-[#17463D] px-2.5 text-xs font-bold text-[#FBEBD9] shadow-xs transition-all hover:bg-[#1F5A4E] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB913] dark:bg-[#FDB913] dark:text-[#10332C] sm:h-10 sm:min-w-[40px]"
            >
              <Plus className="h-4 w-4" strokeWidth={2.4} />
            </button>
          )}
        </div>
      </div>
    </article>
  );
};
