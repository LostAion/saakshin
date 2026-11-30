import { useEffect, useState } from 'react';
import { Volume2, CheckCircle2, CalendarClock } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  buildAdvisoryLocal,
  classifyMrlLocal,
  computeSafeExportDateLocal,
} from '../utils/offlineAndMrl';
import { MrlBadge } from './Badges';

export function ReviewStep({ draft, onConfirm, onBack }) {
  const { apiLanguage, t } = useLanguage();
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
    apiLanguage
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
        language: apiLanguage,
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
          <div className="text-xs font-extrabold text-amber-900">⚠️ {t('windWarning')}</div>
          <div className="text-xs font-bold text-slate-800">
            {t('didYouMean', { a: options[0], b: options[1] })}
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
            {t('step3Title')}
          </div>
          <MrlBadge risk={mrl.risk} />
        </div>

        <div
          className={`rounded-xl px-3 py-2.5 border flex items-start gap-2 text-xs ${
            delayDays > 0
              ? 'bg-red-50 border-red-200 text-red-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <CalendarClock className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="font-bold">
            {t('earliestSafeExport')}: {safeDate} —{' '}
            {delayDays > 0
              ? t('delayHarvestSuffix', { days: delayDays })
              : t('compliantSuffix')}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              {t('fieldPlotId')}
            </label>
            <input
              value={plotId}
              onChange={(e) => setPlotId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-semibold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              {t('fieldHarvestEta')}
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
            {t('fieldCropIssue')}
          </label>
          <input
            value={cropIssue}
            onChange={(e) => setCropIssue(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-semibold"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-500 mb-1">
            {t('fieldSprayAdvised')}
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
              {t('fieldProjectedYield')}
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
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              {t('fieldGrade')}
            </label>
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
            <span>{t('readback')}</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSubmit}
            className="flex-1 py-2.5 px-4 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{saving ? t('logging') : t('confirmAndLog')}</span>
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={onBack}
        className="text-xs font-bold text-slate-500 underline px-2 py-1"
      >
        {t('reRecordVoice')}
      </button>
    </div>
  );
}
