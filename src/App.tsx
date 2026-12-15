import React, { useCallback, useEffect, useState } from 'react';
import {
  Home,
  Stethoscope,
  FileText,
  ScanEye,
  CheckSquare,
  ListChecks,
  Layers,
  Mic,
  Smartphone,
  Brain,
  HardDriveDownload,
  CreditCard,
  Globe,
  Activity,
} from 'lucide-react';
import type { Flashcard, ScreenId, TutorMemorySeed } from './types/medai';
import { apiGet } from './utils/api';
import { useSmartMemory } from './context/FirebaseMemoryContext';
import { useOfflineStudy } from './context/OfflineStudyContext';
import { useCentralConfig } from './context/CentralConfigContext';
import { useLanguage } from './context/LanguageContext';
import { useEntitlement } from './context/EntitlementContext';
import { OfflineStatusBanner } from './components/OfflineStatusBanner';
import { PWAInstallButton } from './components/PWAInstallButton';
import { HomeScreen } from './screens/HomeScreen';
import { TutorScreen } from './screens/TutorScreen';
import { PdfReaderScreen } from './screens/PdfReaderScreen';
import { ImageAnalyzerScreen } from './screens/ImageAnalyzerScreen';
import { McqGeneratorScreen } from './screens/McqGeneratorScreen';
import { SummarizerScreen } from './screens/SummarizerScreen';
import { FlashcardsScreen } from './screens/FlashcardsScreen';
import { VoiceLearningScreen } from './screens/VoiceLearningScreen';
import { SmartMemoryScreen } from './screens/SmartMemoryScreen';
import { OfflineStudyScreen } from './screens/OfflineStudyScreen';
import { SubscriptionScreen } from './screens/SubscriptionScreen';
import { ArchitectureScreen } from './screens/ArchitectureScreen';
import { VirtualPatientScreen } from './screens/VirtualPatientScreen';

interface NavItem {
  id: ScreenId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export default function App() {
  const [activeScreen, setActiveScreen] = useState<ScreenId>('home');
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [tutorSeedTopic, setTutorSeedTopic] = useState<TutorMemorySeed | null>(null);
  const { unreadCount } = useSmartMemory();
  const { cacheFlashcardsOffline, getOfflineFlashcards } = useOfflineStudy();
  const { config } = useCentralConfig();
  const {
    uiLanguage,
    explanationLanguage,
    examLanguage,
    direction,
    supportedLanguages,
    t,
    setUiLanguage,
    setExplanationLanguage,
    setExamLanguage,
  } = useLanguage();
  const { entitlement, quota } = useEntitlement();

  const SIDEBAR_ITEMS: NavItem[] = [
    { id: 'home', label: t.nav.home, icon: Home },
    { id: 'tutor', label: t.nav.tutor, icon: Stethoscope },
    { id: 'virtual_patient', label: t.nav.virtualPatient, icon: Activity },
    { id: 'pdf', label: t.nav.pdf, icon: FileText },
    { id: 'image', label: t.nav.image, icon: ScanEye },
    { id: 'mcq', label: t.nav.mcq, icon: CheckSquare },
    { id: 'summarizer', label: t.nav.summarizer, icon: ListChecks },
    { id: 'flashcards', label: t.nav.flashcards, icon: Layers },
    { id: 'voice', label: t.nav.voice, icon: Mic },
    { id: 'smart_memory', label: t.nav.smartMemory, icon: Brain },
    { id: 'offline', label: t.nav.offline, icon: HardDriveDownload },
    { id: 'subscription', label: t.nav.subscription, icon: CreditCard },
    { id: 'architecture', label: t.nav.architecture, icon: Smartphone },
  ];

  const MOBILE_BOTTOM_TABS: NavItem[] = [
    { id: 'home', label: t.nav.home, icon: Home },
    { id: 'tutor', label: t.nav.tutor, icon: Stethoscope },
    { id: 'smart_memory', label: t.nav.smartMemoryShort, icon: Brain },
    { id: 'offline', label: t.nav.offlineShort, icon: HardDriveDownload },
    { id: 'subscription', label: t.nav.subscription, icon: CreditCard },
  ];

  const isScreenEnabled = useCallback(
    (id: ScreenId) => {
      const f = config.featureFlags;
      switch (id) {
        case 'tutor':
          return f.aiTutor;
        case 'virtual_patient':
          return f.virtualPatient !== false;
        case 'pdf':
          return f.pdfReader;
        case 'image':
          return f.imageAnalyzer;
        case 'mcq':
          return f.mcqGenerator;
        case 'summarizer':
          return f.summarizer;
        case 'flashcards':
          return f.flashcardsSm2;
        case 'voice':
          return f.voiceLearning;
        case 'smart_memory':
          return f.smartMemory;
        case 'offline':
          return f.offlineStudy;
        default:
          return true;
      }
    },
    [config.featureFlags]
  );

  const visibleSidebarItems = SIDEBAR_ITEMS.filter((item) => isScreenEnabled(item.id));

  const loadFlashcards = useCallback(async () => {
    try {
      const res = await apiGet<{ cards: Flashcard[] }>('/api/flashcards');
      const serverCards = res.cards || [];
      setFlashcards(serverCards);
      await cacheFlashcardsOffline(serverCards);
    } catch {
      const cached = await getOfflineFlashcards();
      setFlashcards(cached);
    }
  }, [cacheFlashcardsOffline, getOfflineFlashcards]);

  useEffect(() => {
    void loadFlashcards();
  }, [loadFlashcards]);

  const navigate = (screen: ScreenId) => {
    setActiveScreen(screen);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleContinueInTutor = (seed: TutorMemorySeed) => {
    setTutorSeedTopic(seed);
    navigate('tutor');
  };

  const renderScreen = () => {
    switch (activeScreen) {
      case 'home':
        return <HomeScreen onNavigate={navigate} savedFlashcardsCount={flashcards.length} />;
      case 'tutor':
        return (
          <TutorScreen
            onFlashcardAdded={loadFlashcards}
            initialSeedTopic={tutorSeedTopic}
            onClearSeedTopic={() => setTutorSeedTopic(null)}
            onNavigatePlans={() => navigate('subscription')}
          />
        );
      case 'virtual_patient':
        return <VirtualPatientScreen onContinueInTutor={handleContinueInTutor} />;
      case 'pdf':
        return <PdfReaderScreen onContinueInTutor={handleContinueInTutor} />;
      case 'image':
        return <ImageAnalyzerScreen onContinueInTutor={handleContinueInTutor} />;
      case 'mcq':
        return <McqGeneratorScreen onContinueInTutor={handleContinueInTutor} />;
      case 'summarizer':
        return (
          <SummarizerScreen
            onFlashcardAdded={loadFlashcards}
            onContinueInTutor={handleContinueInTutor}
          />
        );
      case 'flashcards':
        return (
          <FlashcardsScreen
            cards={flashcards}
            onCardsChanged={loadFlashcards}
            onContinueInTutor={handleContinueInTutor}
          />
        );
      case 'voice':
        return <VoiceLearningScreen />;
      case 'smart_memory':
        return <SmartMemoryScreen onContinueInTutor={handleContinueInTutor} />;
      case 'offline':
        return <OfflineStudyScreen cards={flashcards} onCardsChanged={loadFlashcards} />;
      case 'subscription':
        return <SubscriptionScreen />;
      case 'architecture':
        return <ArchitectureScreen />;
    }
  };

  return (
    <div dir={direction} className="min-h-screen bg-[#F8FAFC] text-[#0A1F44] flex flex-col">
      {/* Desktop Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="hidden lg:flex items-center justify-between gap-8 px-8 h-16 bg-white border-b border-slate-200 sticky top-0 z-30">
        {/* Zone 1: Single-line Wordmark */}
        <button
          type="button"
          onClick={() => navigate('home')}
          dir="ltr"
          className="font-medical-en text-xl font-extrabold tracking-tight text-[#0A1F44] whitespace-nowrap shrink-0 cursor-pointer"
        >
          MedAI
        </button>

        {/* Zone 2: 5 concise single-line text nav links */}
        <nav className="flex items-center gap-6 text-sm font-semibold text-slate-600">
          <button
            type="button"
            onClick={() => navigate('home')}
            className={`hover:text-[#0A1F44] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeScreen === 'home' ? 'text-[#0E7490] underline underline-offset-8' : ''
            }`}
          >
            {t.nav.home}
          </button>
          <button
            type="button"
            onClick={() => navigate('tutor')}
            className={`hover:text-[#0A1F44] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeScreen === 'tutor' ? 'text-[#0E7490] underline underline-offset-8' : ''
            }`}
          >
            {t.nav.tutor}
          </button>
          <button
            type="button"
            onClick={() => navigate('pdf')}
            className={`hover:text-[#0A1F44] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeScreen === 'pdf' ? 'text-[#0E7490] underline underline-offset-8' : ''
            }`}
          >
            {t.nav.pdfShort}
          </button>
          <button
            type="button"
            onClick={() => navigate('image')}
            className={`hover:text-[#0A1F44] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeScreen === 'image' ? 'text-[#0E7490] underline underline-offset-8' : ''
            }`}
          >
            {t.nav.imageShort}
          </button>
          <button
            type="button"
            onClick={() => navigate('smart_memory')}
            className={`hover:text-[#0A1F44] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeScreen === 'smart_memory' ? 'text-[#0E7490] underline underline-offset-8' : ''
            }`}
          >
            {t.nav.smartMemoryShort}
            {unreadCount > 0 ? ` (${unreadCount})` : ''}
          </button>
        </nav>

        {/* Zone 3: 1 Primary CTA */}
        <div className="shrink-0">
          {isScreenEnabled('voice') && (
            <button
              type="button"
              onClick={() => navigate('voice')}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0A1F44] hover:bg-[#132F63] text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.nav.voice}
            </button>
          )}
        </div>
      </header>

      {/* Mobile Compact Header (48px) */}
      <header className="lg:hidden sticky top-0 z-30 h-12 px-4 bg-white/95 backdrop-blur-md border-b border-slate-200 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate('home')}
          dir="ltr"
          className="font-medical-en text-lg font-extrabold text-[#0A1F44] whitespace-nowrap shrink-0 cursor-pointer"
        >
          MedAI
        </button>

        <div className="flex items-center gap-2">
          <select
            aria-label={t.langControls.uiLanguageLabel}
            value={uiLanguage}
            onChange={(e) => setUiLanguage(e.target.value)}
            className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold text-[#0A1F44]"
          >
            {supportedLanguages.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.nativeName}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => navigate('smart_memory')}
            className="min-h-[34px] px-3 py-1 rounded-lg bg-[#0A1F44] text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
          >
            {t.nav.smartMemoryShort}
            {unreadCount > 0 ? ` (${unreadCount})` : ''}
          </button>
        </div>
      </header>

      {/* Main Desktop Split: Navy Rail + Content Canvas */}
      <div className="flex-1 flex max-w-[1440px] w-full mx-auto">
        <aside className="hidden lg:flex flex-col justify-between w-64 shrink-0 bg-[#0A1F44] text-white p-4 gap-4 min-h-[calc(100vh-4rem)]">
          <div className="space-y-1.5">
            <div className="px-3 py-2 text-xs font-bold text-[#22D3EE]">
              {t.nav.studySections}
            </div>
            {visibleSidebarItems.map((item) => {
              const Icon = item.icon;
              const active = activeScreen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`w-full min-h-[42px] px-3.5 py-2 rounded-xl text-sm font-semibold flex items-center gap-3 transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#06B6D4] text-[#0A1F44] font-bold'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Multilingual & Quota Panel in Sidebar */}
          <div className="border-t border-white/15 pt-4 space-y-3 text-xs">
            <div className="flex items-center gap-2 text-[#22D3EE] font-bold">
              <Globe className="h-3.5 w-3.5 shrink-0" />
              <span>{t.langControls.sectionTitle}</span>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] text-slate-300">{t.langControls.uiLanguageLabel}</span>
              <select
                aria-label={t.langControls.uiLanguageLabel}
                value={uiLanguage}
                onChange={(e) => setUiLanguage(e.target.value)}
                className="w-full h-9 rounded-lg bg-white/10 border border-white/20 px-2.5 text-xs font-semibold text-white"
              >
                {supportedLanguages.map((lang) => (
                  <option key={lang.code} value={lang.code} className="text-[#0A1F44]">
                    {lang.nativeName} ({lang.englishName})
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-slate-300">
                {t.langControls.aiExplanationLabel}
              </span>
              <select
                aria-label={t.langControls.aiExplanationLabel}
                value={explanationLanguage}
                onChange={(e) => setExplanationLanguage(e.target.value)}
                className="w-full h-9 rounded-lg bg-white/10 border border-white/20 px-2.5 text-xs font-semibold text-white"
              >
                {supportedLanguages.map((lang) => (
                  <option key={lang.code} value={lang.code} className="text-[#0A1F44]">
                    {lang.nativeName} ({lang.englishName})
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-slate-300">
                {t.langControls.examLanguageLabel}
              </span>
              <select
                aria-label={t.langControls.examLanguageLabel}
                value={examLanguage}
                onChange={(e) => setExamLanguage(e.target.value)}
                className="w-full h-9 rounded-lg bg-white/10 border border-white/20 px-2.5 text-xs font-semibold text-white"
              >
                {supportedLanguages.map((lang) => (
                  <option key={lang.code} value={lang.code} className="text-[#0A1F44]">
                    {lang.nativeName} ({lang.englishName})
                  </option>
                ))}
              </select>
            </label>

            {quota && (
              <button
                type="button"
                onClick={() => navigate('subscription')}
                className="w-full text-start rounded-xl bg-white/10 hover:bg-white/15 p-2.5 space-y-1 cursor-pointer transition-colors"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-300">{t.common.quotaRemaining}</span>
                  <span className="font-bold text-[#22D3EE] tabular-nums">
                    {quota.remainingToday}/{quota.dailyLimit}
                  </span>
                </div>
                <div className="text-[11px] font-bold text-white uppercase font-medical-en">
                  {entitlement?.yemenFreeAccessActive
                    ? 'YEMEN FREE · PREMIUM'
                    : entitlement?.effectiveTier || 'FREE'}
                </div>
              </button>
            )}
          </div>
        </aside>

        <main className="flex-1 min-w-0 px-4 py-5 md:px-8 md:py-8 pb-24 lg:pb-10">
          <div className="max-w-5xl mx-auto">
            <div className="flex justify-end mb-2 empty:hidden">
              <PWAInstallButton />
            </div>
            <OfflineStatusBanner onOpenOfflineVault={() => navigate('offline')} />
            {renderScreen()}
          </div>
        </main>
      </div>

      {/* Mobile Fixed Thumb-Zone Bottom Navigation (60px) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[60px] bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 items-center pb-safe">
        {MOBILE_BOTTOM_TABS.map((item) => {
          const Icon = item.icon;
          const active = activeScreen === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                active ? 'text-[#0E7490]' : 'text-slate-500'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="text-[10px] font-bold whitespace-nowrap truncate max-w-[68px]">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
