import { MapPin, AlertTriangle } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

export function MrlBadge({ risk, compact = false }) {
  const { t } = useLanguage();
  const r = (risk || 'Low').toLowerCase();
  const styles =
    r === 'high'
      ? 'bg-rose-100 text-rose-900 border-rose-400'
      : r === 'medium'
      ? 'bg-amber-100 text-amber-900 border-amber-400'
      : 'bg-[#D8F5CC] text-[#243B2A] border-[#7EC86E]';

  const riskLabel =
    r === 'high' ? t('riskHigh') : r === 'medium' ? t('riskMedium') : t('riskLow');

  return (
    <span
      className={`inline-flex items-center rounded-full border-2 font-bold tracking-tight ${styles} ${
        compact ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs'
      }`}
    >
      {t('mrlRisk')}: {riskLabel}
    </span>
  );
}

export function GeoBadge({ status, label }) {
  const verified = (status || '').toLowerCase().includes('verified');
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border-2 px-2.5 py-0.5 font-mono text-[11px] font-bold ${
        verified
          ? 'bg-[#E6F7DF] text-[#243B2A] border-[#7EC86E]'
          : 'bg-amber-100 text-amber-950 border-amber-400'
      }`}
    >
      {verified ? <MapPin className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
      <span>{label || status}</span>
    </span>
  );
}
