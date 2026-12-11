import { create } from 'zustand';
import type { CartItem, Language, MenuItem, SelectedOption } from '@/src/types/menu';

export type ThemePreference = 'system' | 'light' | 'dark';

export function getDefaultSelectedOptions(item: MenuItem): SelectedOption[] {
  return item.options
    .filter((group) => group.required && group.choices.length > 0)
    .map((group) => ({
      group: group.group,
      choices: [group.choices[0]],
    }));
}

export function calculateUnitPrice(item: MenuItem, selectedOptions: SelectedOption[]): number {
  const delta = selectedOptions.reduce(
    (sum, grp) => sum + grp.choices.reduce((cSum, c) => cSum + c.priceDelta, 0),
    0
  );
  return item.price + delta;
}

export function buildCartItemSignature(
  menuItemId: string,
  selectedOptions: SelectedOption[],
  note: string
): string {
  const normalizedOptions = selectedOptions
    .map((g) => `${g.group}:${g.choices.map((c) => c.label).sort().join(',')}`)
    .sort()
    .join('|');
  return `${menuItemId}__${normalizedOptions}__${note.trim()}`;
}

interface PersistedTableState {
  items: CartItem[];
  activeOrderId: string | null;
  activeOrderToken: string | null;
}

function getStorageKey(tableKey: string): string {
  return `nolimit-cart-v2-${tableKey}`;
}

function readTableStorage(tableKey: string): PersistedTableState {
  if (typeof window === 'undefined') {
    return { items: [], activeOrderId: null, activeOrderToken: null };
  }
  try {
    const raw = window.localStorage.getItem(getStorageKey(tableKey));
    if (!raw) return { items: [], activeOrderId: null, activeOrderToken: null };
    return JSON.parse(raw) as PersistedTableState;
  } catch {
    return { items: [], activeOrderId: null, activeOrderToken: null };
  }
}

function writeTableStorage(tableKey: string, state: PersistedTableState) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getStorageKey(tableKey), JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

function readFavorites(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem('nolimit-favorites-v1');
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function readLanguage(): Language {
  if (typeof window === 'undefined') return 'id';
  const saved = window.localStorage.getItem('nolimit-lang-v1');
  return saved === 'en' ? 'en' : 'id';
}

function readTheme(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  const saved = window.localStorage.getItem('nolimit-theme-v1');
  if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  return 'system';
}

interface CartStore {
  tableKey: string;
  items: CartItem[];
  favorites: string[];
  language: Language;
  theme: ThemePreference;
  activeOrderId: string | null;
  activeOrderToken: string | null;
  initForTable: (tableId: string | null) => void;
  addItem: (
    item: MenuItem,
    selectedOptions?: SelectedOption[],
    quantity?: number,
    note?: string
  ) => void;
  updateQuantity: (cartItemId: string, delta: number) => void;
  updateItemNote: (cartItemId: string, note: string) => void;
  removeItem: (cartItemId: string) => void;
  clearCart: () => void;
  toggleFavorite: (menuItemId: string) => void;
  setLanguage: (lang: Language) => void;
  setTheme: (theme: ThemePreference) => void;
  setActiveOrder: (orderId: string | null, orderToken: string | null) => void;
}

export const useCartStore = create<CartStore>((set, get) => ({
  tableKey: 'browse',
  items: [],
  favorites: readFavorites(),
  language: readLanguage(),
  theme: readTheme(),
  activeOrderId: null,
  activeOrderToken: null,

  initForTable: (tableId) => {
    const key = tableId || 'browse';
    const persisted = readTableStorage(key);
    set({
      tableKey: key,
      items: persisted.items || [],
      activeOrderId: persisted.activeOrderId || null,
      activeOrderToken: persisted.activeOrderToken || null,
    });
  },

  addItem: (item, customOptions, quantity = 1, note = '') => {
    if (!item.isAvailable) return;
    const selectedOptions = customOptions ?? getDefaultSelectedOptions(item);
    const unitPrice = calculateUnitPrice(item, selectedOptions);
    const sig = buildCartItemSignature(item.id, selectedOptions, note);

    const state = get();
    const existingIndex = state.items.findIndex((i) => i.cartItemId === sig);
    let nextItems: CartItem[];

    if (existingIndex >= 0) {
      nextItems = state.items.map((existing, idx) =>
        idx === existingIndex
          ? { ...existing, quantity: Math.min(20, existing.quantity + quantity) }
          : existing
      );
    } else {
      const newCartItem: CartItem = {
        cartItemId: sig,
        menuItemId: item.id,
        name: item.name,
        image: item.image,
        basePrice: item.price,
        unitPrice,
        quantity: Math.min(20, Math.max(1, quantity)),
        selectedOptions,
        note: note.trim(),
      };
      nextItems = [...state.items, newCartItem];
    }

    writeTableStorage(state.tableKey, {
      items: nextItems,
      activeOrderId: state.activeOrderId,
      activeOrderToken: state.activeOrderToken,
    });
    set({ items: nextItems });
  },

  updateQuantity: (cartItemId, delta) => {
    const state = get();
    const nextItems = state.items
      .map((item) =>
        item.cartItemId === cartItemId
          ? { ...item, quantity: Math.min(20, item.quantity + delta) }
          : item
      )
      .filter((item) => item.quantity > 0);

    writeTableStorage(state.tableKey, {
      items: nextItems,
      activeOrderId: state.activeOrderId,
      activeOrderToken: state.activeOrderToken,
    });
    set({ items: nextItems });
  },

  updateItemNote: (cartItemId, note) => {
    const state = get();
    const nextItems = state.items.map((item) =>
      item.cartItemId === cartItemId ? { ...item, note } : item
    );
    writeTableStorage(state.tableKey, {
      items: nextItems,
      activeOrderId: state.activeOrderId,
      activeOrderToken: state.activeOrderToken,
    });
    set({ items: nextItems });
  },

  removeItem: (cartItemId) => {
    const state = get();
    const nextItems = state.items.filter((item) => item.cartItemId !== cartItemId);
    writeTableStorage(state.tableKey, {
      items: nextItems,
      activeOrderId: state.activeOrderId,
      activeOrderToken: state.activeOrderToken,
    });
    set({ items: nextItems });
  },

  clearCart: () => {
    const state = get();
    writeTableStorage(state.tableKey, {
      items: [],
      activeOrderId: state.activeOrderId,
      activeOrderToken: state.activeOrderToken,
    });
    set({ items: [] });
  },

  toggleFavorite: (menuItemId) => {
    const state = get();
    const exists = state.favorites.includes(menuItemId);
    const nextFavorites = exists
      ? state.favorites.filter((id) => id !== menuItemId)
      : [...state.favorites, menuItemId];
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('nolimit-favorites-v1', JSON.stringify(nextFavorites));
      } catch {
        // Ignore storage errors
      }
    }
    set({ favorites: nextFavorites });
  },

  setLanguage: (language) => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('nolimit-lang-v1', language);
    }
    set({ language });
  },

  setTheme: (theme) => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('nolimit-theme-v1', theme);
    }
    set({ theme });
  },

  setActiveOrder: (activeOrderId, activeOrderToken) => {
    const state = get();
    writeTableStorage(state.tableKey, {
      items: state.items,
      activeOrderId,
      activeOrderToken,
    });
    set({ activeOrderId, activeOrderToken });
  },
}));
