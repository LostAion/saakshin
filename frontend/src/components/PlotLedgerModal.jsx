import { Printer } from 'lucide-react';
import { GeoBadge, MrlBadge } from './Badges';

export function PlotLedgerModal({ plot, onClose }) {
  if (!plot) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center">
      <div
        id="print-audit-dossier"
        className="bg-slate-50 w-full max-w-lg max-h-[86vh] rounded-t-2xl sm:rounded-2xl flex flex-col overflow-hidden shadow-xl"
      >
        <div className="bg-white px-4 py-3 border-b border-slate-200 flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <h3 className="font-extrabold text-base text-slate-900 truncate">{plot.name}</h3>
            <p className="text-xs text-slate-600">
              {plot.crop} • {plot.region}
            </p>
            <p className="text-[11px] font-semibold text-slate-500">
              {plot.survey_no} • {plot.acreage ?? plot.area_acres} acres • GPS:{' '}
              {plot.lat?.toFixed(4)}, {plot.lng?.toFixed(4)}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 no-print">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-2.5 py-1.5 rounded-lg bg-[#14532D] text-white font-bold text-xs flex items-center gap-1"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Audit Dossier</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
            >
              Close
            </button>
          </div>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto">
          {(plot.inspections || []).map((insp) => (
            <div
              key={insp.id}
              className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-extrabold text-[#14532D]">
                    {(insp.created_at || '').split('T')[0]}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">
                    {insp.language}
                  </span>
                  {insp.synced_from_offline && (
                    <span className="text-[#14532D] font-bold">☁ Synced</span>
                  )}
                </div>
                <MrlBadge risk={insp.mrl_risk} compact />
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <GeoBadge status={insp.geo_status} label={insp.geo_label} />
                <span className="text-[11px] font-bold text-slate-500">
                  Safe Export: {insp.safe_export_date}
                  {insp.delay_days > 0 ? ` (+${insp.delay_days}d delay)` : ''}
                </span>
              </div>

              {insp.transcript && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 text-xs italic text-slate-800 space-y-2">
                  <div>"{insp.transcript}"</div>
                  {insp.audio_url && (
                    <audio controls src={insp.audio_url} className="w-full h-8 no-print" />
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5 text-xs">
                <div>
                  <span className="text-slate-500 font-bold">Issue:</span> {insp.crop_issue}
                </div>
                <div>
                  <span className="text-slate-500 font-bold">Stage:</span>{' '}
                  {insp.growth_stage || 'Pre-Harvest'}
                </div>
                <div>
                  <span className="text-slate-500 font-bold">Spray:</span> {insp.spray_advised}
                </div>
                <div>
                  <span className="text-slate-500 font-bold">Dosage:</span>{' '}
                  {insp.dosage || 'Standard label dose'}
                </div>
                <div>
                  <span className="text-slate-500 font-bold">Harvest:</span>{' '}
                  {insp.estimated_harvest_days} days (PHI: {insp.phi_days ?? 0}d)
                </div>
                <div>
                  <span className="text-slate-500 font-bold">Yield:</span>{' '}
                  {insp.projected_yield_tonnes} t ({insp.yield_grade})
                </div>
              </div>

              {insp.photo_path && (
                <img
                  src={insp.photo_path}
                  alt="Crop evidence"
                  className="w-full h-40 object-cover rounded-lg border border-slate-200"
                />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
