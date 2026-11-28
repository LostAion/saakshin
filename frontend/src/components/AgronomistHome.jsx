import { useState } from 'react';
import { AlertTriangle, ChevronRight, FlaskConical, MapPin, Plus, Search } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { haptics } from '../utils/haptics';
import { MrlBadge } from './Badges';
import { SaakshinLogo } from './KawaiiDoodles';

export function AgronomistHome({ plots, onSelectPlot, onOpenAddPlot, onOpenSprayCheck }) {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');

  const filtered = plots.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      p.id.toLowerCase().includes(q) ||
      p.name.toLowerCase().includes(q) ||
      p.crop.toLowerCase().includes(q) ||
      p.region.toLowerCase().includes(q) ||
      p.survey_no.toLowerCase().includes(q)
    );
  });

  const recheckCount = plots.filter((p) => p.recheck_requested).length;

  return (
    <div className="space-y-3.5 animate-slide-up">
      {/* Quick Action Bar */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => {
            haptics.tap();
            onOpenSprayCheck();
          }}
          className="kawaii-btn bg-[#A7E399] hover:bg-[#96DB86] px-3 py-2.5 flex items-center justify-center gap-1.5 text-xs font-black text-[#1D3222]"
        >
          <FlaskConical className="w-4 h-4 shrink-0" />
          <span>Safe-Spray Check</span>
        </button>
        <button
          type="button"
          onClick={() => {
            haptics.tap();
            onOpenAddPlot();
          }}
          className="kawaii-btn bg-white hover:bg-[#F4FAEF] px-3 py-2.5 flex items-center justify-center gap-1.5 text-xs font-black text-[#243B2A]"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Register Plot</span>
        </button>
      </div>

      {/* Header */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <h2 className="text-xs font-black uppercase tracking-wider text-[#526B58]">
          {t('selectPlotHeader')} ({filtered.length})
        </h2>
        {recheckCount > 0 && (
          <span className="text-[11px] font-black px-2.5 py-0.5 bg-rose-100 text-rose-900 border-2 border-rose-400 rounded-full animate-pulse">
            {recheckCount} Re-Check
          </span>
        )}
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-[#647A6A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search plot, farm, crop, or survey no..."
          className="kawaii-input w-full pl-9 pr-3 py-2.5 text-xs font-semibold"
        />
      </div>

      {/* Plot Cards */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="kawaii-card p-6 text-center space-y-2">
            <SaakshinLogo className="w-14 h-14 mx-auto" />
            <div className="text-xs font-bold text-[#526B58]">
              No matching plots found. Tap "Register Plot" above to add a farm.
            </div>
          </div>
        ) : (
          filtered.map((plot, index) => {
            const flagged = plot.recheck_requested;
            return (
              <button
                key={plot.id}
                onClick={() => {
                  haptics.tap();
                  onSelectPlot(plot);
                }}
                style={{ animationDelay: `${Math.min(index * 45, 220)}ms` }}
                className={`kawaii-btn w-full text-left p-4 flex items-center justify-between gap-3 animate-slide-up ${
                  flagged ? 'bg-rose-50 hover:bg-rose-100/70' : 'bg-white hover:bg-[#FAFDF8]'
                }`}
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[11px] font-black px-2 py-0.5 bg-[#243B2A] text-[#D8F5CC] rounded-full">
                      {plot.id}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-[#5C7262]">
                      {plot.survey_no} · {plot.acreage} ac
                    </span>
                    {flagged && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black">
                        <AlertTriangle className="w-3 h-3" />
                        <span>{t('recheckBadge')}</span>
                      </span>
                    )}
                  </div>

                  <div className="font-black text-base text-[#243B2A] truncate">{plot.name}</div>

                  <div className="text-xs font-semibold text-[#526B58] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#3D6E4B] shrink-0" />
                    <span className="truncate">
                      {plot.crop} · {plot.region}
                    </span>
                  </div>

                  {flagged && plot.recheck_note && (
                    <div className="text-xs font-bold text-rose-950 bg-rose-100 border border-rose-300 rounded-xl px-2.5 py-1.5">
                      {t('notePrefix')}: "{plot.recheck_note}"
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-0.5 flex-wrap">
                    <MrlBadge risk={plot.latest_mrl_risk} compact />
                    <span className="font-mono text-[11px] font-bold text-[#526B58]">
                      {t('harvestLabel')}: {plot.latest_harvest_days}d · {t('safeExportLabel')}:{' '}
                      {plot.latest_safe_export_date}
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-[#2E4735] shrink-0" />
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
