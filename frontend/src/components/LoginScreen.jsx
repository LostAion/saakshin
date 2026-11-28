import { useState } from 'react';
import { ShieldCheck, UserCheck, ArrowRight, Globe } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { saveStoredUser } from '../utils/api';
import { haptics } from '../utils/haptics';
import { KawaiiBotanicalBg, SaakshinLogo } from './KawaiiDoodles';

const FIELD_WHISPERS = [
  'Tap a farm, speak in your language, and check harvest safety!',
  'Neem oil has a 0-day wait. Imidacloprid needs 21 days before picking.',
  'Works even in zero-signal orchards — syncs when you get bars back.',
];

export function LoginScreen({ onLogin }) {
  const { langCode, setLanguage, languages, t } = useLanguage();
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [booped, setBooped] = useState(false);
  const [tipIdx, setTipIdx] = useState(0);

  function boopMascot() {
    haptics.pop();
    setBooped(true);
    setTipIdx((i) => (i + 1) % FIELD_WHISPERS.length);
    setTimeout(() => setBooped(false), 450);
  }

  async function submitCredentials(targetEmail, targetPin) {
    haptics.tap();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ email: targetEmail, pin: targetPin }),
      });
      if (!res.ok) {
        haptics.warn();
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || 'Invalid email or PIN');
      }
      const user = await res.json();
      haptics.success();
      saveStoredUser(user);
      onLogin(user);
    } catch (err) {
      haptics.warn();
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    submitCredentials(email, pin);
  }

  return (
    <div className="relative min-h-screen bg-[#FAF6EE] flex flex-col justify-center px-4 py-8 overflow-hidden">
      <KawaiiBotanicalBg />

      <div className="relative z-10 max-w-md w-full mx-auto space-y-4 animate-pop-in">
        {/* Top language picker */}
        <div className="flex justify-end">
          <div className="inline-flex items-center gap-1.5 bg-white border-2 border-[#2E4735] rounded-full px-3 py-1 shadow-[0_2px_0_#CFE0C3]">
            <Globe className="w-3.5 h-3.5 text-[#2E4735]" />
            <select
              aria-label="Language"
              value={langCode}
              onChange={(e) => {
                haptics.tap();
                setLanguage(e.target.value);
              }}
              className="bg-transparent text-xs font-bold text-[#243B2A] focus:outline-none cursor-pointer"
            >
              {languages.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Friendly Kawaii Header */}
        <div className="kawaii-card p-5 text-center space-y-2.5 bg-white/95 backdrop-blur-xs">
          <button
            type="button"
            onClick={boopMascot}
            title="Tap Saakshin logo!"
            className={`mx-auto inline-flex items-center justify-center rounded-2xl border-2 border-[#2E4735] shadow-sm cursor-pointer transition-transform hover:scale-105 overflow-hidden ${
              booped ? 'animate-wiggle' : ''
            }`}
          >
            <SaakshinLogo className="w-16 h-16" />
          </button>

          <div>
            <h1 className="text-2xl font-black text-[#243B2A] tracking-tight">{t('appName')}</h1>
            <p className="text-xs font-bold text-[#526B58] mt-0.5">{t('tagline')}</p>
          </div>

          <button
            type="button"
            onClick={boopMascot}
            className="w-full text-xs font-semibold text-[#2E4735] bg-[#F4FAEF] border border-[#B8D7A7] rounded-xl px-3 py-2 transition-colors hover:bg-[#EAF6E2]"
          >
            "{FIELD_WHISPERS[tipIdx]}"
          </button>
        </div>

        {/* Simple Sign In Card */}
        <form onSubmit={handleSubmit} className="kawaii-card p-5 space-y-3.5 bg-white/95">
          <div>
            <label className="block text-xs font-bold text-[#425A48] mb-1">
              {t('workEmail')}
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ramesh@saakshin.in"
              className="kawaii-input w-full px-3.5 py-2.5 text-sm font-semibold"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#425A48] mb-1">
              {t('pinLabel')}
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              required
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••"
              className="kawaii-input w-full px-3.5 py-2.5 text-sm font-mono font-bold tracking-widest"
            />
          </div>

          {error && (
            <div className="bg-rose-100 border-2 border-rose-400 rounded-xl px-3 py-2 text-xs font-bold text-rose-900 animate-pop-in">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="kawaii-btn w-full py-3 bg-[#A7E399] hover:bg-[#96DB86] text-[#1D3222] font-black text-sm flex items-center justify-center gap-2"
          >
            <span>{loading ? t('signingIn') : t('signIn')}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {/* Quick Demo Logins */}
        <div className="kawaii-card-sm p-4 bg-white/95 space-y-2.5">
          <div className="text-[11px] font-bold text-[#647A6A] text-center">
            {t('demoAccountsHeader')}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={loading}
              onClick={() => submitCredentials('ramesh@saakshin.in', '1234')}
              className="kawaii-btn p-2.5 bg-[#F0F9EC] hover:bg-[#E1F4DA] text-left flex items-center gap-2.5"
            >
              <div className="w-8 h-8 rounded-full bg-[#A7E399] border-2 border-[#2E4735] flex items-center justify-center shrink-0">
                <UserCheck className="w-4 h-4 text-[#243B2A]" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black text-[#243B2A] truncate">Ramesh</div>
                <div className="text-[11px] font-semibold text-[#526B58] truncate">
                  Field Agronomist
                </div>
              </div>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => submitCredentials('anjali@saakshin.in', '1234')}
              className="kawaii-btn p-2.5 bg-[#FFF9ED] hover:bg-[#FDF1D6] text-left flex items-center gap-2.5"
            >
              <div className="w-8 h-8 rounded-full bg-[#FDE68A] border-2 border-[#2E4735] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-[#243B2A]" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black text-[#243B2A] truncate">Anjali</div>
                <div className="text-[11px] font-semibold text-[#526B58] truncate">
                  Export Manager
                </div>
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
