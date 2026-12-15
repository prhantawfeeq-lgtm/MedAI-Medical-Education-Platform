import React from 'react';
import {
  Stethoscope,
  FileText,
  ScanEye,
  CheckSquare,
  ListChecks,
  Layers,
  Mic,
  ArrowLeft,
  ArrowRight,
  Smartphone,
  Brain,
  HardDriveDownload,
  CreditCard,
  Activity,
} from 'lucide-react';
import type { ScreenId } from '../types/medai';
import { DisclaimerBanner } from '../components/DisclaimerBanner';
import { useSmartMemory } from '../context/FirebaseMemoryContext';
import { useOfflineStudy } from '../context/OfflineStudyContext';
import { useLanguage } from '../context/LanguageContext';
import { useEntitlement } from '../context/EntitlementContext';
import { useCentralConfig } from '../context/CentralConfigContext';

interface HomeScreenProps {
  onNavigate: (screen: ScreenId) => void;
  savedFlashcardsCount: number;
}

interface FeatureCardItem {
  id: ScreenId;
  title: string;
  subtitleEn: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({ onNavigate, savedFlashcardsCount }) => {
  const { learningHistory, unreadCount } = useSmartMemory();
  const { pdfs, quizzes, images } = useOfflineStudy();
  const { t, isRtl } = useLanguage();
  const { entitlement, quota } = useEntitlement();
  const { config } = useCentralConfig();

  const ArrowDir = isRtl ? ArrowLeft : ArrowRight;

  const features: FeatureCardItem[] = [
    {
      id: 'tutor',
      title: t.nav.tutor,
      subtitleEn: 'AI Medical Tutor',
      description: t.home.toolTutorDesc,
      icon: Stethoscope,
    },
    ...(config.featureFlags.virtualPatient !== false
      ? [
          {
            id: 'virtual_patient' as ScreenId,
            title: t.nav.virtualPatient,
            subtitleEn: 'Virtual Patient Simulator',
            description: t.home.toolVirtualPatientDesc,
            icon: Activity,
          },
        ]
      : []),
    {
      id: 'pdf',
      title: t.nav.pdf,
      subtitleEn: 'PDF Lecture Reader',
      description: t.home.toolPdfDesc,
      icon: FileText,
    },
    {
      id: 'image',
      title: t.nav.image,
      subtitleEn: 'Medical Image Analyzer',
      description: t.home.toolImageDesc,
      icon: ScanEye,
    },
    {
      id: 'mcq',
      title: t.nav.mcq,
      subtitleEn: 'MCQ Generator',
      description: t.home.toolMcqDesc,
      icon: CheckSquare,
    },
    {
      id: 'summarizer',
      title: t.nav.summarizer,
      subtitleEn: 'Lecture Summarizer',
      description: t.home.toolSummarizerDesc,
      icon: ListChecks,
    },
    {
      id: 'flashcards',
      title: t.nav.flashcards,
      subtitleEn: 'SM-2 Flashcards',
      description: t.home.toolFlashcardsDesc,
      icon: Layers,
    },
    {
      id: 'voice',
      title: t.nav.voice,
      subtitleEn: 'Voice Learning',
      description: t.home.toolVoiceDesc,
      icon: Mic,
    },
    {
      id: 'smart_memory',
      title: t.nav.smartMemory,
      subtitleEn: 'Smart Memory & Clinical Connection',
      description: t.nav.smartMemory,
      icon: Brain,
    },
    {
      id: 'offline',
      title: t.nav.offline,
      subtitleEn: 'Offline Mode & Medical Atlas',
      description: t.home.toolOfflineDesc,
      icon: HardDriveDownload,
    },
    {
      id: 'subscription',
      title: t.nav.subscription,
      subtitleEn: 'Global Plans & Yemen Access',
      description: t.home.toolSubscriptionDesc,
      icon: CreditCard,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Hero Banner - Navy Blue Primary Anchor */}
      <section className="rounded-3xl bg-[#0A1F44] text-white p-6 md:p-10 relative overflow-hidden">
        <div
          className="absolute inset-y-0 left-0 w-1/2 opacity-20 pointer-events-none"
          style={{
            background: 'radial-gradient(circle at 20% 30%, #06B6D4 0%, transparent 65%)',
          }}
        />
        <div className="relative z-10 max-w-3xl space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#22D3EE]">
            <span className="font-semibold">{t.home.heroSubtitle}</span>
            <span aria-hidden="true">·</span>
            <span dir="ltr" className="font-medical-en font-medium">
              AR / EN / FR / DE / ES / ZH
            </span>
          </div>

          <h1 className="text-2xl md:text-4xl font-extrabold leading-[1.35] text-white [text-wrap:balance]">
            {t.home.heroTitle}
          </h1>

          <p className="text-slate-200 text-sm md:text-base leading-relaxed max-w-2xl">
            {t.home.heroDesc}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('tutor')}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#06B6D4] hover:bg-[#22D3EE] text-[#0A1F44] font-bold text-sm transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{t.home.startTutorBtn}</span>
              <ArrowDir className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('pdf')}
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-white/25 hover:border-[#22D3EE] text-white font-semibold text-sm transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="h-4 w-4 text-[#22D3EE]" />
              <span>{t.home.uploadPdfBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('architecture')}
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-white/25 hover:border-[#22D3EE] text-white font-semibold text-sm transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Smartphone className="h-4 w-4 text-[#22D3EE]" />
              <span>{t.nav.architecture}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Clear Educational Disclaimer */}
      <DisclaimerBanner />

      {/* Study Overview Metrics */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-5 flex items-center justify-between gap-2">
          <div>
            <p className="text-xs text-slate-500 font-medium">{t.home.savedCardsLabel}</p>
            <p className="text-2xl font-extrabold text-[#0A1F44] tabular-nums mt-1">
              {savedFlashcardsCount}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('flashcards')}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#F8FAFC] hover:bg-[#ECFEFF] text-[#0E7490] text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.nav.flashcards}
          </button>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 flex items-center justify-between gap-2">
          <div>
            <p className="text-xs text-slate-500 font-medium">{t.nav.offline}</p>
            <p className="text-sm font-bold text-[#0A1F44] mt-2 tabular-nums">
              {pdfs.length} PDF · {quizzes.length} MCQ · {images.length} Img
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('offline')}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#F8FAFC] hover:bg-[#ECFEFF] text-[#0E7490] text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.nav.offlineShort}
          </button>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 flex items-center justify-between gap-2">
          <div>
            <p className="text-xs text-slate-500 font-medium">{t.nav.smartMemory}</p>
            <p className="text-sm font-bold text-[#0A1F44] mt-2 tabular-nums">
              {learningHistory.length} · {unreadCount}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('smart_memory')}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#F8FAFC] hover:bg-[#ECFEFF] text-[#0E7490] text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.nav.smartMemoryShort}
          </button>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 flex items-center justify-between gap-2">
          <div>
            <p className="text-xs text-slate-500 font-medium">{t.home.plansStatusLabel}</p>
            <p className="text-sm font-bold text-[#0E7490] mt-2 tabular-nums">
              {entitlement?.yemenFreeAccessActive
                ? t.home.yemenFreeBadge
                : `${(entitlement?.effectiveTier || 'free').toUpperCase()} · ${
                    quota?.remainingToday ?? entitlement?.dailyAiLimit ?? 10
                  }/${quota?.dailyLimit ?? entitlement?.dailyAiLimit ?? 10}`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('subscription')}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#F8FAFC] hover:bg-[#ECFEFF] text-[#0E7490] text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.common.openPlansBtn}
          </button>
        </div>
      </section>

      {/* Main Feature Modules */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-xl font-bold text-[#0A1F44]">{t.home.quickToolsHeading}</h2>
          <span dir="ltr" className="font-medical-en text-xs font-semibold text-slate-500 tabular-nums">
            {config.disciplines.filter((d) => d.enabled).length} {t.home.coreDisciplinesLabel}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {features.map((feature, index) => {
            const Icon = feature.icon;
            return (
              <button
                key={feature.id}
                type="button"
                onClick={() => onNavigate(feature.id)}
                className="group text-start rounded-2xl bg-white border border-slate-200 hover:border-[#06B6D4] p-5 transition-all duration-150 flex flex-col justify-between gap-4 cursor-pointer min-h-[168px]"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="h-11 w-11 rounded-xl bg-[#0A1F44] group-hover:bg-[#0E7490] text-[#22D3EE] group-hover:text-white flex items-center justify-center transition-colors">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-400 tabular-nums">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-[#0A1F44] group-hover:text-[#0E7490] transition-colors">
                      {feature.title}
                    </h3>
                    <p dir="ltr" className="font-medical-en text-xs font-medium text-slate-500 mt-0.5 text-start">
                      {feature.subtitleEn}
                    </p>
                  </div>

                  <p className="text-xs md:text-sm text-slate-600 leading-relaxed">
                    {feature.description}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 text-xs font-bold text-[#0E7490]">
                  <span>{feature.title}</span>
                  <ArrowDir className="h-3.5 w-3.5 transition-transform" />
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
