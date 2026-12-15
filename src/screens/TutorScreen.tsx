import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Send,
  Volume2,
  BookmarkPlus,
  Loader2,
  BookOpen,
  AlertCircle,
  Check,
  RotateCcw,
  Brain,
  Link2,
  X,
  HardDriveDownload,
  WifiOff,
  Copy,
  Share2,
  Printer,
  GraduationCap,
  Sparkles,
  CheckCircle2,
  HelpCircle,
  Lightbulb,
} from 'lucide-react';
import type {
  ComprehensionCheck,
  MedicalIllustration,
  PedagogyStep,
  SourceCitation,
  TutorMemorySeed,
  TutorMessage,
} from '../types/medai';
import { ApiError, apiPost } from '../utils/api';
import { useSmartMemory } from '../context/FirebaseMemoryContext';
import { useOfflineStudy } from '../context/OfflineStudyContext';
import { useLanguage } from '../context/LanguageContext';
import { useEntitlement } from '../context/EntitlementContext';
import { BilingualText } from '../components/BilingualText';
import { MedicalIllustrationCard } from '../components/MedicalIllustrationCard';
import { SourceVerificationPanel } from '../components/SourceVerificationPanel';
import { DisclaimerBanner } from '../components/DisclaimerBanner';

interface TutorScreenProps {
  onFlashcardAdded: () => void;
  initialSeedTopic?: TutorMemorySeed | null;
  onClearSeedTopic?: () => void;
  onNavigatePlans?: () => void;
}

interface FailedQuestionState {
  question: string;
  level: 'basic' | 'clinical';
  status: number;
}

const SAMPLE_QUESTIONS = [
  'اشرح آلية حدوث الحماض الكيتوني السكري (Diabetic Ketoacidosis - DKA) بالتفصيل.',
  'ما الفرق الفسيولوجي بين الفشل القلبي الانقباضي (Systolic Heart Failure) والانبساطي (Diastolic Heart Failure)؟',
  'كيف تعمل مدرات العروة (Loop Diuretics) على مستوى النفرون (Nephron) وما أهم أعراضها الجانبية؟',
  'اشرح مراحل الدورة القلبية (Cardiac Cycle) وارتباطها بأصوات القلب S1 و S2.',
];

function getArabicErrorMessage(err: unknown): { message: string; status: number } {
  if (err instanceof ApiError) {
    if (err.status === 503) {
      return {
        status: 503,
        message:
          'خدمة المعلم الطبي غير متاحة مؤقتاً (خطأ 503). تم الاحتفاظ بسؤالك في الأسفل ويمكنك الضغط على "إعادة المحاولة".',
      };
    }
    if (err.status === 429) {
      return {
        status: 429,
        message: 'تم تجاوز حد الطلبات المؤقت (429). يرجى الانتظار قليلاً ثم إعادة المحاولة.',
      };
    }
    if (err.status === 403) {
      return {
        status: 403,
        message: 'تعذر التحقق من صلاحية الوصول إلى خدمة الذكاء الاصطناعي.',
      };
    }
    return {
      status: err.status,
      message: err.message || 'تعذر الاتصال بالمعلم الطبي. يرجى المحاولة مرة أخرى.',
    };
  }
  return {
    status: 500,
    message: err instanceof Error ? err.message : 'حدث خطأ غير متوقع أثناء إرسال السؤال.',
  };
}

export const TutorScreen: React.FC<TutorScreenProps> = ({
  onFlashcardAdded,
  initialSeedTopic,
  onClearSeedTopic,
  onNavigatePlans,
}) => {
  const {
    explanationLanguage,
    termLanguage,
    examLanguage,
    bilingualTerms,
    supportedLanguages,
    t,
    setExplanationLanguage,
    setTermLanguage,
    setExamLanguage,
    setBilingualTerms,
  } = useLanguage();
  const { quota } = useEntitlement();
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [input, setInput] = useState('');
  const [level, setLevel] = useState<'basic' | 'clinical'>('clinical');
  const [teachUntilUnderstand, setTeachUntilUnderstand] = useState(false);
  const [masteryStage, setMasteryStage] = useState<number>(1);
  const [activeStepByMsg, setActiveStepByMsg] = useState<Record<string, number>>({});
  const [showAllStepsByMsg, setShowAllStepsByMsg] = useState<Record<string, boolean>>({});
  const [selectedQuizOptionByMsg, setSelectedQuizOptionByMsg] = useState<Record<string, string>>({});
  const [adaptingMsgId, setAdaptingMsgId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [retryStatusText, setRetryStatusText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failedRequest, setFailedRequest] = useState<FailedQuestionState | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [savedMemoryIds, setSavedMemoryIds] = useState<Record<string, boolean>>({});
  const [savedOfflineIds, setSavedOfflineIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sharedId, setSharedId] = useState<string | null>(null);
  const [useMemoryContext, setUseMemoryContext] = useState(true);
  const [pinnedTopicId, setPinnedTopicId] = useState<string>('');
  const {
    profile,
    learningHistory,
    retrieveRelevantMemories,
    recordStudiedTopic,
  } = useSmartMemory();
  const { isOnline, explanations: offlineExplanations, saveExplanationOffline } = useOfflineStudy();

  // Synchronous lock to prevent duplicate submission from double-clicks or Enter key spam
  const inFlightRef = useRef(false);
  const lastSuccessfulQuestionRef = useRef<{ text: string; at: number } | null>(null);

  useEffect(() => {
    if (initialSeedTopic) {
      setPinnedTopicId(initialSeedTopic.topicId);
      setUseMemoryContext(true);
      if (initialSeedTopic.teachUntilUnderstand) {
        setTeachUntilUnderstand(true);
      }
      setInput((prev) =>
        prev.trim()
          ? prev
          : initialSeedTopic.questionText ||
            `علّمني بالتدرج حتى أفهم واربط بالمفاهيم السريرية موضوع: ${initialSeedTopic.topicTitleArabic} (${initialSeedTopic.topicTitleEnglish})`
      );
    }
  }, [initialSeedTopic]);

  const pinnedTopic = useMemo(
    () => learningHistory.find((t) => t.id === pinnedTopicId) || null,
    [learningHistory, pinnedTopicId]
  );

  const previewMemories = useMemo(() => {
    if (!useMemoryContext || learningHistory.length === 0) return [];
    const retrieved = retrieveRelevantMemories(input || pinnedTopic?.topicTitleArabic || '', 3);
    if (pinnedTopic && !retrieved.some((r) => r.id === pinnedTopic.id)) {
      return [pinnedTopic, ...retrieved].slice(0, 4);
    }
    return retrieved;
  }, [useMemoryContext, learningHistory.length, retrieveRelevantMemories, input, pinnedTopic]);

  const askQuestion = async (
    questionText: string,
    options: { isRetry?: boolean; overrideLevel?: 'basic' | 'clinical' } = {}
  ) => {
    const trimmed = questionText.trim();
    if (!trimmed) return;

    if (!isOnline) {
      setError(
        'المعلم الطبي الذكي يتطلب اتصالاً بالإنترنت لتوليد شروحات جديدة (لا يوجد نموذج ذكاء اصطناعي محلي). يمكنك مراجعة الشروحات المحفوظة دون إنترنت أدناه.'
      );
      return;
    }

    // Prevent concurrent or rapid duplicate submission of the exact same question
    if (inFlightRef.current) return;
    if (
      !options.isRetry &&
      lastSuccessfulQuestionRef.current &&
      lastSuccessfulQuestionRef.current.text === trimmed &&
      Date.now() - lastSuccessfulQuestionRef.current.at < 3000
    ) {
      return;
    }

    const activeLevel = options.overrideLevel ?? level;
    inFlightRef.current = true;
    setError(null);
    setFailedRequest(null);
    setRetryStatusText(null);
    setLoading(true);

    // Append user bubble only once (do not duplicate if user already has this exact unanswered bubble)
    const lastMessage = messages[messages.length - 1];
    const shouldAppendUserBubble = !(
      lastMessage &&
      lastMessage.role === 'user' &&
      lastMessage.content === trimmed
    );

    const historyBeforeCurrent = shouldAppendUserBubble ? messages : messages.slice(0, -1);

    if (shouldAppendUserBubble) {
      const userMsg: TutorMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: trimmed,
        timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, userMsg]);
    }

    try {
      const selectedMemories = useMemoryContext
        ? (() => {
            const retrieved = retrieveRelevantMemories(trimmed, 4);
            if (pinnedTopic && !retrieved.some((r) => r.id === pinnedTopic.id)) {
              return [pinnedTopic, ...retrieved].slice(0, 4);
            }
            return retrieved;
          })()
        : [];

      const result = await apiPost<{
        topicTitleArabic: string;
        topicTitleEnglish: string;
        subject: string;
        explanationArabic: string;
        pedagogySteps?: PedagogyStep[];
        comprehensionCheck?: ComprehensionCheck;
        keyTerms: Array<{ english: string; arabic: string }>;
        clinicalPearl: string;
        evidenceNote?: string;
        sourceCitations?: SourceCitation[];
        masteryLevel?: number;
        masteryNote?: string;
        referencedMemoryTopics?: string[];
      }>(
        '/api/tutor/explain',
        {
          question: trimmed,
          level: activeLevel,
          history: historyBeforeCurrent.map((m) => ({ role: m.role, content: m.content })),
          memoryContext: selectedMemories.map((m) => ({
            topicTitleArabic: m.topicTitleArabic,
            topicTitleEnglish: m.topicTitleEnglish,
            subject: m.subject,
            summaryFactArabic: m.summaryFactArabic,
            mastered: m.mastered,
          })),
          preferredSubjects: profile.preferredSubjects,
          explanationLanguage,
          termLanguage,
          examLanguage,
          bilingualTerms,
          teachUntilUnderstand,
          masteryStage,
        },
        {
          maxRetries: 2,
          onRetry: (attempt, maxAttempts, status) => {
            setRetryStatusText(
              `الخدمة مشغولة (${status}) — جارٍ إعادة المحاولة تلقائياً (${attempt} من ${maxAttempts})...`
            );
          },
        }
      );

      const assistantId = `a-${Date.now()}`;
      let resolvedIllustrations: MedicalIllustration[] = [];
      try {
        const illRes = await apiPost<{ illustrations: MedicalIllustration[] }>(
          '/api/illustrations/resolve',
          {
            topicTitleArabic: result.topicTitleArabic || trimmed.slice(0, 100),
            topicTitleEnglish: result.topicTitleEnglish || result.keyTerms?.[0]?.english || '',
            subject: result.subject,
            paragraphText: result.explanationArabic.slice(0, 800),
          }
        );
        resolvedIllustrations = illRes.illustrations || [];
      } catch {
        // Non-blocking: explanation remains intact even if illustration lookup fails
      }

      const assistantMsg: TutorMessage = {
        id: assistantId,
        role: 'assistant',
        content: result.explanationArabic,
        keyTerms: result.keyTerms || [],
        clinicalPearl: result.clinicalPearl,
        topicTitleArabic: result.topicTitleArabic,
        topicTitleEnglish: result.topicTitleEnglish,
        subject: result.subject,
        referencedMemoryTopics: result.referencedMemoryTopics || [],
        illustrations: resolvedIllustrations,
        pedagogySteps: result.pedagogySteps || [],
        comprehensionCheck: result.comprehensionCheck,
        sourceCitations: result.sourceCitations || [],
        evidenceNote: result.evidenceNote,
        masteryLevel: result.masteryLevel ?? masteryStage,
        masteryNote: result.masteryNote,
        questionText: trimmed,
        timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, assistantMsg]);
      if (result.pedagogySteps?.length) {
        setActiveStepByMsg((prev) => ({ ...prev, [assistantId]: 0 }));
      }
      lastSuccessfulQuestionRef.current = { text: trimmed, at: Date.now() };
      // Clear input only after request succeeds
      setInput('');
      setFailedRequest(null);

      if (profile.consentToLearningHistory) {
        const saved = await recordStudiedTopic({
          topicTitleArabic: result.topicTitleArabic || trimmed.slice(0, 120),
          topicTitleEnglish:
            result.topicTitleEnglish || result.keyTerms?.[0]?.english || 'Medical Tutor Topic',
          subject: result.subject || (activeLevel === 'basic' ? 'Physiology' : 'Internal Medicine'),
          sourceFeature: 'tutor',
          summaryFactArabic: result.clinicalPearl || result.explanationArabic.slice(0, 320),
          fullExplanationArabic: result.explanationArabic,
          clinicalScenarioArabic: result.clinicalPearl || '',
          questionText: trimmed,
        });
        if (saved) {
          setSavedMemoryIds((prev) => ({ ...prev, [assistantId]: true }));
        }
      }
    } catch (err) {
      const formatted = getArabicErrorMessage(err);
      setError(formatted.message);
      setFailedRequest({
        question: trimmed,
        level: activeLevel,
        status: formatted.status,
      });
      // Retain the question inside input box so user never loses it on failure
      setInput((prev) => (prev.trim() ? prev : trimmed));
    } finally {
      inFlightRef.current = false;
      setLoading(false);
      setRetryStatusText(null);
    }
  };

  const handleRetry = () => {
    if (!failedRequest || inFlightRef.current) return;
    void askQuestion(failedRequest.question, {
      isRetry: true,
      overrideLevel: failedRequest.level,
    });
  };

  const handleAdaptFeedback = async (
    msg: TutorMessage,
    feedbackType: 'confused' | 'understood' | 'evaluate_answer',
    studentAnswer?: string
  ) => {
    if (!isOnline) {
      setError('المتابعة التكيفية تتطلب اتصالاً بالإنترنت.');
      return;
    }
    if (inFlightRef.current || adaptingMsgId) return;

    inFlightRef.current = true;
    setAdaptingMsgId(msg.id);
    setError(null);

    try {
      const topicLabel =
        msg.topicTitleEnglish || msg.topicTitleArabic || msg.questionText || 'Medical Concept';

      const res = await apiPost<{
        isCorrect: boolean;
        misconceptionDiagnosis: string;
        explanation: string;
        conceptLinks: string[];
        nextMasteryLevel: number;
        masteryStageLabel: string;
        masteryNote: string;
        understoodEstimateReached: boolean;
        nextCheckQuestion?: ComprehensionCheck;
        sourceCitations?: SourceCitation[];
      }>(
        '/api/tutor/adapt',
        {
          feedbackType,
          topic: topicLabel,
          discipline: msg.subject || (level === 'basic' ? 'Physiology' : 'Internal Medicine'),
          history: messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
          studentAnswer: studentAnswer || '',
          questionStem: msg.comprehensionCheck?.questionStem || '',
          correctLabel: msg.comprehensionCheck?.correctLabel || '',
          masteryLevel: msg.masteryLevel || masteryStage,
          teachUntilUnderstand,
          explanationLanguage,
          termLanguage,
          examLanguage,
          bilingualTerms,
        },
        { maxRetries: 2 }
      );

      const clampedNext = Math.min(3, Math.max(1, Number(res.nextMasteryLevel) || masteryStage));
      setMasteryStage(clampedNext);

      const userFeedbackLabel =
        feedbackType === 'confused'
          ? `لم أفهم نقطة في "${msg.topicTitleArabic || topicLabel}" — أريد تبسيطاً بمثال جديد.`
          : feedbackType === 'understood'
            ? `فهمت هذا الجزء — تعمّق معي بسؤال تطبيقي.`
            : `إجابتي على سؤال التحقق: (${studentAnswer || ''})`;

      const followUpUser: TutorMessage = {
        id: `u-adapt-${Date.now()}`,
        role: 'user',
        content: userFeedbackLabel,
        timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
      };

      const followUpAssistant: TutorMessage = {
        id: `a-adapt-${Date.now() + 1}`,
        role: 'assistant',
        content: res.explanation,
        topicTitleArabic: msg.topicTitleArabic,
        topicTitleEnglish: msg.topicTitleEnglish,
        subject: msg.subject,
        misconceptionDiagnosis: res.misconceptionDiagnosis,
        conceptLinks: res.conceptLinks || [],
        comprehensionCheck: res.nextCheckQuestion,
        sourceCitations: res.sourceCitations || [],
        masteryLevel: clampedNext,
        masteryStageLabel: res.masteryStageLabel,
        masteryNote: res.masteryNote,
        understoodEstimateReached: res.understoodEstimateReached,
        questionText: userFeedbackLabel,
        timestamp: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, followUpUser, followUpAssistant]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر المتابعة التكيفية للمعلم.');
    } finally {
      inFlightRef.current = false;
      setAdaptingMsgId(null);
    }
  };

  const handleSpeak = async (msg: TutorMessage) => {
    if (playingId === msg.id) return;
    setPlayingId(msg.id);
    setError(null);
    try {
      const res = await apiPost<{ audioBase64: string; mimeType: string }>('/api/voice/tts', {
        text: msg.content,
      });
      const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
      audio.onended = () => setPlayingId(null);
      audio.onerror = () => setPlayingId(null);
      await audio.play();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تشغيل القراءة الصوتية.');
      setPlayingId(null);
    }
  };

  const handleSaveToSmartMemory = async (msg: TutorMessage, questionContent: string) => {
    if (savedMemoryIds[msg.id]) return;
    try {
      const saved = await recordStudiedTopic({
        topicTitleArabic: msg.topicTitleArabic || questionContent.slice(0, 120),
        topicTitleEnglish:
          msg.topicTitleEnglish || msg.keyTerms?.[0]?.english || 'Medical Tutor Topic',
        subject: msg.subject || (level === 'basic' ? 'Physiology' : 'Internal Medicine'),
        sourceFeature: 'tutor',
        summaryFactArabic: msg.clinicalPearl || msg.content.slice(0, 320),
        fullExplanationArabic: msg.content,
        clinicalScenarioArabic: msg.clinicalPearl || '',
        questionText: msg.questionText || questionContent,
        forceSaveWithConsent: true,
      });
      if (saved) {
        setSavedMemoryIds((prev) => ({ ...prev, [msg.id]: true }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ الموضوع في الذاكرة الذكية.');
    }
  };

  const handleSaveFlashcard = async (msg: TutorMessage, questionContent: string) => {
    if (savedIds[msg.id]) return;
    try {
      const primaryTerm = msg.keyTerms?.[0]?.english || 'Medical Concept';
      await apiPost('/api/flashcards', {
        cards: [
          {
            frontArabic: questionContent,
            frontEnglishTerm: primaryTerm,
            backArabic: msg.content.slice(0, 500),
            hintArabic: msg.clinicalPearl || '',
            category: msg.subject || (level === 'basic' ? 'العلوم الأساسية' : 'العلوم السريرية'),
          },
        ],
      });
      setSavedIds((prev) => ({ ...prev, [msg.id]: true }));
      onFlashcardAdded();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ البطاقة.');
    }
  };

  const handleSaveOffline = async (msg: TutorMessage, questionContent: string) => {
    if (savedOfflineIds[msg.id]) return;
    await saveExplanationOffline({
      id: `exp_${msg.id}`,
      question: msg.questionText || questionContent,
      topicTitleArabic: msg.topicTitleArabic || questionContent.slice(0, 120),
      topicTitleEnglish:
        msg.topicTitleEnglish || msg.keyTerms?.[0]?.english || 'Medical Tutor Topic',
      subject: msg.subject || (level === 'basic' ? 'Physiology' : 'Internal Medicine'),
      explanationArabic: msg.content,
      keyTerms: msg.keyTerms || [],
      clinicalPearl: msg.clinicalPearl || '',
      illustrations: msg.illustrations || [],
      savedAt: Date.now(),
    });
    setSavedOfflineIds((prev) => ({ ...prev, [msg.id]: true }));
  };

  const buildFormattedExplanationText = (msg: TutorMessage, questionContent: string) => {
    const terms = (msg.keyTerms || []).map((t) => `- ${t.arabic} (${t.english})`).join('\n');
    return [
      `MedAI - المعلم الطبي الذكي`,
      `السؤال: ${msg.questionText || questionContent}`,
      msg.topicTitleArabic ? `الموضوع: ${msg.topicTitleArabic} (${msg.topicTitleEnglish || ''})` : '',
      '',
      msg.content,
      terms ? `\nالمصطلحات الأساسية:\n${terms}` : '',
      msg.clinicalPearl ? `\nنقطة امتحانية وسريرية:\n${msg.clinicalPearl}` : '',
      '\nتنبيه: محتوى تعليمي أكاديمي لطلاب الطب ولا يُستخدم للتشخيص أو العلاج.',
    ]
      .filter(Boolean)
      .join('\n');
  };

  const handleCopyExplanation = async (msg: TutorMessage, questionContent: string) => {
    try {
      await navigator.clipboard.writeText(buildFormattedExplanationText(msg, questionContent));
      setCopiedId(msg.id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setError('تعذر النسخ إلى الحافظة.');
    }
  };

  const handleShareExplanation = async (msg: TutorMessage, questionContent: string) => {
    const text = buildFormattedExplanationText(msg, questionContent);
    try {
      if (navigator.share) {
        await navigator.share({
          title: msg.topicTitleArabic || 'شرح MedAI الطبي',
          text,
        });
      } else {
        await navigator.clipboard.writeText(text);
      }
      setSharedId(msg.id);
      window.setTimeout(() => setSharedId(null), 2000);
    } catch {
      // User cancelled native share sheet or clipboard unavailable
    }
  };

  const handleExportPdf = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Header & Level Selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0A1F44]">{t.nav.tutor}</h1>
          <p className="text-sm text-slate-600 mt-1">
            {t.home.toolTutorDesc}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          {quota && (
            <button
              type="button"
              onClick={onNavigatePlans}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-[#0E7490] tabular-nums cursor-pointer"
            >
              {t.common.quotaRemaining}: {quota.remainingToday}/{quota.dailyLimit}
            </button>
          )}
          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
            <button
              type="button"
              disabled={loading}
              onClick={() => setLevel('basic')}
              className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
                level === 'basic'
                  ? 'bg-[#0A1F44] text-white'
                  : 'text-slate-700 hover:text-[#0A1F44]'
              }`}
            >
              العلوم الأساسية / Basic
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => setLevel('clinical')}
              className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
                level === 'clinical'
                  ? 'bg-[#0A1F44] text-white'
                  : 'text-slate-700 hover:text-[#0A1F44]'
              }`}
            >
              المستوى السريري / Clinical
            </button>
          </div>
        </div>
      </div>

      {/* Mid-session Multilingual AI Output & Terminology Bar (preserves chat history) */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-2 font-bold text-[#0A1F44]">
            <span>{t.langControls.aiExplanationLabel}:</span>
            <select
              aria-label={t.langControls.aiExplanationLabel}
              value={explanationLanguage}
              onChange={(e) => setExplanationLanguage(e.target.value)}
              className="h-9 rounded-lg border border-slate-300 bg-[#F8FAFC] px-2.5 text-xs font-bold text-[#0A1F44]"
            >
              {supportedLanguages.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeName} ({l.englishName})
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2 font-bold text-[#0A1F44]">
            <span>{t.langControls.termLanguageLabel}:</span>
            <select
              aria-label={t.langControls.termLanguageLabel}
              value={termLanguage}
              onChange={(e) => setTermLanguage(e.target.value)}
              className="h-9 rounded-lg border border-slate-300 bg-[#F8FAFC] px-2.5 text-xs font-bold text-[#0A1F44]"
            >
              {supportedLanguages.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeName} ({l.englishName})
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2 font-bold text-[#0A1F44]">
            <span>{t.langControls.examLanguageLabel}:</span>
            <select
              aria-label={t.langControls.examLanguageLabel}
              value={examLanguage}
              onChange={(e) => setExamLanguage(e.target.value)}
              className="h-9 rounded-lg border border-slate-300 bg-[#F8FAFC] px-2.5 text-xs font-bold text-[#0A1F44]"
            >
              {supportedLanguages.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeName} ({l.englishName})
                </option>
              ))}
            </select>
          </label>

          <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={bilingualTerms}
              onChange={(e) => setBilingualTerms(e.target.checked)}
              className="h-4 w-4 accent-[#0E7490]"
            />
            <span>{t.langControls.bilingualTermsToggle}</span>
          </label>
        </div>

        <p className="text-[11px] font-medium text-[#0E7490]">
          {t.langControls.contextPreservedNote}
        </p>
      </div>

      {/* Teach Me Until I Understand Mode + Honest 3-Stage Mastery Tracker */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setTeachUntilUnderstand((v) => !v)}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              teachUntilUnderstand
                ? 'bg-[#0A1F44] text-white'
                : 'bg-[#ECFEFF] border border-[#06B6D4] text-[#0E7490]'
            }`}
          >
            <GraduationCap className="h-4 w-4" />
            <span>
              {teachUntilUnderstand ? 'وضع «علّمني حتى أفهم»: مفعّل' : 'تفعيل وضع «علّمني حتى أفهم»'}
            </span>
          </button>

          <div className="text-xs text-slate-600 leading-relaxed">
            <p className="font-bold text-[#0A1F44]">
              شرح متدرج في 9 مراحل + تشخيص الأخطاء المفاهيمية
            </p>
            <p className="text-[11px] text-slate-500">
              تقدير التقدم أدناه يُحسب تفاعلياً من إجاباتك التدريبية ولا يضمن الإتقان الكامل.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-[11px] font-bold shrink-0">
          {[
            { levelNum: 1, label: '1. فهم أساسي' },
            { levelNum: 2, label: '2. فهم تطبيقي' },
            { levelNum: 3, label: '3. إتقان سريري' },
          ].map((st) => {
            const reached = masteryStage >= st.levelNum;
            return (
              <div
                key={st.levelNum}
                className={`px-3 py-2 rounded-xl border text-center whitespace-nowrap ${
                  reached
                    ? 'bg-[#ECFEFF] border-[#06B6D4] text-[#0A1F44]'
                    : 'bg-[#F8FAFC] border-slate-200 text-slate-400'
                }`}
              >
                {st.label}
              </div>
            );
          })}
        </div>
      </div>

      {/* Smart Memory Integration Strip */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#ECFEFF] text-[#0E7490] flex items-center justify-center shrink-0">
              <Brain className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-extrabold text-[#0A1F44]">
                ربط المعلم بالذاكرة الطبية الذكية
              </p>
              <p className="text-[11px] sm:text-xs text-slate-500">
                {learningHistory.length > 0
                  ? `يسترجع مواضيعك السابقة (${learningHistory.length} موضوعاً) للربط المفاهيمي التعليمي دون استخدام تشخيصي.`
                  : 'احفظ مواضيعك الدراسية ليربطها المعلم مستقبلاً بشروحاتك الجديدة عبر سنوات الدراسة.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {learningHistory.length > 0 && (
              <select
                value={pinnedTopicId}
                disabled={loading}
                onChange={(e) => {
                  setPinnedTopicId(e.target.value);
                  if (!e.target.value && onClearSeedTopic) onClearSeedTopic();
                }}
                className="h-9 max-w-[230px] rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 text-xs font-semibold text-[#0A1F44]"
              >
                <option value="">استرجاع موضوع محدد من الذاكرة (تلقائي)</option>
                {learningHistory.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.subject}: {item.topicTitleArabic}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              disabled={loading || learningHistory.length === 0}
              onClick={() => setUseMemoryContext((v) => !v)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                useMemoryContext && learningHistory.length > 0
                  ? 'bg-[#0A1F44] text-white border-[#0A1F44]'
                  : 'bg-[#F8FAFC] text-slate-600 border-slate-200'
              }`}
            >
              {useMemoryContext && learningHistory.length > 0 ? 'الربط مفعّل' : 'الربط متوقف'}
            </button>
          </div>
        </div>

        {pinnedTopic && (
          <div className="rounded-xl bg-[#ECFEFF]/70 border border-[#06B6D4]/40 px-3 py-2 flex items-center justify-between gap-2 text-xs text-[#0A1F44]">
            <div className="flex items-center gap-2 min-w-0">
              <Link2 className="h-3.5 w-3.5 text-[#0E7490] shrink-0" />
              <span className="truncate font-bold">
                موضوع مرتبط من الذاكرة: {pinnedTopic.topicTitleArabic} ({pinnedTopic.subject})
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setPinnedTopicId('');
                if (onClearSeedTopic) onClearSeedTopic();
              }}
              aria-label="إلغاء ربط الموضوع"
              className="text-slate-500 hover:text-[#0A1F44] cursor-pointer shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {useMemoryContext && previewMemories.length > 0 && !pinnedTopic && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
            <span className="font-bold text-[#0E7490]">مواضيع متاحة للربط:</span>
            {previewMemories.map((m) => (
              <span
                key={m.id}
                className="rounded-lg bg-[#F8FAFC] border border-slate-200 px-2 py-0.5 font-semibold text-[#0A1F44]"
              >
                {m.topicTitleArabic} ({m.subject})
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Honest Offline Mode Notice + Saved Offline Explanations */}
      {!isOnline && (
        <div className="rounded-2xl bg-[#0A1F44] text-white p-4 space-y-3">
          <div className="flex items-start gap-2.5 text-xs md:text-sm">
            <WifiOff className="h-4 w-4 text-[#22D3EE] shrink-0 mt-0.5" />
            <div>
              <p className="font-extrabold text-[#22D3EE]">
                وضع عدم الاتصال: المعلم الذكي لا يولّد إجابات جديدة دون إنترنت
              </p>
              <p className="text-slate-200 mt-0.5">
                لا يوجد نموذج ذكاء اصطناعي محلي لتوليد شروحات جديدة أوفلاين، ولكن يمكنك تصفح الشروحات التي حفظتها مسبقاً أدناه ({offlineExplanations.length}).
              </p>
            </div>
          </div>

          {offlineExplanations.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
              {offlineExplanations.slice(0, 4).map((saved) => (
                <button
                  key={saved.id}
                  type="button"
                  onClick={() =>
                    setMessages([
                      {
                        id: `u_${saved.id}`,
                        role: 'user',
                        content: saved.question,
                        timestamp: 'محفوظ',
                      },
                      {
                        id: `a_${saved.id}`,
                        role: 'assistant',
                        content: saved.explanationArabic,
                        keyTerms: saved.keyTerms,
                        clinicalPearl: saved.clinicalPearl,
                        topicTitleArabic: saved.topicTitleArabic,
                        topicTitleEnglish: saved.topicTitleEnglish,
                        subject: saved.subject,
                        illustrations: saved.illustrations,
                        timestamp: 'دون إنترنت',
                      },
                    ])
                  }
                  className="text-right rounded-xl bg-white/10 hover:bg-white/20 p-3 text-xs transition-colors cursor-pointer"
                >
                  <p className="font-bold text-white">{saved.topicTitleArabic}</p>
                  <p dir="ltr" className="font-medical-en text-[11px] text-[#22D3EE] text-right mt-0.5">
                    {saved.subject} · {saved.topicTitleEnglish}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Starter Prompt Grid when empty */}
      {messages.length === 0 && (
        <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0A1F44]">
            <BookOpen className="h-4 w-4 text-[#0E7490]" />
            <span>أمثلة أسئلة طبية مقترحة للبدء</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {SAMPLE_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => askQuestion(q)}
                className="text-right rounded-xl border border-slate-200 hover:border-[#06B6D4] hover:bg-[#ECFEFF]/40 disabled:opacity-60 p-4 text-sm text-[#0A1F44] transition-colors leading-relaxed cursor-pointer min-h-[56px]"
              >
                <BilingualText text={q} />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Conversation Feed */}
      {messages.length > 0 && (
        <div className="space-y-4">
          {messages.map((msg, idx) => {
            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex justify-start">
                  <div className="max-w-3xl rounded-2xl bg-[#0A1F44] text-white px-5 py-4 space-y-1">
                    <div className="flex items-center gap-2 text-xs text-[#22D3EE]">
                      <span className="font-bold">سؤال الطالب</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{msg.timestamp}</span>
                    </div>
                    <p className="text-sm md:text-base leading-relaxed">{msg.content}</p>
                  </div>
                </div>
              );
            }

            const prevQuestion = messages[idx - 1]?.content || 'مفهوم طبي';

            return (
              <div
                key={msg.id}
                className="rounded-2xl bg-white border border-slate-200 p-5 md:p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-bold text-[#0A1F44]">الشرح الأكاديمي</span>
                    {msg.subject && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          dir="ltr"
                          className="font-medical-en font-bold text-[#0E7490] bg-[#ECFEFF] px-2 py-0.5 rounded-md"
                        >
                          {msg.subject}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{msg.timestamp}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSpeak(msg)}
                      disabled={playingId === msg.id}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 hover:border-[#06B6D4] text-xs font-semibold text-[#0A1F44] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                    >
                      {playingId === msg.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0E7490]" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5 text-[#0E7490]" />
                      )}
                      <span>استماع للشرح</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSaveToSmartMemory(msg, prevQuestion)}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 hover:border-[#06B6D4] text-xs font-semibold text-[#0A1F44] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {savedMemoryIds[msg.id] ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-700" />
                          <span className="text-emerald-700">محفوظ في الذاكرة</span>
                        </>
                      ) : (
                        <>
                          <Brain className="h-3.5 w-3.5 text-[#0E7490]" />
                          <span>حفظ في الذاكرة</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSaveFlashcard(msg, prevQuestion)}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 hover:border-[#06B6D4] text-xs font-semibold text-[#0A1F44] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {savedIds[msg.id] ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-700" />
                          <span className="text-emerald-700">تم الحفظ كبطاقة</span>
                        </>
                      ) : (
                        <>
                          <BookmarkPlus className="h-3.5 w-3.5 text-[#0E7490]" />
                          <span>حفظ كبطاقة</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleSaveOffline(msg, prevQuestion)}
                      className="no-print min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 hover:border-[#06B6D4] text-xs font-semibold text-[#0A1F44] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {savedOfflineIds[msg.id] ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-700" />
                          <span className="text-emerald-700">محفوظ دون إنترنت</span>
                        </>
                      ) : (
                        <>
                          <HardDriveDownload className="h-3.5 w-3.5 text-[#0E7490]" />
                          <span>حفظ دون إنترنت</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopyExplanation(msg, prevQuestion)}
                      className="no-print min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 hover:border-[#06B6D4] text-xs font-semibold text-[#0A1F44] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedId === msg.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-700" />
                          <span className="text-emerald-700">تم النسخ</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 text-[#0E7490]" />
                          <span>نسخ</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleShareExplanation(msg, prevQuestion)}
                      className="no-print min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 hover:border-[#06B6D4] text-xs font-semibold text-[#0A1F44] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {sharedId === msg.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-700" />
                          <span className="text-emerald-700">تمت المشاركة</span>
                        </>
                      ) : (
                        <>
                          <Share2 className="h-3.5 w-3.5 text-[#0E7490]" />
                          <span>مشاركة</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleExportPdf}
                      className="no-print min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 hover:border-[#06B6D4] text-xs font-semibold text-[#0A1F44] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5 text-[#0E7490]" />
                      <span>تصدير PDF</span>
                    </button>
                  </div>
                </div>

                {msg.referencedMemoryTopics && msg.referencedMemoryTopics.length > 0 && (
                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center gap-2 text-xs">
                    <Link2 className="h-3.5 w-3.5 text-[#0E7490] shrink-0" />
                    <span className="font-bold text-[#0A1F44]">تم الاستفادة من ذاكرتك الطبية في:</span>
                    {msg.referencedMemoryTopics.map((topicRef, rIdx) => (
                      <span
                        key={rIdx}
                        className="rounded-lg bg-white border border-slate-200 px-2 py-0.5 font-semibold text-[#0E7490]"
                      >
                        {topicRef}
                      </span>
                    ))}
                  </div>
                )}

                {msg.masteryStageLabel && (
                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#0A1F44]">
                      المرحلة التقديرية الحالية: {msg.masteryStageLabel}
                    </span>
                    {msg.understoodEstimateReached ? (
                      <span className="font-bold text-emerald-700 inline-flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>تشير إجاباتك إلى استيعاب متقدم (تقدير تدريبي)</span>
                      </span>
                    ) : null}
                  </div>
                )}

                {msg.misconceptionDiagnosis && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs md:text-sm text-amber-950 space-y-1">
                    <p className="font-extrabold">تشخيص الخطأ المعرفي أو الالتباس المفاهيمي:</p>
                    <BilingualText text={msg.misconceptionDiagnosis} />
                  </div>
                )}

                {/* 9-Step Progressive Pedagogy Accordion / Stepper */}
                {msg.pedagogySteps && msg.pedagogySteps.length > 0 ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#0A1F44]">
                        منهجية الشرح المتدرج ({msg.pedagogySteps.length} مراحل)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setShowAllStepsByMsg((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                        }
                        className="text-xs font-bold text-[#0E7490] hover:text-[#0A1F44] cursor-pointer"
                      >
                        {showAllStepsByMsg[msg.id] ? 'عرض مرحلة بمرحلة' : 'عرض جميع المراحل معاً'}
                      </button>
                    </div>

                    {showAllStepsByMsg[msg.id] ? (
                      <div className="space-y-3">
                        {msg.pedagogySteps.map((step) => (
                          <div
                            key={step.stepNumber}
                            className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-4 space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-extrabold text-[#0A1F44]">
                                {step.stepNumber}. {step.title}
                              </span>
                              {step.englishTerm && (
                                <span dir="ltr" className="font-medical-en font-semibold text-[#0E7490]">
                                  {step.englishTerm}
                                </span>
                              )}
                            </div>
                            <BilingualText text={step.content} className="text-sm" />
                          </div>
                        ))}
                      </div>
                    ) : (
                      (() => {
                        const activeIdx = Math.min(
                          activeStepByMsg[msg.id] ?? 0,
                          msg.pedagogySteps.length - 1
                        );
                        const step = msg.pedagogySteps[activeIdx];
                        return (
                          <div className="space-y-3">
                            <div className="flex flex-wrap gap-1.5">
                              {msg.pedagogySteps.map((s, sIdx) => (
                                <button
                                  key={s.stepNumber}
                                  type="button"
                                  onClick={() =>
                                    setActiveStepByMsg((prev) => ({ ...prev, [msg.id]: sIdx }))
                                  }
                                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                                    sIdx === activeIdx
                                      ? 'bg-[#0A1F44] text-white border-[#0A1F44]'
                                      : 'bg-[#F8FAFC] text-[#0A1F44] border-slate-200 hover:border-[#06B6D4]'
                                  }`}
                                >
                                  <span className="tabular-nums">{s.stepNumber}.</span>{' '}
                                  <span>{s.title}</span>
                                </button>
                              ))}
                            </div>

                            {step && (
                              <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-4 space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                  <span className="font-extrabold text-[#0A1F44]">
                                    المرحلة {step.stepNumber}: {step.title}
                                  </span>
                                  {step.englishTerm && (
                                    <span dir="ltr" className="font-medical-en font-semibold text-[#0E7490]">
                                      {step.englishTerm}
                                    </span>
                                  )}
                                </div>
                                <BilingualText text={step.content} className="text-sm md:text-[15px]" />
                              </div>
                            )}
                          </div>
                        );
                      })()
                    )}
                  </div>
                ) : (
                  <BilingualText text={msg.content} className="text-sm md:text-[15px]" />
                )}

                {msg.conceptLinks && msg.conceptLinks.length > 0 && (
                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3.5 space-y-1.5 text-xs">
                    <p className="font-extrabold text-[#0E7490]">الربط مع مفاهيم وتخصصات أخرى:</p>
                    <ul className="list-disc list-inside space-y-1 text-[#0A1F44]">
                      {msg.conceptLinks.map((lnk, lIdx) => (
                        <li key={lIdx}>
                          <BilingualText text={lnk} className="inline" />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {msg.keyTerms && msg.keyTerms.length > 0 && (
                  <div className="pt-2 space-y-2">
                    <h4 className="text-xs font-bold text-slate-500">المصطلحات الطبية الأساسية</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {msg.keyTerms.map((term, tIdx) => (
                        <div
                          key={tIdx}
                          className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between gap-3"
                        >
                          <span className="text-xs font-semibold text-[#0A1F44]">{term.arabic}</span>
                          <span
                            dir="ltr"
                            className="font-medical-en text-xs font-bold text-[#0E7490] text-left"
                          >
                            {term.english}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {msg.clinicalPearl && (
                  <div className="rounded-xl bg-[#ECFEFF]/70 border border-[#06B6D4]/30 px-4 py-3 text-xs md:text-sm text-[#0A1F44]">
                    <span className="font-bold text-[#0E7490] ml-1.5">نقطة امتحانية وسريرية:</span>
                    <BilingualText text={msg.clinicalPearl} className="inline" />
                  </div>
                )}

                {/* Interactive Comprehension Check Mini-Quiz */}
                {msg.comprehensionCheck && (
                  <div className="rounded-xl border border-[#06B6D4]/40 bg-[#ECFEFF]/35 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-extrabold text-[#0A1F44] inline-flex items-center gap-1.5">
                        <HelpCircle className="h-4 w-4 text-[#0E7490]" />
                        <span>سؤال التحقق من الفهم (Comprehension Check)</span>
                      </span>
                      {msg.comprehensionCheck.examLanguage && (
                        <span dir="ltr" className="font-code text-[11px] text-[#0E7490]">
                          examLang={msg.comprehensionCheck.examLanguage}
                        </span>
                      )}
                    </div>

                    <BilingualText
                      text={msg.comprehensionCheck.questionStem}
                      className="text-xs md:text-sm font-bold text-[#0A1F44]"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {msg.comprehensionCheck.options.map((opt) => {
                        const selected = selectedQuizOptionByMsg[msg.id] === opt.label;
                        return (
                          <button
                            key={opt.label}
                            type="button"
                            disabled={adaptingMsgId === msg.id}
                            onClick={() =>
                              setSelectedQuizOptionByMsg((prev) => ({
                                ...prev,
                                [msg.id]: opt.label,
                              }))
                            }
                            className={`rounded-xl border p-3 text-start text-xs font-semibold flex items-start gap-2 cursor-pointer transition-colors ${
                              selected
                                ? 'bg-[#0A1F44] text-white border-[#0A1F44]'
                                : 'bg-white text-[#0A1F44] border-slate-200 hover:border-[#06B6D4]'
                            }`}
                          >
                            <span dir="ltr" className="font-medical-en font-extrabold shrink-0">
                              {opt.label}.
                            </span>
                            <span>{opt.text}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={!selectedQuizOptionByMsg[msg.id] || adaptingMsgId === msg.id || !isOnline}
                        onClick={() =>
                          void handleAdaptFeedback(
                            msg,
                            'evaluate_answer',
                            selectedQuizOptionByMsg[msg.id]
                          )
                        }
                        className="min-h-[38px] px-4 rounded-xl bg-[#0A1F44] hover:bg-[#132F63] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {adaptingMsgId === msg.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5 text-[#22D3EE]" />
                        )}
                        <span>تحقق من فهمي وقيّم إجابتي</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Adaptive Feedback Controls ("I didn't understand" vs "I understood") */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={adaptingMsgId === msg.id || !isOnline}
                    onClick={() => void handleAdaptFeedback(msg, 'confused')}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 disabled:opacity-50 text-amber-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Lightbulb className="h-3.5 w-3.5 text-amber-700" />
                    <span>لم أفهم — بسّط بمثال آخر</span>
                  </button>

                  <button
                    type="button"
                    disabled={adaptingMsgId === msg.id || !isOnline}
                    onClick={() => void handleAdaptFeedback(msg, 'understood')}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#06B6D4] hover:bg-[#22D3EE] disabled:opacity-50 text-[#0A1F44] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>فهمت — تعمّق بسؤال تطبيقي</span>
                  </button>
                </div>

                {(msg.sourceCitations?.length || msg.evidenceNote) && (
                  <SourceVerificationPanel
                    citations={msg.sourceCitations}
                    evidenceNote={msg.evidenceNote}
                    compact
                  />
                )}

                {msg.masteryNote && (
                  <p className="text-[11px] text-slate-500">{msg.masteryNote}</p>
                )}

                {msg.illustrations && msg.illustrations.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <h4 className="text-xs font-extrabold text-[#0A1F44]">
                      الصور والرسومات الطبية الاستدلالية المرتبطة بالشرح
                    </h4>
                    {msg.illustrations.map((ill) => (
                      <MedicalIllustrationCard key={ill.id} illustration={ill} compact />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {loading && (
        <div className="rounded-2xl bg-white border border-slate-200 p-6 flex items-center gap-3 text-sm text-[#0A1F44]">
          <Loader2 className="h-5 w-5 animate-spin text-[#0E7490] shrink-0" />
          <span>
            {retryStatusText || 'جارٍ إعداد الشرح الطبي المفصل والمصطلحات الإنجليزية...'}
          </span>
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 text-red-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-xs sm:text-sm">{error}</p>
              {failedRequest && (
                <p className="text-xs text-red-700/90">
                  السؤال المحفوظ: {failedRequest.question}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {failedRequest?.status === 402 && onNavigatePlans && (
              <button
                type="button"
                onClick={onNavigatePlans}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0A1F44] text-white text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                {t.common.openPlansBtn}
              </button>
            )}
            {failedRequest && (
              <button
                type="button"
                disabled={loading}
                onClick={handleRetry}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>إعادة المحاولة</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void askQuestion(input);
        }}
        className="rounded-2xl bg-white border border-slate-200 p-3 flex flex-col sm:flex-row gap-3"
      >
        <textarea
          rows={2}
          value={input}
          disabled={loading}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void askQuestion(input);
            }
          }}
          placeholder="اكتب سؤالك الطبي هنا (بالعربية أو مع مصطلحات إنجليزية مثل Pathophysiology of Asthma)..."
          className="flex-1 resize-none bg-transparent px-3 py-2 text-sm text-[#0A1F44] placeholder:text-slate-400 focus:outline-none disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="min-h-[48px] px-6 rounded-xl bg-[#0A1F44] hover:bg-[#132F63] disabled:opacity-50 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer self-end sm:self-stretch"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>جارٍ الإرسال...</span>
            </>
          ) : (
            <>
              <span>اسأل المعلم</span>
              <Send className="h-4 w-4" />
            </>
          )}
        </button>
      </form>

      <DisclaimerBanner compact />
    </div>
  );
};
