import { AlertTriangle, ChevronRight, MapPin } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { MrlBadge } from './Badges';

export function AgronomistHome({ plots, onSelectPlot }) {
  const { t } = useLanguage();

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
          {t('selectPlotHeader')} ({plots.length})
        </h2>
      </div>

      <div className="space-y-2.5">
        {plots.map((plot) => {
          const flagged = plot.recheck_requested;
          return (
            <button
              key={plot.id}
              onClick={() => onSelectPlot(plot)}
              className={`w-full text-left rounded-2xl p-4 border transition shadow-sm flex items-center justify-between gap-3 ${
                flagged
                  ? 'bg-red-50/70 border-2 border-red-500'
                  : 'bg-white border-slate-200 hover:border-[#14532D]'
              }`}
            >
              <div className="space-y-1.5 min-w-0 flex-1">
                {flagged && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-600 text-white text-[11px] font-extrabold">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>{t('recheckBadge')}</span>
                  </div>
                )}
                <div className="font-extrabold text-base text-slate-900 truncate">{plot.name}</div>
                <div className="text-xs text-slate-600 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#14532D] shrink-0" />
                  <span className="truncate">
                    {plot.crop} • {plot.region}
                  </span>
                </div>
                {flagged && plot.recheck_note && (
                  <div className="text-xs font-bold text-red-800 bg-red-100/80 rounded-lg px-2.5 py-1.5">
                    {t('notePrefix')}: "{plot.recheck_note}"
                  </div>
                )}
                <div className="flex items-center gap-2 pt-0.5 flex-wrap">
                  <MrlBadge risk={plot.latest_mrl_risk} compact />
                  <span className="text-[11px] font-bold text-slate-500">
                    {t('harvestLabel')}: {plot.latest_harvest_days} {t('daysUnit')} •{' '}
                    {t('safeExportLabel')}: {plot.latest_safe_export_date}
                  </span>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
