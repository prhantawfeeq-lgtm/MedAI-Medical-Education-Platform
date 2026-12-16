export type ScreenId =
  | 'home'
  | 'tutor'
  | 'virtual_patient'
  | 'pdf'
  | 'image'
  | 'mcq'
  | 'summarizer'
  | 'flashcards'
  | 'voice'
  | 'smart_memory'
  | 'offline'
  | 'subscription'
  | 'architecture';

export interface MedicalTermPair {
  english: string;
  arabic: string;
}

export const MEDICAL_SUBJECTS = [
  { id: 'Anatomy', labelAr: 'التشريح' },
  { id: 'Physiology', labelAr: 'علم وظائف الأعضاء' },
  { id: 'Histology', labelAr: 'علم الأنسجة' },
  { id: 'Biochemistry', labelAr: 'الكيمياء الحيوية' },
  { id: 'Parasitology', labelAr: 'علم الطفيليات' },
  { id: 'Pathology', labelAr: 'علم الأمراض' },
  { id: 'Pharmacology', labelAr: 'علم الأدوية' },
  { id: 'Microbiology', labelAr: 'الأحياء الدقيقة' },
  { id: 'Cardiology', labelAr: 'أمراض القلب' },
  { id: 'Nephrology', labelAr: 'أمراض الكلى' },
  { id: 'Neurology', labelAr: 'الأعصاب' },
  { id: 'Endocrinology', labelAr: 'الغدد الصماء' },
  { id: 'Internal Medicine', labelAr: 'الباطنة العامة' },
] as const;

export type EvidenceClass = 'established_fact' | 'evolving_guideline' | 'emerging_or_uncertain';

export type SourceVerificationScope =
  | 'live_pubmed_verified'
  | 'open_reference_verified'
  | 'textbook_curriculum_alignment';

export interface SourceCitation {
  id: string;
  title: string;
  authorOrOrganization: string;
  editionOrJournal: string;
  publicationYear: number | null;
  chapterOrSection: string | null;
  url: string;
  pmid?: string;
  lastVerifiedAt: string;
  evidenceClass: EvidenceClass;
  verificationScope: SourceVerificationScope;
  copyrightNotice: string;
}

export interface PedagogyStep {
  stepNumber: number;
  stepKey: string;
  title: string;
  content: string;
  englishTerm?: string;
}

export interface ComprehensionCheck {
  questionStem: string;
  options: Array<{ label: string; text: string }>;
  correctLabel: string;
  explanation: string;
  examLanguage?: string;
}

export interface TutorMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  keyTerms?: MedicalTermPair[];
  clinicalPearl?: string;
  topicTitleArabic?: string;
  topicTitleEnglish?: string;
  subject?: string;
  referencedMemoryTopics?: string[];
  illustrations?: MedicalIllustration[];
  pedagogySteps?: PedagogyStep[];
  comprehensionCheck?: ComprehensionCheck;
  sourceCitations?: SourceCitation[];
  evidenceNote?: string;
  misconceptionDiagnosis?: string;
  conceptLinks?: string[];
  masteryLevel?: number;
  masteryStageLabel?: string;
  masteryNote?: string;
  understoodEstimateReached?: boolean;
  questionText?: string;
  timestamp: string;
}

export interface TutorMemorySeed {
  topicId: string;
  topicTitleArabic: string;
  topicTitleEnglish: string;
  subject: string;
  questionText?: string;
  summaryFactArabic: string;
  teachUntilUnderstand?: boolean;
}

export interface PdfSectionAnalysis {
  sectionNumber: number;
  sectionTitleArabic: string;
  sectionTitleEnglish: string;
  fromLectureContent?: string;
  verifiedExternalAdditions?: string;
  detailedExplanationArabic: string;
  keyTerms: MedicalTermPair[];
  clinicalPearlArabic: string;
}

export interface PdfLectureAnalysis {
  lectureTitleArabic: string;
  lectureTitleEnglish: string;
  subjectArea: string;
  overviewArabic: string;
  sections: PdfSectionAnalysis[];
  sourceCitations?: SourceCitation[];
}

export type ImageDiscipline = 'anatomy' | 'histology' | 'parasitology' | 'pathology';

export type ImageCategoryKind =
  | 'real_clinical'
  | 'real_scientific'
  | 'educational_diagram'
  | 'ai_illustration';

export interface IdentifiedStructure {
  pinNumber?: number;
  xPercent?: number;
  yPercent?: number;
  nameEnglish: string;
  nameArabic: string;
  visualLocationArabic: string;
  functionOrSignificanceArabic: string;
}

export interface OspeQuestion {
  questionArabic: string;
  questionEnglish: string;
  modelAnswerArabic: string;
  keyFindingArabic: string;
}

export interface MedicalImageAnalysis {
  specimenTitleArabic: string;
  specimenTitleEnglish: string;
  discipline: ImageDiscipline;
  modalityOrStain: string;
  imageCategory?: ImageCategoryKind;
  overviewArabic: string;
  structures: IdentifiedStructure[];
  ospeQuestions?: OspeQuestion[];
  examPearlsArabic: string[];
  sourceCitations?: SourceCitation[];
}

export interface McqOption {
  label: 'A' | 'B' | 'C' | 'D';
  textArabic: string;
  englishHighlight: string;
  isCorrect: boolean;
  explanationArabic: string;
  misconceptionHint?: string;
}

export interface McqQuestion {
  id: string;
  stemArabic: string;
  englishKeyPhrase: string;
  systemTag: string;
  options: McqOption[];
  takeawayArabic: string;
}

export interface LectureSummarySection {
  headingArabic: string;
  headingEnglish: string;
  bulletPointsArabic: string[];
}

export interface LectureSummary {
  titleArabic: string;
  titleEnglish: string;
  learningObjectivesArabic: string[];
  sections: LectureSummarySection[];
  fromLectureContent?: string[];
  verifiedExternalAdditions?: string[];
  highYieldComparisons: {
    conceptEnglish: string;
    arabicSummary: string;
  }[];
  clinicalPearlsArabic: string[];
  sourceCitations?: SourceCitation[];
}

export interface Flashcard {
  id: string;
  frontArabic: string;
  frontEnglishTerm: string;
  backArabic: string;
  hintArabic: string;
  category: string;
  mastered: boolean;
  reviewCount: number;
  easeFactor?: number;
  intervalDays?: number;
  repetitions?: number;
  nextReviewAt?: number;
  lastReviewedAt?: number;
  createdAt: string;
}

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
  teachingEngine?: boolean;
  virtualPatient?: boolean;
}

export interface RemoteDisciplineItem {
  id: string;
  labelAr: string;
  labelEn: string;
  enabled: boolean;
}

export interface LanguageConfigItem {
  code: string;
  nativeName: string;
  englishName: string;
  direction: 'rtl' | 'ltr';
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

export interface CountryBillingAvailability {
  countryCode: string;
  countryNameEn: string;
  currency: string;
  playBillingAvailable: boolean;
  freeAccessPolicyActive: boolean;
  supportedPaymentRails: string[];
  note: string;
}

export interface ResolvedUserEntitlement {
  userId: string;
  countryCode: string;
  countrySource: 'edge_geo_header' | 'verified_origin_grace' | 'fallback_global';
  effectiveTier: SubscriptionTierId;
  reason:
    | 'yemen_free_access'
    | 'yemen_travel_grace'
    | 'travel_grace_expired'
    | 'google_play_subscription'
    | 'standard_free';
  yemenFreeAccessActive: boolean;
  travelGraceActive: boolean;
  travelGraceDaysRemaining: number;
  travelGraceUntilIso: string | null;
  verifiedOriginCountry: string | null;
  tamperRiskFlag: boolean;
  dailyAiLimit: number;
  dailyCostUnitLimit: number;
  maxMcqCount: number;
  maxFlashcardsCount: number;
  allowedFeatures: TierFeatureEntitlements;
  billingAvailability: CountryBillingAvailability;
}

export interface UsageQuotaSnapshot {
  dateKey: string;
  requestsToday: number;
  dailyLimit: number;
  remainingToday: number;
  costUnitsToday: number;
  dailyCostUnitLimit: number;
  estimatedUsdToday: number;
  resetAtIso: string;
}

export interface CostTelemetrySummary {
  dateKey: string;
  activeUsersToday: number;
  totalRequestsToday: number;
  totalCostUnitsToday: number;
  estimatedUsdToday: number;
  dailyBudgetUsd: number;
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
  options: McqOption[];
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

export interface VoiceLearningTurn {
  id: string;
  transcript: string;
  answerArabic: string;
  spokenSummaryArabic: string;
  keyTerms: MedicalTermPair[];
  audioBase64?: string;
  mimeType?: string;
  timestamp: string;
}

export type LearningSourceFeature = 'tutor' | 'pdf' | 'image' | 'mcq' | 'summarizer' | 'voice';

export interface UserMemoryProfile {
  uid: string;
  displayName: string;
  consentToLearningHistory: boolean;
  notificationsPaused: boolean;
  notificationFrequencyHours: number;
  quietHoursStart: number;
  quietHoursEnd: number;
  preferredSubjects: string[];
  defaultIntervalDays: number;
}

export interface LearningHistoryItem {
  id: string;
  uid: string;
  topicTitleArabic: string;
  topicTitleEnglish: string;
  subject: string;
  sourceFeature: LearningSourceFeature;
  summaryFactArabic: string;
  fullExplanationArabic: string;
  clinicalScenarioArabic: string;
  questionText?: string;
  reviewEnabled?: boolean;
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  nextReviewAt: number;
  lastReviewedAt: number;
  mastered: boolean;
}

export type SmartNotificationType = 'spaced_review' | 'recommended_fact' | 'clinical_connection';

export interface SmartNotificationItem {
  id: string;
  uid: string;
  type: SmartNotificationType;
  topicId: string;
  titleArabic: string;
  titleEnglish: string;
  factPreviewArabic: string;
  fullExplanationArabic: string;
  clinicalScenarioArabic: string;
  subject: string;
  read: boolean;
  scheduledFor: number;
}

export interface ClinicalConnectionScenario {
  scenarioTitleArabic: string;
  scenarioTitleEnglish: string;
  subject: string;
  patientVignetteArabic: string;
  keyFindingsArabic: string[];
  mechanismLinkArabic: string;
  clinicalReasoningPearlArabic: string;
  educationalBoundaryNoteArabic: string;
  sourceCitations?: SourceCitation[];
}

export interface VirtualPatientCase {
  caseId: string;
  discipline: string;
  difficulty: 'basic' | 'clinical';
  caseTitleArabic: string;
  caseTitleEnglish: string;
  patientAlias: string;
  age: number;
  sex: string;
  setting: string;
  chiefComplaint: string;
  openingStatement: string;
  vitalSigns: {
    bp: string;
    hr: string;
    rr: string;
    temp: string;
    spo2: string;
  };
  suggestedHistoryQuestions: string[];
  availableExamSystems: string[];
  availableDiagnosticTests: string[];
  educationalDisclaimer: string;
  sourceCitations?: SourceCitation[];
}

export interface VirtualPatientLogEntry {
  id: string;
  actionType: 'history' | 'physical_exam' | 'diagnostic_test';
  requestText: string;
  responseText: string;
  clinicalFindingSummary: string;
  teachingHint: string;
}

export interface VirtualPatientEvaluation {
  isPrimaryDiagnosisAccurate: boolean;
  finalDiagnosis: string;
  differentialFeedback: string;
  misconceptionDiagnosis: string;
  missedFindings: string[];
  pathophysiologyLink: string;
  clinicalTakeaways: string[];
  rubricChecklist: {
    historyGathered: boolean;
    examTargeted: boolean;
    testsJustified: boolean;
    reasoningSound: boolean;
  };
  sourceCitations?: SourceCitation[];
}

export type IllustrationDiscipline =
  | 'Anatomy'
  | 'Histology'
  | 'Physiology'
  | 'Parasitology'
  | 'Pathology'
  | 'Embryology'
  | 'Biochemistry';

export type IllustrationSourceKind = 'real_scientific' | 'ai_illustration';

export interface IllustrationPin {
  id: string;
  xPercent: number;
  yPercent: number;
  labelEnglish: string;
  explanationArabic: string;
}

export interface MedicalIllustration {
  id: string;
  discipline: IllustrationDiscipline;
  titleArabic: string;
  titleEnglish: string;
  imageUrl: string;
  sourceKind: IllustrationSourceKind;
  sourceName: string;
  sourceAuthor?: string;
  sourceLicense?: string;
  sourceUrl?: string;
  linkedParagraphSnippet: string;
  scientificCaptionArabic: string;
  pins: IllustrationPin[];
  nonDiagnosticNoteArabic: string;
}

export interface OfflineSavedPdf {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  fileBase64?: string;
  rawText?: string;
  analysis?: PdfLectureAnalysis;
  illustrations?: MedicalIllustration[];
  savedAt: number;
}

export interface OfflineSavedExplanation {
  id: string;
  question: string;
  topicTitleArabic: string;
  topicTitleEnglish: string;
  subject: string;
  explanationArabic: string;
  keyTerms: MedicalTermPair[];
  clinicalPearl: string;
  illustrations?: MedicalIllustration[];
  savedAt: number;
}

export interface OfflineSavedSummary {
  id: string;
  summary: LectureSummary;
  illustrations?: MedicalIllustration[];
  savedAt: number;
}

export interface OfflineQuizScore {
  answered: number;
  correct: number;
  total: number;
  completedAt: number;
}

export interface OfflineSavedQuiz {
  id: string;
  topic: string;
  difficulty: 'basic' | 'clinical';
  questions: McqQuestion[];
  lastAnswers?: Record<string, string>;
  lastScore?: OfflineQuizScore;
  savedAt: number;
}

export interface OfflineSavedImage {
  id: string;
  titleArabic: string;
  titleEnglish: string;
  discipline: string;
  imageDataUrl: string;
  sourceKind: IllustrationSourceKind | 'user_specimen';
  sourceAttribution: string;
  scientificCaptionArabic: string;
  pins?: IllustrationPin[];
  analysis?: MedicalImageAnalysis;
  savedAt: number;
}

export type OfflineSyncKind = 'flashcard_toggle' | 'quiz_completed' | 'memory_review';

export interface OfflineSyncTask {
  id: string;
  kind: OfflineSyncKind;
  payload: Record<string, unknown>;
  createdAt: number;
  status: 'pending' | 'failed';
  errorMessage?: string;
}

