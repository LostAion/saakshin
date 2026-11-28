import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { apiFetch, dataUrlToBlob, uploadPhotoAsset } from '../utils/api';
import { getQueue, saveQueue } from '../utils/offlineAndMrl';
import { CameraStep } from './CameraStep';
import { VoiceStep } from './VoiceStep';
import { ReviewStep } from './ReviewStep';
import { SuccessStep } from './SuccessStep';

export function InspectionWizard({
  plot,
  user,
  isOffline,
  onQueueUpdated,
  onCompleted,
  onCancel,
}) {
  const { t } = useLanguage();
  const [step, setStep] = useState(1);
  const [photoUrl, setPhotoUrl] = useState(null);
  const [gpsState, setGpsState] = useState({
    lat: null,
    lng: null,
    simulatedOnSite: false,
    error: null,
  });
  const [draft, setDraft] = useState(null);
  const [result, setResult] = useState(null);

  async function handleConfirm(fields) {
    let resolvedPhotoPath = photoUrl;
    if (!isOffline && resolvedPhotoPath && resolvedPhotoPath.startsWith('data:image/')) {
      try {
        const uploaded = await uploadPhotoAsset(dataUrlToBlob(resolvedPhotoPath), 'crop.jpg');
        resolvedPhotoPath = uploaded.url;
      } catch {
        // fallback to offline queue if upload fails
      }
    }

    const payload = {
      ...fields,
      photo_path: resolvedPhotoPath,
      audio_url: draft?.audio_url || null,
      lat: gpsState.lat,
      lng: gpsState.lng,
      simulated_on_site: gpsState.simulatedOnSite,
      synced_from_offline: isOffline,
      recorded_at: new Date().toISOString(),
      logged_by: user?.name || 'Ramesh Patil',
    };

    let queuedOffline = isOffline;
    let savedRecord = null;

    if (!isOffline) {
      try {
        const res = await apiFetch('/api/inspections', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error('Save failed');
        savedRecord = await res.json();
      } catch {
        queuedOffline = true;
      }
    }

    if (queuedOffline) {
      const q = getQueue();
      q.push(payload);
      const saved = saveQueue(q);
      if (!saved) {
        // Retry without embedded photo if localStorage quota is tight
        q[q.length - 1] = { ...payload, photo_path: null };
        if (!saveQueue(q)) {
          throw new Error('Device storage full. Please sync or clear space before queuing more inspections.');
        }
      }
      onQueueUpdated(q.length);
    }

    setResult({
      queuedOffline,
      advisoryText: savedRecord?.farmer_advisory_text || fields.farmer_advisory_text,
      geoStatus:
        savedRecord?.geo_status ||
        (gpsState.simulatedOnSite ? 'Verified On-Site' : 'Pending Geo Check'),
      geoLabel:
        savedRecord?.geo_label ||
        (gpsState.simulatedOnSite ? 'Verified On-Site (45 m)' : null),
    });
    setStep(4);
    await onCompleted();
  }

  return (
    <div className="space-y-3">
      {step < 4 && (
        <div className="flex items-center justify-between bg-white rounded-xl border border-slate-200 px-3 py-2">
          <button
            type="button"
            onClick={onCancel}
            className="text-xs font-bold text-slate-600 flex items-center gap-1"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t('backToPlots')}</span>
          </button>
          <div className="text-xs font-extrabold text-[#14532D] truncate max-w-[180px]">
            {plot.name}
          </div>
          <div className="text-[11px] font-bold text-slate-400">
            {t('stepOf3')} {step}/3
          </div>
        </div>
      )}

      {step === 1 && (
        <CameraStep
          plot={plot}
          isOffline={isOffline}
          photoUrl={photoUrl}
          onPhotoChange={setPhotoUrl}
          gpsState={gpsState}
          onGpsChange={setGpsState}
          onNext={() => setStep(2)}
        />
      )}

      {step === 2 && (
        <VoiceStep
          plot={plot}
          isOffline={isOffline}
          onParsed={(parsed) => {
            setDraft(parsed);
            setStep(3);
          }}
          onBack={() => setStep(1)}
        />
      )}

      {step === 3 && draft && (
        <ReviewStep
          draft={draft}
          isOffline={isOffline}
          onConfirm={handleConfirm}
          onBack={() => setStep(2)}
        />
      )}

      {step === 4 && result && <SuccessStep result={result} onNextPlot={onCancel} />}
    </div>
  );
}
