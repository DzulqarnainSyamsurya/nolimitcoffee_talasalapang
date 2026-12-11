import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import type {
  CategoryGroup,
  CategoryMeta,
  CreateOrderPayload,
  MenuItem,
  OrderRecord,
  SelectedOption,
} from '@/src/types/menu';
import { menuService } from '@/src/services/menuService';
import { orderService } from '@/src/services/orderService';
import { getTableParamsFromUrl } from '@/src/lib/format';
import { getCopy } from '@/src/lib/i18n';
import {
  getDefaultSelectedOptions,
  useCartStore,
} from '@/src/store/useCartStore';
import { Header } from '@/src/components/menu/Header';
import { HeroSection } from '@/src/components/menu/HeroSection';
import { CategoryNav } from '@/src/components/menu/CategoryNav';
import type { QuickFilter } from '@/src/components/menu/SearchFilterBar';
import { MenuCard } from '@/src/components/menu/MenuCard';
import { ProductDetailSheet } from '@/src/components/menu/ProductDetailSheet';
import { FloatingCartBar } from '@/src/components/cart/FloatingCartBar';
import { CartCheckoutDrawer } from '@/src/components/cart/CartCheckoutDrawer';
import { OrderStatusView } from '@/src/components/order/OrderStatusView';
import { Footer } from '@/src/components/menu/Footer';
import { OfflineIndicator } from '@/src/components/ui/OfflineIndicator';
import { CAFE_PHOTOS, CafeBackdrop } from '@/src/components/ui/CafeBackdrop';
import { CafeInfoQrModal } from '@/src/components/menu/CafeInfoQrModal';

const AdminApp = lazy(() => import('@/src/admin/AdminApp'));

function slugifyCategory(category: string): string {
  return category
    .toLowerCase()
    .replace(/&/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function buildCategoryHash(group: CategoryGroup, category: string): string {
  return `#${group.toLowerCase()}/${slugifyCategory(category)}`;
}

function parseMenuHash(
  rawHash: string,
  categoryMetas?: CategoryMeta[],
  hasFavorites = false
): { group: CategoryGroup; categorySlug: string; matchedCategory: string | null } | null {
  const cleaned = rawHash.replace(/^#/, '').trim().toLowerCase();
  if (!cleaned) return null;

  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length === 0) return null;

  let group: CategoryGroup = parts[0] === 'makanan' ? 'Makanan' : 'Minuman';
  const categorySlug = parts.length >= 2 ? parts[1] : parts[0];

  if (categorySlug === 'favorit' && hasFavorites) {
    return { group, categorySlug, matchedCategory: 'Favorit' };
  }

  if (categoryMetas && categoryMetas.length > 0) {
    const matched = categoryMetas.find(
      (meta) => slugifyCategory(meta.id) === categorySlug
    );
    if (matched) {
      group = matched.group;
      return { group, categorySlug, matchedCategory: matched.id };
    }
    if (parts[0] === 'makanan' || parts[0] === 'minuman') {
      const firstInGroup = categoryMetas.find((m) => m.group === group);
      return {
        group,
        categorySlug,
        matchedCategory: firstInGroup?.id ?? null,
      };
    }
  }

  return { group, categorySlug, matchedCategory: null };
}

function matchesQuickFilter(item: MenuItem, filter: QuickFilter): boolean {
  switch (filter) {
    case 'bestseller':
      return item.badges.includes('Best Seller');
    case 'new':
      return item.badges.includes('Baru');
    case 'ice':
      return item.temperatureTags.includes('ice');
    case 'hot':
      return item.temperatureTags.includes('hot');
    case 'available':
      return item.isAvailable;
    default:
      return true;
  }
}

export default function App() {
  const [routePath, setRoutePath] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  useEffect(() => {
    const onPopState = () => setRoutePath(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateTo = (nextPath: string) => {
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', nextPath);
      setRoutePath(window.location.pathname);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  if (routePath.startsWith('/admin')) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-dvh items-center justify-center bg-[var(--bg-canvas)] text-sm font-semibold text-[var(--text-primary)]">
            Memuat Panel Admin…
          </div>
        }
      >
        <AdminApp onBackToMenu={(targetUrl) => navigateTo(targetUrl || '/')} />
      </Suspense>
    );
  }

  return <CustomerMenuApp onOpenAdmin={() => navigateTo('/admin')} />;
}

function CustomerMenuApp({ onOpenAdmin }: { onOpenAdmin: () => void }) {
  const prefersReducedMotion = useReducedMotion();

  const {
    items: cartItems,
    favorites,
    language,
    theme,
    activeOrderId,
    activeOrderToken,
    initForTable,
    addItem,
    updateQuantity,
    updateItemNote,
    removeItem,
    clearCart,
    toggleFavorite,
    setLanguage,
    setTheme,
    setActiveOrder,
  } = useCartStore();

  const [{ tableId, tableToken }] = useState(() => getTableParamsFromUrl());

  const [viewMode, setViewMode] = useState<'menu' | 'order-status'>('menu');
  const [latestOrder, setLatestOrder] = useState<OrderRecord | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<QuickFilter>('all');
  const [activeGroup, setActiveGroup] = useState<CategoryGroup>(() => {
    if (typeof window === 'undefined') return 'Minuman';
    return parseMenuHash(window.location.hash)?.group ?? 'Minuman';
  });
  const [activeCategory, setActiveCategory] = useState<string>('Signature');
  const [showPromo, setShowPromo] = useState(true);

  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCafeInfoOpen, setIsCafeInfoOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Dynamic contextual cafe photo scene for light mode:
  // 'home' -> Foto 02 (facade sunset), 'Minuman' -> Foto 07 (coffee bar), 'Makanan' -> Foto 09 (food spread)
  const [bgContext, setBgContext] = useState<'home' | CategoryGroup>(() => {
    if (typeof window === 'undefined') return 'home';
    const rawHash = window.location.hash.replace(/^#/, '').trim().toLowerCase();
    if (!rawHash) return 'home';
    return rawHash.startsWith('makanan') ? 'Makanan' : 'Minuman';
  });
  const [isDarkResolved, setIsDarkResolved] = useState<boolean>(false);

  const stickyNavRef = useRef<HTMLElement>(null);
  const listTopRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const hashSyncedOnceRef = useRef(false);

  // Initialize cart key for detected table
  useEffect(() => {
    initForTable(tableId);
  }, [initForTable, tableId]);

  // Verify table token against server DB
  const { data: tableVerification } = useQuery({
    queryKey: ['table-verify', tableId, tableToken],
    queryFn: () => orderService.verifyTable(tableId!, tableToken!),
    enabled: Boolean(tableId && tableToken),
    staleTime: 1000 * 60 * 5,
    retry: false,
  });

  const tableVerified = Boolean(tableId && tableToken && tableVerification?.valid);
  const tableLabel = tableVerified
    ? tableVerification?.table?.label ?? `Meja ${tableId}`
    : null;
  const tableError =
    tableId && tableToken && tableVerification && !tableVerification.valid
      ? tableVerification.error
      : null;

  // Apply light/dark theme to <html> and keep resolved boolean synced for backdrop swap
  useEffect(() => {
    const root = document.documentElement;
    const apply = (isDark: boolean) => {
      root.classList.toggle('dark', isDark);
      setIsDarkResolved(isDark);
    };

    if (theme === 'dark') {
      apply(true);
      return;
    }
    if (theme === 'light') {
      apply(false);
      return;
    }

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    apply(media.matches);
    const listener = (e: MediaQueryListEvent) => apply(e.matches);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, [theme]);

  // Preload customer contextual cafe photos so transitions feel instantaneous
  useEffect(() => {
    [
      CAFE_PHOTOS.facadeSunset,
      CAFE_PHOTOS.coffeeBar,
      CAFE_PHOTOS.foodSpread,
      CAFE_PHOTOS.eveningCourtyard,
      CAFE_PHOTOS.interiorSofas,
    ].forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, []);

  // Debounce search query by 200ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim().toLowerCase());
    }, 200);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Fetch menu catalog
  const {
    data: catalog,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['menu-catalog'],
    queryFn: () => menuService.getMenu(),
    staleTime: 1000 * 60 * 2,
  });

  const t = getCopy(language);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  // Sync URL hash <-> activeGroup & activeCategory (preserves ?tableId & ?token query string)
  const writeMenuHash = useCallback((group: CategoryGroup, category: string, replace = false) => {
    if (typeof window === 'undefined') return;
    const nextHash = buildCategoryHash(group, category);
    if (window.location.hash === nextHash) return;
    const nextUrl = `${window.location.pathname}${window.location.search}${nextHash}`;
    if (replace) {
      window.history.replaceState(null, '', nextUrl);
    } else {
      window.history.pushState(null, '', nextUrl);
    }
  }, []);

  // Resolve initial hash once catalog loads, and listen for Back/Forward hashchange
  useEffect(() => {
    if (!catalog) return;

    const applyHashFromLocation = (isInitial: boolean) => {
      const parsed = parseMenuHash(
        window.location.hash,
        catalog.categoryMetas,
        favorites.length > 0
      );
      if (parsed && parsed.matchedCategory) {
        setActiveGroup(parsed.group);
        setActiveCategory(parsed.matchedCategory);
        const normalized = buildCategoryHash(parsed.group, parsed.matchedCategory);
        if (window.location.hash !== normalized) {
          writeMenuHash(parsed.group, parsed.matchedCategory, true);
        }
      } else if (isInitial) {
        const defaultMeta =
          catalog.categoryMetas.find((m) => m.group === 'Minuman') ??
          catalog.categoryMetas[0];
        if (defaultMeta) {
          setActiveGroup(defaultMeta.group);
          setActiveCategory(defaultMeta.id);
          writeMenuHash(defaultMeta.group, defaultMeta.id, true);
        }
      }
    };

    if (!hashSyncedOnceRef.current) {
      hashSyncedOnceRef.current = true;
      applyHashFromLocation(true);
    }

    const onHashChange = () => applyHashFromLocation(false);
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('popstate', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('popstate', onHashChange);
    };
  }, [catalog, favorites.length, writeMenuHash]);

  // If user un-favorites the last item while viewing Favorit, fall back to first category in activeGroup
  useEffect(() => {
    if (!catalog || activeCategory !== 'Favorit' || favorites.length > 0) return;
    const firstInGroup = catalog.categoryMetas.find((m) => m.group === activeGroup);
    if (firstInGroup) {
      setActiveCategory(firstInGroup.id);
      writeMenuHash(activeGroup, firstInGroup.id, true);
    }
  }, [catalog, activeCategory, activeGroup, favorites.length, writeMenuHash]);

  // Scroll UP only if menu list top has scrolled behind the sticky header/nav (never jump down)
  const keepMenuListStartVisible = useCallback(() => {
    window.requestAnimationFrame(() => {
      const listEl = listTopRef.current;
      if (!listEl) return;
      const stickyBottom =
        stickyNavRef.current?.getBoundingClientRect().bottom ?? 144;
      const listTop = listEl.getBoundingClientRect().top;
      if (listTop < stickyBottom + 4) {
        const targetY = Math.max(0, window.scrollY + listTop - stickyBottom - 8);
        window.scrollTo({
          top: targetY,
          behavior: prefersReducedMotion ? 'auto' : 'smooth',
        });
      }
    });
  }, [prefersReducedMotion]);

  const handleSelectCategory = (category: string) => {
    if (!catalog) return;
    if (searchInput) {
      setSearchInput('');
      setDebouncedQuery('');
    }
    let nextGroup = activeGroup;
    if (category !== 'Favorit') {
      const matchedMeta = catalog.categoryMetas.find((c) => c.id === category);
      if (matchedMeta) nextGroup = matchedMeta.group;
    }
    setActiveGroup(nextGroup);
    setActiveCategory(category);
    setBgContext(nextGroup);
    writeMenuHash(nextGroup, category);
    keepMenuListStartVisible();
  };

  const handleSelectGroup = (group: CategoryGroup) => {
    if (!catalog) return;
    if (searchInput) {
      setSearchInput('');
      setDebouncedQuery('');
    }
    const firstMetaInGroup = catalog.categoryMetas.find((c) => c.group === group);
    if (!firstMetaInGroup) return;
    setActiveGroup(group);
    setActiveCategory(firstMetaInGroup.id);
    setBgContext(group);
    writeMenuHash(group, firstMetaInGroup.id);
    keepMenuListStartVisible();
  };

  const handleResetHome = () => {
    if (!catalog) return;
    setViewMode('menu');
    setSearchInput('');
    setDebouncedQuery('');
    setActiveFilter('all');
    const firstDrink = catalog.categoryMetas.find((c) => c.group === 'Minuman') ?? catalog.categoryMetas[0];
    if (firstDrink) {
      setActiveGroup(firstDrink.group);
      setActiveCategory(firstDrink.id);
      writeMenuHash(firstDrink.group, firstDrink.id, true);
    }
    setBgContext('home');
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  };

  const customerBackdropUrl = isDarkResolved
    ? CAFE_PHOTOS.eveningCourtyard
    : viewMode === 'order-status' || bgContext === 'home'
      ? CAFE_PHOTOS.facadeSunset
      : bgContext === 'Makanan'
        ? CAFE_PHOTOS.foodSpread
        : CAFE_PHOTOS.coffeeBar;

  const isSearching = debouncedQuery.length > 0;

  const displayedItems = useMemo(() => {
    if (!catalog) return [];
    if (isSearching) {
      return catalog.items.filter((item) => {
        const hay = `${item.name} ${item.description} ${item.descriptionEn ?? ''} ${item.category}`.toLowerCase();
        if (!hay.includes(debouncedQuery)) return false;
        return matchesQuickFilter(item, activeFilter);
      });
    }

    const categoryItems =
      activeCategory === 'Favorit'
        ? catalog.items.filter((item) => favorites.includes(item.id))
        : catalog.items.filter((item) => item.category === activeCategory);

    return categoryItems.filter((item) => matchesQuickFilter(item, activeFilter));
  }, [catalog, isSearching, debouncedQuery, activeFilter, activeCategory, favorites]);

  const activeCategoryMeta = useMemo(() => {
    if (!catalog || activeCategory === 'Favorit') return null;
    return catalog.categoryMetas.find((c) => c.id === activeCategory) ?? null;
  }, [catalog, activeCategory]);

  const listHeadingTitle = isSearching
    ? `${t.searchResultsLabel} "${searchInput.trim()}"`
    : activeCategory === 'Favorit'
      ? t.favoritesTab
      : activeCategoryMeta?.name ?? activeCategory;

  const totalCartCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);
  const cartSubtotal = cartItems.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );

  const getQuantityInCartForItem = (menuItemId: string) =>
    cartItems
      .filter((ci) => ci.menuItemId === menuItemId)
      .reduce((sum, ci) => sum + ci.quantity, 0);

  const handleQuickAdd = (item: MenuItem) => {
    addItem(item, getDefaultSelectedOptions(item), 1, '');
    showToast(`${item.name} +1`);
  };

  const handleIncrementDefault = (item: MenuItem) => {
    const existing = cartItems.find((ci) => ci.menuItemId === item.id);
    if (existing) {
      updateQuantity(existing.cartItemId, 1);
    } else {
      handleQuickAdd(item);
    }
  };

  const handleDecrementDefault = (item: MenuItem) => {
    const matches = cartItems.filter((ci) => ci.menuItemId === item.id);
    const target = matches[matches.length - 1];
    if (target) {
      updateQuantity(target.cartItemId, -1);
    }
  };

  const handleAddFromSheet = (
    item: MenuItem,
    selectedOptions: SelectedOption[],
    quantity: number,
    note: string
  ) => {
    addItem(item, selectedOptions, quantity, note);
    showToast(`${item.name} ×${quantity}`);
  };

  const handleSubmitOrder = async (payload: CreateOrderPayload) => {
    const created = await orderService.createOrder(payload);
    setLatestOrder(created);
    setActiveOrder(created.id, created.orderToken ?? null);
    clearCart();
    setIsCartOpen(false);
    setViewMode('order-status');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCycleTheme = () => {
    const next = theme === 'system' ? 'dark' : theme === 'dark' ? 'light' : 'system';
    setTheme(next);
  };

  const handleCallWaiter = async () => {
    if (!tableId || !tableToken) {
      showToast(t.scanQrTitle);
      return;
    }
    try {
      const res = await orderService.callWaiter(tableId, tableToken);
      showToast(res.message);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memanggil pelayan.');
    }
  };

  return (
    <div className="relative min-h-dvh bg-transparent text-[var(--text-primary)]">
      <CafeBackdrop imageUrl={customerBackdropUrl} variant="customer" />

      <div className={`relative z-10 ${viewMode === 'menu' && totalCartCount > 0 ? 'pb-16' : ''}`}>
        <Header
          tableId={tableId}
          tableLabel={tableLabel}
          tableVerified={tableVerified}
          language={language}
          theme={theme}
          isSearchOpen={false}
          activeOrderId={activeOrderId && activeOrderToken ? activeOrderId : null}
          onBrandClick={handleResetHome}
          onOpenCafeInfo={() => setIsCafeInfoOpen(true)}
          onToggleSearch={() => {
            if (viewMode !== 'menu') setViewMode('menu');
            window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
            window.setTimeout(() => {
              searchInputRef.current?.focus();
            }, 120);
          }}
          onToggleLanguage={() => setLanguage(language === 'id' ? 'en' : 'id')}
          onCycleTheme={handleCycleTheme}
          onOpenOrderStatus={() => setViewMode('order-status')}
        />

        <div className="px-3 sm:px-6">
          <OfflineIndicator language={language} />
        </div>

        <main>
          {viewMode === 'order-status' && activeOrderId && activeOrderToken && catalog ? (
            <OrderStatusView
              orderId={activeOrderId}
              orderToken={activeOrderToken}
              initialOrder={latestOrder}
              outlet={catalog.outlet}
              tableVerified={tableVerified}
              language={language}
              onOrderAgain={() => setViewMode('menu')}
              onCallWaiter={handleCallWaiter}
            />
          ) : (
            <>
              {isLoading && !catalog ? (
                <div className="mx-auto max-w-6xl space-y-3 px-3 py-2.5 sm:px-6">
                  <div className="skeleton-shimmer h-[100px] w-full rounded-[16px] sm:h-[116px]" />
                  <div className="skeleton-shimmer h-[84px] w-full rounded-xl" />
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3.5 lg:grid-cols-4 lg:gap-4">
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                      <div key={i} className="skeleton-shimmer aspect-[4/5] rounded-[16px]" />
                    ))}
                  </div>
                </div>
              ) : isError && !catalog ? (
                <div className="mx-auto max-w-md px-4 py-16 text-center">
                  <div className="glass-panel rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-card)]">
                    <AlertCircle className="mx-auto h-10 w-10 text-[#B5463E]" />
                    <p className="mt-3 text-sm text-[var(--text-secondary)]">
                      {t.errorLoadMenu}
                    </p>
                    <button
                      type="button"
                      onClick={() => refetch()}
                      className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl bg-[#17463D] px-5 text-xs font-bold text-[#FBEBD9] dark:bg-[#FDB913] dark:text-[#10332C]"
                    >
                      <RefreshCw className="h-4 w-4" />
                      {t.retryLabel}
                    </button>
                  </div>
                </div>
              ) : (
                catalog && (
                  <>
                    <HeroSection
                      outlet={catalog.outlet}
                      language={language}
                      tableVerified={tableVerified}
                      tableError={tableError}
                      showPromo={showPromo}
                      searchQuery={searchInput}
                      activeFilter={activeFilter}
                      searchInputRef={searchInputRef}
                      onSearchChange={setSearchInput}
                      onFilterChange={setActiveFilter}
                      onDismissPromo={() => setShowPromo(false)}
                      onSelectPromoCategory={(cat) => handleSelectCategory(cat)}
                      onOpenQrInfo={() => setIsCafeInfoOpen(true)}
                    />

                    <div className="mt-2">
                      <CategoryNav
                        navRef={stickyNavRef}
                        categoryMetas={catalog.categoryMetas}
                        activeGroup={activeGroup}
                        activeCategory={activeCategory}
                        hasFavorites={favorites.length > 0}
                        isSearching={isSearching}
                        language={language}
                        onSelectGroup={handleSelectGroup}
                        onSelectCategory={handleSelectCategory}
                      />
                    </div>

                    <div
                      ref={listTopRef}
                      className="mx-auto max-w-6xl px-3 pt-2.5 pb-6 sm:px-6 sm:pt-3"
                    >
                      {/* Active Category / Search Heading + Item Count */}
                      <div className="glass-panel mb-2.5 flex items-center justify-between gap-2 rounded-xl bg-[#17463D]/92 px-3.5 py-1.5 text-[#FBEBD9] shadow-xs sm:mb-3.5 sm:px-4 sm:py-2">
                        <h2 className="truncate font-poster text-lg tracking-wider sm:text-2xl">
                          {listHeadingTitle}{' '}
                          <span className="font-sans text-xs font-semibold text-[#FDB913] tabular-nums sm:text-sm">
                            - {displayedItems.length} {t.menuUnit}
                          </span>
                        </h2>
                        {!isSearching && activeCategoryMeta?.subtitle && (
                          <span className="hidden shrink-0 text-xs font-medium text-[#FBEBD9]/80 sm:inline">
                            {activeCategoryMeta.subtitle}
                          </span>
                        )}
                      </div>

                      {displayedItems.length === 0 ? (
                        <div className="glass-panel rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-6 py-10 text-center">
                          <p className="text-sm font-semibold text-[var(--text-secondary)]">
                            {t.emptySearch}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setSearchInput('');
                              setDebouncedQuery('');
                              setActiveFilter('all');
                            }}
                            className="mt-4 h-11 rounded-xl border border-[var(--border-strong)] px-4 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                          >
                            {t.resetFilter}
                          </button>
                        </div>
                      ) : (
                        <motion.div
                          key={
                            isSearching
                              ? `search-${debouncedQuery}-${activeFilter}`
                              : `${activeGroup}-${activeCategory}-${activeFilter}`
                          }
                          initial={prefersReducedMotion ? false : { opacity: 0 }}
                          animate={{ opacity: 1 }}
                          transition={{ duration: prefersReducedMotion ? 0 : 0.13 }}
                          className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3.5 lg:grid-cols-4 lg:gap-4"
                        >
                          {displayedItems.map((item) => (
                            <MenuCard
                              key={item.id}
                              item={item}
                              language={language}
                              quantityInCart={getQuantityInCartForItem(item.id)}
                              isFavorite={favorites.includes(item.id)}
                              categoryBadge={isSearching ? item.category : undefined}
                              onOpenDetail={(it) => {
                                setSelectedItem(it);
                                setIsDetailOpen(true);
                              }}
                              onQuickAdd={handleQuickAdd}
                              onIncrementDefault={handleIncrementDefault}
                              onDecrementDefault={handleDecrementDefault}
                              onToggleFavorite={toggleFavorite}
                            />
                          ))}
                        </motion.div>
                      )}
                    </div>

                    <Footer
                      outlet={catalog.outlet}
                      tableLabel={tableLabel}
                      tableVerified={tableVerified}
                      language={language}
                      onCallWaiter={handleCallWaiter}
                      onOpenCafeInfo={() => setIsCafeInfoOpen(true)}
                      onOpenAdmin={onOpenAdmin}
                    />
                  </>
                )
              )}
            </>
          )}
        </main>
      </div>

      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
            role="status"
            className="pointer-events-none fixed bottom-20 left-1/2 z-40 -translate-x-1/2 rounded-full bg-[#17463D] px-4 py-2 text-xs font-bold text-[#FBEBD9] shadow-lg"
          >
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>

      {viewMode === 'menu' && !isDetailOpen && !isCartOpen && (
        <FloatingCartBar
          totalCount={totalCartCount}
          subtotal={cartSubtotal}
          tableLabel={tableLabel}
          language={language}
          onOpenCart={() => setIsCartOpen(true)}
        />
      )}

      {catalog && (
        <ProductDetailSheet
          item={selectedItem}
          allItems={catalog.items}
          categoryMetas={catalog.categoryMetas}
          language={language}
          open={isDetailOpen}
          onOpenChange={setIsDetailOpen}
          onAddToCart={handleAddFromSheet}
          onQuickAddPairing={(pair) => {
            addItem(pair, getDefaultSelectedOptions(pair), 1, '');
            showToast(`${pair.name} +1`);
          }}
        />
      )}

      {catalog && (
        <CartCheckoutDrawer
          open={isCartOpen}
          onOpenChange={setIsCartOpen}
          tableId={tableId}
          tableToken={tableToken}
          tableLabel={tableLabel}
          tableVerified={tableVerified}
          items={cartItems}
          outlet={catalog.outlet}
          language={language}
          onUpdateQuantity={updateQuantity}
          onUpdateNote={updateItemNote}
          onRemoveItem={removeItem}
          onSubmitOrder={handleSubmitOrder}
        />
      )}

      {catalog && (
        <CafeInfoQrModal
          open={isCafeInfoOpen}
          onOpenChange={setIsCafeInfoOpen}
          outlet={catalog.outlet}
          language={language}
          tableVerified={tableVerified}
          tableLabel={tableLabel}
          tableError={tableError}
        />
      )}
    </div>
  );
}
