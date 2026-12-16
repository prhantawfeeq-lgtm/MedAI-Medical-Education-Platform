import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { LanguageConfigItem } from '../types/medai';
import { useCentralConfig } from './CentralConfigContext';
import { getUiDictionary, type UiDictionary } from '../i18n/translations';

const STORAGE_KEY = 'medai_language_preferences_v1';

interface PersistedLanguagePrefs {
  uiLanguage: string;
  explanationLanguage: string;
  termLanguage: string;
  examLanguage: string;
  bilingualTerms: boolean;
}

const DEFAULT_PREFS: PersistedLanguagePrefs = {
  uiLanguage: 'ar',
  explanationLanguage: 'ar',
  termLanguage: 'en',
  examLanguage: 'en',
  bilingualTerms: true,
};

interface LanguageContextValue {
  uiLanguage: string;
  explanationLanguage: string;
  termLanguage: string;
  examLanguage: string;
  bilingualTerms: boolean;
  direction: 'rtl' | 'ltr';
  isRtl: boolean;
  supportedLanguages: LanguageConfigItem[];
  t: UiDictionary;
  setUiLanguage: (code: string) => void;
  setExplanationLanguage: (code: string) => void;
  setTermLanguage: (code: string) => void;
  setExamLanguage: (code: string) => void;
  setBilingualTerms: (enabled: boolean) => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { config } = useCentralConfig();

  const [prefs, setPrefs] = useState<PersistedLanguagePrefs>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return DEFAULT_PREFS;
      const parsed = JSON.parse(raw) as Partial<PersistedLanguagePrefs>;
      return {
        uiLanguage: parsed.uiLanguage || 'ar',
        explanationLanguage: parsed.explanationLanguage || 'ar',
        termLanguage: parsed.termLanguage || 'en',
        examLanguage: parsed.examLanguage || 'en',
        bilingualTerms: parsed.bilingualTerms !== false,
      };
    } catch {
      return DEFAULT_PREFS;
    }
  });

  const supportedLanguages = useMemo(
    () =>
      (config.supportedLanguages || []).filter((l) => l.enabled),
    [config.supportedLanguages]
  );

  const activeUiSpec = useMemo(() => {
    return (
      supportedLanguages.find((l) => l.code === prefs.uiLanguage) ||
      supportedLanguages.find((l) => l.code === 'ar') ||
      supportedLanguages[0] || {
        code: 'ar',
        nativeName: 'العربية',
        englishName: 'Arabic',
        direction: 'rtl' as const,
        enabled: true,
      }
    );
  }, [prefs.uiLanguage, supportedLanguages]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  }, [prefs]);

  useEffect(() => {
    document.documentElement.dir = activeUiSpec.direction;
    document.documentElement.lang = activeUiSpec.code;
  }, [activeUiSpec.code, activeUiSpec.direction]);

  const value: LanguageContextValue = {
    uiLanguage: activeUiSpec.code,
    explanationLanguage: prefs.explanationLanguage,
    termLanguage: prefs.termLanguage,
    examLanguage: prefs.examLanguage,
    bilingualTerms: prefs.bilingualTerms,
    direction: activeUiSpec.direction,
    isRtl: activeUiSpec.direction === 'rtl',
    supportedLanguages,
    t: getUiDictionary(activeUiSpec.code),
    setUiLanguage: (code) =>
      setPrefs((prev) => ({ ...prev, uiLanguage: code.trim().toLowerCase() })),
    setExplanationLanguage: (code) =>
      setPrefs((prev) => ({ ...prev, explanationLanguage: code.trim().toLowerCase() })),
    setTermLanguage: (code) =>
      setPrefs((prev) => ({ ...prev, termLanguage: code.trim().toLowerCase() })),
    setExamLanguage: (code) =>
      setPrefs((prev) => ({ ...prev, examLanguage: code.trim().toLowerCase() })),
    setBilingualTerms: (enabled) =>
      setPrefs((prev) => ({ ...prev, bilingualTerms: enabled })),
  };

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used inside LanguageProvider');
  }
  return ctx;
}
