package com.medai.app.i18n

import androidx.compose.ui.unit.LayoutDirection

data class MedAiLanguageOption(
    val code: String,
    val nativeName: String,
    val englishName: String,
    val isRtl: Boolean
)

data class MedAiStrings(
    val navHome: String,
    val navTutor: String,
    val navFlashcards: String,
    val navMemory: String,
    val navOffline: String,
    val navSubscriptions: String,
    val navLanguages: String,
    val heroBadge: String,
    val heroTitle: String,
    val startTutor: String,
    val uiLanguageTitle: String,
    val aiExplanationLanguageTitle: String,
    val termLanguageTitle: String,
    val bilingualTermsLabel: String,
    val yemenFreeTitle: String,
    val yemenFreeDesc: String,
    val travelGraceTitle: String,
    val dailyQuotaLabel: String,
    val checkCountryBtn: String
)

object MedAiLocalization {
    val defaultLanguages: List<MedAiLanguageOption> = listOf(
        MedAiLanguageOption("ar", "العربية", "Arabic", isRtl = true),
        MedAiLanguageOption("en", "English", "English", isRtl = false),
        MedAiLanguageOption("fr", "Français", "French", isRtl = false),
        MedAiLanguageOption("de", "Deutsch", "German", isRtl = false),
        MedAiLanguageOption("es", "Español", "Spanish", isRtl = false),
        MedAiLanguageOption("zh", "中文", "Chinese", isRtl = false)
    )

    fun layoutDirectionFor(languageCode: String): LayoutDirection {
        val code = languageCode.trim().lowercase()
        return if (code == "ar" || code == "fa" || code == "ur") {
            LayoutDirection.Rtl
        } else {
            LayoutDirection.Ltr
        }
    }

    fun stringsFor(languageCode: String): MedAiStrings {
        return when (languageCode.trim().lowercase()) {
            "ar" -> MedAiStrings(
                navHome = "الرئيسية",
                navTutor = "المعلم",
                navFlashcards = "البطاقات",
                navMemory = "الذاكرة",
                navOffline = "الأوفلاين",
                navSubscriptions = "الباقات والوصول المجاني لليمن",
                navLanguages = "إعدادات اللغات العالمية",
                heroBadge = "MedAI — التعليم الطبي العالمي",
                heroTitle = "ادرس الطب بعمق وبـ 6+ لغات مع المصطلحات المعتمدة",
                startTutor = "ابدأ مع المعلم الطبي",
                uiLanguageTitle = "لغة واجهة التطبيق",
                aiExplanationLanguageTitle = "لغة الشرح الطبي (AI)",
                termLanguageTitle = "لغة المصطلحات الطبية",
                bilingualTermsLabel = "عرض المصطلحات الطبية بلغتين",
                yemenFreeTitle = "وصول اليمن المجاني مفعّل (Premium)",
                yemenFreeDesc = "مفتوح مجاناً عبر التحقق الخادمي مع سقف يومي عادل وحماية أثناء السفر.",
                travelGraceTitle = "فترة السماح للسفر نشطة",
                dailyQuotaLabel = "الاستهلاك اليومي للذكاء الاصطناعي",
                checkCountryBtn = "فحص الدفع في الدولة"
            )
            "fr" -> MedAiStrings(
                navHome = "Accueil",
                navTutor = "Tuteur",
                navFlashcards = "Cartes",
                navMemory = "Mémoire",
                navOffline = "Hors ligne",
                navSubscriptions = "Abonnements & Accès Yémen",
                navLanguages = "Langues Mondiales",
                heroBadge = "MedAI — Éducation Médicale Globale",
                heroTitle = "Maîtrisez la médecine en 6+ langues avec terminologie bilingue",
                startTutor = "Ouvrir le Tuteur IA",
                uiLanguageTitle = "Langue de l'interface",
                aiExplanationLanguageTitle = "Langue d'explication IA",
                termLanguageTitle = "Langue des termes médicaux",
                bilingualTermsLabel = "Termes médicaux bilingues",
                yemenFreeTitle = "Accès Gratuit Yémen Actif (Premium)",
                yemenFreeDesc = "Débloqué gratuitement côté serveur avec quotas équitables.",
                travelGraceTitle = "Période de grâce voyage active",
                dailyQuotaLabel = "Quota IA Quotidien",
                checkCountryBtn = "Vérifier le pays"
            )
            "de" -> MedAiStrings(
                navHome = "Start",
                navTutor = "Tutor",
                navFlashcards = "Karten",
                navMemory = "Memory",
                navOffline = "Offline",
                navSubscriptions = "Abos & Jemen-Zugang",
                navLanguages = "Spracheinstellungen",
                heroBadge = "MedAI — Globale Medizinplattform",
                heroTitle = "Medizin tief verstehen in 6+ Sprachen mit Fachbegriffen",
                startTutor = "KI-Tutor starten",
                uiLanguageTitle = "Oberflächensprache",
                aiExplanationLanguageTitle = "KI-Erklärungssprache",
                termLanguageTitle = "Fachbegriffe-Sprache",
                bilingualTermsLabel = "Zweisprachige Fachbegriffe",
                yemenFreeTitle = "Kostenloser Jemen-Zugang Aktiv (Premium)",
                yemenFreeDesc = "Serverseitig kostenlos freigeschaltet mit fairem Tageslimit.",
                travelGraceTitle = "Reise-Kulanzfrist aktiv",
                dailyQuotaLabel = "Tägliches KI-Limit",
                checkCountryBtn = "Land prüfen"
            )
            "es" -> MedAiStrings(
                navHome = "Inicio",
                navTutor = "Tutor",
                navFlashcards = "Tarjetas",
                navMemory = "Memoria",
                navOffline = "Offline",
                navSubscriptions = "Planes y Acceso Yemen",
                navLanguages = "Idiomas Globales",
                heroBadge = "MedAI — Educación Médica Global",
                heroTitle = "Domina la medicina en 6+ idiomas con terminología bilingüe",
                startTutor = "Abrir Tutor IA",
                uiLanguageTitle = "Idioma de Interfaz",
                aiExplanationLanguageTitle = "Idioma de Explicación IA",
                termLanguageTitle = "Idioma de Términos",
                bilingualTermsLabel = "Términos médicos bilingües",
                yemenFreeTitle = "Acceso Gratuito Yemen Activo (Premium)",
                yemenFreeDesc = "Desbloqueado gratis en el servidor con límite diario justo.",
                travelGraceTitle = "Período de gracia de viaje activo",
                dailyQuotaLabel = "Cuota Diaria de IA",
                checkCountryBtn = "Verificar país"
            )
            "zh" -> MedAiStrings(
                navHome = "首页",
                navTutor = "导师",
                navFlashcards = "闪卡",
                navMemory = "记忆",
                navOffline = "离线",
                navSubscriptions = "订阅与也门免费政策",
                navLanguages = "多语言设置",
                heroBadge = "MedAI — 全球医学教育平台",
                heroTitle = "支持 6+ 语言与双语医学术语的深度学习体系",
                startTutor = "启动 AI 导师",
                uiLanguageTitle = "界面语言",
                aiExplanationLanguageTitle = "AI 讲解语言",
                termLanguageTitle = "医学术语语言",
                bilingualTermsLabel = "双语医学术语对照",
                yemenFreeTitle = "也门免费尊享版已开启 (Premium)",
                yemenFreeDesc = "由服务端权威验证并附带每日公平使用配额。",
                travelGraceTitle = "旅行宽限期生效中",
                dailyQuotaLabel = "每日 AI 配额",
                checkCountryBtn = "检测国家支付方式"
            )
            else -> MedAiStrings(
                navHome = "Home",
                navTutor = "Tutor",
                navFlashcards = "Cards",
                navMemory = "Memory",
                navOffline = "Offline",
                navSubscriptions = "Plans & Yemen Access",
                navLanguages = "Global Languages",
                heroBadge = "MedAI — Global Medical Learning",
                heroTitle = "Master medicine across 6+ languages with bilingual terminology",
                startTutor = "Open AI Tutor",
                uiLanguageTitle = "Interface Language",
                aiExplanationLanguageTitle = "AI Explanation Language",
                termLanguageTitle = "Medical Terminology Language",
                bilingualTermsLabel = "Bilingual Medical Terms",
                yemenFreeTitle = "Yemen Free Access Active (Premium)",
                yemenFreeDesc = "Server-verified free unlock with fair daily usage caps.",
                travelGraceTitle = "Travel Grace Period Active",
                dailyQuotaLabel = "Daily AI Quota",
                checkCountryBtn = "Check Country Billing"
            )
        }
    }
}
