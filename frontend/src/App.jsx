import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, LogOut, Sprout, WifiOff } from 'lucide-react';
import { useLanguage } from './i18n/LanguageContext';
import { LoginScreen } from './components/LoginScreen';
import { AgronomistHome } from './components/AgronomistHome';
import { InspectionWizard } from './components/InspectionWizard';
import { ManagerDashboard } from './components/ManagerDashboard';
import {
  apiFetch,
  clearStoredUser,
  dataUrlToBlob,
  getStoredUser,
  setUnauthorizedHandler,
  uploadPhotoAsset,
} from './utils/api';
import {
  getCachedPlots,
  getQueue,
  saveCachedPlots,
  saveQueue,
} from './utils/offlineAndMrl';

export function App() {
  const { langCode, setLanguage, languages, t } = useLanguage();
  const [user, setUser] = useState(() => getStoredUser());
  const [plots, setPlots] = useState([]);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [pendingCount, setPendingCount] = useState(() => getQueue().length);
  const [activePlot, setActivePlot] = useState(null);
  const [showSyncDrawer, setShowSyncDrawer] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((msg, isAmber = false) => {
    setToast({ msg, isAmber });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearStoredUser();
      setUser(null);
      setActivePlot(null);
      showToast('Session expired. Please sign in again.', true);
    });
    return () => {
      setUnauthorizedHandler(null);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [showToast]);

  const fetchPlots = useCallback(
    async (offlineOverride = isOffline) => {
      if (!offlineOverride) {
        try {
          const res = await apiFetch('/api/plots');
          if (res.ok) {
            const data = await res.json();
            setPlots(data);
            saveCachedPlots(data);
            return;
          }
        } catch {
          // fallback to cache
        }
      }
      const cached = getCachedPlots();
      if (cached.length > 0) setPlots(cached);
    },
    [isOffline]
  );

  const syncPendingQueue = useCallback(async () => {
    const queue = getQueue();
    if (queue.length === 0) return;

    const remaining = [];
    let synced = 0;
    for (const item of queue) {
      try {
        let payload = item;
        if (item.photo_path && item.photo_path.startsWith('data:image/')) {
          try {
            const uploaded = await uploadPhotoAsset(dataUrlToBlob(item.photo_path), 'crop.jpg');
            payload = { ...item, photo_path: uploaded.url };
          } catch {
            // keep photo_path as-is or fail to remaining if offline
          }
        }
        const res = await apiFetch('/api/inspections', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, synced_from_offline: true }),
        });
        if (!res.ok) throw new Error('Sync failed');
        synced++;
      } catch {
        remaining.push(item);
      }
    }
    saveQueue(remaining);
    setPendingCount(remaining.length);
    if (synced > 0) {
      showToast(`Auto-synced ${synced} offline inspection(s) to SQLite Ledger!`);
    }
  }, [showToast]);

  useEffect(() => {
    if (!user) return;
    if (!isOffline) {
      apiFetch('/api/auth/me').catch(() => {});
      syncPendingQueue().then(() => fetchPlots(false));
    } else {
      fetchPlots(true);
    }
  }, [user]);

  useEffect(() => {
    function handleBrowserOnline() {
      setIsOffline(false);
      if (user) {
        syncPendingQueue().then(() => fetchPlots(false));
      }
    }
    function handleBrowserOffline() {
      setIsOffline(true);
    }
    window.addEventListener('online', handleBrowserOnline);
    window.addEventListener('offline', handleBrowserOffline);
    return () => {
      window.removeEventListener('online', handleBrowserOnline);
      window.removeEventListener('offline', handleBrowserOffline);
    };
  }, [user, syncPendingQueue, fetchPlots]);

  async function handleToggleOffline() {
    const nextOffline = !isOffline;
    setIsOffline(nextOffline);

    if (!nextOffline) {
      await syncPendingQueue();
      await fetchPlots(false);
    }
  }

  async function handleExportCsv() {
    try {
      const res = await apiFetch('/api/export/csv');
      if (!res.ok) throw new Error('CSV export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'saakshin_traceability_export.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      showToast('Failed to export compliance CSV.', true);
    }
  }

  async function handleLogout() {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore offline logout
    }
    clearStoredUser();
    setUser(null);
    setActivePlot(null);
  }

  if (!user) {
    return <LoginScreen onLogin={setUser} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-10">
      {user.role === 'agronomist' ? (
        <header className="sticky top-0 z-30 bg-[#14532D] text-white shadow-md">
          <div className="max-w-lg mx-auto px-3 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Sprout className="w-5 h-5 shrink-0" />
              <span className="font-black text-base tracking-tight truncate">{t('appName')}</span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <select
                aria-label="Language"
                value={langCode}
                onChange={(e) => setLanguage(e.target.value)}
                className="bg-[#166534] border border-white/25 rounded-full px-2.5 py-1 text-xs font-bold text-white focus:outline-none max-w-[125px]"
              >
                {languages.map((l) => (
                  <option key={l.code} value={l.code} className="text-slate-900">
                    {l.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleToggleOffline}
                className={`px-2.5 py-1 rounded-full text-xs font-extrabold border flex items-center gap-1.5 ${
                  isOffline
                    ? 'bg-amber-100 text-amber-900 border-amber-400'
                    : 'bg-emerald-100 text-emerald-900 border-emerald-300'
                }`}
              >
                <span>{isOffline ? t('offline') : t('online')}</span>
                {pendingCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-amber-700 text-white text-[10px]">
                    {pendingCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={handleLogout}
                title="Logout"
                className="p-1.5 rounded-lg bg-[#166534] hover:bg-emerald-800 text-white"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>
      ) : (
        <header className="sticky top-0 z-30 bg-[#14532D] text-white shadow-md">
          <div className="max-w-lg mx-auto px-3 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Sprout className="w-5 h-5 shrink-0" />
              <span className="font-black text-sm sm:text-base truncate">
                Saakshin — Export Desk
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-2.5 py-1.5 rounded-lg bg-white text-[#14532D] text-xs font-extrabold flex items-center gap-1 shadow-sm"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>

              <button
                type="button"
                onClick={handleLogout}
                title="Logout"
                className="p-1.5 rounded-lg bg-[#166534] hover:bg-emerald-800 text-white"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>
      )}

      <main className="max-w-lg mx-auto px-3 pt-3 space-y-3">
        {user.role === 'agronomist' && (isOffline || pendingCount > 0) && (
          <div className="bg-amber-50 border-2 border-amber-500 rounded-xl p-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>{isOffline ? t('offlineBanner') : t('pendingSyncBanner')}</span>
            </div>
            <button
              type="button"
              onClick={() => setShowSyncDrawer(true)}
              className="shrink-0 px-2.5 py-1 rounded-full bg-amber-700 hover:bg-amber-800 text-white text-xs font-extrabold cursor-pointer"
            >
              {t('pendingSyncPill')} ({pendingCount})
            </button>
          </div>
        )}

        {user.role === 'agronomist' ? (
          activePlot ? (
            <InspectionWizard
              plot={activePlot}
              user={user}
              isOffline={isOffline}
              onQueueUpdated={setPendingCount}
              onCompleted={() => fetchPlots(isOffline)}
              onCancel={() => setActivePlot(null)}
            />
          ) : (
            <AgronomistHome plots={plots} onSelectPlot={setActivePlot} />
          )
        ) : (
          <ManagerDashboard
            plots={plots}
            onRefreshPlots={() => fetchPlots(false)}
            onToast={showToast}
          />
        )}
      </main>

      {showSyncDrawer && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center">
          <div className="bg-slate-50 w-full max-w-lg max-h-[75vh] rounded-t-2xl sm:rounded-2xl flex flex-col overflow-hidden shadow-xl">
            <div className="bg-white px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-extrabold text-sm text-slate-900">
                {t('pendingSyncDrawerTitle')} ({pendingCount})
              </h3>
              <button
                type="button"
                onClick={() => setShowSyncDrawer(false)}
                className="px-3 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold text-xs"
              >
                {t('closeLabel')}
              </button>
            </div>
            <div className="p-4 space-y-2.5 overflow-y-auto">
              {getQueue().length === 0 ? (
                <div className="text-xs text-slate-500 text-center py-6">{t('noPendingItems')}</div>
              ) : (
                getQueue().map((item, idx) => (
                  <div
                    key={idx}
                    className="bg-white rounded-xl border border-slate-200 p-3 flex items-start gap-3"
                  >
                    {item.photo_path && (
                      <img
                        src={item.photo_path}
                        alt="Queued"
                        className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-extrabold text-[#14532D]">{item.plot_id}</span>
                        <span className="text-[10px] text-slate-400">
                          {(item.recorded_at || '').slice(0, 16).replace('T', ' ')}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-slate-700">
                        {item.crop_issue} • {item.spray_advised}
                      </div>
                      {item.transcript && (
                        <div className="text-[11px] italic text-slate-500 truncate">
                          "{item.transcript}"
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-50 max-w-sm w-[92%] px-4 py-3 rounded-xl shadow-lg text-sm font-bold text-white ${
            toast.isAmber ? 'bg-amber-600' : 'bg-[#14532D]'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}

export default App;
