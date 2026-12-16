export type CoreLocaleKey = 'ar' | 'en' | 'fr' | 'de' | 'es' | 'zh';

export interface UiDictionary {
  nav: {
    studySections: string;
    home: string;
    tutor: string;
    pdf: string;
    pdfShort: string;
    image: string;
    imageShort: string;
    mcq: string;
    mcqShort: string;
    summarizer: string;
    flashcards: string;
    voice: string;
    smartMemory: string;
    smartMemoryShort: string;
    offline: string;
    offlineShort: string;
    subscription: string;
    architecture: string;
    virtualPatient: string;
  };
  langControls: {
    sectionTitle: string;
    uiLanguageLabel: string;
    aiExplanationLabel: string;
    termLanguageLabel: string;
    examLanguageLabel: string;
    bilingualTermsToggle: string;
    contextPreservedNote: string;
  };
  home: {
    heroSubtitle: string;
    heroTitle: string;
    heroDesc: string;
    startTutorBtn: string;
    uploadPdfBtn: string;
    savedCardsLabel: string;
    coreDisciplinesLabel: string;
    plansStatusLabel: string;
    activeTierBadge: string;
    yemenFreeBadge: string;
    quickToolsHeading: string;
    toolTutorDesc: string;
    toolPdfDesc: string;
    toolImageDesc: string;
    toolMcqDesc: string;
    toolSummarizerDesc: string;
    toolFlashcardsDesc: string;
    toolVoiceDesc: string;
    toolOfflineDesc: string;
    toolSubscriptionDesc: string;
    toolVirtualPatientDesc: string;
    disclaimer: string;
  };
  subscription: {
    pageTitle: string;
    pageSubtitle: string;
    currentStatusTitle: string;
    yemenUnlockedTitle: string;
    yemenUnlockedDesc: string;
    travelGraceTitle: string;
    travelGraceDesc: string;
    standardTierTitle: string;
    dailyUsageLabel: string;
    requestsUnit: string;
    costUnitsLabel: string;
    billingCycleMonthly: string;
    billingCycleYearly: string;
    currencyLabel: string;
    countryCheckTitle: string;
    countryCheckBtn: string;
    playAvailable: string;
    playRestricted: string;
    freeRegionTag: string;
    perMonth: string;
    perYear: string;
    freeForever: string;
    currentPlanBtn: string;
    playAndroidCheckoutNote: string;
    limitsDailyAi: string;
    limitsMcqMax: string;
    limitsFlashcardsMax: string;
  };
  common: {
    quotaRemaining: string;
    upgradeNeededTitle: string;
    openPlansBtn: string;
  };
}

const AR: UiDictionary = {
  nav: {
    studySections: 'أقسام الدراسة',
    home: 'الرئيسية',
    tutor: 'المعلم الطبي',
    pdf: 'قارئ PDF',
    pdfShort: 'المحاضرات',
    image: 'تحليل الصور',
    imageShort: 'الصور الطبية',
    mcq: 'أسئلة MCQ',
    mcqShort: 'اختبارات',
    summarizer: 'ملخّص المحاضرات',
    flashcards: 'البطاقات التعليمية',
    voice: 'التعلّم الصوتي',
    smartMemory: 'الذاكرة الذكية',
    smartMemoryShort: 'الذاكرة',
    offline: 'الدراسة دون إنترنت',
    offlineShort: 'الأوفلاين',
    subscription: 'الباقات والاشتراكات',
    architecture: 'بنية Android والإدارة',
    virtualPatient: 'المريض الافتراضي',
  },
  langControls: {
    sectionTitle: 'إعدادات اللغات',
    uiLanguageLabel: 'لغة الواجهة',
    aiExplanationLabel: 'لغة الشرح الطبي (AI)',
    termLanguageLabel: 'لغة المصطلحات',
    examLanguageLabel: 'لغة الامتحانات والأسئلة (Exam Language)',
    bilingualTermsToggle: 'عرض المصطلحات بلغتين',
    contextPreservedNote: 'يتم الاحتفاظ بسياق المحادثة الطبية عند تغيير اللغة في أي وقت.',
  },
  home: {
    heroSubtitle: 'بيئة تعليم طبي عالمية متعددة اللغات',
    heroTitle: 'تعلّم الطب بعمق، اربط الآليات السريرية، واستعد للامتحانات.',
    heroDesc:
      'منصة متكاملة لطلاب الطب والعلوم الصحية: شرح أكاديمي متعدد اللغات، قراءة محاضرات PDF، تحليل الصور الطبية، توليد MCQ، وبطاقات التكرار المتباعد.',
    startTutorBtn: 'ابدأ مع المعلم الطبي',
    uploadPdfBtn: 'ارفع محاضرة PDF',
    savedCardsLabel: 'البطاقات المحفوظة',
    coreDisciplinesLabel: 'تخصصات متاحة',
    plansStatusLabel: 'الباقة والوصول',
    activeTierBadge: 'الباقة النشطة',
    yemenFreeBadge: 'وصول اليمن المجاني مفعّل',
    quickToolsHeading: 'أدوات الدراسة المتكاملة',
    toolTutorDesc: 'شرح طبي منظم متعدد اللغات مع الحفاظ على سياق الحوار',
    toolPdfDesc: 'تقسيم المحاضرات الطويلة فقرة بفقرة مع مصطلحات طبية',
    toolImageDesc: 'تحليل صور التشريح والأنسجة والطفيليات والأمراض + OSPE',
    toolMcqDesc: 'اختبارات طبية مع تعليل تفصيلي لكل خيار صحيح وخاطئ',
    toolSummarizerDesc: 'ملخصات مركزة عالية العائد ومقارنات للامتحانات',
    toolFlashcardsDesc: 'مراجعة ذكية بنظام التكرار المتباعد SM-2 محلياً وسحابياً',
    toolVoiceDesc: 'اسأل بصوتك واستمع للشرح الطبي بالصوت الطبيعي',
    toolOfflineDesc: 'افتح محاضرات PDF والصور والبطاقات والاختبارات دون إنترنت',
    toolSubscriptionDesc: 'عرض الباقات العالمية، العملات، سياسة اليمن المجانية والرصيد اليومي',
    toolVirtualPatientDesc: 'محاكاة سريرية تفاعلية لأخذ التاريخ المرضي والفحص وتشخيص الحالات',
    disclaimer:
      'تنبيه أكاديمي: MedAI أداة تعليمية لطلبة الطب والعلوم الصحية فقط، ولا تُستخدم للتشخيص السريري أو وصف العلاج.',
  },
  subscription: {
    pageTitle: 'الاشتراكات العالمية والوصول المجاني لليمن',
    pageSubtitle: 'خطط مرنة بعملات محلية، حماية للتكاليف، ووصول مجاني كامل للمؤهلين في اليمن عبر التحقق الخادمي.',
    currentStatusTitle: 'حالة الوصول الحالية (موثّقة من الخادم)',
    yemenUnlockedTitle: 'سياسة الوصول المجاني لليمن مفعّلة',
    yemenUnlockedDesc: 'تم فتح جميع مزايا باقة Premium مجاناً لطلاب الطب في اليمن بسقف يومي عادل.',
    travelGraceTitle: 'فترة السماح للسفر نشطة',
    travelGraceDesc: 'لا يزال وصول اليمن المجاني مفعّلاً أثناء السفر للأيام المتبقية:',
    standardTierTitle: 'الباقة المفعّلة حالياً',
    dailyUsageLabel: 'الاستهلاك اليومي للذكاء الاصطناعي',
    requestsUnit: 'طلب',
    costUnitsLabel: 'وحدات التكلفة اليومية',
    billingCycleMonthly: 'شهري',
    billingCycleYearly: 'سنوي (توفير ~33%)',
    currencyLabel: 'العملة',
    countryCheckTitle: 'فحص توفر الدفع حسب الدولة',
    countryCheckBtn: 'فحص الدولة',
    playAvailable: 'الدفع عبر Google Play متاح لهذه الدولة.',
    playRestricted: 'Google Play غير متاح أو مُقيّد في هذه الدولة.',
    freeRegionTag: 'سياسة الوصول المجاني مفعّلة (0$)',
    perMonth: '/ شهر',
    perYear: '/ سنة',
    freeForever: 'مجاني دائماً',
    currentPlanBtn: 'الباقة الحالية',
    playAndroidCheckoutNote:
      'تتم عمليات الشراء داخل تطبيق Android عبر Google Play Billing مع تحقق خادمي عبر Android Publisher API.',
    limitsDailyAi: 'حد الطلبات اليومي',
    limitsMcqMax: 'أقصى أسئلة في التوليد',
    limitsFlashcardsMax: 'أقصى بطاقات في التوليد',
  },
  common: {
    quotaRemaining: 'المتبقي اليوم',
    upgradeNeededTitle: 'ميزة تتطلب الترقية',
    openPlansBtn: 'عرض الباقات',
  },
};

const EN: UiDictionary = {
  nav: {
    studySections: 'Study Modules',
    home: 'Home',
    tutor: 'AI Medical Tutor',
    pdf: 'PDF Reader',
    pdfShort: 'Lectures',
    image: 'Image Lab',
    imageShort: 'Medical Images',
    mcq: 'MCQ Bank',
    mcqShort: 'Quizzes',
    summarizer: 'Lecture Summarizer',
    flashcards: 'Flashcards',
    voice: 'Voice Learning',
    smartMemory: 'Smart Memory',
    smartMemoryShort: 'Memory',
    offline: 'Offline Study',
    offlineShort: 'Offline',
    subscription: 'Plans & Billing',
    architecture: 'Android & Admin',
    virtualPatient: 'Virtual Patient',
  },
  langControls: {
    sectionTitle: 'Language Controls',
    uiLanguageLabel: 'Interface Language',
    aiExplanationLabel: 'AI Explanation Language',
    termLanguageLabel: 'Terminology Language',
    examLanguageLabel: 'Exam & Quiz Language',
    bilingualTermsToggle: 'Bilingual Medical Terms',
    contextPreservedNote: 'Conversation history is preserved when switching languages mid-session.',
  },
  home: {
    heroSubtitle: 'Global Multilingual Medical Learning Platform',
    heroTitle: 'Master medicine deeply, connect pathophysiology, and excel in clinical exams.',
    heroDesc:
      'Complete medical study suite: multilingual AI tutor, PDF lecture walkthroughs, interactive anatomy & histology image labs, justified MCQs, and SM-2 flashcards.',
    startTutorBtn: 'Open AI Medical Tutor',
    uploadPdfBtn: 'Upload PDF Lecture',
    savedCardsLabel: 'Saved Flashcards',
    coreDisciplinesLabel: 'Disciplines Ready',
    plansStatusLabel: 'Access Tier',
    activeTierBadge: 'Active Plan',
    yemenFreeBadge: 'Yemen Free Access Active',
    quickToolsHeading: 'Core Medical Study Tools',
    toolTutorDesc: 'Structured multilingual medical explanations preserving chat context',
    toolPdfDesc: 'Break dense medical PDFs section by section with bilingual terms',
    toolImageDesc: 'Interactive Anatomy, Histology, Parasitology & Pathology pins + OSPE',
    toolMcqDesc: 'Clinical & basic MCQs with detailed rationales for every option',
    toolSummarizerDesc: 'High-yield exam summaries and comparative concept tables',
    toolFlashcardsDesc: 'SM-2 spaced-repetition active recall synced offline and online',
    toolVoiceDesc: 'Ask spoken medical questions and listen to natural tutor audio',
    toolOfflineDesc: 'Study downloaded PDFs, medical images, flashcards, and quizzes offline',
    toolSubscriptionDesc: 'Global plans, multi-currency pricing, Yemen Free Access & AI quota',
    toolVirtualPatientDesc: 'Interactive clinical simulation for taking history, exam, and differential diagnosis',
    disclaimer:
      'Academic Disclaimer: MedAI is strictly for medical education and must not be used for real-patient diagnosis or treatment.',
  },
  subscription: {
    pageTitle: 'Global Subscriptions & Yemen Free Access Policy',
    pageSubtitle: 'Localized currency pricing, server-enforced AI cost guardrails, and zero-charge Yemen access.',
    currentStatusTitle: 'Verified Server Entitlement',
    yemenUnlockedTitle: 'Yemen Free Access Policy Active',
    yemenUnlockedDesc: 'Full MedAI Premium features are unlocked at zero cost with fair daily usage caps.',
    travelGraceTitle: 'Yemen Travel Grace Period Active',
    travelGraceDesc: 'Free access remains active while traveling abroad. Days remaining:',
    standardTierTitle: 'Active Plan Tier',
    dailyUsageLabel: 'Daily AI Usage Meter',
    requestsUnit: 'req',
    costUnitsLabel: 'Daily Cost Units',
    billingCycleMonthly: 'Monthly',
    billingCycleYearly: 'Yearly (~33% off)',
    currencyLabel: 'Currency',
    countryCheckTitle: 'Country Payment Availability Check',
    countryCheckBtn: 'Check Country',
    playAvailable: 'Google Play Billing is supported in this country.',
    playRestricted: 'Google Play Billing is unavailable or restricted in this country.',
    freeRegionTag: 'Free Access Policy Active ($0)',
    perMonth: '/ mo',
    perYear: '/ yr',
    freeForever: 'Free Forever',
    currentPlanBtn: 'Current Plan',
    playAndroidCheckoutNote:
      'Paid subscriptions process natively on Android via Google Play Billing and verify server-side via Android Publisher API.',
    limitsDailyAi: 'Daily AI Requests',
    limitsMcqMax: 'Max MCQs / Run',
    limitsFlashcardsMax: 'Max Flashcards / Run',
  },
  common: {
    quotaRemaining: 'Left Today',
    upgradeNeededTitle: 'Upgrade Required',
    openPlansBtn: 'View Plans',
  },
};

const FR: UiDictionary = {
  ...EN,
  nav: {
    studySections: 'Modules d’étude',
    home: 'Accueil',
    tutor: 'Tuteur Médical IA',
    pdf: 'Lecteur PDF',
    pdfShort: 'Cours',
    image: 'Imagerie Médicale',
    imageShort: 'Images',
    mcq: 'Générateur QCM',
    mcqShort: 'QCM',
    summarizer: 'Résumeur',
    flashcards: 'Cartes Mémoire',
    voice: 'Apprentissage Vocal',
    smartMemory: 'Mémoire Intelligente',
    smartMemoryShort: 'Mémoire',
    offline: 'Mode Hors Ligne',
    offlineShort: 'Hors ligne',
    subscription: 'Abonnements & Accès',
    architecture: 'Android & Admin',
    virtualPatient: 'Patient Virtuel',
  },
  langControls: {
    sectionTitle: 'Langues',
    uiLanguageLabel: 'Langue de l’interface',
    aiExplanationLabel: 'Langue d’explication IA',
    termLanguageLabel: 'Langue des termes',
    examLanguageLabel: 'Langue d’examen & QCM',
    bilingualTermsToggle: 'Termes médicaux bilingues',
    contextPreservedNote: 'Le contexte de la discussion est conservé lors du changement de langue.',
  },
  home: {
    ...EN.home,
    heroSubtitle: 'Plateforme Médicale Multilingue Mondiale',
    heroTitle: 'Maîtrisez la médecine, reliez la physiopathologie et réussissez vos examens.',
    startTutorBtn: 'Ouvrir le Tuteur IA',
    uploadPdfBtn: 'Importer un cours PDF',
    quickToolsHeading: 'Outils d’étude médicale',
  },
  subscription: {
    ...EN.subscription,
    pageTitle: 'Abonnements Mondiaux & Politique Yémen Gratuit',
    billingCycleMonthly: 'Mensuel',
    billingCycleYearly: 'Annuel (-33%)',
    currencyLabel: 'Devise',
    countryCheckBtn: 'Vérifier le pays',
    currentPlanBtn: 'Offre actuelle',
  },
};

const DE: UiDictionary = {
  ...EN,
  nav: {
    studySections: 'Lernmodule',
    home: 'Startseite',
    tutor: 'KI-Medizintutor',
    pdf: 'PDF-Reader',
    pdfShort: 'Vorlesungen',
    image: 'Bildanalyse',
    imageShort: 'Bilder',
    mcq: 'MCQ-Trainer',
    mcqShort: 'Quiz',
    summarizer: 'Zusammenfassung',
    flashcards: 'Lernkarten',
    voice: 'Sprachlernen',
    smartMemory: 'Smart Memory',
    smartMemoryShort: 'Memory',
    offline: 'Offline-Studium',
    offlineShort: 'Offline',
    subscription: 'Abos & Tarife',
    architecture: 'Android & Admin',
    virtualPatient: 'Virtueller Patient',
  },
  langControls: {
    sectionTitle: 'Spracheinstellungen',
    uiLanguageLabel: 'Oberflächensprache',
    aiExplanationLabel: 'KI-Erklärungssprache',
    termLanguageLabel: 'Fachbegriffe-Sprache',
    examLanguageLabel: 'Prüfungs- & Quizsprache',
    bilingualTermsToggle: 'Zweisprachige Fachbegriffe',
    contextPreservedNote: 'Der Gesprächsverlauf bleibt beim Sprachwechsel erhalten.',
  },
  home: {
    ...EN.home,
    heroSubtitle: 'Globale Mehrsprachige Medizin-Lernplattform',
    heroTitle: 'Medizin tief verstehen, Pathophysiologie verknüpfen und Prüfungen meistern.',
    startTutorBtn: 'KI-Tutor starten',
    uploadPdfBtn: 'PDF-Vorlesung laden',
    quickToolsHeading: 'Medizinische Lernwerkzeuge',
  },
  subscription: {
    ...EN.subscription,
    pageTitle: 'Globale Abos & Kostenloser Zugang für Jemen',
    billingCycleMonthly: 'Monatlich',
    billingCycleYearly: 'Jährlich (-33%)',
    currencyLabel: 'Währung',
    countryCheckBtn: 'Land prüfen',
    currentPlanBtn: 'Aktueller Tarif',
  },
};

const ES: UiDictionary = {
  ...EN,
  nav: {
    studySections: 'Módulos de Estudio',
    home: 'Inicio',
    tutor: 'Tutor Médico IA',
    pdf: 'Lector PDF',
    pdfShort: 'Clases',
    image: 'Análisis de Imágenes',
    imageShort: 'Imágenes',
    mcq: 'Generador MCQ',
    mcqShort: 'Exámenes',
    summarizer: 'Resumidor',
    flashcards: 'Tarjetas SM-2',
    voice: 'Aprendizaje por Voz',
    smartMemory: 'Memoria Inteligente',
    smartMemoryShort: 'Memoria',
    offline: 'Estudio Sin Conexión',
    offlineShort: 'Offline',
    subscription: 'Planes y Suscripción',
    architecture: 'Android y Admin',
    virtualPatient: 'Paciente Virtual',
  },
  langControls: {
    sectionTitle: 'Idiomas',
    uiLanguageLabel: 'Idioma de Interfaz',
    aiExplanationLabel: 'Idioma de Explicación IA',
    termLanguageLabel: 'Idioma de Términos',
    examLanguageLabel: 'Idioma de Exámenes y MCQ',
    bilingualTermsToggle: 'Términos médicos bilingües',
    contextPreservedNote: 'El contexto del chat se conserva al cambiar de idioma.',
  },
  home: {
    ...EN.home,
    heroSubtitle: 'Plataforma Médica Multilingüe Global',
    heroTitle: 'Domina la medicina, conecta la fisiopatología y destaca en tus exámenes.',
    startTutorBtn: 'Abrir Tutor IA',
    uploadPdfBtn: 'Subir PDF de Clase',
    quickToolsHeading: 'Herramientas de Estudio Médico',
  },
  subscription: {
    ...EN.subscription,
    pageTitle: 'Suscripciones Globales y Acceso Gratuito en Yemen',
    billingCycleMonthly: 'Mensual',
    billingCycleYearly: 'Anual (-33%)',
    currencyLabel: 'Moneda',
    countryCheckBtn: 'Verificar país',
    currentPlanBtn: 'Plan actual',
  },
};

const ZH: UiDictionary = {
  ...EN,
  nav: {
    studySections: '学习模块',
    home: '首页',
    tutor: 'AI 医学导师',
    pdf: 'PDF 讲义精读',
    pdfShort: '讲义',
    image: '医学图像解析',
    imageShort: '图像',
    mcq: 'MCQ 题库',
    mcqShort: '测验',
    summarizer: '课程总结',
    flashcards: '记忆闪卡',
    voice: '语音学习',
    smartMemory: '智能记忆',
    smartMemoryShort: '记忆',
    offline: '离线学习',
    offlineShort: '离线',
    subscription: '订阅与套餐',
    architecture: 'Android 与管理后台',
    virtualPatient: '虚拟病人',
  },
  langControls: {
    sectionTitle: '多语言设置',
    uiLanguageLabel: '界面语言',
    aiExplanationLabel: 'AI 讲解语言',
    termLanguageLabel: '医学术语语言',
    examLanguageLabel: '考试与测验语言',
    bilingualTermsToggle: '双语医学术语对照',
    contextPreservedNote: '切换语言时会自动保留当前医学对话上下文。',
  },
  home: {
    ...EN.home,
    heroSubtitle: '全球多语言医学教育平台',
    heroTitle: '深入理解医学机制，串联临床病理与高分备考。',
    startTutorBtn: '启动 AI 医学导师',
    uploadPdfBtn: '上传 PDF 讲义',
    quickToolsHeading: '核心医学学习工具',
  },
  subscription: {
    ...EN.subscription,
    pageTitle: '全球订阅方案与也门免费政策',
    billingCycleMonthly: '按月付费',
    billingCycleYearly: '按年付费（省约33%）',
    currencyLabel: '货币',
    countryCheckBtn: '检测国家支付',
    currentPlanBtn: '当前方案',
  },
};

export const UI_DICTIONARIES: Record<CoreLocaleKey, UiDictionary> = {
  ar: AR,
  en: EN,
  fr: FR,
  de: DE,
  es: ES,
  zh: ZH,
};

export function getUiDictionary(code: string): UiDictionary {
  const norm = String(code || 'ar').trim().toLowerCase() as CoreLocaleKey;
  return UI_DICTIONARIES[norm] || EN;
}
