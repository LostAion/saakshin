import { useEffect, useState } from 'react';
import { Volume2, CheckCircle2, CalendarClock } from 'lucide-react';
import {
  buildAdvisoryLocal,
  classifyMrlLocal,
  computeSafeExportDateLocal,
} from '../utils/offlineAndMrl';
import { MrlBadge } from './Badges';

export function ReviewStep({ draft, language, onConfirm, onBack }) {
  const [plotId, setPlotId] = useState(draft.plot_id);
  const [cropIssue, setCropIssue] = useState(draft.crop_issue);
  const [spray, setSpray] = useState(draft.spray_advised);
  const [harvestDays, setHarvestDays] = useState(draft.estimated_harvest_days);
  const [tonnes, setTonnes] = useState(draft.projected_yield_tonnes);
  const [grade, setGrade] = useState(draft.yield_grade || 'Grade A');
  const [isAmbiguous, setIsAmbiguous] = useState(Boolean(draft.is_ambiguous));
  const [saving, setSaving] = useState(false);

  const mrl = classifyMrlLocal(spray, Number(harvestDays) || 14);
  const { safeDate, delayDays } = computeSafeExportDateLocal(spray, Number(harvestDays) || 14);
  const advisory = buildAdvisoryLocal(
    plotId,
    spray,
    Number(harvestDays) || 14,
    safeDate,
    delayDays,
    language
  );

  function speakSummary() {
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(
        `Logged ${plotId}, ${cropIssue}, ${spray}, harvest in ${harvestDays} days, ${tonnes} tonnes ${grade}. MRL risk is ${mrl.risk}.`
      );
      utter.lang = 'en-IN';
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore on headless browsers
    }
  }

  useEffect(() => {
    speakSummary();
  }, []);

  async function handleSubmit() {
    setSaving(true);
    try {
      await onConfirm({
        plot_id: plotId.trim() || draft.plot_id,
        crop_issue: cropIssue.trim(),
        spray_advised: spray.trim(),
        estimated_harvest_days: Number(harvestDays) || 14,
        projected_yield_tonnes: Number(tonnes) || 4.0,
        yield_grade: grade,
        transcript: draft.transcript || '',
        language: draft.language || language,
        farmer_advisory_text: advisory,
        safe_export_date: safeDate,
        delay_days: delayDays,
      });
    } finally {
      setSaving(false);
    }
  }

  const options =
    draft.clarification_options && draft.clarification_options.length >= 2
      ? draft.clarification_options
      : [4.0, 40.0];

  return (
    <div className="space-y-3">
      {isAmbiguous && (
        <div className="bg-amber-50 border-2 border-amber-500 rounded-2xl p-3.5 space-y-2">
          <div className="text-xs font-extrabold text-amber-900">
            ⚠️ {draft.ambiguity_warning || 'High wind noise / ambiguous tonnage detected'}
          </div>
          <div className="text-xs font-bold text-slate-800">
            Did you mean {options[0]} tonnes or {options[1]} tonnes?
          </div>
          <div className="flex gap-2">
            {options.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  setTonnes(opt);
                  setIsAmbiguous(false);
                }}
                className="px-3 py-1.5 rounded-full bg-white border border-amber-500 text-xs font-extrabold text-amber-900 hover:bg-amber-100"
              >
                {opt.toFixed(1)} t
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Step 3 of 3 — Review & Confirm
          </div>
          <MrlBadge risk={mrl.risk} />
        </div>

        {/* PHI Safe Export Date Callout */}
        <div
          className={`rounded-xl px-3 py-2.5 border flex items-start gap-2 text-xs ${
            delayDays > 0
              ? 'bg-red-50 border-red-200 text-red-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <CalendarClock className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="font-bold">
            {delayDays > 0
              ? `Earliest Safe Export: ${safeDate} — delay harvest by ${delayDays} days to clear EU MRL`
              : `Earliest Safe Export: ${safeDate} — EU MRL compliant`}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">1. Plot ID</label>
            <input
              value={plotId}
              onChange={(e) => setPlotId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-semibold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              4. Harvest (Days)
            </label>
            <input
              type="number"
              value={harvestDays}
              onChange={(e) => setHarvestDays(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-semibold"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-500 mb-1">
            2. Crop Issue / Pest
          </label>
          <input
            value={cropIssue}
            onChange={(e) => setCropIssue(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-semibold"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-500 mb-1">
            3. Spray / Chemical Advised
          </label>
          <input
            value={spray}
            onChange={(e) => setSpray(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-semibold"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              5. Projected Yield (t)
            </label>
            <input
              type="number"
              step="0.1"
              value={tonnes}
              onChange={(e) => setTonnes(e.target.value)}
              className={`w-full rounded-lg px-2.5 py-2 text-sm font-semibold ${
                isAmbiguous
                  ? 'border-2 border-amber-500 bg-yellow-100 font-bold'
                  : 'border border-slate-300'
              }`}
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">Grade</label>
            <select
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-semibold bg-white"
            >
              <option value="Grade A">Grade A</option>
              <option value="Grade B">Grade B</option>
            </select>
          </div>
        </div>

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={speakSummary}
            className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs flex items-center gap-1.5"
          >
            <Volume2 className="w-4 h-4" />
            <span>Readback</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSubmit}
            className="flex-1 py-2.5 px-4 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{saving ? 'Logging...' : 'Confirm & Log'}</span>
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={onBack}
        className="text-xs font-bold text-slate-500 underline px-2 py-1"
      >
        ← Re-record Voice Note
      </button>
    </div>
  );
}
