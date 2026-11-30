import { useLanguage } from '../i18n/LanguageContext';

export function MrlBadge({ risk, compact = false }) {
  const { t } = useLanguage();
  const r = (risk || 'Low').toLowerCase();
  const styles =
    r === 'high'
      ? 'bg-red-100 text-red-800 border-red-300'
      : r === 'medium'
      ? 'bg-amber-100 text-amber-800 border-amber-300'
      : 'bg-emerald-100 text-emerald-800 border-emerald-300';

  const riskLabel =
    r === 'high' ? t('riskHigh') : r === 'medium' ? t('riskMedium') : t('riskLow');

  return (
    <span
      className={`inline-flex items-center rounded-full border font-extrabold ${styles} ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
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
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${
        verified
          ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
          : 'bg-amber-50 text-amber-800 border-amber-300'
      }`}
    >
      <span>{verified ? '📍' : '⚠️'}</span>
      <span>{label || status}</span>
    </span>
  );
}
