import { useEffect, useRef, useState } from 'react';
import { Mic, Square, AlertTriangle } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { apiFetch } from '../utils/api';
import { parseOfflineText } from '../utils/offlineAndMrl';

const BAR_COUNT = 16;

function extensionForMime(mimeType) {
  const m = (mimeType || '').toLowerCase();
  if (m.includes('mp4') || m.includes('m4a')) return 'm4a';
  if (m.includes('ogg')) return 'ogg';
  if (m.includes('wav')) return 'wav';
  if (m.includes('mpeg') || m.includes('mp3')) return 'mp3';
  return 'webm';
}

export function VoiceStep({ plot, isOffline, onParsed, onBack }) {
  const { apiLanguage, t } = useLanguage();
  const [isRecording, setIsRecording] = useState(false);
  const [loading, setLoading] = useState(false);
  const [noiseWarning, setNoiseWarning] = useState('');
  const [bars, setBars] = useState(() => Array(BAR_COUNT).fill(15));

  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const startTimeRef = useRef(0);
  const audioCtxRef = useRef(null);
  const rafRef = useRef(null);
  const metricsRef = useRef({ rmsSum: 0, samples: 0, clippingFrames: 0 });

  function stopWaveform() {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setBars(Array(BAR_COUNT).fill(15));
  }

  useEffect(() => {
    return () => {
      stopWaveform();
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.onstop = null;
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
      }
    };
  }, []);

  function startWaveform(stream) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      audioCtxRef.current = ctx;

      const freqData = new Uint8Array(analyser.frequencyBinCount);
      const timeData = new Uint8Array(analyser.fftSize);
      metricsRef.current = { rmsSum: 0, samples: 0, clippingFrames: 0 };

      const tick = () => {
        analyser.getByteFrequencyData(freqData);
        analyser.getByteTimeDomainData(timeData);

        let sumSq = 0;
        let clipped = 0;
        for (let i = 0; i < timeData.length; i++) {
          const norm = (timeData[i] - 128) / 128;
          sumSq += norm * norm;
          if (Math.abs(norm) > 0.94) clipped++;
        }
        const rms = Math.sqrt(sumSq / timeData.length);
        metricsRef.current.rmsSum += rms;
        metricsRef.current.samples += 1;
        if (clipped > 4) metricsRef.current.clippingFrames += 1;

        const nextBars = Array.from({ length: BAR_COUNT }, (_, idx) => {
          const val = freqData[idx % freqData.length] || 0;
          return Math.max(14, Math.min(100, Math.round((val / 255) * 100)));
        });
        setBars(nextBars);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      // AudioContext optional
    }
  }

  async function toggleRecording() {
    if (isRecording && recorderRef.current) {
      recorderRef.current.stop();
      setIsRecording(false);
      stopWaveform();
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setNoiseWarning(t('simulateVoiceLabel'));
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      startTimeRef.current = Date.now();
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
        const durationMs = Date.now() - startTimeRef.current;
        const m = metricsRef.current;
        const avgRms = m.samples > 0 ? m.rmsSum / m.samples : 0.05;

        if (durationMs < 1200 || avgRms < 0.004 || m.clippingFrames > 25) {
          setNoiseWarning(t('windNoiseRetry'));
          return;
        }
        const mimeType = rec.mimeType || chunksRef.current[0]?.type || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        await handleAudioBlob(blob, mimeType);
      };
      rec.start();
      startWaveform(stream);
      recorderRef.current = rec;
      setIsRecording(true);
      setNoiseWarning('');
    } catch {
      setNoiseWarning(t('simulateVoiceLabel'));
    }
  }

  async function handleAudioBlob(blob, mimeType) {
    setLoading(true);
    try {
      if (isOffline) {
        onParsed(
          parseOfflineText(
            `${plot.id} routine field check, neem oil spray advised, harvest in 18 days, 5 tonnes Grade A.`,
            apiLanguage,
            plot.id
          )
        );
        return;
      }
      const ext = extensionForMime(mimeType);
      const form = new FormData();
      form.append('file', blob, `inspection.${ext}`);
      form.append('language', apiLanguage);
      form.append('plot_id', plot.id);
      const res = await apiFetch('/api/inspect/audio', { method: 'POST', body: form });
      if (!res.ok) throw new Error('Audio inspection failed');
      onParsed(await res.json());
    } catch {
      onParsed(
        parseOfflineText(
          `${plot.id} field note recorded, sulfur spray advised, harvest in 12 days, 4 tonnes Grade A.`,
          apiLanguage,
          plot.id
        )
      );
    } finally {
      setLoading(false);
    }
  }

  async function simulateText(text, langOverride) {
    const lang = langOverride || apiLanguage;
    setLoading(true);
    setNoiseWarning('');
    try {
      if (isOffline) {
        onParsed(parseOfflineText(text, lang, plot.id));
        return;
      }
      const res = await apiFetch('/api/inspect/text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, language: lang, plot_id: plot.id }),
      });
      if (!res.ok) throw new Error('Text simulation failed');
      onParsed(await res.json());
    } catch {
      onParsed(parseOfflineText(text, lang, plot.id));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      {noiseWarning && (
        <div className="bg-amber-50 border-2 border-amber-500 rounded-2xl p-3 flex items-start gap-2 text-xs font-bold text-amber-900">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <span>{noiseWarning}</span>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-center">
        <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 text-left">
          {t('step2Title')} ({apiLanguage})
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={toggleRecording}
          className={`w-full py-6 px-4 rounded-2xl text-white font-extrabold text-base flex flex-col items-center justify-center gap-2.5 shadow-md transition ${
            isRecording ? 'bg-red-700' : 'bg-[#14532D] hover:bg-[#166534]'
          }`}
        >
          {isRecording ? <Square className="w-8 h-8" /> : <Mic className="w-8 h-8" />}
          <span>{isRecording ? t('recordingStop') : t('tapToRecord')}</span>

          {isRecording && (
            <div className="flex items-end justify-center gap-1 h-8 pt-1" aria-label="Live audio waveform">
              {bars.map((h, i) => (
                <span
                  key={i}
                  style={{ height: `${h}%` }}
                  className="w-1.5 rounded-full bg-white/90 transition-all duration-75"
                />
              ))}
            </div>
          )}
        </button>

        {loading && <div className="text-xs font-bold text-[#14532D]">{t('parsingVoice')}</div>}

        <div className="text-left space-y-2 pt-2 border-t border-slate-100">
          <div className="text-[11px] font-bold text-slate-500">{t('simulateVoiceLabel')}</div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() =>
                simulateText(
                  'Plot 12 Patil farm, veraison stage, north rows madhe thoda powdery mildew aahe, sulfur spray 2 g/L sangitla aahe, 12 divsat harvest hoil, 4 tonnes Grade A.',
                  'Marathi'
                )
              }
              className="px-2.5 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-bold text-slate-800"
            >
              Marathi-Eng (Plot 12)
            </button>
            <button
              type="button"
              onClick={() =>
                simulateText(
                  'Plot 19 Murugan farm, fruit setting stage, fruit fly problem irukku, neem oil 3 ml/L spray pannunga, harvest in 18 days, around 6 tonnes Grade A.',
                  'Tamil'
                )
              }
              className="px-2.5 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-bold text-slate-800"
            >
              Tamil-Eng (Plot 19)
            </button>
            <button
              type="button"
              onClick={() =>
                simulateText('Plot 07... wind... 4 or 40 tonnes... spray...', 'English')
              }
              className="px-2.5 py-1.5 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-400 text-xs font-bold text-amber-900"
            >
              Noisy / Ambiguous
            </button>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onBack}
        className="text-xs font-bold text-slate-500 underline px-2 py-1"
      >
        {t('backPhotoGps')}
      </button>
    </div>
  );
}
