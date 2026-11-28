import { useState } from 'react';
import { ShieldCheck, Sprout, UserCheck } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { saveStoredUser } from '../utils/api';

export function LoginScreen({ onLogin }) {
  const { langCode, setLanguage, languages, t } = useLanguage();
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submitCredentials(targetEmail, targetPin) {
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
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || 'Invalid email or PIN');
      }
      const user = await res.json();
      saveStoredUser(user);
      onLogin(user);
    } catch (err) {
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
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-8">
      <div className="max-w-md w-full mx-auto space-y-5">
        <div className="flex justify-end">
          <select
            aria-label="Language"
            value={langCode}
            onChange={(e) => setLanguage(e.target.value)}
            className="bg-white border border-slate-300 rounded-full px-3 py-1.5 text-xs font-bold text-slate-800 shadow-sm"
          >
            {languages.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#14532D] text-white shadow-md">
            <Sprout className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">{t('appName')}</h1>
          <p className="text-xs font-semibold text-slate-500">{t('tagline')}</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4"
        >
          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-600">{t('workEmail')}</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ramesh@saakshin.in"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-600">{t('pinLabel')}</label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              required
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold tracking-widest focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-300 px-3 py-2 text-xs font-bold text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-[#14532D] hover:bg-[#166534] text-white font-extrabold text-sm shadow transition disabled:opacity-60"
          >
            {loading ? t('signingIn') : t('signIn')}
          </button>
        </form>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 text-center">
            {t('demoAccountsHeader')}
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => submitCredentials('ramesh@saakshin.in', '1234')}
            className="w-full py-2.5 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-[#14532D] font-bold text-xs flex items-center justify-center gap-2 transition"
          >
            <UserCheck className="w-4 h-4 shrink-0" />
            <span>{t('demoAgronomist')}</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => submitCredentials('anjali@saakshin.in', '1234')}
            className="w-full py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 font-bold text-xs flex items-center justify-center gap-2 transition"
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{t('demoManager')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
