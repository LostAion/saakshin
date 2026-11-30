import { useEffect, useState } from 'react';
import { Download, LogOut, Sprout, WifiOff } from 'lucide-react';
import { LoginScreen } from './components/LoginScreen';
import { AgronomistHome } from './components/AgronomistHome';
import { InspectionWizard } from './components/InspectionWizard';
import { ManagerDashboard } from './components/ManagerDashboard';
import {
  getCachedPlots,
  getQueue,
  saveCachedPlots,
  saveQueue,
} from './utils/offlineAndMrl';

const LANGUAGES = ['Marathi', 'Hindi', 'Tamil', 'Kannada', 'Telugu', 'English'];

export function App() {
  const [user, setUser] = useState(null);
  const [plots, setPlots] = useState([]);
  const [language, setLanguage] = useState('Marathi');
  const [isOffline, setIsOffline] = useState(false);
  const [pendingCount, setPendingCount] = useState(() => getQueue().length);
  const [activePlot, setActivePlot] = useState(null);
  const [toast, setToast] = useState(null);

  function showToast(msg, isAmber = false) {
    setToast({ msg, isAmber });
    setTimeout(() => setToast(null), 3200);
  }

  async function fetchPlots(offlineOverride = isOffline) {
    if (!offlineOverride) {
      try {
        const res = await fetch('/api/plots');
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
  }

  useEffect(() => {
    if (user) {
      fetchPlots(isOffline);
    }
  }, [user]);

  async function handleToggleOffline() {
    const nextOffline = !isOffline;
    setIsOffline(nextOffline);

    if (!nextOffline) {
      const queue = getQueue();
      if (queue.length > 0) {
        const remaining = [];
        let synced = 0;
        for (const item of queue) {
          try {
            const res = await fetch('/api/inspections', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(item),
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
          showToast(`Auto-synced ${synced} offline inspection(s) to Export Ledger!`);
        }
      }
      await fetchPlots(false);
    }
  }

  function handleLogout() {
    setUser(null);
    setActivePlot(null);
  }

  if (!user) {
    return <LoginScreen onLogin={setUser} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-10">
      {/* Separate Role-Specific Top Bar */}
      {user.role === 'agronomist' ? (
        <header className="sticky top-0 z-30 bg-[#14532D] text-white shadow-md">
          <div className="max-w-lg mx-auto px-3 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sprout className="w-5 h-5" />
              <span className="font-black text-base tracking-tight">Saakshin</span>
            </div>

            <div className="flex items-center gap-2">
              <select
                aria-label="Language"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="bg-[#166534] border border-white/25 rounded-full px-2.5 py-1 text-xs font-bold text-white focus:outline-none"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l} className="text-slate-900">
                    {l}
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
                <span>{isOffline ? 'Offline' : 'Online'}</span>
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
              <a
                href="/api/export/csv"
                download="saakshin_traceability_export.csv"
                className="px-2.5 py-1.5 rounded-lg bg-white text-[#14532D] text-xs font-extrabold flex items-center gap-1 shadow-sm"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </a>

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
              <span>
                {isOffline
                  ? 'Offline Mode — saving inspections locally'
                  : 'Pending local inspections ready to sync'}
              </span>
            </div>
            <span className="shrink-0 px-2.5 py-1 rounded-full bg-amber-700 text-white text-xs font-extrabold">
              Pending Sync ({pendingCount})
            </span>
          </div>
        )}

        {user.role === 'agronomist' ? (
          activePlot ? (
            <InspectionWizard
              plot={activePlot}
              user={user}
              language={language}
              isOffline={isOffline}
              onQueueUpdated={setPendingCount}
              onCompleted={() => fetchPlots(isOffline)}
              onCancel={() => setActivePlot(null)}
            />
          ) : (
            <AgronomistHome plots={plots} onSelectPlot={setActivePlot} />
          )
        ) : (
          <ManagerDashboard plots={plots} onRefreshPlots={() => fetchPlots(false)} />
        )}
      </main>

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
