import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, HelpCircle, LogOut, Repeat, WifiOff, X } from 'lucide-react';
import { useLanguage } from './i18n/LanguageContext';
import { LoginScreen } from './components/LoginScreen';
import { AgronomistHome } from './components/AgronomistHome';
import { InspectionWizard } from './components/InspectionWizard';
import { ManagerDashboard } from './components/ManagerDashboard';
import { AddPlotModal } from './components/AddPlotModal';
import { SprayPhiModal } from './components/SprayPhiModal';
import { KawaiiBotanicalBg, SaakshinLogo } from './components/KawaiiDoodles';
import {
  apiFetch,
  clearStoredUser,
  dataUrlToBlob,
  getStoredUser,
  saveStoredUser,
  setUnauthorizedHandler,
  uploadPhotoAsset,
} from './utils/api';
import { haptics } from './utils/haptics';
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
  const [showAddPlot, setShowAddPlot] = useState(false);
  const [showSprayCheck, setShowSprayCheck] = useState(false);
  const [showTour, setShowTour] = useState(() => {
    try {
      return localStorage.getItem('saakshin_tour_dismissed_v1') !== '1';
    } catch {
      return true;
    }
  });
  const [switchingRole, setSwitchingRole] = useState(false);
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
            // keep photo_path as-is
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
      haptics.success();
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
    haptics.tap();
    const nextOffline = !isOffline;
    setIsOffline(nextOffline);

    if (!nextOffline) {
      await syncPendingQueue();
      await fetchPlots(false);
    }
  }

  async function handleExportCsv() {
    haptics.tap();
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
      haptics.success();
    } catch {
      haptics.warn();
      showToast('Failed to export compliance CSV.', true);
    }
  }

  const isDemoUser =
    user?.email === 'ramesh@saakshin.in' || user?.email === 'anjali@saakshin.in';

  async function handleSwitchDemoRole() {
    if (!isDemoUser || switchingRole) return;
    haptics.tap();
    setSwitchingRole(true);
    const targetEmail =
      user.role === 'agronomist' ? 'anjali@saakshin.in' : 'ramesh@saakshin.in';
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ email: targetEmail, pin: '1234' }),
      });
      if (!res.ok) throw new Error('Switch failed');
      const nextUser = await res.json();
      saveStoredUser(nextUser);
      setActivePlot(null);
      setIsOffline(typeof navigator !== 'undefined' ? !navigator.onLine : false);
      setUser(nextUser);
      haptics.success();
      showToast(`Switched to ${nextUser.name} (${nextUser.role})`);
    } catch {
      haptics.warn();
      showToast('Could not switch role while offline.', true);
    } finally {
      setSwitchingRole(false);
    }
  }

  function dismissTour() {
    setShowTour(false);
    try {
      localStorage.setItem('saakshin_tour_dismissed_v1', '1');
    } catch {
      // ignore
    }
  }

  async function handleLogout() {
    haptics.tap();
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore offline logout
    }
    clearStoredUser();
    setUser(null);
    setActivePlot(null);
    setPlots([]);
    setIsOffline(typeof navigator !== 'undefined' ? !navigator.onLine : false);
  }

  if (!user) {
    return <LoginScreen onLogin={setUser} />;
  }

  const isManager = user.role === 'manager';
  const containerWidth = isManager ? 'max-w-5xl' : 'max-w-xl';

  return (
    <div className="relative min-h-screen bg-[#FAF6EE] pb-12 overflow-x-hidden">
      <KawaiiBotanicalBg />

      <header className="sticky top-0 z-30 bg-[#2E4735] text-white border-b-2 border-[#203325] shadow-sm">
        <div className={`${containerWidth} mx-auto px-3.5 py-2.5 flex items-center justify-between gap-2`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <SaakshinLogo className="w-9 h-9 shrink-0 rounded-xl border border-[#1D3222]" />
            <div className="min-w-0">
              <div className="font-black text-sm sm:text-base tracking-tight truncate leading-none">
                {isManager ? 'Saakshin · Export Desk' : t('appName')}
              </div>
              <div className="text-[11px] font-semibold text-[#D8F5CC] truncate mt-0.5">
                {user.name} · {user.role}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isManager ? (
              <>
                <select
                  aria-label="Language"
                  value={langCode}
                  onChange={(e) => {
                    haptics.tap();
                    setLanguage(e.target.value);
                  }}
                  className="bg-[#233829] border border-[#5D7C65] rounded-full px-2.5 py-1 text-xs font-bold text-white focus:outline-none max-w-[125px] cursor-pointer"
                >
                  {languages.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={handleToggleOffline}
                  className={`px-2.5 py-1 rounded-full text-xs font-black border-2 border-[#1D3222] flex items-center gap-1.5 transition-transform active:scale-95 ${
                    isOffline
                      ? 'bg-amber-200 text-amber-950'
                      : 'bg-[#A7E399] text-[#1D3222]'
                  }`}
                >
                  <span>{isOffline ? t('offline') : t('online')}</span>
                  {pendingCount > 0 && (
                    <span className="px-1.5 rounded-full bg-[#243B2A] text-white text-[10px]">
                      {pendingCount}
                    </span>
                  )}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleExportCsv}
                className="kawaii-btn px-3 py-1.5 bg-[#A7E399] hover:bg-[#96DB86] text-[#1D3222] text-xs font-black flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                haptics.tap();
                setShowTour((v) => !v);
              }}
              title="Judge Quick-Tour"
              className="p-2 rounded-xl bg-[#233829] hover:bg-[#1A2B1F] border border-[#5D7C65] text-[#D8F5CC] transition-colors"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            {isDemoUser && (
              <button
                type="button"
                disabled={switchingRole}
                onClick={handleSwitchDemoRole}
                title="Switch Demo Role"
                className="px-2.5 py-1.5 rounded-xl bg-[#233829] hover:bg-[#1A2B1F] border border-[#5D7C65] text-[#D8F5CC] text-[11px] font-black flex items-center gap-1 transition-colors"
              >
                <Repeat className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {isManager ? 'Field View' : 'Manager View'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleLogout}
              title="Logout"
              className="p-2 rounded-xl bg-[#233829] hover:bg-[#1A2B1F] border border-[#5D7C65] text-white transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className={`relative z-10 ${containerWidth} mx-auto px-3.5 pt-4 space-y-3.5`}>
        {showTour && (
          <div className="kawaii-card-sm bg-[#FFF9ED] border-[#F59E0B] p-3.5 space-y-2 animate-pop-in">
            <div className="flex items-start justify-between gap-2">
              <div className="text-xs font-black text-[#243B2A]">
                {isManager
                  ? 'Judge Quick-Tour · Export Manager Desk'
                  : 'Judge Quick-Tour · Field Agronomist Flow'}
              </div>
              <button
                type="button"
                onClick={dismissTour}
                className="p-1 rounded-lg hover:bg-amber-200/60 text-[#526B58]"
                aria-label="Dismiss tour"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="text-[11px] font-semibold text-[#425A48] leading-relaxed">
              {isManager ? (
                <>
                  <b>1)</b> Inspect <b>₹ Export Value at Risk</b> &amp; click any map pin.{' '}
                  <b>2)</b> Tap <b>Dossier</b> on <b>PLOT-12</b> to view GPS proof, sample crop
                  photo, scannable QR Lot Passport &amp; Print Certificate.{' '}
                  <b>3)</b> Tap <b>Re-Check</b>, then switch to <b>Field View</b> to see it pinned!
                </>
              ) : (
                <>
                  <b>1)</b> Tap <b>PLOT-12</b> → <b>Continue to Voice Log</b> → tap{' '}
                  <b>Marathi · Sulfur 12d</b> to trigger an EU MRL Hold.{' '}
                  <b>2)</b> Use <b>Voice Edit</b> (`6t, 25d`) to clear it, then <b>Confirm &amp; Log</b>.{' '}
                  <b>3)</b> Toggle <b>Offline</b>, log <b>PLOT-19</b>, and toggle <b>Online</b> to
                  watch auto-sync!
                </>
              )}
            </div>
          </div>
        )}
        {!isManager && (isOffline || pendingCount > 0) && (
          <div className="kawaii-card-sm bg-amber-100 border-amber-400 p-3 flex items-center justify-between gap-2 animate-pop-in">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>{isOffline ? t('offlineBanner') : t('pendingSyncBanner')}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                setShowSyncDrawer(true);
              }}
              className="kawaii-btn shrink-0 px-3 py-1 bg-[#2E4735] text-[#D8F5CC] text-xs font-bold"
            >
              {t('pendingSyncPill')} ({pendingCount})
            </button>
          </div>
        )}

        {!isManager ? (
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
            <AgronomistHome
              plots={plots}
              onSelectPlot={setActivePlot}
              onOpenAddPlot={() => setShowAddPlot(true)}
              onOpenSprayCheck={() => setShowSprayCheck(true)}
            />
          )
        ) : (
          <ManagerDashboard
            plots={plots}
            onRefreshPlots={() => fetchPlots(false)}
            onToast={showToast}
            onOpenAddPlot={() => setShowAddPlot(true)}
            onOpenSprayCheck={() => setShowSprayCheck(true)}
          />
        )}
      </main>

      <AddPlotModal
        open={showAddPlot}
        onClose={() => setShowAddPlot(false)}
        onCreated={async (created) => {
          await fetchPlots(false);
          showToast(`Registered ${created.id} (${created.name})`);
        }}
      />

      <SprayPhiModal open={showSprayCheck} onClose={() => setShowSprayCheck(false)} />

      {showSyncDrawer && (
        <div className="fixed inset-0 z-50 bg-[#1B2B1F]/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="kawaii-card bg-[#FAF6EE] w-full max-w-lg max-h-[75vh] flex flex-col overflow-hidden animate-pop-in">
            <div className="bg-white px-4 py-3 border-b-2 border-[#2E4735] flex items-center justify-between">
              <h3 className="font-black text-sm text-[#243B2A]">
                {t('pendingSyncDrawerTitle')} ({pendingCount})
              </h3>
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  setShowSyncDrawer(false);
                }}
                className="kawaii-btn px-3 py-1 bg-white text-[#243B2A] font-bold text-xs"
              >
                {t('closeLabel')}
              </button>
            </div>
            <div className="p-4 space-y-2.5 overflow-y-auto">
              {getQueue().length === 0 ? (
                <div className="text-xs font-bold text-[#526B58] text-center py-6">
                  {t('noPendingItems')}
                </div>
              ) : (
                getQueue().map((item, idx) => (
                  <div key={idx} className="kawaii-card-sm p-3 flex items-start gap-3 bg-white">
                    {item.photo_path && (
                      <img
                        src={item.photo_path}
                        alt="Queued"
                        className="w-12 h-12 rounded-xl object-cover border-2 border-[#2E4735] shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-black text-[#2E7D32]">{item.plot_id}</span>
                        <span className="font-mono text-[10px] text-[#647A6A]">
                          {(item.recorded_at || '').slice(0, 16).replace('T', ' ')}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-[#243B2A]">
                        {item.crop_issue} · {item.spray_advised}
                      </div>
                      {item.transcript && (
                        <div className="text-[11px] italic text-[#526B58] truncate">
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
          className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-50 max-w-sm w-[92%] px-4 py-3 border-2 border-[#2E4735] rounded-2xl shadow-[0_4px_0_#2E4735] text-xs font-black animate-pop-in ${
            toast.isAmber ? 'bg-amber-200 text-amber-950' : 'bg-[#A7E399] text-[#1D3222]'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}

export default App;
