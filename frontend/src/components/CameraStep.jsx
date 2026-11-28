import { useEffect, useState } from 'react';
import { Camera, MapPin, ArrowRight } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { compressImageFile, uploadPhotoAsset } from '../utils/api';
import { haptics } from '../utils/haptics';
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

    haptics.tap();
    setUploadNotice('');
    setUploading(true);
    try {
      const { blob, dataUrl } = await compressImageFile(file);
      if (isOffline) {
        onPhotoChange(dataUrl);
        haptics.pop();
        return;
      }
      try {
        const body = await uploadPhotoAsset(blob, 'crop.jpg');
        onPhotoChange(body.url);
        haptics.pop();
      } catch {
        onPhotoChange(dataUrl);
        setUploadNotice('Photo saved locally (will upload when online).');
      }
    } catch {
      haptics.warn();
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
      <div className="kawaii-card p-4 space-y-3 bg-white/95">
        <div className="text-xs font-black uppercase tracking-wider text-[#526B58]">
          {t('step1Title')}
        </div>

        <label className="kawaii-btn w-full py-3.5 px-4 bg-[#A7E399] hover:bg-[#96DB86] text-[#1D3222] font-black text-sm flex items-center justify-center gap-2 cursor-pointer">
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
          <div className="text-[11px] font-bold text-amber-950 bg-amber-100 border-2 border-amber-300 rounded-xl px-3 py-1.5">
            {uploadNotice}
          </div>
        )}

        {photoUrl && (
          <img
            src={photoUrl}
            alt="Crop evidence"
            className="w-full h-44 object-cover rounded-xl border-2 border-[#2E4735] animate-pop-in"
          />
        )}

        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 font-mono font-bold text-[#243B2A]">
              <MapPin className={`w-4 h-4 ${isInside ? 'text-[#2E7D32]' : 'text-amber-600'}`} />
              <span>{geoLabel}</span>
            </div>
          </div>

          <PlotGeoMap
            mode="single"
            plot={plot}
            userLat={gpsState.lat}
            userLng={gpsState.lng}
            simulatedOnSite={gpsState.simulatedOnSite}
            heightClass="h-40"
          />

          <label className="flex items-center justify-between bg-[#F4FAEF] border-2 border-[#B8D7A7] rounded-xl px-3 py-2.5 cursor-pointer hover:bg-[#EAF6E2] transition-colors">
            <span className="text-xs font-bold text-[#243B2A]">{t('simulateGps')}</span>
            <input
              type="checkbox"
              checked={gpsState.simulatedOnSite}
              onChange={(e) => {
                haptics.tap();
                onGpsChange((prev) => ({ ...prev, simulatedOnSite: e.target.checked }));
              }}
              className="w-4 h-4 accent-[#2E4735]"
            />
          </label>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onNext}
          className="text-xs font-black text-[#526B58] underline px-2 py-2"
        >
          {t('skipPhoto')}
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={uploading}
          className="kawaii-btn flex-1 py-3 px-4 bg-[#2E4735] hover:bg-[#243B2A] text-white font-black text-sm flex items-center justify-center gap-2"
        >
          <span>{t('continueVoice')}</span>
          <ArrowRight className="w-4 h-4 text-[#A7E399]" />
        </button>
      </div>
    </div>
  );
}
