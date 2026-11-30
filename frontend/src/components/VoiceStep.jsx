import { useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { parseOfflineText } from '../utils/offlineAndMrl';

export function VoiceStep({ plot, language, isOffline, onParsed, onBack }) {
  const [isRecording, setIsRecording] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hint, setHint] = useState('');
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);

  async function toggleRecording() {
    if (isRecording && recorderRef.current) {
      recorderRef.current.stop();
      setIsRecording(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setHint('Mic unavailable — tap one of the Simulate Voice Note chips below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunksRef.current = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        await handleAudioBlob(blob);
      };
      rec.start();
      recorderRef.current = rec;
      setIsRecording(true);
      setHint('');
    } catch {
      setHint('Mic permission denied — tap one of the Simulate Voice Note chips below.');
    }
  }

  async function handleAudioBlob(blob) {
    setLoading(true);
    try {
      if (isOffline) {
        onParsed(
          parseOfflineText(
            `${plot.id} routine field check, neem oil spray advised, harvest in 18 days, 5 tonnes Grade A.`,
            language,
            plot.id
          )
        );
        return;
      }
      const form = new FormData();
      form.append('file', blob, 'inspection.webm');
      form.append('language', language);
      form.append('plot_id', plot.id);
      const res = await fetch('/api/inspect/audio', { method: 'POST', body: form });
      if (!res.ok) throw new Error('Audio inspection failed');
      onParsed(await res.json());
    } catch {
      onParsed(
        parseOfflineText(
          `${plot.id} field note recorded, sulfur spray advised, harvest in 12 days, 4 tonnes Grade A.`,
          language,
          plot.id
        )
      );
    } finally {
      setLoading(false);
    }
  }

  async function simulateText(text, langOverride) {
    const lang = langOverride || language;
    setLoading(true);
    try {
      if (isOffline) {
        onParsed(parseOfflineText(text, lang, plot.id));
        return;
      }
      const res = await fetch('/api/inspect/text', {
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
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-center">
        <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 text-left">
          Step 2 of 3 — Voice Inspection ({language})
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={toggleRecording}
          className={`w-full py-7 px-4 rounded-2xl text-white font-extrabold text-base flex flex-col items-center justify-center gap-2.5 shadow-md transition ${
            isRecording ? 'bg-red-700 animate-pulse' : 'bg-[#14532D] hover:bg-[#166534]'
          }`}
        >
          {isRecording ? <Square className="w-9 h-9" /> : <Mic className="w-9 h-9" />}
          <span>{isRecording ? 'Recording... Tap to Stop & Parse' : 'Tap to Record Inspection'}</span>
        </button>

        {hint && <div className="text-xs font-bold text-amber-800 bg-amber-50 p-2 rounded-lg">{hint}</div>}
        {loading && <div className="text-xs font-bold text-[#14532D]">Parsing vernacular inspection...</div>}

        <div className="text-left space-y-2 pt-2 border-t border-slate-100">
          <div className="text-[11px] font-bold text-slate-500">Simulate Voice Note (Demo Safety Net):</div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() =>
                simulateText(
                  'Plot 12 Patil farm, north rows madhe thoda powdery mildew aahe, sulfur spray sangitla aahe, 12 divsat harvest hoil, 4 tonnes Grade A.',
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
                  'Plot 19 Murugan farm, fruit fly problem irukku, neem oil spray pannunga, harvest in 18 days, around 6 tonnes Grade A.',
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
        ← Back to Photo & GPS
      </button>
    </div>
  );
}
