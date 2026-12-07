import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  History,
  Home,
  LogIn,
  Package,
  ReceiptText,
  Settings as SettingsIcon,
  ShoppingCart,
  UserCheck,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  Bill,
  Customer,
  HeldBill,
  Payment,
  Product,
  Settings,
  Shop,
  StockMovement,
  SyncOutboxItem,
} from './types/domain';
import {
  exportSnapshotForCloud,
  loadAllShopData,
  markOutboxSynced,
  restoreSnapshotFromCloud,
  saveShopAndSettings,
} from './db/billeaseDb';
import { fetchCloudSnapshot, pushCloudSnapshot } from './services/cloudSync';
import { useAuth } from './contexts/AuthContext';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import { getTranslations } from './utils/i18n';
import { OnboardingView } from './components/OnboardingView';
import { DashboardView } from './components/DashboardView';
import { BillingView } from './components/BillingView';
import { ProductsView } from './components/ProductsView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { BillHistoryView } from './components/BillHistoryView';
import { CustomersView } from './components/CustomersView';

type ActiveRoute =
  | 'home'
  | 'billing'
  | 'products'
  | 'reports'
  | 'settings'
  | 'history'
  | 'customers';

export default function App() {
  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const { user, authLoading, authError, signInWithGoogle, signOutUser, getIdToken, clearAuthError } =
    useAuth();

  const [loading, setLoading] = useState(true);
  const [route, setRoute] = useState<ActiveRoute>('home');
  const [shop, setShop] = useState<Shop | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [syncOutbox, setSyncOutbox] = useState<SyncOutboxItem[]>([]);
  const [heldBills, setHeldBills] = useState<HeldBill[]>([]);
  const [syncBusy, setSyncBusy] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const hydratedUidRef = useRef<string | null>(null);

  const loadLocalState = useCallback(async () => {
    const data = await loadAllShopData();
    setShop(data.shop);
    setSettings(data.settings);
    setProducts(data.products);
    setCustomers(data.customers);
    setBills(data.bills);
    setPayments(data.payments);
    setStockMovements(data.stockMovements);
    setSyncOutbox(data.syncOutbox);
    setHeldBills(data.heldBills);
    return data;
  }, []);

  const pushLocalToCloud = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    if (!user) {
      return { ok: false, message: 'Sign in with Google to back up your shop data.' };
    }
    if (!isOnline) {
      return {
        ok: false,
        message: 'You are offline. Changes are saved on this device and will back up when online.',
      };
    }

    setSyncBusy(true);
    try {
      const token = await getIdToken();
      if (!token) {
        return { ok: false, message: 'Session expired. Please sign in with Google again.' };
      }
      const snapshot = await exportSnapshotForCloud();
      if (!snapshot) {
        return { ok: true, message: 'No shop profile to back up yet.' };
      }
      await pushCloudSnapshot(token, snapshot);
      await markOutboxSynced();
      await loadLocalState();
      setBannerError(null);
      return { ok: true, message: 'Shop backup synced to your account.' };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to sync backup right now. Data stays safe locally.';
      setBannerError(message);
      return { ok: false, message };
    } finally {
      setSyncBusy(false);
    }
  }, [user, isOnline, getIdToken, loadLocalState]);

  const refreshData = useCallback(async () => {
    const local = await loadLocalState();
    if (local.shop && user && isOnline) {
      void pushLocalToCloud();
    }
  }, [loadLocalState, user, isOnline, pushLocalToCloud]);

  useEffect(() => {
    loadLocalState().finally(() => setLoading(false));
  }, [loadLocalState]);

  // Restore from cloud on sign-in if local device is empty, or push local shop to cloud
  useEffect(() => {
    if (loading || authLoading || !isOnline) return;
    if (!user) {
      hydratedUidRef.current = null;
      return;
    }
    if (hydratedUidRef.current === user.uid) return;
    hydratedUidRef.current = user.uid;

    let cancelled = false;
    (async () => {
      setSyncBusy(true);
      try {
        const token = await getIdToken();
        if (!token || cancelled) return;

        const [localSnapshot, cloudSnapshot] = await Promise.all([
          exportSnapshotForCloud(),
          fetchCloudSnapshot(token),
        ]);
        if (cancelled) return;

        if (!localSnapshot && cloudSnapshot) {
          await restoreSnapshotFromCloud(cloudSnapshot);
          await loadLocalState();
          setBannerError(null);
        } else if (localSnapshot) {
          await pushCloudSnapshot(token, localSnapshot);
          await markOutboxSynced();
          await loadLocalState();
          setBannerError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setBannerError(
            err instanceof Error
              ? err.message
              : 'Could not sync your account backup right now. Offline billing continues normally.'
          );
        }
      } finally {
        if (!cancelled) setSyncBusy(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loading, authLoading, user, isOnline, getIdToken, loadLocalState]);

  const handleSignInWithGoogle = useCallback(async () => {
    setBannerError(null);
    clearAuthError();
    hydratedUidRef.current = null;
    await signInWithGoogle();
  }, [clearAuthError, signInWithGoogle]);

  const handleSignOut = useCallback(async () => {
    hydratedUidRef.current = null;
    await signOutUser();
  }, [signOutUser]);

  if (loading || authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-sm font-medium text-slate-600">Loading BillEase...</p>
      </div>
    );
  }

  const activeError = authError || bannerError;

  if (!shop || !settings) {
    return (
      <div>
        {activeError && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-2">
            <span>{activeError}</span>
            <button
              type="button"
              onClick={() => {
                setBannerError(null);
                clearAuthError();
              }}
              className="p-1 rounded hover:bg-amber-100"
              aria-label="Dismiss notice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        <OnboardingView
          signedInEmail={user?.email ?? null}
          authBusy={syncBusy}
          onSignInWithGoogle={handleSignInWithGoogle}
          onSave={async (newShop, newSettings) => {
            await saveShopAndSettings(newShop, newSettings);
            await refreshData();
            setRoute('home');
          }}
        />
      </div>
    );
  }

  const t = getTranslations(settings.language);

  const toggleLanguage = async () => {
    const nextLang = settings.language === 'en' ? 'te' : 'en';
    await saveShopAndSettings(
      { ...shop, language: nextLang },
      { ...settings, language: nextLang }
    );
    await refreshData();
  };

  const primaryTabs: Array<{
    id: ActiveRoute;
    label: string;
    Icon: typeof Home;
  }> = [
    { id: 'home', label: t.navHome, Icon: Home },
    { id: 'billing', label: t.navBilling, Icon: ShoppingCart },
    { id: 'products', label: t.navProducts, Icon: Package },
    { id: 'reports', label: t.navReports, Icon: BarChart3 },
    { id: 'settings', label: t.navSettings, Icon: SettingsIcon },
  ];

  const isMainTab = (id: ActiveRoute) =>
    id === 'home' || id === 'billing' || id === 'products' || id === 'reports' || id === 'settings';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-60 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="px-5 py-5 border-b border-slate-200 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="text-lg font-extrabold tracking-tight text-slate-900 font-display">
              BillEase
            </span>
            <p className="text-xs text-slate-500 mt-0.5 truncate">{shop.shopName}</p>
          </div>
          <button
            type="button"
            onClick={toggleLanguage}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-teal-800 whitespace-nowrap shrink-0"
            title="Switch Language (English / తెలుగు)"
          >
            {t.switchLanguageLabel}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {primaryTabs.map(({ id, label, Icon }) => {
            const active = route === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setRoute(id)}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-teal-50 text-teal-800 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}

          <div className="pt-3 mt-3 border-t border-slate-200 space-y-1">
            <button
              type="button"
              onClick={() => setRoute('history')}
              className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap ${
                route === 'history'
                  ? 'bg-teal-50 text-teal-800 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <ReceiptText className="w-4 h-4 shrink-0" />
              <span>{t.navHistory}</span>
            </button>
            <button
              type="button"
              onClick={() => setRoute('customers')}
              className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap ${
                route === 'customers'
                  ? 'bg-teal-50 text-teal-800 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>{t.navCustomers}</span>
            </button>
          </div>
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-2">
          {user ? (
            <button
              type="button"
              onClick={() => setRoute('settings')}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-teal-50 text-teal-900 text-xs font-medium flex items-center gap-2 hover:bg-teal-100 text-left"
              title="Manage account backup in Settings"
            >
              <UserCheck className="w-4 h-4 shrink-0 text-teal-700" />
              <span className="truncate">{user.email}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={syncBusy}
              onClick={handleSignInWithGoogle}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-60"
            >
              <LogIn className="w-3.5 h-3.5 text-teal-700" />
              <span>Sign in for Backup</span>
            </button>
          )}

          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={install}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
            >
              Install BillEase App
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-60 flex flex-col min-w-0">
        {/* Compact Mobile Top Header */}
        <header className="md:hidden sticky top-0 z-30 h-13 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 flex items-center justify-between">
          <span className="text-base font-bold text-slate-900 font-display whitespace-nowrap">
            BillEase
          </span>
          <div className="flex items-center gap-1">
            {!user && (
              <button
                type="button"
                onClick={handleSignInWithGoogle}
                className="min-h-[36px] px-2.5 rounded-lg bg-teal-700 text-white text-xs font-semibold whitespace-nowrap"
              >
                Sign In
              </button>
            )}
            <button
              type="button"
              onClick={toggleLanguage}
              className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-teal-800 whitespace-nowrap"
            >
              {t.switchLanguageLabel}
            </button>
            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={install}
                className="px-2.5 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold whitespace-nowrap"
              >
                Install
              </button>
            )}
            <button
              type="button"
              onClick={() => setRoute('history')}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Bill History"
            >
              <History className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setRoute('customers')}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Customers"
            >
              <Users className="w-4 h-4" />
            </button>
          </div>
        </header>

        {!isOnline && (
          <div className="bg-amber-600 text-white px-4 py-2 text-xs font-medium flex items-center justify-center gap-2">
            <WifiOff className="w-3.5 h-3.5" />
            <span>Offline Mode — Billing, inventory, and PDF receipts continue working locally.</span>
          </div>
        )}

        {activeError && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-2">
            <span>{activeError}</span>
            <button
              type="button"
              onClick={() => {
                setBannerError(null);
                clearAuthError();
              }}
              className="p-1 rounded hover:bg-amber-100"
              aria-label="Dismiss notice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 pb-24 md:pb-8">
          {route === 'home' && (
            <DashboardView
              shop={shop}
              language={settings.language}
              bills={bills}
              payments={payments}
              products={products}
              onCreateBill={() => setRoute('billing')}
              onAddProduct={() => setRoute('products')}
              onViewSales={() => setRoute('reports')}
              onViewInventory={() => setRoute('products')}
              onOpenHistory={() => setRoute('history')}
              onOpenCustomers={() => setRoute('customers')}
            />
          )}
          {route === 'billing' && (
            <BillingView
              shop={shop}
              settings={settings}
              language={settings.language}
              products={products}
              customers={customers}
              bills={bills}
              heldBills={heldBills}
              onDataChanged={refreshData}
              onGoToProducts={() => setRoute('products')}
              onGoToCustomers={() => setRoute('customers')}
            />
          )}
          {route === 'products' && (
            <ProductsView
              shop={shop}
              language={settings.language}
              products={products}
              stockMovements={stockMovements}
              onDataChanged={refreshData}
            />
          )}
          {route === 'reports' && (
            <ReportsView
              shop={shop}
              language={settings.language}
              bills={bills}
              payments={payments}
              products={products}
            />
          )}
          {route === 'settings' && (
            <SettingsView
              shop={shop}
              settings={settings}
              syncOutbox={syncOutbox}
              signedInEmail={user?.email ?? null}
              syncBusy={syncBusy}
              onSignInWithGoogle={handleSignInWithGoogle}
              onSignOut={handleSignOut}
              onSyncNow={pushLocalToCloud}
              onDataChanged={refreshData}
              onOpenCustomers={() => setRoute('customers')}
              onOpenHistory={() => setRoute('history')}
            />
          )}
          {route === 'history' && (
            <BillHistoryView
              shop={shop}
              settings={settings}
              bills={bills}
              payments={payments}
              customers={customers}
              onDataChanged={refreshData}
              onBack={() => setRoute('home')}
            />
          )}
          {route === 'customers' && (
            <CustomersView
              shop={shop}
              settings={settings}
              customers={customers}
              bills={bills}
              onDataChanged={refreshData}
              onBack={() => setRoute('home')}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (5 Tabs: Home, Billing, Products, Reports, Settings) */}
      {isMainTab(route) && (
        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 backdrop-blur-sm border-t border-slate-200 grid grid-cols-5 items-center">
          {primaryTabs.map(({ id, label, Icon }) => {
            const active = route === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setRoute(id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 px-1 ${
                  active ? 'text-teal-700' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-medium truncate max-w-full">{label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
