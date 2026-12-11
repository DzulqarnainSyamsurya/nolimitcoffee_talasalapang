import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  ChefHat,
  LogOut,
  QrCode,
  Settings,
  ShoppingBag,
  Utensils,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { adminApi, AdminApiError } from '@/src/admin/adminApi';
import { useCartStore } from '@/src/store/useCartStore';
import { CAFE_PHOTOS, CafeBackdrop } from '@/src/components/ui/CafeBackdrop';
import {
  AdminLoginView,
  BootstrapOwnerView,
  ForcePasswordChangeView,
} from '@/src/admin/components/AdminAuthViews';
import { CashierPosTab } from '@/src/admin/components/CashierPosTab';
import { LiveOrdersBoard } from '@/src/admin/components/LiveOrdersBoard';
import { MenuManagerTab } from '@/src/admin/components/MenuManagerTab';
import { ReportsTab } from '@/src/admin/components/ReportsTab';
import { SettingsUsersTab } from '@/src/admin/components/SettingsUsersTab';
import { TablesQrTab } from '@/src/admin/components/TablesQrTab';
import type {
  AuditLogRecord,
  MenuCatalogResponse,
  OrderRecord,
  OutletInfo,
  RegisterCloseRecord,
  StaffCallRecord,
  StaffUser,
  TableRecord,
} from '@/src/types/menu';

type AdminTab = 'ORDERS' | 'POS' | 'MENU' | 'TABLES' | 'REPORTS' | 'SETTINGS';

const ADMIN_TAB_BACKDROPS: Record<AdminTab, string> = {
  ORDERS: CAFE_PHOTOS.baristaAction,    // Foto 08: Barista di balik mesin espresso
  POS: CAFE_PHOTOS.coffeeBar,           // Foto 07: Bar kopi counter hijau 'Coffee'
  REPORTS: CAFE_PHOTOS.spaciousLounge,  // Foto 17: Area duduk indoor luas sofa hijau & tiang
  MENU: CAFE_PHOTOS.foodSpread,         // Foto 09: Meja kayu hidangan + neon 'Nolimit'
  TABLES: CAFE_PHOTOS.tablesGrid,       // Foto 04: Deretan meja kayu & sofa hijau
  SETTINGS: CAFE_PHOTOS.courtyardGarden,// Foto 19: Area courtyard kamboja & pencahayaan hangat
};

function playOrderChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const freqs = [660, 880, 1046.5];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.11);
      gain.gain.setValueAtTime(0.001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.26);
    });
  } catch {
    // Ignore autoplay restriction before user interaction
  }
}

export interface AdminAppProps {
  onBackToMenu: (targetUrl?: string) => void;
}

export default function AdminApp({ onBackToMenu }: AdminAppProps) {
  const [authPhase, setAuthPhase] = useState<
    'LOADING' | 'BOOTSTRAP' | 'LOGIN' | 'FORCE_PASSWORD' | 'READY'
  >('LOADING');
  const [user, setUser] = useState<StaffUser | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('ORDERS');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [sseConnected, setSseConnected] = useState(false);

  // Operational state
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [staffCalls, setStaffCalls] = useState<StaffCallRecord[]>([]);
  const [catalog, setCatalog] = useState<MenuCatalogResponse | null>(null);
  const [tables, setTables] = useState<TableRecord[]>([]);
  const [closes, setCloses] = useState<RegisterCloseRecord[]>([]);
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);

  const theme = useCartStore((s) => s.theme);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  // Keep <html> .dark synced when visiting /admin directly
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      return;
    }
    if (theme === 'light') {
      root.classList.remove('dark');
      return;
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    root.classList.toggle('dark', media.matches);
    const listener = (e: MediaQueryListEvent) => root.classList.toggle('dark', e.matches);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, [theme]);

  // Preload admin tab cafe photos
  useEffect(() => {
    Object.values(ADMIN_TAB_BACKDROPS).forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, []);

  const checkSession = useCallback(async () => {
    try {
      const boot = await adminApi.getBootstrapStatus();
      if (boot.needsBootstrap) {
        setAuthPhase('BOOTSTRAP');
        return;
      }
    } catch {
      // continue to /me
    }

    try {
      const res = await adminApi.getMe();
      setUser(res.user);
      setAuthPhase(res.user.forcePasswordChange ? 'FORCE_PASSWORD' : 'READY');
    } catch (err) {
      if (err instanceof AdminApiError && err.code === 'PASSWORD_CHANGE_REQUIRED') {
        setAuthPhase('FORCE_PASSWORD');
      } else {
        setUser(null);
        setAuthPhase('LOGIN');
      }
    }
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  const loadWorkspaceData = useCallback(async (staff: StaffUser) => {
    try {
      const [ordersRes, callsRes, catalogRes] = await Promise.all([
        adminApi.listOrders({ limit: 150 }),
        adminApi.listStaffCalls(false),
        adminApi.getCatalog(),
      ]);
      setOrders(ordersRes.orders);
      setStaffCalls(callsRes.calls);
      setCatalog(catalogRes);

      if (staff.role === 'CASHIER' || staff.role === 'OWNER') {
        const [tablesRes, closesRes] = await Promise.all([
          adminApi.listTables(),
          adminApi.listRegisterCloses(),
        ]);
        setTables(tablesRes.tables);
        setCloses(closesRes.closes);
      }

      if (staff.role === 'OWNER') {
        const [usersRes, logsRes] = await Promise.all([
          adminApi.listUsers(),
          adminApi.listAuditLogs(),
        ]);
        setUsers(usersRes.users);
        setAuditLogs(logsRes.logs);
      }
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) {
        setUser(null);
        setAuthPhase('LOGIN');
      }
    }
  }, []);

  useEffect(() => {
    if (authPhase === 'READY' && user) {
      loadWorkspaceData(user);
    }
  }, [authPhase, user, loadWorkspaceData]);

  // SSE Live Admin Stream
  useEffect(() => {
    if (authPhase !== 'READY' || !user) return;
    const source = new EventSource('/api/admin/stream', { withCredentials: true });

    const notifyStaff = () => {
      if (soundEnabledRef.current) playOrderChime();
      if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
    };

    source.addEventListener('connected', () => setSseConnected(true));

    source.addEventListener('order:created', (e) => {
      try {
        const created = JSON.parse((e as MessageEvent).data) as OrderRecord;
        setOrders((prev) => {
          if (prev.some((o) => o.id === created.id)) return prev;
          return [created, ...prev];
        });
        notifyStaff();
      } catch {
        // ignore
      }
    });

    source.addEventListener('order:updated', (e) => {
      try {
        const updated = JSON.parse((e as MessageEvent).data) as OrderRecord;
        setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      } catch {
        // ignore
      }
    });

    source.addEventListener('waiter:call', (e) => {
      try {
        const call = JSON.parse((e as MessageEvent).data) as StaffCallRecord;
        setStaffCalls((prev) => [call, ...prev]);
        notifyStaff();
      } catch {
        // ignore
      }
    });

    source.addEventListener('waiter:acked', (e) => {
      try {
        const call = JSON.parse((e as MessageEvent).data) as StaffCallRecord;
        setStaffCalls((prev) => prev.map((c) => (c.id === call.id ? call : c)));
      } catch {
        // ignore
      }
    });

    source.addEventListener('menu:updated', () => {
      adminApi.getCatalog().then(setCatalog).catch(() => {});
    });

    source.onerror = () => {
      setSseConnected(false);
    };

    return () => {
      setSseConnected(false);
      source.close();
    };
  }, [authPhase, user]);

  // Blink document.title when NEW orders or pending calls exist
  const pendingCount = useMemo(() => {
    const newOrders = orders.filter((o) => o.status === 'NEW').length;
    const calls = staffCalls.filter((c) => c.status === 'PENDING').length;
    return newOrders + calls;
  }, [orders, staffCalls]);

  useEffect(() => {
    if (authPhase !== 'READY') return;
    if (pendingCount === 0) {
      document.title = 'Admin POS · No Limit Coffee Talasalapang';
      return;
    }
    let flip = false;
    const timer = window.setInterval(() => {
      flip = !flip;
      document.title = flip
        ? `(${pendingCount} BARU!) No Limit Coffee POS`
        : 'Admin POS · No Limit Coffee Talasalapang';
    }, 1200);
    return () => {
      window.clearInterval(timer);
      document.title = 'No Limit Coffee – Talasalapang, Makassar';
    };
  }, [authPhase, pendingCount]);

  const handleLogout = async () => {
    await adminApi.logout().catch(() => {});
    setUser(null);
    setAuthPhase('LOGIN');
  };

  const visibleTabs = useMemo(() => {
    if (!user) return [];
    const list: Array<{ id: AdminTab; label: string; icon: typeof ChefHat }> = [
      { id: 'ORDERS', label: 'Antrean Live', icon: ChefHat },
    ];
    if (user.role === 'CASHIER' || user.role === 'OWNER') {
      list.push({ id: 'POS', label: 'Kasir POS', icon: ShoppingBag });
      list.push({ id: 'REPORTS', label: 'Laporan', icon: BarChart3 });
    }
    if (user.role === 'OWNER') {
      list.push({ id: 'MENU', label: 'Kelola Menu', icon: Utensils });
      list.push({ id: 'TABLES', label: 'Meja & QR', icon: QrCode });
      list.push({ id: 'SETTINGS', label: 'Pengaturan & Staf', icon: Settings });
    }
    return list;
  }, [user]);

  if (authPhase === 'LOADING') {
    return (
      <div className="relative min-h-dvh bg-transparent flex items-center justify-center text-sm font-semibold text-[var(--text-muted)]">
        <CafeBackdrop imageUrl={CAFE_PHOTOS.facadeSunset} variant="admin" />
        <span className="relative z-10 glass-panel rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-3 shadow-sm">
          Memuat Panel Operasional No Limit Coffee...
        </span>
      </div>
    );
  }

  if (authPhase === 'BOOTSTRAP') {
    return (
      <BootstrapOwnerView
        onSuccess={(u) => {
          setUser(u);
          setAuthPhase('READY');
        }}
        onBackToMenu={() => onBackToMenu('/')}
      />
    );
  }

  if (authPhase === 'LOGIN') {
    return (
      <AdminLoginView
        onSuccess={(u) => {
          setUser(u);
          setAuthPhase(u.forcePasswordChange ? 'FORCE_PASSWORD' : 'READY');
        }}
        onBackToMenu={() => onBackToMenu('/')}
      />
    );
  }

  if (authPhase === 'FORCE_PASSWORD' && user) {
    return (
      <ForcePasswordChangeView
        user={user}
        onChanged={() => checkSession()}
        onLogout={handleLogout}
      />
    );
  }

  if (!user) return null;

  return (
    <div className="relative min-h-dvh bg-transparent text-[var(--text-primary)] pb-12">
      <CafeBackdrop imageUrl={ADMIN_TAB_BACKDROPS[activeTab]} variant="admin" />

      {/* Top Staff Header */}
      <header className="glass-panel sticky top-0 z-30 bg-[#17463D]/94 text-[var(--nl-cream)] border-b border-white/15 shadow-md print:hidden">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img src="/icon.svg" alt="No Limit Coffee" className="w-9 h-9 rounded-xl" />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-poster text-xl tracking-wide leading-none">
                  NO LIMIT POS
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    sseConnected
                      ? 'bg-emerald-400/20 text-emerald-200'
                      : 'bg-amber-400/20 text-amber-200'
                  }`}
                >
                  {sseConnected ? 'LIVE' : 'SINKRON'}
                </span>
              </div>
              <p className="text-[11px] text-[var(--nl-cream)]/80">
                {user.displayName} ({user.role}) · Talasalapang
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold inline-flex items-center gap-1.5"
              title="Suara notifikasi pesanan baru"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-[var(--nl-yellow)]" /> : <VolumeX className="w-4 h-4" />}
              <span className="hidden sm:inline">{soundEnabled ? 'Suara Aktif' : 'Bisu'}</span>
            </button>

            <button
              type="button"
              onClick={() => onBackToMenu('/')}
              className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Menu Pelanggan</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[40px] px-3 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="max-w-7xl mx-auto px-4 flex gap-1 overflow-x-auto no-scrollbar pb-2">
          {visibleTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition ${
                  isActive
                    ? 'bg-[var(--nl-yellow)] text-[var(--nl-green-deep)] font-bold'
                    : 'text-[var(--nl-cream)]/85 hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
                {tab.id === 'ORDERS' && pendingCount > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold tabular-nums">
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main className="relative z-10 max-w-7xl mx-auto px-4 py-6">
        {activeTab === 'ORDERS' && (
          <LiveOrdersBoard
            orders={orders}
            staffCalls={staffCalls}
            role={user.role}
            onRefresh={() => loadWorkspaceData(user)}
            onOrderUpdated={(updated) =>
              setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)))
            }
            onCallAcked={(acked) =>
              setStaffCalls((prev) => prev.map((c) => (c.id === acked.id ? acked : c)))
            }
          />
        )}

        {activeTab === 'POS' && catalog && (user.role === 'CASHIER' || user.role === 'OWNER') && (
          <CashierPosTab
            catalog={catalog}
            tables={tables}
            closes={closes}
            onOrderCreated={(created) =>
              setOrders((prev) => (prev.some((o) => o.id === created.id) ? prev : [created, ...prev]))
            }
            onRegisterClosed={(close) => setCloses((prev) => [close, ...prev])}
          />
        )}

        {activeTab === 'REPORTS' && (user.role === 'CASHIER' || user.role === 'OWNER') && (
          <ReportsTab />
        )}

        {activeTab === 'MENU' && catalog && user.role === 'OWNER' && (
          <MenuManagerTab
            catalog={catalog}
            onCatalogChanged={() => loadWorkspaceData(user)}
          />
        )}

        {activeTab === 'TABLES' && user.role === 'OWNER' && (
          <TablesQrTab
            tables={tables}
            onTablesChanged={() => loadWorkspaceData(user)}
            onOpenTestTable={(url) => onBackToMenu(url)}
          />
        )}

        {activeTab === 'SETTINGS' && catalog && user.role === 'OWNER' && (
          <SettingsUsersTab
            outlet={catalog.outlet}
            categories={catalog.categoryMetas}
            users={users}
            auditLogs={auditLogs}
            currentUserId={user.id}
            onOutletUpdated={(nextOutlet: OutletInfo) =>
              setCatalog((prev) => (prev ? { ...prev, outlet: nextOutlet } : prev))
            }
            onUsersUpdated={() => loadWorkspaceData(user)}
          />
        )}
      </main>
    </div>
  );
}
