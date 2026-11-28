'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { type LandingLanguage } from '@/components/landing/copy';

type LanguageContextValue = {
  language: LandingLanguage;
  setLanguage: (language: LandingLanguage) => void;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<LandingLanguage>('id');

  useEffect(() => {
    const stored = window.localStorage.getItem('minebot-landing-language');
    if (stored === 'id' || stored === 'en') {
      setLanguageState(stored);
      document.documentElement.lang = stored;
    }
  }, []);

  const setLanguage = useCallback((next: LandingLanguage) => {
    setLanguageState(next);
    window.localStorage.setItem('minebot-landing-language', next);
    document.documentElement.lang = next;
  }, []);

  const value = useMemo(() => ({ language, setLanguage }), [language, setLanguage]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
