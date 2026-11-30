import { createContext, useContext, useState } from 'react';
import { LANGUAGE_META, translations } from './translations';

const LANG_STORAGE_KEY = 'saakshin_ui_lang';

const LanguageContext = createContext(null);

function normalizeLangCode(val) {
  if (!val) return 'en';
  const lower = val.toLowerCase();
  const found = LANGUAGE_META.find(
    (m) => m.code === lower || m.apiName.toLowerCase() === lower
  );
  return found ? found.code : 'en';
}

export function LanguageProvider({ children }) {
  const [langCode, setLangCodeState] = useState(() => {
    try {
      return normalizeLangCode(localStorage.getItem(LANG_STORAGE_KEY) || 'mr');
    } catch {
      return 'mr';
    }
  });

  function setLanguage(codeOrApiName) {
    const code = normalizeLangCode(codeOrApiName);
    setLangCodeState(code);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, code);
    } catch {
      // ignore
    }
  }

  const meta = LANGUAGE_META.find((m) => m.code === langCode) || LANGUAGE_META[0];

  function t(key, vars = {}) {
    const dict = translations[langCode] || translations.en;
    let str = dict[key] ?? translations.en[key] ?? key;
    Object.entries(vars).forEach(([k, v]) => {
      str = str.replaceAll(`{${k}}`, String(v));
    });
    return str;
  }

  return (
    <LanguageContext.Provider
      value={{
        langCode,
        apiLanguage: meta.apiName,
        setLanguage,
        t,
        languages: LANGUAGE_META,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
