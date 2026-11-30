import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { apiFetch, dataUrlToBlob, uploadPhotoAsset } from '../utils/api';
import { haptics } from '../utils/haptics';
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
    let queuedOffline = isOffline;
    if (!isOffline && resolvedPhotoPath && resolvedPhotoPath.startsWith('data:image/')) {
      try {
        const uploaded = await uploadPhotoAsset(dataUrlToBlob(resolvedPhotoPath), 'crop.jpg');
        resolvedPhotoPath = uploaded.url;
      } catch {
        // Photo upload failed (likely offline); queue locally so 500-char URL limit isn't violated
        queuedOffline = true;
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

    let savedRecord = null;

    if (!queuedOffline) {
      try {
        const res = await apiFetch('/api/inspections', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.status === 401) {
          throw new Error('Session expired. Please log in again.');
        }
        if (res.status >= 400 && res.status < 500) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.detail || `Validation error (${res.status})`);
        }
        if (!res.ok) throw new Error('Server error');
        savedRecord = await res.json();
      } catch (err) {
        if (err instanceof TypeError || err.message === 'Server error') {
          queuedOffline = true;
        } else {
          haptics.warn();
          throw err;
        }
      }
    }

    if (queuedOffline) {
      const q = getQueue();
      q.push(payload);
      const saved = saveQueue(q);
      if (!saved) {
        q[q.length - 1] = { ...payload, photo_path: null };
        if (!saveQueue(q)) {
          haptics.warn();
          throw new Error('Device storage full. Please sync or clear space before queuing more inspections.');
        }
      }
      onQueueUpdated(q.length);
    }

    haptics.success();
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
    <div className="space-y-3.5 animate-slide-up">
      {step < 4 && (
        <div className="kawaii-card-sm px-3.5 py-2.5 space-y-2 bg-white/95">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onCancel();
              }}
              className="text-xs font-black text-[#243B2A] flex items-center gap-1 hover:underline"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{t('backToPlots')}</span>
            </button>
            <div className="text-xs font-black text-[#2E4735] truncate max-w-[180px]">
              {plot.name}
            </div>
            <div className="font-mono text-[11px] font-bold text-[#526B58]">
              {t('stepOf3')} {step}/3
            </div>
          </div>

          {/* Smooth step progress bar */}
          <div className="w-full h-2 bg-[#EEF4E8] rounded-full overflow-hidden border border-[#CFE0C3]">
            <div
              className="h-full bg-[#7AD371] transition-all duration-300 ease-out rounded-full"
              style={{ width: `${(step / 3) * 100}%` }}
            />
          </div>
        </div>
      )}

      {step === 1 && (
        <div key="step1" className="animate-pop-in">
          <CameraStep
            plot={plot}
            isOffline={isOffline}
            photoUrl={photoUrl}
            onPhotoChange={setPhotoUrl}
            gpsState={gpsState}
            onGpsChange={setGpsState}
            onNext={() => {
              haptics.tap();
              setStep(2);
            }}
          />
        </div>
      )}

      {step === 2 && (
        <div key="step2" className="animate-pop-in">
          <VoiceStep
            plot={plot}
            isOffline={isOffline}
            onParsed={(parsed) => {
              haptics.pop();
              setDraft(parsed);
              setStep(3);
            }}
            onBack={() => {
              haptics.tap();
              setStep(1);
            }}
          />
        </div>
      )}

      {step === 3 && draft && (
        <div key="step3" className="animate-pop-in">
          <ReviewStep
            draft={draft}
            isOffline={isOffline}
            onConfirm={handleConfirm}
            onBack={() => {
              haptics.tap();
              setStep(2);
            }}
          />
        </div>
      )}

      {step === 4 && result && (
        <div key="step4" className="animate-pop-in">
          <SuccessStep
            result={result}
            plot={plot}
            onNextPlot={() => {
              haptics.tap();
              onCancel();
            }}
          />
        </div>
      )}
    </div>
  );
}
