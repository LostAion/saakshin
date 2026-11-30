import { useEffect, useRef, useState } from 'react';
import { ShieldCheck, UserCheck, ArrowRight, Globe, Mic, ShieldAlert, FileCheck2 } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { saveStoredUser } from '../utils/api';
import { haptics } from '../utils/haptics';
import { KawaiiBotanicalBg, SaakshinLogo } from './KawaiiDoodles';

export function LoginScreen({ onLogin }) {
  const { langCode, setLanguage, languages, t } = useLanguage();
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [waking, setWaking] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [booped, setBooped] = useState(false);
  const wakeTimerRef = useRef(null);

  useEffect(() => {
    // Pre-warm Render dyno silently as soon as the judge opens the page
    fetch('/health', { cache: 'no-store' }).catch(() => {});
    return () => {
      if (wakeTimerRef.current) clearTimeout(wakeTimerRef.current);
    };
  }, []);

  function boopMascot() {
    haptics.pop();
    setBooped(true);
    setTimeout(() => setBooped(false), 450);
  }

  async function submitCredentials(targetEmail, targetPin) {
    haptics.tap();
    setError('');
    setLoading(true);
    setWaking(false);
    if (wakeTimerRef.current) clearTimeout(wakeTimerRef.current);
    wakeTimerRef.current = setTimeout(() => setWaking(true), 3000);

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
      if (wakeTimerRef.current) clearTimeout(wakeTimerRef.current);
      setLoading(false);
      setWaking(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    submitCredentials(email, pin);
  }

  return (
    <div className="relative min-h-screen bg-[#FAF6EE] flex flex-col justify-center px-4 py-7 overflow-hidden">
      <KawaiiBotanicalBg />

      <div className="relative z-10 max-w-md w-full mx-auto space-y-4 animate-pop-in">
        {/* Top language picker */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-black px-2.5 py-1 rounded-full bg-[#E6F7DF] border border-[#7EC86E] text-[#243B2A]">
            EU / APEDA Export Traceability
          </span>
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

        {/* 10-Second Pitch Hero */}
        <div className="kawaii-card p-5 text-center space-y-3 bg-white/95 backdrop-blur-xs">
          <button
            type="button"
            onClick={boopMascot}
            title="Tap Saakshin logo!"
            className={`mx-auto inline-flex items-center justify-center rounded-2xl border-2 border-[#2E4735] shadow-sm cursor-pointer transition-transform hover:scale-105 overflow-hidden ${
              booped ? 'animate-wiggle' : ''
            }`}
          >
            <SaakshinLogo className="w-14 h-14" />
          </button>

          <div>
            <h1 className="text-2xl font-black text-[#243B2A] tracking-tight">{t('appName')}</h1>
            <p className="text-xs font-bold text-[#526B58] mt-0.5">{t('tagline')}</p>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 text-left">
            <div className="bg-[#F4FAEF] border border-[#B8D7A7] rounded-xl p-2 space-y-1">
              <Mic className="w-3.5 h-3.5 text-[#2E7D32]" />
              <div className="text-[10px] font-black text-[#243B2A] leading-tight">
                1. Speak Offline
              </div>
              <div className="text-[9px] font-semibold text-[#526B58] leading-tight">
                6 Indian languages + GPS proof
              </div>
            </div>
            <div className="bg-[#FFF9ED] border border-[#FCD34D] rounded-xl p-2 space-y-1">
              <ShieldAlert className="w-3.5 h-3.5 text-[#B45309]" />
              <div className="text-[10px] font-black text-[#243B2A] leading-tight">
                2. Catch MRL Holds
              </div>
              <div className="text-[9px] font-semibold text-[#526B58] leading-tight">
                15 EU/APEDA PHI spray rules
              </div>
            </div>
            <div className="bg-[#EEF9E8] border border-[#7EC86E] rounded-xl p-2 space-y-1">
              <FileCheck2 className="w-3.5 h-3.5 text-[#166534]" />
              <div className="text-[10px] font-black text-[#243B2A] leading-tight">
                3. Clear & Export
              </div>
              <div className="text-[9px] font-semibold text-[#526B58] leading-tight">
                QR Lot Passport & 22-col CSV
              </div>
            </div>
          </div>
        </div>

        {/* Primary 1-Tap Judge Demo Accounts */}
        <div className="kawaii-card p-4 bg-white/95 space-y-3">
          <div className="text-center space-y-0.5">
            <div className="text-xs font-black text-[#243B2A]">
              Try Live Interactive Demo (1-Tap Entry)
            </div>
            <div className="text-[11px] font-semibold text-[#526B58]">
              Explore the field voice capture or the export procurement desk
            </div>
          </div>

          {waking && (
            <div className="bg-amber-100 border-2 border-amber-400 rounded-xl px-3 py-2 text-xs font-bold text-amber-950 text-center animate-pulse">
              Waking cloud server (~15s on Render free tier)...
            </div>
          )}

          {error && (
            <div className="bg-rose-100 border-2 border-rose-400 rounded-xl px-3 py-2 text-xs font-bold text-rose-900 animate-pop-in">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={loading}
              onClick={() => submitCredentials('ramesh@saakshin.in', '1234')}
              className="kawaii-btn p-3 bg-[#A7E399] hover:bg-[#96DB86] text-left flex items-center gap-2.5"
            >
              <div className="w-9 h-9 rounded-full bg-white border-2 border-[#2E4735] flex items-center justify-center shrink-0">
                <UserCheck className="w-4 h-4 text-[#243B2A]" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black text-[#1D3222] truncate">Ramesh</div>
                <div className="text-[11px] font-bold text-[#2E4735] truncate">
                  Field Agronomist
                </div>
              </div>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => submitCredentials('anjali@saakshin.in', '1234')}
              className="kawaii-btn p-3 bg-[#FDE68A] hover:bg-[#FCD34D] text-left flex items-center gap-2.5"
            >
              <div className="w-9 h-9 rounded-full bg-white border-2 border-[#2E4735] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-[#243B2A]" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black text-[#243B2A] truncate">Anjali</div>
                <div className="text-[11px] font-bold text-[#526B58] truncate">
                  Export Manager
                </div>
              </div>
            </button>
          </div>
        </div>

        {/* Collapsible Manual Sign In */}
        <div className="text-center">
          <button
            type="button"
            onClick={() => setShowManual((v) => !v)}
            className="text-xs font-bold text-[#526B58] hover:text-[#243B2A] underline"
          >
            {showManual ? 'Hide work email login' : 'Or sign in with work email & PIN (1234)'}
          </button>
        </div>

        {showManual && (
          <form onSubmit={handleSubmit} className="kawaii-card p-4 space-y-3 bg-white/95 animate-pop-in">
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
                className="kawaii-input w-full px-3.5 py-2 text-sm font-semibold"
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
                className="kawaii-input w-full px-3.5 py-2 text-sm font-mono font-bold tracking-widest"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="kawaii-btn w-full py-2.5 bg-[#2E4735] text-white font-black text-xs flex items-center justify-center gap-2"
            >
              <span>{loading ? t('signingIn') : t('signIn')}</span>
              <ArrowRight className="w-4 h-4 text-[#A7E399]" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
