import React, { useEffect, useMemo, useState } from 'react';
import { Check, Minus, Plus } from 'lucide-react';
import type { CategoryMeta, Language, MenuChoice, MenuItem, SelectedOption } from '@/src/types/menu';
import { BottomSheet } from '@/src/components/ui/BottomSheet';
import { MenuThumbnail } from '@/src/components/menu/MenuThumbnail';
import { calculateUnitPrice, getDefaultSelectedOptions } from '@/src/store/useCartStore';
import { cn, formatRupiah } from '@/src/lib/format';
import { getCopy } from '@/src/lib/i18n';

interface ProductDetailSheetProps {
  item: MenuItem | null;
  allItems: MenuItem[];
  categoryMetas: CategoryMeta[];
  language: Language;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAddToCart: (
    item: MenuItem,
    selectedOptions: SelectedOption[],
    quantity: number,
    note: string
  ) => void;
  onQuickAddPairing: (pairingItem: MenuItem) => void;
}

export const ProductDetailSheet: React.FC<ProductDetailSheetProps> = ({
  item,
  allItems,
  categoryMetas,
  language,
  open,
  onOpenChange,
  onAddToCart,
  onQuickAddPairing,
}) => {
  const t = getCopy(language);
  const [selectedOptions, setSelectedOptions] = useState<SelectedOption[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');
  const [addedPairingId, setAddedPairingId] = useState<string | null>(null);

  useEffect(() => {
    if (item) {
      setSelectedOptions(getDefaultSelectedOptions(item));
      setQuantity(1);
      setNote('');
      setAddedPairingId(null);
    }
  }, [item]);

  const pairingItems = useMemo(() => {
    if (!item) return [];
    const direct = item.pairings
      .map((pid) => allItems.find((i) => i.id === pid && i.isAvailable && i.id !== item.id))
      .filter((i): i is MenuItem => Boolean(i));
    if (direct.length > 0) return direct.slice(0, 3);

    // Category-based pairing rules from server catalog
    const catMeta = categoryMetas.find((c) => c.id === item.category);
    const targetCats = catMeta?.pairingCategoryIds ?? [];
    if (targetCats.length > 0) {
      const candidates = allItems.filter(
        (i) =>
          i.id !== item.id &&
          i.isAvailable &&
          targetCats.includes(i.category) &&
          i.options.every((o) => !o.required)
      );
      if (candidates.length > 0) return candidates.slice(0, 2);
    }

    return [];
  }, [item, allItems, categoryMetas]);

  if (!item) return null;

  const description =
    language === 'en' && item.descriptionEn ? item.descriptionEn : item.description;

  const isChoiceSelected = (groupName: string, choiceLabel: string) => {
    const group = selectedOptions.find((g) => g.group === groupName);
    return Boolean(group?.choices.some((c) => c.label === choiceLabel));
  };

  const handleToggleChoice = (
    groupName: string,
    type: 'single' | 'multi',
    required: boolean,
    choice: MenuChoice
  ) => {
    setSelectedOptions((prev) => {
      const existingGroup = prev.find((g) => g.group === groupName);

      if (type === 'single') {
        const already = existingGroup?.choices[0]?.label === choice.label;
        if (already && !required) {
          return prev.filter((g) => g.group !== groupName);
        }
        const nextGroup: SelectedOption = { group: groupName, choices: [choice] };
        if (existingGroup) {
          return prev.map((g) => (g.group === groupName ? nextGroup : g));
        }
        return [...prev, nextGroup];
      }

      const currentChoices = existingGroup?.choices ?? [];
      const exists = currentChoices.some((c) => c.label === choice.label);
      const nextChoices = exists
        ? currentChoices.filter((c) => c.label !== choice.label)
        : [...currentChoices, choice];

      if (nextChoices.length === 0) {
        return prev.filter((g) => g.group !== groupName);
      }
      if (existingGroup) {
        return prev.map((g) =>
          g.group === groupName ? { group: groupName, choices: nextChoices } : g
        );
      }
      return [...prev, { group: groupName, choices: nextChoices }];
    });
  };

  const unitPrice = calculateUnitPrice(item, selectedOptions);
  const totalPrice = unitPrice * quantity;

  const handleConfirmAdd = () => {
    if (!item.isAvailable) return;
    onAddToCart(item, selectedOptions, quantity, note);
    onOpenChange(false);
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={item.name}
      description={item.category}
      maxWidthClass="md:max-w-xl"
    >
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row">
          <div className="aspect-square w-full shrink-0 overflow-hidden rounded-[18px] sm:w-40">
            <MenuThumbnail
              name={item.name}
              image={item.image}
              isAvailable={item.isAvailable}
              className="h-full w-full"
            />
          </div>
          <div className="flex flex-col justify-center">
            {item.badges.length > 0 && (
              <p className="mb-1 text-xs font-bold text-[var(--nl-yellow-deep)] dark:text-[#FDB913]">
                {item.badges.join(' · ')}
              </p>
            )}
            {description && (
              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                {description}
              </p>
            )}
            <p className="mt-2.5 text-lg font-bold text-[var(--text-primary)] tabular-nums">
              {formatRupiah(item.price)}
            </p>
          </div>
        </div>

        {/* Customization option groups */}
        {item.options.map((group) => (
          <div key={group.group} className="border-t border-[var(--border-hairline)] pt-4">
            <div className="mb-2.5 flex items-baseline justify-between gap-2">
              <h4 className="text-sm font-bold text-[var(--text-primary)]">{group.group}</h4>
              <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                {group.required ? t.requiredTag : t.optionalTag}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {group.choices.map((choice) => {
                const selected = isChoiceSelected(group.group, choice.label);
                return (
                  <button
                    key={choice.label}
                    type="button"
                    onClick={() =>
                      handleToggleChoice(group.group, group.type, group.required, choice)
                    }
                    className={cn(
                      'flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB913]',
                      selected
                        ? 'border-[#17463D] bg-[#17463D]/10 font-bold text-[var(--text-primary)] dark:border-[#FDB913] dark:bg-[#FDB913]/15'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                    )}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={cn(
                          'flex h-4 w-4 shrink-0 items-center justify-center border',
                          group.type === 'single' ? 'rounded-full' : 'rounded',
                          selected
                            ? 'border-[#17463D] bg-[#17463D] text-[#FBEBD9] dark:border-[#FDB913] dark:bg-[#FDB913] dark:text-[#10332C]'
                            : 'border-[var(--border-strong)]'
                        )}
                      >
                        {selected && <Check className="h-2.5 w-2.5" strokeWidth={2.8} />}
                      </span>
                      <span className="truncate">{choice.label}</span>
                    </span>

                    {choice.priceDelta > 0 && (
                      <span className="shrink-0 text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                        +{formatRupiah(choice.priceDelta)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {/* Special Note */}
        <div className="border-t border-[var(--border-hairline)] pt-4">
          <label
            htmlFor="item-special-note"
            className="mb-1.5 block text-xs font-bold text-[var(--text-primary)]"
          >
            {t.specialNoteLabel}
          </label>
          <textarea
            id="item-special-note"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t.specialNotePlaceholder}
            maxLength={200}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#17463D] focus:outline-none focus:ring-2 focus:ring-[#FDB913]/40"
          />
        </div>

        {/* Category-based pairing suggestions */}
        {pairingItems.length > 0 && (
          <div className="border-t border-[var(--border-hairline)] pt-4">
            <h4 className="mb-2.5 text-xs font-bold tracking-wide text-[var(--text-muted)]">
              {t.pairingTitle}
            </h4>
            <div className="space-y-2">
              {pairingItems.map((pair) => {
                const justAdded = addedPairingId === pair.id;
                return (
                  <div
                    key={pair.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <MenuThumbnail
                        name={pair.name}
                        image={pair.image}
                        isAvailable={pair.isAvailable}
                        className="h-12 w-12 shrink-0 rounded-xl"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[var(--text-primary)]">
                          {pair.name}
                        </p>
                        <p className="text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                          {formatRupiah(pair.price)}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onQuickAddPairing(pair);
                        setAddedPairingId(pair.id);
                      }}
                      className={cn(
                        'min-h-[40px] shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB913]',
                        justAdded
                          ? 'bg-[#17463D] text-[#FBEBD9]'
                          : 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]'
                      )}
                    >
                      {justAdded ? '✓ Ditambah' : t.quickAdd}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Sticky Footer CTA */}
      <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-3.5 pb-safe">
        <div className="flex items-center gap-3">
          <div className="inline-flex h-12 items-center rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-1">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              aria-label="Kurangi jumlah"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
            >
              <Minus className="h-4 w-4" strokeWidth={2.2} />
            </button>
            <span className="min-w-[28px] text-center text-sm font-bold tabular-nums">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(20, q + 1))}
              aria-label="Tambah jumlah"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
            >
              <Plus className="h-4 w-4" strokeWidth={2.2} />
            </button>
          </div>

          <button
            type="button"
            disabled={!item.isAvailable}
            onClick={handleConfirmAdd}
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#17463D] px-4 text-sm font-bold text-[#FBEBD9] shadow-md transition-all hover:bg-[#1F5A4E] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#FDB913] dark:text-[#10332C]"
          >
            <span className="truncate">
              {item.isAvailable
                ? `${t.addToCart} – ${formatRupiah(totalPrice)}`
                : t.soldOut}
            </span>
          </button>
        </div>
      </div>
    </BottomSheet>
  );
};
