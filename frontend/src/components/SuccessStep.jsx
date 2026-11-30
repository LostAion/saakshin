import { CheckCircle2, MessageCircle, ArrowRight } from 'lucide-react';
import { GeoBadge } from './Badges';

export function SuccessStep({ result, onNextPlot }) {
  const waUrl = `https://wa.me/?text=${encodeURIComponent(result.advisoryText)}`;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-4 shadow-sm">
      <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-emerald-100 text-[#14532D]">
        <CheckCircle2 className="w-10 h-10" />
      </div>

      <div className="space-y-1">
        <h2 className="text-xl font-black text-slate-900">
          {result.queuedOffline ? 'Queued Offline' : 'Inspection Logged'}
        </h2>
        <p className="text-xs text-slate-600 font-medium">
          {result.queuedOffline
            ? 'Saved locally with photo & GPS. Will auto-sync when Online.'
            : 'Synced to Export Procurement Desk & Plot Ledger.'}
        </p>
      </div>

      {result.geoLabel && (
        <div>
          <GeoBadge status={result.geoStatus} label={result.geoLabel} />
        </div>
      )}

      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-left text-xs text-slate-800 space-y-1">
        <div className="font-extrabold text-[#14532D]">Vernacular Farmer Advisory:</div>
        <p className="leading-relaxed">{result.advisoryText}</p>
      </div>

      <a
        href={waUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow"
      >
        <MessageCircle className="w-4 h-4" />
        <span>Share Advisory to Farmer (WhatsApp)</span>
      </a>

      <button
        type="button"
        onClick={onNextPlot}
        className="w-full py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-sm flex items-center justify-center gap-2"
      >
        <span>Next Plot</span>
        <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  );
}
