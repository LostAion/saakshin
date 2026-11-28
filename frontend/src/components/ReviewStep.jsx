import { useEffect, useRef, useState } from 'react';
import { Volume2, CheckCircle2, CalendarClock, Mic, Square } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { apiFetch } from '../utils/api';
import {
  applyVoiceCorrectionLocal,
  buildAdvisoryLocal,
  evaluatePhiAndMrlLocal,
} from '../utils/offlineAndMrl';
import { MrlBadge } from './Badges';

function parseFinite(val, fallback) {
  const n = Number(val);
  return Number.isFinite(n) && val !== '' ? n : fallback;
}

export function ReviewStep({ draft, isOffline, onConfirm, onBack }) {
  const { apiLanguage, langCode, t } = useLanguage();
  const [plotId, setPlotId] = useState(draft.plot_id);
  const [cropIssue, setCropIssue] = useState(draft.crop_issue);
  const [spray, setSpray] = useState(draft.spray_advised);
  const [dosage, setDosage] = useState(draft.dosage || 'Standard label dose');
  const [growthStage, setGrowthStage] = useState(draft.growth_stage || 'Pre-Harvest');
  const [harvestDays, setHarvestDays] = useState(draft.estimated_harvest_days);
  const [tonnes, setTonnes] = useState(draft.projected_yield_tonnes);
  const [grade, setGrade] = useState(draft.yield_grade || 'Grade A');
  const [isAmbiguous, setIsAmbiguous] = useState(Boolean(draft.is_ambiguous));
  const [updatedFields, setUpdatedFields] = useState([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [isVoiceEditing, setIsVoiceEditing] = useState(false);
  const [correcting, setCorrecting] = useState(false);
  const editRecRef = useRef(null);
  const editStreamRef = useRef(null);
  const editChunksRef = useRef([]);

  const numericHarvestDays = Math.max(0, Math.min(365, Math.round(parseFinite(harvestDays, 14))));
  const numericTonnes = Math.max(0, parseFinite(tonnes, 4.0));

  const phi = evaluatePhiAndMrlLocal(spray, numericHarvestDays);
  const mrl = { risk: phi.risk, reason: phi.reason };
  const safeDate = phi.safeDate;
  const delayDays = phi.delayDays;
  const phiReason = phi.reason;
  const advisory = buildAdvisoryLocal(
    plotId,
    spray,
    numericHarvestDays,
    safeDate,
    delayDays,
    apiLanguage
  );

  function speakSummary(customFields = null) {
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const f = customFields || {
        plotId,
        cropIssue,
        spray,
        harvestDays: numericHarvestDays,
        tonnes: numericTonnes,
        grade,
        risk: mrl.risk,
      };
      const utter = new SpeechSynthesisUtterance(
        `Logged ${f.plotId}, ${f.cropIssue}, ${f.spray}, harvest in ${f.harvestDays} days, ${f.tonnes} tonnes ${f.grade}. MRL risk is ${f.risk}.`
      );
      utter.lang = 'en-IN';
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore on headless browsers
    }
  }

  useEffect(() => {
    speakSummary();
    return () => {
      if ('speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
      if (editRecRef.current && editRecRef.current.state !== 'inactive') {
        editRecRef.current.onstop = null;
        try {
          editRecRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (editStreamRef.current) {
        editStreamRef.current.getTracks().forEach((tr) => tr.stop());
        editStreamRef.current = null;
      }
    };
  }, []);

  async function applyCorrectionText(correctionText) {
    setCorrecting(true);
    setFormError('');
    try {
      const currentInspection = {
        plot_id: plotId,
        crop_issue: cropIssue,
        spray_advised: spray,
        dosage,
        growth_stage: growthStage,
        estimated_harvest_days: numericHarvestDays,
        projected_yield_tonnes: numericTonnes,
        yield_grade: grade,
        mrl_risk: mrl.risk,
        language: apiLanguage,
      };

      let data;
      if (isOffline) {
        data = applyVoiceCorrectionLocal(currentInspection, correctionText, apiLanguage);
      } else {
        try {
          const res = await apiFetch('/api/inspect/correct', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              current_inspection: currentInspection,
              correction_text: correctionText,
              language: langCode,
            }),
          });
          if (!res.ok) throw new Error('Correction failed');
          data = await res.json();
        } catch {
          data = applyVoiceCorrectionLocal(currentInspection, correctionText, apiLanguage);
        }
      }

      if (data.action === 'confirm') {
        await handleSubmit();
        return;
      }

      const u = data.updated_inspection;
      setPlotId(u.plot_id);
      setCropIssue(u.crop_issue);
      setSpray(u.spray_advised);
      setDosage(u.dosage || dosage);
      setGrowthStage(u.growth_stage || growthStage);
      setHarvestDays(u.estimated_harvest_days);
      setTonnes(u.projected_yield_tonnes);
      setGrade(u.yield_grade);
      setUpdatedFields(data.updated_fields || []);
      speakSummary({
        plotId: u.plot_id,
        cropIssue: u.crop_issue,
        spray: u.spray_advised,
        harvestDays: u.estimated_harvest_days,
        tonnes: u.projected_yield_tonnes,
        grade: u.yield_grade,
        risk: u.mrl_risk,
      });
    } finally {
      setCorrecting(false);
    }
  }

  async function toggleVoiceEdit() {
    if (isVoiceEditing && editRecRef.current) {
      editRecRef.current.stop();
      setIsVoiceEditing(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined' || isOffline) {
      await applyCorrectionText('change yield to 6 tonnes and harvest in 25 days');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      editStreamRef.current = stream;
      editChunksRef.current = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) editChunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        editStreamRef.current = null;
        const mimeType = rec.mimeType || editChunksRef.current[0]?.type || 'audio/webm';
        const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(editChunksRef.current, { type: mimeType });
        const form = new FormData();
        form.append('file', blob, `correction.${ext}`);
        form.append('language', apiLanguage);
        form.append('plot_id', plotId);
        try {
          const stt = await apiFetch('/api/inspect/audio', { method: 'POST', body: form });
          if (!stt.ok) throw new Error('STT failed');
          const parsed = await stt.json();
          await applyCorrectionText(parsed.transcript || '');
        } catch {
          setFormError('Could not process voice edit audio. Please edit fields directly or retry.');
        }
      };
      rec.start();
      editRecRef.current = rec;
      setIsVoiceEditing(true);
    } catch {
      await applyCorrectionText('change yield to 6 tonnes and harvest in 25 days');
    }
  }

  async function handleSubmit() {
    setFormError('');
    if (!cropIssue.trim() || !spray.trim()) {
      setFormError('Crop issue and spray advised are required.');
      return;
    }
    if (numericHarvestDays < 0 || numericHarvestDays > 365 || numericTonnes < 0) {
      setFormError('Harvest days must be 0–365 and yield must be non-negative.');
      return;
    }
    setSaving(true);
    try {
      await onConfirm({
        plot_id: plotId.trim() || draft.plot_id,
        crop_issue: cropIssue.trim(),
        spray_advised: spray.trim(),
        dosage: dosage.trim() || 'Standard label dose',
        growth_stage: growthStage.trim() || 'Pre-Harvest',
        estimated_harvest_days: numericHarvestDays,
        projected_yield_tonnes: numericTonnes,
        yield_grade: grade,
        transcript: draft.transcript || '',
        language: apiLanguage,
        farmer_advisory_text: advisory,
        safe_export_date: safeDate,
        delay_days: delayDays,
      });
    } catch (err) {
      setFormError(err?.message || 'Failed to save inspection.');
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
          <div className="space-y-0.5">
            <div className="font-bold">
              {t('earliestSafeExport')}: {safeDate} —{' '}
              {delayDays > 0
                ? t('delayHarvestSuffix', { days: delayDays })
                : t('compliantSuffix')}
            </div>
            {phiReason && <div className="text-[11px] opacity-90">{phiReason}</div>}
          </div>
        </div>

        {formError && (
          <div className="rounded-xl bg-red-50 border border-red-300 px-3 py-2 text-xs font-bold text-red-700">
            {formError}
          </div>
        )}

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
              min="0"
              max="365"
              value={harvestDays}
              onChange={(e) => setHarvestDays(e.target.value)}
              className={`w-full rounded-lg px-2.5 py-2 text-sm font-semibold ${
                updatedFields.includes('estimated_harvest_days')
                  ? 'border-2 border-emerald-500 bg-emerald-50'
                  : 'border border-slate-300'
              }`}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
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
              {t('fieldGrowthStage')}
            </label>
            <input
              value={growthStage}
              onChange={(e) => setGrowthStage(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-semibold"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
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
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              {t('fieldDosage')}
            </label>
            <input
              value={dosage}
              onChange={(e) => setDosage(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-semibold"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              {t('fieldProjectedYield')}
            </label>
            <input
              type="number"
              min="0"
              step="0.1"
              value={tonnes}
              onChange={(e) => setTonnes(e.target.value)}
              className={`w-full rounded-lg px-2.5 py-2 text-sm font-semibold ${
                isAmbiguous
                  ? 'border-2 border-amber-500 bg-yellow-100 font-bold'
                  : updatedFields.includes('projected_yield_tonnes')
                  ? 'border-2 border-emerald-500 bg-emerald-50'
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

        {/* Hands-Free Voice Edit / Say 'Confirm' */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
          <button
            type="button"
            disabled={correcting}
            onClick={toggleVoiceEdit}
            className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
              isVoiceEditing
                ? 'bg-red-600 text-white border-red-600'
                : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
            }`}
          >
            {isVoiceEditing ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            <span>{isVoiceEditing ? t('voiceEditRecording') : t('voiceEditBtn')}</span>
          </button>

          <button
            type="button"
            disabled={correcting}
            onClick={() => applyCorrectionText('change yield to 6 tonnes and harvest in 25 days')}
            className="px-2.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-300 text-[11px] font-bold text-[#14532D]"
          >
            {t('voiceEditSimulate')}
          </button>
        </div>

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => speakSummary()}
            className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs flex items-center gap-1.5"
          >
            <Volume2 className="w-4 h-4" />
            <span>{t('readback')}</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSubmit}
            className="flex-1 py-2.5 px-4 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow disabled:opacity-60"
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
