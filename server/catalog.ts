import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DEFAULT_SUPPORTED_LANGUAGES, type LanguageConfigItem } from './languages.ts';

export interface FeatureFlags {
  aiTutor: boolean;
  pdfReader: boolean;
  imageAnalyzer: boolean;
  mcqGenerator: boolean;
  summarizer: boolean;
  flashcardsSm2: boolean;
  voiceLearning: boolean;
  smartMemory: boolean;
  offlineStudy: boolean;
  adminCatalog: boolean;
  teachingEngine: boolean;
  virtualPatient: boolean;
}

export interface RemoteDisciplineItem {
  id: string;
  labelAr: string;
  labelEn: string;
  enabled: boolean;
}

export type SubscriptionTierId = 'free' | 'pro' | 'premium';

export interface LocalizedCurrencyPrice {
  currency: string;
  symbol: string;
  monthlyAmount: number;
  yearlyAmount: number;
}

export interface TierFeatureEntitlements {
  aiTutor: boolean;
  pdfReader: boolean;
  imageAnalyzer: boolean;
  mcqGenerator: boolean;
  summarizer: boolean;
  flashcardsSm2: boolean;
  voiceLearning: boolean;
  smartMemory: boolean;
  clinicalConnection: boolean;
  pdfMcqAndFlashcards: boolean;
  bilingualExamMode: boolean;
  offlineSync: boolean;
  virtualPatient?: boolean;
}

export interface SubscriptionPlanConfig {
  id: SubscriptionTierId;
  name: Record<string, string>;
  tagline: Record<string, string>;
  monthlyUsd: number;
  yearlyUsd: number;
  currencyOverrides: Record<string, LocalizedCurrencyPrice>;
  dailyAiLimit: number;
  dailyCostUnitLimit: number;
  maxMcqCount: number;
  maxFlashcardsCount: number;
  playProductIds: {
    monthly: string;
    yearly: string;
  };
  features: TierFeatureEntitlements;
  highlighted?: boolean;
}

export interface RegionalAccessPolicy {
  freeAccessCountries: string[];
  yemenUnlockedTier: 'pro' | 'premium';
  travelGraceDays: number;
  yemenDailyAiCap: number;
  yemenDailyCostUnitCap: number;
}

export interface AiCostLimitsConfig {
  burstRequestsPerMinute: number;
  dailyGlobalBudgetUsd: number;
  estimatedUsdPerUnit: number;
  featureWeights: Record<string, number>;
}

export interface CentralAppConfig {
  version: number;
  minAndroidVersionCode: number;
  educationalNoticeArabic: string;
  aiRetryMaxAttempts: number;
  aiRetryBaseDelayMs: number;
  featureFlags: FeatureFlags;
  disciplines: RemoteDisciplineItem[];
  supportedLanguages: LanguageConfigItem[];
  subscriptionPlans: SubscriptionPlanConfig[];
  regionalPolicy: RegionalAccessPolicy;
  costLimits: AiCostLimitsConfig;
  updatedAt: string;
}

export interface RemoteQuestionPackItem {
  id: string;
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
  updatedAt: string;
}

export interface RemoteFlashcardPackItem {
  id: string;
  discipline: string;
  frontArabic: string;
  frontEnglishTerm: string;
  backArabic: string;
  hintArabic: string;
  updatedAt: string;
}

export interface RemoteMedicalCatalog {
  version: number;
  updatedAt: string;
  questionPacks: RemoteQuestionPackItem[];
  flashcardPacks: RemoteFlashcardPackItem[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const CONFIG_FILE = path.join(DATA_DIR, 'central_config.json');
const CATALOG_FILE = path.join(DATA_DIR, 'remote_catalog.json');

const DEFAULT_DISCIPLINES: RemoteDisciplineItem[] = [
  { id: 'Anatomy', labelAr: 'التشريح', labelEn: 'Anatomy', enabled: true },
  { id: 'Physiology', labelAr: 'علم وظائف الأعضاء', labelEn: 'Physiology', enabled: true },
  { id: 'Histology', labelAr: 'علم الأنسجة', labelEn: 'Histology', enabled: true },
  { id: 'Biochemistry', labelAr: 'الكيمياء الحيوية', labelEn: 'Biochemistry', enabled: true },
  { id: 'Parasitology', labelAr: 'علم الطفيليات', labelEn: 'Parasitology', enabled: true },
  { id: 'Pathology', labelAr: 'علم الأمراض', labelEn: 'Pathology', enabled: true },
  { id: 'Pharmacology', labelAr: 'علم الأدوية', labelEn: 'Pharmacology', enabled: true },
  { id: 'Microbiology', labelAr: 'الأحياء الدقيقة', labelEn: 'Microbiology', enabled: true },
  { id: 'Embryology', labelAr: 'علم الأجنة', labelEn: 'Embryology', enabled: true },
  { id: 'Cardiology', labelAr: 'أمراض القلب', labelEn: 'Cardiology', enabled: true },
  { id: 'Nephrology', labelAr: 'أمراض الكلى', labelEn: 'Nephrology', enabled: true },
  { id: 'Neurology', labelAr: 'طب الأعصاب', labelEn: 'Neurology', enabled: true },
  { id: 'Endocrinology', labelAr: 'الغدد الصماء', labelEn: 'Endocrinology', enabled: true },
  { id: 'Internal Medicine', labelAr: 'الباطنة العامة', labelEn: 'Internal Medicine', enabled: true },
];

export const DEFAULT_SUBSCRIPTION_PLANS: SubscriptionPlanConfig[] = [
  {
    id: 'free',
    name: {
      ar: 'الباقة المجانية',
      en: 'Free Starter',
      fr: 'Gratuit',
      de: 'Kostenlos',
      es: 'Gratis',
      zh: '免费版',
    },
    tagline: {
      ar: 'أساسيات الدراسة اليومية بحد استخدام عادل',
      en: 'Daily foundational medical study with fair usage caps',
      fr: 'Bases médicales quotidiennes avec quotas équitables',
      de: 'Tägliche Grundlagen mit fairem Tageslimit',
      es: 'Estudio médico diario con límites justos',
      zh: '每日基础医学学习与公平配额',
    },
    monthlyUsd: 0,
    yearlyUsd: 0,
    currencyOverrides: {
      USD: { currency: 'USD', symbol: '$', monthlyAmount: 0, yearlyAmount: 0 },
      EUR: { currency: 'EUR', symbol: '€', monthlyAmount: 0, yearlyAmount: 0 },
      SAR: { currency: 'SAR', symbol: 'ر.س', monthlyAmount: 0, yearlyAmount: 0 },
      AED: { currency: 'AED', symbol: 'د.إ', monthlyAmount: 0, yearlyAmount: 0 },
      EGP: { currency: 'EGP', symbol: 'ج.م', monthlyAmount: 0, yearlyAmount: 0 },
      GBP: { currency: 'GBP', symbol: '£', monthlyAmount: 0, yearlyAmount: 0 },
      CNY: { currency: 'CNY', symbol: '¥', monthlyAmount: 0, yearlyAmount: 0 },
    },
    dailyAiLimit: 10,
    dailyCostUnitLimit: 18,
    maxMcqCount: 4,
    maxFlashcardsCount: 4,
    playProductIds: { monthly: '', yearly: '' },
    features: {
      aiTutor: true,
      pdfReader: true,
      imageAnalyzer: true,
      mcqGenerator: true,
      summarizer: true,
      flashcardsSm2: true,
      voiceLearning: false,
      smartMemory: true,
      clinicalConnection: false,
      pdfMcqAndFlashcards: false,
      bilingualExamMode: true,
      offlineSync: true,
      virtualPatient: true,
    },
  },
  {
    id: 'pro',
    name: {
      ar: 'باقة Pro السريرية',
      en: 'MedAI Pro',
      fr: 'MedAI Pro',
      de: 'MedAI Pro',
      es: 'MedAI Pro',
      zh: 'MedAI 专业版',
    },
    tagline: {
      ar: 'لطلاب الطب والامتحانات: PDF MCQ، الصوت الطبي، والربط السريري',
      en: 'For medical exams: PDF-to-MCQ, Voice Learning & Clinical Connections',
      fr: 'Pour les examens médicaux : PDF-MCQ, Audio & Cas Cliniques',
      de: 'Für Medizinstudierende: PDF-MCQ, Audio & Klinische Fälle',
      es: 'Para exámenes médicos: PDF-MCQ, Audio y Casos Clínicos',
      zh: '医学生备考：PDF出题、语音学习与临床关联',
    },
    monthlyUsd: 9.99,
    yearlyUsd: 79.99,
    currencyOverrides: {
      USD: { currency: 'USD', symbol: '$', monthlyAmount: 9.99, yearlyAmount: 79.99 },
      EUR: { currency: 'EUR', symbol: '€', monthlyAmount: 8.99, yearlyAmount: 72.99 },
      SAR: { currency: 'SAR', symbol: 'ر.س', monthlyAmount: 37.5, yearlyAmount: 299 },
      AED: { currency: 'AED', symbol: 'د.إ', monthlyAmount: 36.9, yearlyAmount: 295 },
      EGP: { currency: 'EGP', symbol: 'ج.م', monthlyAmount: 299, yearlyAmount: 2390 },
      GBP: { currency: 'GBP', symbol: '£', monthlyAmount: 7.99, yearlyAmount: 64.99 },
      CNY: { currency: 'CNY', symbol: '¥', monthlyAmount: 68, yearlyAmount: 548 },
    },
    dailyAiLimit: 60,
    dailyCostUnitLimit: 110,
    maxMcqCount: 8,
    maxFlashcardsCount: 8,
    playProductIds: {
      monthly: 'medai_pro_monthly',
      yearly: 'medai_pro_yearly',
    },
    highlighted: true,
    features: {
      aiTutor: true,
      pdfReader: true,
      imageAnalyzer: true,
      mcqGenerator: true,
      summarizer: true,
      flashcardsSm2: true,
      voiceLearning: true,
      smartMemory: true,
      clinicalConnection: true,
      pdfMcqAndFlashcards: true,
      bilingualExamMode: true,
      offlineSync: true,
      virtualPatient: true,
    },
  },
  {
    id: 'premium',
    name: {
      ar: 'باقة Premium العالمية',
      en: 'MedAI Premium',
      fr: 'MedAI Premium',
      de: 'MedAI Premium',
      es: 'MedAI Premium',
      zh: 'MedAI 尊享版',
    },
    tagline: {
      ar: 'سقف استخدام مرتفع، كل اللغات الطبية، والتكرار المتباعد المتقدم',
      en: 'High fair-use AI capacity, all 6+ medical languages & full exam suite',
      fr: 'Haute capacité IA, toutes les langues médicales & suite complète',
      de: 'Hohes KI-Kontingent, alle Fachsprachen & volles Prüfungspaket',
      es: 'Alta capacidad IA, todos los idiomas médicos y suite completa',
      zh: '高配额AI容量、全语种医学双语与完整备考套件',
    },
    monthlyUsd: 19.99,
    yearlyUsd: 159.99,
    currencyOverrides: {
      USD: { currency: 'USD', symbol: '$', monthlyAmount: 19.99, yearlyAmount: 159.99 },
      EUR: { currency: 'EUR', symbol: '€', monthlyAmount: 17.99, yearlyAmount: 144.99 },
      SAR: { currency: 'SAR', symbol: 'ر.س', monthlyAmount: 74.9, yearlyAmount: 599 },
      AED: { currency: 'AED', symbol: 'د.إ', monthlyAmount: 73.9, yearlyAmount: 589 },
      EGP: { currency: 'EGP', symbol: 'ج.م', monthlyAmount: 590, yearlyAmount: 4690 },
      GBP: { currency: 'GBP', symbol: '£', monthlyAmount: 15.99, yearlyAmount: 129.99 },
      CNY: { currency: 'CNY', symbol: '¥', monthlyAmount: 138, yearlyAmount: 1098 },
    },
    dailyAiLimit: 200,
    dailyCostUnitLimit: 360,
    maxMcqCount: 8,
    maxFlashcardsCount: 10,
    playProductIds: {
      monthly: 'medai_premium_monthly',
      yearly: 'medai_premium_yearly',
    },
    features: {
      aiTutor: true,
      pdfReader: true,
      imageAnalyzer: true,
      mcqGenerator: true,
      summarizer: true,
      flashcardsSm2: true,
      voiceLearning: true,
      smartMemory: true,
      clinicalConnection: true,
      pdfMcqAndFlashcards: true,
      bilingualExamMode: true,
      offlineSync: true,
      virtualPatient: true,
    },
  },
];

export const DEFAULT_REGIONAL_POLICY: RegionalAccessPolicy = {
  freeAccessCountries: ['YE'],
  yemenUnlockedTier: 'premium',
  travelGraceDays: 30,
  yemenDailyAiCap: 120,
  yemenDailyCostUnitCap: 220,
};

export const DEFAULT_COST_LIMITS: AiCostLimitsConfig = {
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
    virtualPatient: 2,
  },
};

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
    teachingEngine: true,
    virtualPatient: true,
  },
  disciplines: DEFAULT_DISCIPLINES,
  supportedLanguages: DEFAULT_SUPPORTED_LANGUAGES,
  subscriptionPlans: DEFAULT_SUBSCRIPTION_PLANS,
  regionalPolicy: DEFAULT_REGIONAL_POLICY,
  costLimits: DEFAULT_COST_LIMITS,
  updatedAt: new Date().toISOString(),
};

const DEFAULT_CATALOG: RemoteMedicalCatalog = {
  version: 1,
  updatedAt: new Date().toISOString(),
  questionPacks: [
    {
      id: 'pack_q_cardio_s1',
      discipline: 'Physiology',
      titleArabic: 'أصوات القلب والدورة القلبية',
      titleEnglish: 'Heart Sounds S1 & Cardiac Cycle',
      stemArabic:
        'عند بدء الانقباض البطيني متساوي الحجم (Isovolumetric Contraction)، ما الحدث الصمامي المسؤول مباشرة عن توليد الصوت القلبي الأول (S1)؟',
      options: [
        {
          label: 'A',
          textArabic: 'إغلاق الصمامين الأذينيين البطينيين (الميترالي وثلاثي الشرف)',
          englishHighlight: 'Closure of Mitral & Tricuspid (AV) Valves',
          isCorrect: true,
          explanationArabic:
            'صحيح: يرتفع ضغط البطينين فوق ضغط الأذينين فينغلق الصمامان الميترالي وثلاثي الشرف بقوة محدثين الصوت S1.',
        },
        {
          label: 'B',
          textArabic: 'إغلاق الصمامين الهلاليين الأبهري والرئوي',
          englishHighlight: 'Closure of Aortic & Pulmonic Valves',
          isCorrect: false,
          explanationArabic:
            'خطأ: إغلاق الصمامين الهلاليين في بداية الانبساط يُنتج الصوت القلبي الثاني (S2) وليس الأول.',
        },
        {
          label: 'C',
          textArabic: 'انفتاح الصمام الأبهري مع بدء القذف البطيني',
          englishHighlight: 'Opening of Aortic Valve',
          isCorrect: false,
          explanationArabic:
            'خطأ: انفتاح الصمامات الطبيعية يكون صامتاً ولا يُصدر S1.',
        },
        {
          label: 'D',
          textArabic: 'انقباض الأذينين في نهاية الانبساط',
          englishHighlight: 'Atrial Systole',
          isCorrect: false,
          explanationArabic:
            'خطأ: انقباض الأذينين ضد بطين متيبس يرتبط بالصوت المرضي الرابع (S4) وليس S1.',
        },
      ],
      takeawayArabic: 'S1 = إغلاق AV Valves (بداية Systole)، بينما S2 = إغلاق Semilunar Valves (بداية Diastole).',
      updatedAt: new Date().toISOString(),
    },
  ],
  flashcardPacks: [
    {
      id: 'pack_fc_loop_diuretic',
      discipline: 'Pharmacology',
      frontArabic: 'ما موقع العمل الجزيئي لمدرات العروة (Loop Diuretics) في النفرون؟',
      frontEnglishTerm: 'NKCC2 Cotransporter in Thick Ascending Limb',
      backArabic:
        'تثبّط ناقل Na⁺/K⁺/2Cl⁻ (NKCC2) في الجزء الصاعد السميك من عروة هنلي (Thick Ascending Limb)، مما يقلل التدرج الأسموزي اللبي ويزيد طرح الصوديوم والماء والكالسيوم.',
      hintArabic: 'يسبب فقدان البوتاسيوم والكالسيوم (Loops Lose Calcium)',
      updatedAt: new Date().toISOString(),
    },
  ],
};

function getDataDir(): string {
  return path.resolve(process.cwd(), '.data');
}

function getConfigFile(): string {
  return path.join(getDataDir(), 'central_config.json');
}

function getCatalogFile(): string {
  return path.join(getDataDir(), 'remote_catalog.json');
}

function ensureDir() {
  const dir = getDataDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function readCentralConfig(): CentralAppConfig {
  ensureDir();
  const cfgFile = getConfigFile();
  if (!fs.existsSync(cfgFile)) {
    return DEFAULT_CONFIG;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(cfgFile, 'utf-8')) as Partial<CentralAppConfig>;
    return {
      ...DEFAULT_CONFIG,
      ...raw,
      featureFlags: {
        ...DEFAULT_CONFIG.featureFlags,
        ...(raw.featureFlags || {}),
      },
      disciplines:
        Array.isArray(raw.disciplines) && raw.disciplines.length > 0
          ? raw.disciplines
          : DEFAULT_CONFIG.disciplines,
      supportedLanguages:
        Array.isArray(raw.supportedLanguages) && raw.supportedLanguages.length > 0
          ? raw.supportedLanguages
          : DEFAULT_CONFIG.supportedLanguages,
      subscriptionPlans:
        Array.isArray(raw.subscriptionPlans) && raw.subscriptionPlans.length > 0
          ? raw.subscriptionPlans
          : DEFAULT_CONFIG.subscriptionPlans,
      regionalPolicy: {
        ...DEFAULT_CONFIG.regionalPolicy,
        ...(raw.regionalPolicy || {}),
        freeAccessCountries:
          Array.isArray(raw.regionalPolicy?.freeAccessCountries) &&
          raw.regionalPolicy.freeAccessCountries.length > 0
            ? raw.regionalPolicy.freeAccessCountries.map((c) => c.toUpperCase())
            : DEFAULT_CONFIG.regionalPolicy.freeAccessCountries,
      },
      costLimits: {
        ...DEFAULT_CONFIG.costLimits,
        ...(raw.costLimits || {}),
        featureWeights: {
          ...DEFAULT_CONFIG.costLimits.featureWeights,
          ...(raw.costLimits?.featureWeights || {}),
        },
      },
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function updateCentralConfig(patch: Partial<CentralAppConfig>): CentralAppConfig {
  const current = readCentralConfig();
  const next: CentralAppConfig = {
    ...current,
    ...patch,
    version: current.version + 1,
    featureFlags: {
      ...current.featureFlags,
      ...(patch.featureFlags || {}),
    },
    disciplines:
      Array.isArray(patch.disciplines) && patch.disciplines.length > 0
        ? patch.disciplines
        : current.disciplines,
    supportedLanguages:
      Array.isArray(patch.supportedLanguages) && patch.supportedLanguages.length > 0
        ? patch.supportedLanguages
        : current.supportedLanguages,
    subscriptionPlans:
      Array.isArray(patch.subscriptionPlans) && patch.subscriptionPlans.length > 0
        ? patch.subscriptionPlans
        : current.subscriptionPlans,
    regionalPolicy: {
      ...current.regionalPolicy,
      ...(patch.regionalPolicy || {}),
      freeAccessCountries: Array.isArray(patch.regionalPolicy?.freeAccessCountries)
        ? patch.regionalPolicy.freeAccessCountries.map((c) => c.trim().toUpperCase()).filter(Boolean)
        : current.regionalPolicy.freeAccessCountries,
    },
    costLimits: {
      ...current.costLimits,
      ...(patch.costLimits || {}),
      featureWeights: {
        ...current.costLimits.featureWeights,
        ...(patch.costLimits?.featureWeights || {}),
      },
    },
    updatedAt: new Date().toISOString(),
  };
  ensureDir();
  fs.writeFileSync(getConfigFile(), JSON.stringify(next, null, 2), 'utf-8');
  return next;
}

export function readRemoteCatalog(): RemoteMedicalCatalog {
  ensureDir();
  const catFile = getCatalogFile();
  if (!fs.existsSync(catFile)) {
    return DEFAULT_CATALOG;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(catFile, 'utf-8')) as Partial<RemoteMedicalCatalog>;
    return {
      version: Number(raw.version || 1),
      updatedAt: raw.updatedAt || DEFAULT_CATALOG.updatedAt,
      questionPacks: Array.isArray(raw.questionPacks) ? raw.questionPacks : DEFAULT_CATALOG.questionPacks,
      flashcardPacks: Array.isArray(raw.flashcardPacks) ? raw.flashcardPacks : DEFAULT_CATALOG.flashcardPacks,
    };
  } catch {
    return DEFAULT_CATALOG;
  }
}

export function addRemoteQuestionPack(
  input: Omit<RemoteQuestionPackItem, 'id' | 'updatedAt'>
): RemoteMedicalCatalog {
  const catalog = readRemoteCatalog();
  const item: RemoteQuestionPackItem = {
    ...input,
    id: `pack_q_${crypto.randomUUID().slice(0, 8)}`,
    updatedAt: new Date().toISOString(),
  };
  const next: RemoteMedicalCatalog = {
    version: catalog.version + 1,
    updatedAt: item.updatedAt,
    questionPacks: [item, ...catalog.questionPacks].slice(0, 200),
    flashcardPacks: catalog.flashcardPacks,
  };
  ensureDir();
  fs.writeFileSync(getCatalogFile(), JSON.stringify(next, null, 2), 'utf-8');
  return next;
}

export function addRemoteFlashcardPack(
  input: Omit<RemoteFlashcardPackItem, 'id' | 'updatedAt'>
): RemoteMedicalCatalog {
  const catalog = readRemoteCatalog();
  const item: RemoteFlashcardPackItem = {
    ...input,
    id: `pack_fc_${crypto.randomUUID().slice(0, 8)}`,
    updatedAt: new Date().toISOString(),
  };
  const next: RemoteMedicalCatalog = {
    version: catalog.version + 1,
    updatedAt: item.updatedAt,
    questionPacks: catalog.questionPacks,
    flashcardPacks: [item, ...catalog.flashcardPacks].slice(0, 200),
  };
  ensureDir();
  fs.writeFileSync(getCatalogFile(), JSON.stringify(next, null, 2), 'utf-8');
  return next;
}
