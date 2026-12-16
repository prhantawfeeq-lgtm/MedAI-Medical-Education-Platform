import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { CentralAppConfig, FeatureFlags, RemoteMedicalCatalog } from '../types/medai';
import { apiGet, apiPost, apiPut } from '../utils/api';

const CONFIG_CACHE_KEY = 'medai_central_config_cache_v2';
const CATALOG_CACHE_KEY = 'medai_remote_catalog_cache_v1';

const DEFAULT_CONFIG: CentralAppConfig = {
  version: 2,
  minAndroidVersionCode: 1,
  educationalNoticeArabic:
    'MedAI منصة تعليمية أكاديمية لطلاب الطب والعلوم الصحية فقط، ولا تُستخدم للتشخيص السريري أو وصف العلاج.',
  aiRetryMaxAttempts: 3,
  aiRetryBaseDelayMs: 900,
  featureFlags: {
    aiTutor: true,
    pdfReader: true,
    imageAnalyzer: true,
    mcqGenerator: true,
    summarizer: true,
    flashcardsSm2: true,
    voiceLearning: true,
    smartMemory: true,
    offlineStudy: true,
    adminCatalog: true,
  },
  disciplines: [
    { id: 'Anatomy', labelAr: 'التشريح', labelEn: 'Anatomy', enabled: true },
    { id: 'Physiology', labelAr: 'علم وظائف الأعضاء', labelEn: 'Physiology', enabled: true },
    { id: 'Histology', labelAr: 'علم الأنسجة', labelEn: 'Histology', enabled: true },
    { id: 'Biochemistry', labelAr: 'الكيمياء الحيوية', labelEn: 'Biochemistry', enabled: true },
    { id: 'Parasitology', labelAr: 'علم الطفيليات', labelEn: 'Parasitology', enabled: true },
    { id: 'Pathology', labelAr: 'علم الأمراض', labelEn: 'Pathology', enabled: true },
    { id: 'Pharmacology', labelAr: 'علم الأدوية', labelEn: 'Pharmacology', enabled: true },
  ],
  supportedLanguages: [
    { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', direction: 'rtl', enabled: true },
    { code: 'en', nativeName: 'English', englishName: 'English', direction: 'ltr', enabled: true },
    { code: 'fr', nativeName: 'Français', englishName: 'French', direction: 'ltr', enabled: true },
    { code: 'de', nativeName: 'Deutsch', englishName: 'German', direction: 'ltr', enabled: true },
    { code: 'es', nativeName: 'Español', englishName: 'Spanish', direction: 'ltr', enabled: true },
    { code: 'zh', nativeName: '中文', englishName: 'Chinese', direction: 'ltr', enabled: true },
  ],
  subscriptionPlans: [],
  regionalPolicy: {
    freeAccessCountries: ['YE'],
    yemenUnlockedTier: 'premium',
    travelGraceDays: 30,
    yemenDailyAiCap: 120,
    yemenDailyCostUnitCap: 220,
  },
  costLimits: {
    burstRequestsPerMinute: 12,
    dailyGlobalBudgetUsd: 50,
    estimatedUsdPerUnit: 0.0025,
    featureWeights: {
      aiTutor: 1,
      pdfReader: 3,
      imageAnalyzer: 2,
      mcqGenerator: 2,
      summarizer: 2,
      flashcardsSm2: 1,
      voiceLearning: 2,
      smartMemory: 1,
    },
  },
  updatedAt: new Date().toISOString(),
};

const DEFAULT_CATALOG: RemoteMedicalCatalog = {
  version: 1,
  updatedAt: new Date().toISOString(),
  questionPacks: [],
  flashcardPacks: [],
};

interface CentralConfigContextValue {
  config: CentralAppConfig;
  catalog: RemoteMedicalCatalog;
  refreshConfigAndCatalog: () => Promise<void>;
  updateRemoteConfigPatch: (patch: Partial<CentralAppConfig>) => Promise<CentralAppConfig>;
  updateFeatureFlag: (flag: keyof FeatureFlags, enabled: boolean) => Promise<void>;
  addDiscipline: (id: string, labelAr: string, labelEn: string) => Promise<void>;
  addCatalogQuestion: (payload: {
    discipline: string;
    titleArabic: string;
    titleEnglish: string;
    stemArabic: string;
    options: Array<{
      label: 'A' | 'B' | 'C' | 'D';
      textArabic: string;
      englishHighlight: string;
      isCorrect: boolean;
      explanationArabic: string;
    }>;
    takeawayArabic: string;
  }) => Promise<void>;
  addCatalogFlashcard: (payload: {
    discipline: string;
    frontArabic: string;
    frontEnglishTerm: string;
    backArabic: string;
    hintArabic: string;
  }) => Promise<void>;
}

const CentralConfigContext = createContext<CentralConfigContextValue | null>(null);

export const CentralConfigProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [config, setConfig] = useState<CentralAppConfig>(() => {
    try {
      const raw = localStorage.getItem(CONFIG_CACHE_KEY);
      if (!raw) return DEFAULT_CONFIG;
      const parsed = JSON.parse(raw) as Partial<CentralAppConfig>;
      return {
        ...DEFAULT_CONFIG,
        ...parsed,
        featureFlags: { ...DEFAULT_CONFIG.featureFlags, ...(parsed.featureFlags || {}) },
        supportedLanguages:
          Array.isArray(parsed.supportedLanguages) && parsed.supportedLanguages.length > 0
            ? parsed.supportedLanguages
            : DEFAULT_CONFIG.supportedLanguages,
        regionalPolicy: {
          ...DEFAULT_CONFIG.regionalPolicy,
          ...(parsed.regionalPolicy || {}),
        },
        costLimits: {
          ...DEFAULT_CONFIG.costLimits,
          ...(parsed.costLimits || {}),
        },
      };
    } catch {
      return DEFAULT_CONFIG;
    }
  });

  const [catalog, setCatalog] = useState<RemoteMedicalCatalog>(() => {
    try {
      const raw = localStorage.getItem(CATALOG_CACHE_KEY);
      return raw ? { ...DEFAULT_CATALOG, ...JSON.parse(raw) } : DEFAULT_CATALOG;
    } catch {
      return DEFAULT_CATALOG;
    }
  });

  const refreshConfigAndCatalog = useCallback(async () => {
    try {
      const [cfg, cat] = await Promise.all([
        apiGet<CentralAppConfig>('/api/config'),
        apiGet<RemoteMedicalCatalog>('/api/catalog'),
      ]);
      setConfig(cfg);
      setCatalog(cat);
      localStorage.setItem(CONFIG_CACHE_KEY, JSON.stringify(cfg));
      localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(cat));
    } catch {
      // Retain cached config/catalog offline
    }
  }, []);

  useEffect(() => {
    void refreshConfigAndCatalog();
  }, [refreshConfigAndCatalog]);

  const updateRemoteConfigPatch = async (patch: Partial<CentralAppConfig>) => {
    const updated = await apiPut<CentralAppConfig>('/api/admin/config', patch);
    setConfig(updated);
    localStorage.setItem(CONFIG_CACHE_KEY, JSON.stringify(updated));
    return updated;
  };

  const updateFeatureFlag = async (flag: keyof FeatureFlags, enabled: boolean) => {
    await updateRemoteConfigPatch({
      featureFlags: {
        ...config.featureFlags,
        [flag]: enabled,
      },
    });
  };

  const addDiscipline = async (id: string, labelAr: string, labelEn: string) => {
    const nextDisciplines = [
      ...config.disciplines.filter((d) => d.id.toLowerCase() !== id.toLowerCase()),
      { id, labelAr, labelEn, enabled: true },
    ];
    await updateRemoteConfigPatch({
      disciplines: nextDisciplines,
    });
  };

  const addCatalogQuestion = async (payload: {
    discipline: string;
    titleArabic: string;
    titleEnglish: string;
    stemArabic: string;
    options: Array<{
      label: 'A' | 'B' | 'C' | 'D';
      textArabic: string;
      englishHighlight: string;
      isCorrect: boolean;
      explanationArabic: string;
    }>;
    takeawayArabic: string;
  }) => {
    const updated = await apiPost<RemoteMedicalCatalog>('/api/admin/catalog/questions', payload);
    setCatalog(updated);
    localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(updated));
  };

  const addCatalogFlashcard = async (payload: {
    discipline: string;
    frontArabic: string;
    frontEnglishTerm: string;
    backArabic: string;
    hintArabic: string;
  }) => {
    const updated = await apiPost<RemoteMedicalCatalog>('/api/admin/catalog/flashcards', payload);
    setCatalog(updated);
    localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(updated));
  };

  return (
    <CentralConfigContext.Provider
      value={{
        config,
        catalog,
        refreshConfigAndCatalog,
        updateRemoteConfigPatch,
        updateFeatureFlag,
        addDiscipline,
        addCatalogQuestion,
        addCatalogFlashcard,
      }}
    >
      {children}
    </CentralConfigContext.Provider>
  );
};

export function useCentralConfig() {
  const ctx = useContext(CentralConfigContext);
  if (!ctx) {
    throw new Error('useCentralConfig must be used inside CentralConfigProvider');
  }
  return ctx;
}
