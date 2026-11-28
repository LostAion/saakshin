import { useEffect, useState } from 'react';
import { Camera, MapPin, ArrowRight } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { compressImageFile, uploadPhotoAsset } from '../utils/api';
import { haversineMeters } from '../utils/offlineAndMrl';
import { PlotGeoMap } from './PlotGeoMap';

export function CameraStep({
  plot,
  isOffline,
  photoUrl,
  onPhotoChange,
  gpsState,
  onGpsChange,
  onNext,
}) {
  const { t } = useLanguage();
  const [uploading, setUploading] = useState(false);
  const [uploadNotice, setUploadNotice] = useState('');

  useEffect(() => {
    if (!navigator.geolocation) return;
    let active = true;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!active) return;
        onGpsChange((prev) => ({
          ...prev,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          error: null,
        }));
      },
      (err) => {
        if (!active) return;
        onGpsChange((prev) => ({ ...prev, error: err.message }));
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
    return () => {
      active = false;
    };
  }, [plot.id]);

  async function handleFileSelect(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadNotice('');
    setUploading(true);
    try {
      const { blob, dataUrl } = await compressImageFile(file);
      if (isOffline) {
        onPhotoChange(dataUrl);
        return;
      }
      try {
        const body = await uploadPhotoAsset(blob, 'crop.jpg');
        onPhotoChange(body.url);
      } catch {
        onPhotoChange(dataUrl);
        setUploadNotice('Photo saved locally (will upload when online).');
      }
    } catch {
      setUploadNotice('Could not read selected image.');
    } finally {
      setUploading(false);
    }
  }

  let geoLabel = t('acquiringGps');
  let isInside = gpsState.simulatedOnSite;
  if (gpsState.simulatedOnSite) {
    geoLabel = `${t('verifiedOnSite')} (45 m)`;
    isInside = true;
  } else if (gpsState.lat != null && gpsState.lng != null) {
    const distM = haversineMeters(plot.lat, plot.lng, gpsState.lat, gpsState.lng);
    if (distM <= 2000) {
      geoLabel = `${t('verifiedOnSite')} (${Math.round(distM)} m)`;
      isInside = true;
    } else {
      geoLabel = `${t('offSiteEntry')} (${(distM / 1000).toFixed(1)} km)`;
      isInside = false;
    }
  } else if (gpsState.error) {
    geoLabel = t('gpsUnavailable');
  }

  return (
    <div className="space-y-3.5">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
          {t('step1Title')}
        </div>

        <label className="w-full py-4 px-4 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer shadow">
          <Camera className="w-5 h-5" />
          <span>
            {uploading ? t('uploadingPhoto') : photoUrl ? t('retakePhoto') : t('snapPhoto')}
          </span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handleFileSelect}
          />
        </label>

        {uploadNotice && (
          <div className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
            {uploadNotice}
          </div>
        )}

        {photoUrl && (
          <img
            src={photoUrl}
            alt="Crop evidence"
            className="w-full h-40 object-cover rounded-xl border border-slate-200"
          />
        )}

        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-slate-700">
              <MapPin className={`w-4 h-4 ${isInside ? 'text-emerald-600' : 'text-amber-600'}`} />
              <span>{geoLabel}</span>
            </div>
          </div>

          <PlotGeoMap
            mode="single"
            plot={plot}
            userLat={gpsState.lat}
            userLng={gpsState.lng}
            simulatedOnSite={gpsState.simulatedOnSite}
            heightClass="h-36"
          />

          <label className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 cursor-pointer">
            <span className="text-xs font-bold text-slate-700">{t('simulateGps')}</span>
            <input
              type="checkbox"
              checked={gpsState.simulatedOnSite}
              onChange={(e) =>
                onGpsChange((prev) => ({ ...prev, simulatedOnSite: e.target.checked }))
              }
              className="w-4 h-4 accent-[#14532D]"
            />
          </label>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onNext}
          className="text-xs font-bold text-slate-500 underline px-2 py-2"
        >
          {t('skipPhoto')}
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={uploading}
          className="flex-1 py-3 px-4 rounded-xl bg-[#14532D] text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow disabled:opacity-60"
        >
          <span>{t('continueVoice')}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
