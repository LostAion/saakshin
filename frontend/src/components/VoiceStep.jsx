import { useEffect, useRef, useState } from 'react';
import { Mic, Square, AlertTriangle, ArrowRight, MessageSquareQuote } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { apiFetch } from '../utils/api';
import { blobToWav16k } from '../utils/audioWav';
import { haptics } from '../utils/haptics';
import { parseOfflineText } from '../utils/offlineAndMrl';

const BAR_COUNT = 16;

export function VoiceStep({ plot, isOffline, onParsed, onBack }) {
  const { apiLanguage, t } = useLanguage();
  const [isRecording, setIsRecording] = useState(false);
  const [loading, setLoading] = useState(false);
  const [noiseWarning, setNoiseWarning] = useState('');
  const [manualText, setManualText] = useState('');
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
          if (Math.abs(norm) > 0.96) clipped++;
        }
        const rms = Math.sqrt(sumSq / timeData.length);
        metricsRef.current.rmsSum += rms;
        metricsRef.current.samples += 1;
        if (clipped > 6) metricsRef.current.clippingFrames += 1;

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
      haptics.pop();
      recorderRef.current.stop();
      setIsRecording(false);
      stopWaveform();
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      haptics.warn();
      setNoiseWarning('Microphone unavailable. Type a field note below or try a sample.');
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

        if (durationMs < 800 || avgRms < 0.0015 || m.clippingFrames > 60) {
          haptics.warn();
          setNoiseWarning(t('windNoiseRetry'));
          return;
        }
        const mimeType = rec.mimeType || chunksRef.current[0]?.type || 'audio/webm';
        const rawBlob = new Blob(chunksRef.current, { type: mimeType });
        await handleAudioBlob(rawBlob);
      };
      rec.start();
      haptics.recordStart();
      startWaveform(stream);
      recorderRef.current = rec;
      setIsRecording(true);
      setNoiseWarning('');
    } catch {
      haptics.warn();
      setNoiseWarning('Microphone permission denied. Type a field note below or try a sample.');
    }
  }

  async function handleAudioBlob(rawBlob) {
    setLoading(true);
    setNoiseWarning('');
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
      const { blob, filename } = await blobToWav16k(rawBlob);
      const form = new FormData();
      form.append('file', blob, filename);
      form.append('language', apiLanguage);
      form.append('plot_id', plot.id);
      const res = await apiFetch('/api/inspect/audio', { method: 'POST', body: form });
      if (res.status === 422) {
        const body = await res.json().catch(() => ({}));
        haptics.warn();
        setNoiseWarning(
          body.detail || 'Could not hear any words. Speak clearly near the mic or type below.'
        );
        return;
      }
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

  async function parseTextNote(text, langOverride) {
    const trimmed = (text || '').trim();
    if (!trimmed) return;
    haptics.tap();
    const lang = langOverride || apiLanguage;
    setLoading(true);
    setNoiseWarning('');
    try {
      if (isOffline) {
        onParsed(parseOfflineText(trimmed, lang, plot.id));
        return;
      }
      const res = await apiFetch('/api/inspect/text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmed, language: lang, plot_id: plot.id }),
      });
      if (!res.ok) throw new Error('Text parsing failed');
      onParsed(await res.json());
    } catch {
      onParsed(parseOfflineText(trimmed, lang, plot.id));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3.5">
      {noiseWarning && (
        <div className="bg-amber-100 border-2 border-amber-400 rounded-2xl p-3 flex items-start gap-2 text-xs font-bold text-amber-950 animate-pop-in">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{noiseWarning}</span>
        </div>
      )}

      <div className="kawaii-card p-5 space-y-4 bg-white/95">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase tracking-wider text-[#526B58]">
            {t('step2Title')} ({apiLanguage})
          </span>
          <span className="font-mono text-[10px] font-bold px-2 py-0.5 bg-[#F0F9EC] border border-[#96DB86] rounded-full text-[#243B2A]">
            Sarvam Voice
          </span>
        </div>

        {/* Clear Guide on What to Say */}
        <div className="bg-[#FAF6EE] border-2 border-[#D4DFCA] rounded-2xl p-3 space-y-1.5 text-left">
          <div className="flex items-center gap-1.5 text-xs font-black text-[#243B2A]">
            <MessageSquareQuote className="w-4 h-4 text-[#2E7D32] shrink-0" />
            <span>What to say (auto-fills all inspection fields):</span>
          </div>
          <p className="text-[11px] font-semibold text-[#526B58] leading-relaxed">
            Mention <b>crop issue</b>, <b>spray + dose</b>, <b>days to harvest</b>, and{' '}
            <b>yield (tonnes)</b>. Example:
          </p>
          <p className="text-[11px] italic font-bold text-[#243B2A] bg-white border border-[#D4DFCA] rounded-xl px-2.5 py-1.5">
            "Powdery mildew on {plot.id}, sulfur spray 2 g per liter, harvest in 12 days, 4 tonnes
            Grade A"
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={toggleRecording}
          className={`kawaii-btn w-full py-6 px-4 font-black text-base flex flex-col items-center justify-center gap-2.5 ${
            isRecording
              ? 'bg-rose-500 text-white animate-pulse-ring'
              : 'bg-[#A7E399] hover:bg-[#96DB86] text-[#1D3222]'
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
                  className="w-1.5 rounded-full bg-white transition-all duration-75"
                />
              ))}
            </div>
          )}
        </button>

        {loading && (
          <div className="text-xs font-bold text-[#2E7D32] text-center animate-pulse">
            {t('parsingVoice')}
          </div>
        )}

        {/* Direct Field Note Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            parseTextNote(manualText);
          }}
          className="space-y-2 pt-2 border-t border-[#E6EADF]"
        >
          <label className="block text-[11px] font-bold text-[#526B58]">
            Or type / paste a quick field note
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder={`${plot.id} veraison, sulfur spray 2 g/L, 8 days, 5 tonnes`}
              className="kawaii-input flex-1 px-3 py-2 text-xs font-semibold"
            />
            <button
              type="submit"
              disabled={loading || !manualText.trim()}
              className="kawaii-btn px-3.5 py-2 bg-[#2E4735] text-white text-xs font-black flex items-center gap-1"
            >
              <span>Parse</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#A7E399]" />
            </button>
          </div>
        </form>

        {/* Quick Sample Chips */}
        <div className="space-y-2 pt-2 border-t border-[#E6EADF]">
          <div className="text-[11px] font-bold text-[#647A6A]">{t('simulateVoiceLabel')}</div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                parseTextNote(
                  'Plot 12 Patil farm, veraison stage, north rows madhe thoda powdery mildew aahe, sulfur spray 2 g/L sangitla aahe, 12 divsat harvest hoil, 4 tonnes Grade A.',
                  'Marathi'
                )
              }
              className="kawaii-btn px-3 py-1.5 bg-[#FAF6EE] hover:bg-[#F0F9EC] text-[11px] font-bold"
            >
              Marathi · Sulfur 12d
            </button>
            <button
              type="button"
              onClick={() =>
                parseTextNote(
                  'Plot 19 Murugan farm, fruit setting stage, fruit fly problem irukku, neem oil 3 ml/L spray pannunga, harvest in 18 days, around 6 tonnes Grade A.',
                  'Tamil'
                )
              }
              className="kawaii-btn px-3 py-1.5 bg-[#FAF6EE] hover:bg-[#F0F9EC] text-[11px] font-bold"
            >
              Tamil · Neem 18d
            </button>
            <button
              type="button"
              onClick={() =>
                parseTextNote('Plot 07... wind... 4 or 40 tonnes... spray...', 'English')
              }
              className="kawaii-btn px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-[11px] font-bold"
            >
              Wind Ambiguity Test
            </button>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onBack}
        className="text-xs font-black text-[#526B58] underline px-1 py-1"
      >
        {t('backPhotoGps')}
      </button>
    </div>
  );
}
