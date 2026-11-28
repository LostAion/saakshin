import { MessageCircle, ArrowRight } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { haptics } from '../utils/haptics';
import { GeoBadge } from './Badges';
import { SaakshinLogo } from './KawaiiDoodles';

export function SuccessStep({ result, plot, onNextPlot }) {
  const { t } = useLanguage();
  const digits = (plot?.farmer_phone || '').replace(/\D/g, '');
  const waUrl = digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(result.advisoryText)}`
    : `https://wa.me/?text=${encodeURIComponent(result.advisoryText)}`;

  return (
    <div className="kawaii-card p-6 text-center space-y-4 bg-white/95 animate-pop-in">
      <div className="inline-flex items-center justify-center rounded-2xl border-2 border-[#2E4735] overflow-hidden animate-wiggle">
        <SaakshinLogo className="w-16 h-16" />
      </div>

      <div className="space-y-1">
        <h2 className="text-xl font-black text-[#243B2A]">
          {result.queuedOffline ? t('queuedOffline') : t('inspectionLogged')}
        </h2>
        <p className="text-xs text-[#526B58] font-semibold">
          {result.queuedOffline ? t('queuedSubtitle') : t('loggedSubtitle')}
        </p>
      </div>

      {result.geoLabel && (
        <div>
          <GeoBadge status={result.geoStatus} label={result.geoLabel} />
        </div>
      )}

      <div className="bg-[#FAF6EE] border-2 border-[#D4DFCA] rounded-2xl p-3.5 text-left text-xs text-[#243B2A] space-y-1">
        <div className="font-bold text-[#2E7D32]">{t('farmerAdvisoryTitle')}</div>
        <p className="font-semibold leading-relaxed">{result.advisoryText}</p>
      </div>

      <a
        href={waUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => haptics.tap()}
        className="kawaii-btn w-full py-3 px-4 bg-[#A7E399] hover:bg-[#96DB86] text-[#1D3222] font-black text-sm flex items-center justify-center gap-2"
      >
        <MessageCircle className="w-4 h-4" />
        <span>{t('shareWhatsApp')}</span>
      </a>

      <button
        type="button"
        onClick={onNextPlot}
        className="kawaii-btn w-full py-3 px-4 bg-white hover:bg-[#FAF6EE] text-[#243B2A] font-black text-sm flex items-center justify-center gap-2"
      >
        <span>{t('nextPlot')}</span>
        <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  );
}
