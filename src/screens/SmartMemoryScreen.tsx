import React, { useMemo, useState } from 'react';
import {
  Brain,
  Bell,
  BellOff,
  Stethoscope,
  Settings,
  CheckCircle2,
  Clock,
  Sparkles,
  Trash2,
  LogIn,
  LogOut,
  Loader2,
  AlertCircle,
  BookOpen,
  ShieldCheck,
  X,
  Search,
  MessageSquarePlus,
  Play,
  Image as ImageIcon,
} from 'lucide-react';
import { useSmartMemory } from '../context/FirebaseMemoryContext';
import { useOfflineStudy } from '../context/OfflineStudyContext';
import {
  MEDICAL_SUBJECTS,
  type ClinicalConnectionScenario,
  type LearningHistoryItem,
  type MedicalIllustration,
  type SmartNotificationItem,
  type TutorMemorySeed,
} from '../types/medai';
import { apiPost } from '../utils/api';
import { BilingualText } from '../components/BilingualText';
import { MedicalIllustrationCard } from '../components/MedicalIllustrationCard';
import { SourceVerificationPanel } from '../components/SourceVerificationPanel';
import { DisclaimerBanner } from '../components/DisclaimerBanner';

type MemoryTab = 'dashboard' | 'notifications' | 'clinical' | 'settings';
type ReviewStatusFilter = 'all' | 'due' | 'selected' | 'mastered';

interface SmartMemoryScreenProps {
  onContinueInTutor?: (seed: TutorMemorySeed) => void;
}

const AVAILABLE_SUBJECTS = MEDICAL_SUBJECTS.map((s) => s.id);

export const SmartMemoryScreen: React.FC<SmartMemoryScreenProps> = ({ onContinueInTutor }) => {
  const {
    user,
    profile,
    learningHistory,
    notifications,
    unreadCount,
    authError,
    signInWithGoogle,
    signOutUser,
    updateProfile,
    reviewTopic,
    updateTopicInterval,
    toggleTopicReviewEnabled,
    updateTopicSubject,
    deleteTopic,
    createNotification,
    triggerPeriodicReviewNotification,
    markNotificationRead,
    deleteAllLearningHistory,
    isQuietHoursNow,
  } = useSmartMemory();

  const [tab, setTab] = useState<MemoryTab>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<ReviewStatusFilter>('all');
  const [openedTopic, setOpenedTopic] = useState<LearningHistoryItem | null>(null);
  const [openedNotification, setOpenedNotification] = useState<SmartNotificationItem | null>(null);
  const [reviewQueue, setReviewQueue] = useState<LearningHistoryItem[]>([]);
  const [reviewAnswerVisible, setReviewAnswerVisible] = useState(false);
  const [selectedTopicId, setSelectedTopicId] = useState<string>('');
  const [selectedSubject, setSelectedSubject] = useState<string>(
    profile.preferredSubjects[0] || 'Anatomy'
  );
  const [clinicalScenario, setClinicalScenario] = useState<ClinicalConnectionScenario | null>(null);
  const [loadingRec, setLoadingRec] = useState(false);
  const [loadingClinical, setLoadingClinical] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [browserNotifStatus, setBrowserNotifStatus] = useState<string>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [modalIllustrations, setModalIllustrations] = useState<MedicalIllustration[]>([]);
  const [loadingModalIll, setLoadingModalIll] = useState(false);
  const { isOnline, queueMemoryReviewSync } = useOfflineStudy();

  const handleLoadModalIllustrations = async (
    titleAr: string,
    titleEn: string,
    subject: string,
    explanation: string
  ) => {
    if (!isOnline || loadingModalIll) return;
    setLoadingModalIll(true);
    try {
      const res = await apiPost<{ illustrations: MedicalIllustration[] }>(
        '/api/illustrations/resolve',
        {
          topicTitleArabic: titleAr,
          topicTitleEnglish: titleEn,
          subject,
          paragraphText: explanation.slice(0, 700),
        }
      );
      setModalIllustrations(res.illustrations || []);
    } catch {
      // Optional visual lookup
    } finally {
      setLoadingModalIll(false);
    }
  };

  const now = Date.now();
  const dueTopics = learningHistory.filter(
    (t) => t.reviewEnabled !== false && t.nextReviewAt <= now && !t.mastered
  );
  const masteredCount = learningHistory.filter((t) => t.mastered).length;
  const nextReminderTopic = [...learningHistory]
    .filter((t) => t.reviewEnabled !== false)
    .sort((a, b) => a.nextReviewAt - b.nextReviewAt)[0];

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return learningHistory.filter((item) => {
      if (subjectFilter !== 'ALL' && item.subject !== subjectFilter) return false;
      if (statusFilter === 'due' && !(item.reviewEnabled !== false && item.nextReviewAt <= now && !item.mastered)) {
        return false;
      }
      if (statusFilter === 'selected' && item.reviewEnabled === false) return false;
      if (statusFilter === 'mastered' && !item.mastered) return false;
      if (!q) return true;
      const haystack = [
        item.topicTitleArabic,
        item.topicTitleEnglish,
        item.subject,
        item.questionText || '',
        item.summaryFactArabic,
        item.fullExplanationArabic,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [learningHistory, searchQuery, subjectFilter, statusFilter, now]);

  const handleOpenNotification = async (notif: SmartNotificationItem) => {
    setOpenedNotification(notif);
    if (!notif.read) {
      await markNotificationRead(notif.id);
    }
  };

  const handleGenerateRecommendation = async () => {
    if (loadingRec) return;
    setLoadingRec(true);
    setError(null);
    try {
      const res = await apiPost<{
        titleArabic: string;
        titleEnglish: string;
        subject: string;
        factPreviewArabic: string;
        fullExplanationArabic: string;
        clinicalScenarioArabic: string;
      }>('/api/smart-memory/recommend', {
        studiedTopics: learningHistory.map((t) => ({
          topicTitleEnglish: t.topicTitleEnglish,
          subject: t.subject,
        })),
        preferredSubjects: profile.preferredSubjects,
      });

      const created = await createNotification({
        type: 'recommended_fact',
        titleArabic: res.titleArabic,
        titleEnglish: res.titleEnglish,
        factPreviewArabic: res.factPreviewArabic,
        fullExplanationArabic: res.fullExplanationArabic,
        clinicalScenarioArabic: res.clinicalScenarioArabic,
        subject: res.subject,
      });

      if (created) {
        setOpenedNotification(created);
      } else {
        setError('الإشعارات متوقفة مؤقتاً حالياً. يمكنك تفعيلها من تبويب الإعدادات.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر توليد التوصية الطبية.');
    } finally {
      setLoadingRec(false);
    }
  };

  const handleGenerateClinicalConnection = async (topicOverride?: LearningHistoryItem) => {
    if (loadingClinical) return;
    setLoadingClinical(true);
    setError(null);

    const chosenTopic =
      topicOverride ||
      learningHistory.find((t) => t.id === selectedTopicId) ||
      learningHistory[0];

    try {
      const res = await apiPost<ClinicalConnectionScenario>(
        '/api/smart-memory/clinical-connection',
        {
          topicTitleArabic: chosenTopic?.topicTitleArabic || '',
          topicTitleEnglish: chosenTopic?.topicTitleEnglish || '',
          subject: chosenTopic?.subject || selectedSubject,
        }
      );
      setClinicalScenario(res);
      setTab('clinical');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر توليد السيناريو السريري.');
    } finally {
      setLoadingClinical(false);
    }
  };

  const requestBrowserNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const perm = await Notification.requestPermission();
    setBrowserNotifStatus(perm);
  };

  const toggleSubject = async (subject: string) => {
    const exists = profile.preferredSubjects.includes(subject);
    const next = exists
      ? profile.preferredSubjects.filter((s) => s !== subject)
      : [...profile.preferredSubjects, subject].slice(0, 15);
    await updateProfile({ preferredSubjects: next });
  };

  const handleStartPeriodicReview = () => {
    const queue =
      dueTopics.length > 0
        ? dueTopics
        : learningHistory.filter((t) => t.reviewEnabled !== false).slice(0, 10);
    if (queue.length === 0) {
      setError('لا توجد مواضيع مفعّلة للمراجعة حالياً.');
      return;
    }
    setError(null);
    setReviewQueue(queue);
    setReviewAnswerVisible(false);
  };

  const handleCreatePeriodicNotification = async () => {
    setError(null);
    setNotifFeedback(null);
    const created = await triggerPeriodicReviewNotification(true);
    if (created) {
      setNotifFeedback(`تم إنشاء تذكير مراجعة دورية: ${created.titleArabic}`);
      setOpenedNotification(created);
    } else if (profile.notificationsPaused) {
      setError('الإشعارات متوقفة مؤقتاً حالياً. يمكنك تفعيلها من تبويب الإعدادات.');
    } else {
      setError('أضف موضوعاً طبياً مفعّلاً للمراجعة أولاً لإنشاء تذكير دوري.');
    }
  };

  const handleContinueTutor = (item: LearningHistoryItem) => {
    if (!onContinueInTutor) return;
    onContinueInTutor({
      topicId: item.id,
      topicTitleArabic: item.topicTitleArabic,
      topicTitleEnglish: item.topicTitleEnglish,
      subject: item.subject,
      questionText: item.questionText,
      summaryFactArabic: item.summaryFactArabic,
    });
  };

  const formatDate = (ms: number) => {
    return new Date(ms).toLocaleDateString('ar-EG', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="space-y-6">
      {/* Header & Firebase Auth Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0A1F44]">الذاكرة الذكية والربط السريري</h1>
          <p className="text-sm text-slate-600 mt-1">
            نظام التكرار المتباعد، تذكيرات المراجعة المخصصة، التوصيات العلمية، وسيناريوهات الربط السريري عبر Firestore.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {user ? (
            <div className="flex items-center gap-3 rounded-xl bg-white border border-slate-200 px-3.5 py-2">
              <div className="text-xs">
                <p className="font-bold text-[#0A1F44]">{user.displayName || 'حساب Google'}</p>
                <p className="text-[11px] text-[#0E7490] font-semibold">متصل بـ Firestore</p>
              </div>
              <button
                type="button"
                onClick={signOutUser}
                className="min-h-[36px] px-3 rounded-lg border border-slate-200 hover:border-red-300 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>خروج</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={signInWithGoogle}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0A1F44] hover:bg-[#132F63] text-white text-xs font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="h-4 w-4 text-[#22D3EE]" />
              <span>تسجيل الدخول عبر Google لحفظ Firestore</span>
            </button>
          )}
        </div>
      </div>

      {authError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{authError}</span>
        </div>
      )}

      {/* Explicit Consent Card */}
      <div
        className={`rounded-2xl border p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          profile.consentToLearningHistory
            ? 'bg-white border-slate-200'
            : 'bg-[#ECFEFF]/80 border-[#06B6D4]'
        }`}
      >
        <div className="flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 text-[#0E7490] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="text-sm font-extrabold text-[#0A1F44]">
              موافقة حفظ سجل التعلم الطبي (Learning History Consent)
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              {profile.consentToLearningHistory
                ? 'تم تفعيل حفظ المواضيع التي تدرسها لإنشاء جدول التكرار المتباعد وتخصيص الإشعارات التعليمية. يمكنك إيقاف التسجيل أو حذف السجل في أي وقت.'
                : 'احفظ مواضيعك المدروسة وأسئلتك السابقة بموافقتك لتلقي تذكيرات التكرار المتباعد وتوصيات الحقائق الطبية وسيناريوهات الربط السريري.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            updateProfile({ consentToLearningHistory: !profile.consentToLearningHistory })
          }
          className={`min-h-[44px] px-5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            profile.consentToLearningHistory
              ? 'bg-[#0A1F44] text-white'
              : 'bg-[#0E7490] hover:bg-[#0A1F44] text-white'
          }`}
        >
          {profile.consentToLearningHistory ? 'السجل مفعّل · إيقاف الحفظ' : 'أوافق على حفظ سجل التعلم'}
        </button>
      </div>

      {/* Dashboard KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <p className="text-xs text-slate-500 font-medium">المواضيع المدروسة</p>
          <p className="text-2xl font-extrabold text-[#0A1F44] tabular-nums mt-1">
            {learningHistory.length}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <p className="text-xs text-slate-500 font-medium">تستحق المراجعة الآن</p>
          <p className="text-2xl font-extrabold text-[#0E7490] tabular-nums mt-1">
            {dueTopics.length}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <p className="text-xs text-slate-500 font-medium">مواضيع متقنة</p>
          <p className="text-2xl font-extrabold text-emerald-700 tabular-nums mt-1">
            {masteredCount}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <p className="text-xs text-slate-500 font-medium">حالة التذكيرات</p>
          <p className="text-sm font-bold text-[#0A1F44] mt-2">
            {profile.notificationsPaused
              ? 'متوقفة مؤقتاً'
              : isQuietHoursNow()
              ? 'ساعات الهدوء مفعّلة'
              : nextReminderTopic
              ? `كل ${profile.notificationFrequencyHours} ساعة`
              : 'جاهزة عند الدراسة'}
          </p>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-200/70 rounded-xl w-fit max-w-full">
        {(
          [
            { id: 'dashboard', label: 'لوحة المتابعة والمراجعة', icon: Brain },
            {
              id: 'notifications',
              label: `الإشعارات والتوصيات (${unreadCount})`,
              icon: Bell,
            },
            { id: 'clinical', label: 'الربط السريري', icon: Stethoscope },
            { id: 'settings', label: 'الإعدادات والخصوصية', icon: Settings },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id
                  ? 'bg-[#0A1F44] text-white'
                  : 'text-slate-700 hover:text-[#0A1F44]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* TAB 1: Smart Memory Dashboard, Search, Categorization & Spaced Repetition */}
      {tab === 'dashboard' && (
        <div className="space-y-4">
          {/* Periodic Review Banner + Search & Discipline Filters */}
          {learningHistory.length > 0 && (
            <div className="rounded-2xl bg-white border border-slate-200 p-4 md:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm md:text-base font-extrabold text-[#0A1F44]">
                    البحث والمراجعة الدورية للمواضيع المحفوظة
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    ابحث في أسئلتك وشروحاتك السابقة، أو صفّها حسب التخصص الطبي، أو ابدأ جلسة مراجعة دورية.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleStartPeriodicReview}
                    className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#0A1F44] hover:bg-[#132F63] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5 text-[#22D3EE]" />
                    <span>بدء مراجعة دورية ({dueTopics.length || learningHistory.filter((t) => t.reviewEnabled !== false).length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCreatePeriodicNotification}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#06B6D4] text-[#0E7490] hover:bg-[#ECFEFF] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Bell className="h-3.5 w-3.5" />
                    <span>إشعار مراجعة الآن</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-2 relative">
                  <Search className="h-4 w-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="ابحث عن موضوع أو سؤال سابق أو مصطلح طبي (مثال: DKA, Nephron, Plasmodium)..."
                    className="w-full h-11 rounded-xl border border-slate-200 bg-[#F8FAFC] pr-10 pl-3 text-xs sm:text-sm text-[#0A1F44] placeholder:text-slate-400 focus:outline-none focus:border-[#06B6D4]"
                  />
                </div>

                <select
                  value={subjectFilter}
                  onChange={(e) => setSubjectFilter(e.target.value)}
                  className="h-11 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-bold text-[#0A1F44]"
                >
                  <option value="ALL">جميع التخصصات الطبية</option>
                  {MEDICAL_SUBJECTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.id} · {s.labelAr}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'all', label: `الكل (${learningHistory.length})` },
                    { id: 'due', label: `تستحق المراجعة (${dueTopics.length})` },
                    {
                      id: 'selected',
                      label: `مختارة للمراجعة (${learningHistory.filter((t) => t.reviewEnabled !== false).length})`,
                    },
                    { id: 'mastered', label: `متقنة (${masteredCount})` },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setStatusFilter(chip.id)}
                    className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                      statusFilter === chip.id
                        ? 'bg-[#0A1F44] text-white border-[#0A1F44]'
                        : 'bg-[#F8FAFC] text-slate-600 border-slate-200 hover:border-[#06B6D4]'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {notifFeedback && (
            <div className="rounded-xl border border-[#06B6D4]/40 bg-[#ECFEFF]/70 px-4 py-3 text-xs font-bold text-[#0A1F44]">
              {notifFeedback}
            </div>
          )}

          {learningHistory.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-3">
              <div className="h-12 w-12 rounded-2xl bg-[#F8FAFC] text-[#0E7490] flex items-center justify-center mx-auto">
                <Brain className="h-6 w-6" />
              </div>
              <h3 className="text-base font-bold text-[#0A1F44]">سجل الذاكرة الذكية فارغ حالياً</h3>
              <p className="text-xs md:text-sm text-slate-500 max-w-md mx-auto">
                فعّل الموافقة في الأعلى ثم استخدم المعلم الطبي أو قارئ PDF أو محلل الصور، وسيتم تصنيف المواضيع وجدولتها تلقائياً للمراجعة المتباعدة.
              </p>
            </div>
          ) : filteredHistory.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-2">
              <Search className="h-6 w-6 text-[#0E7490] mx-auto" />
              <p className="text-sm font-bold text-[#0A1F44]">لا توجد نتائج مطابقة للبحث الحالي</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSubjectFilter('ALL');
                  setStatusFilter('all');
                }}
                className="text-xs font-bold text-[#0E7490] underline cursor-pointer"
              >
                إعادة ضبط البحث والتصفية
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredHistory.map((item) => {
                const isDue = item.nextReviewAt <= now && !item.mastered;
                const isSelectedForReview = item.reviewEnabled !== false;
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span
                            dir="ltr"
                            className="font-medical-en font-bold text-[#0E7490] bg-[#ECFEFF] px-2 py-0.5 rounded-md"
                          >
                            {item.subject}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>تكرارات: {item.repetitions}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {item.mastered
                              ? 'متقن'
                              : isDue
                              ? 'مستحق للمراجعة الآن'
                              : `المراجعة القادمة: ${formatDate(item.nextReviewAt)}`}
                          </span>
                        </div>
                        <h3 className="text-base font-extrabold text-[#0A1F44]">
                          {item.topicTitleArabic}
                        </h3>
                        <p dir="ltr" className="font-medical-en text-xs font-semibold text-[#0E7490] text-right">
                          {item.topicTitleEnglish}
                        </p>
                        {item.questionText && (
                          <p className="text-xs text-slate-500 bg-[#F8FAFC] border border-slate-200/70 rounded-lg px-3 py-1.5 mt-1">
                            <span className="font-bold text-[#0A1F44]">السؤال المحفوظ: </span>
                            {item.questionText}
                          </p>
                        )}
                      </div>

                      {/* Adjustable Review Interval & Subject */}
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label="التخصص الطبي"
                          value={item.subject}
                          onChange={(e) => updateTopicSubject(item.id, e.target.value)}
                          className="h-9 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2 text-xs font-bold text-[#0A1F44]"
                        >
                          {AVAILABLE_SUBJECTS.map((sub) => (
                            <option key={sub} value={sub}>
                              {sub}
                            </option>
                          ))}
                          {!AVAILABLE_SUBJECTS.includes(item.subject as (typeof AVAILABLE_SUBJECTS)[number]) && (
                            <option value={item.subject}>{item.subject}</option>
                          )}
                        </select>

                        <select
                          aria-label="الفاصل الزمني للمراجعة"
                          value={item.intervalDays}
                          onChange={(e) =>
                            updateTopicInterval(item.id, Number(e.target.value))
                          }
                          className="h-9 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 text-xs font-bold text-[#0A1F44]"
                        >
                          {[1, 2, 3, 5, 7, 14, 30].map((days) => (
                            <option key={days} value={days}>
                              كل {days} يوم
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <p className="text-xs md:text-sm text-slate-600 leading-relaxed">
                      {item.summaryFactArabic}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setOpenedTopic(item)}
                          className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#0A1F44] hover:bg-[#132F63] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          <span>مراجعة الشرح الكامل</span>
                        </button>

                        {onContinueInTutor && (
                          <button
                            type="button"
                            onClick={() => handleContinueTutor(item)}
                            className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-200 hover:border-[#06B6D4] text-[#0A1F44] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <MessageSquarePlus className="h-3.5 w-3.5 text-[#0E7490]" />
                            <span>متابعة في المعلم الطبي</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleGenerateClinicalConnection(item)}
                          disabled={loadingClinical}
                          className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#06B6D4] text-[#0E7490] hover:bg-[#ECFEFF] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Stethoscope className="h-3.5 w-3.5" />
                          <span>الربط السريري</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={isSelectedForReview}
                            onChange={(e) =>
                              toggleTopicReviewEnabled(item.id, e.target.checked)
                            }
                            className="rounded border-slate-300 text-[#0A1F44]"
                          />
                          <span>مشمول بالمراجعة</span>
                        </label>

                        <button
                          type="button"
                          onClick={() => deleteTopic(item.id)}
                          aria-label="حذف الموضوع"
                          className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-200 hover:border-red-300 text-red-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>حذف</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Educational Notifications & Recommended Facts */}
      {tab === 'notifications' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs md:text-sm text-slate-600">
              توصيات وتذكيرات دورية مخصصة بناءً على اهتماماتك ومواضيعك المختارة للمراجعة (اضغط على أي إشعار لعرض الشرح الكامل).
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {browserNotifStatus !== 'granted' && browserNotifStatus !== 'unsupported' && (
                <button
                  type="button"
                  onClick={requestBrowserNotifications}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-200 hover:border-[#06B6D4] text-xs font-bold text-[#0A1F44] cursor-pointer"
                >
                  تفعيل إشعارات المتصفح
                </button>
              )}

              <button
                type="button"
                onClick={handleCreatePeriodicNotification}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#06B6D4] text-[#0E7490] hover:bg-[#ECFEFF] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Bell className="h-3.5 w-3.5" />
                <span>إنشاء تذكير مراجعة دورية</span>
              </button>

              <button
                type="button"
                onClick={handleGenerateRecommendation}
                disabled={loadingRec}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0A1F44] hover:bg-[#132F63] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                {loadingRec ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4 text-[#22D3EE]" />
                )}
                <span>توليد حقيقة طبية موصى بها</span>
              </button>
            </div>
          </div>

          {notifications.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-2">
              <Bell className="h-7 w-7 text-[#0E7490] mx-auto" />
              <p className="text-sm font-bold text-[#0A1F44]">لا توجد إشعارات تعليمية بعد</p>
              <p className="text-xs text-slate-500">
                اضغط على &quot;توليد حقيقة طبية موصى بها&quot; أو ادرس موضوعاً جديداً بعد تفعيل السجل.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleOpenNotification(n)}
                  className={`w-full text-right rounded-2xl border p-4 md:p-5 transition-colors cursor-pointer space-y-1.5 ${
                    n.read
                      ? 'bg-white border-slate-200'
                      : 'bg-[#ECFEFF]/60 border-[#06B6D4]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-[#0E7490] font-bold">
                      <span>
                        {n.type === 'spaced_review'
                          ? 'تذكير مراجعة متباعدة'
                          : n.type === 'clinical_connection'
                          ? 'ربط سريري'
                          : 'حقيقة طبية موصى بها'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{n.subject}</span>
                    </div>
                    <span className="text-slate-400 tabular-nums">{formatDate(n.scheduledFor)}</span>
                  </div>

                  <h3 className="text-sm md:text-base font-extrabold text-[#0A1F44]">
                    {n.titleArabic}
                  </h3>
                  <p className="text-xs md:text-sm text-slate-600 leading-relaxed">
                    {n.factPreviewArabic}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Clinical Connection */}
      {tab === 'clinical' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
            <div className="space-y-1">
              <h2 className="text-base font-extrabold text-[#0A1F44]">
                الربط السريري التعليمي (Clinical Connection)
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                يعرض سيناريوهات وحالات واقعية تعليمية مرتبطة بالمواضيع التي درستها لربط العلوم الأساسية بالممارسة السريرية — للتعليم فقط وليس للتشخيص الشخصي.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {learningHistory.length > 0 && (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#0A1F44]">من مواضيعك المدروسة</label>
                  <select
                    value={selectedTopicId}
                    onChange={(e) => setSelectedTopicId(e.target.value)}
                    className="w-full h-11 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-bold text-[#0A1F44]"
                  >
                    <option value="">اختر موضوعاً درستَه سابقاً</option>
                    {learningHistory.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.topicTitleArabic} ({t.subject})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#0A1F44]">أو اختر تخصصاً طبياً</label>
                <select
                  value={selectedSubject}
                  onChange={(e) => setSelectedSubject(e.target.value)}
                  className="w-full h-11 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-bold text-[#0A1F44]"
                >
                  {AVAILABLE_SUBJECTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleGenerateClinicalConnection()}
              disabled={loadingClinical}
              className="min-h-[48px] px-6 rounded-xl bg-[#0A1F44] hover:bg-[#132F63] disabled:opacity-50 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              {loadingClinical ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Stethoscope className="h-4 w-4 text-[#22D3EE]" />
              )}
              <span>
                {loadingClinical ? 'جارٍ إعداد السيناريو السريري...' : 'توليد سيناريو ربط سريري'}
              </span>
            </button>
          </div>

          {clinicalScenario && (
            <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-5">
              <div className="rounded-xl bg-[#0A1F44] text-white p-5 space-y-1">
                <p dir="ltr" className="font-medical-en text-xs font-semibold text-[#22D3EE] text-right">
                  {clinicalScenario.subject} · {clinicalScenario.scenarioTitleEnglish}
                </p>
                <h3 className="text-lg font-extrabold">{clinicalScenario.scenarioTitleArabic}</h3>
              </div>

              <div className="space-y-2">
                <h4 className="text-sm font-extrabold text-[#0A1F44]">السيناريو السريري التعليمي</h4>
                <BilingualText text={clinicalScenario.patientVignetteArabic} className="text-sm" />
              </div>

              {clinicalScenario.keyFindingsArabic?.length > 0 && (
                <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-4 space-y-2">
                  <h4 className="text-xs font-extrabold text-[#0E7490]">المعطيات السريرية والمخبرية</h4>
                  <ul className="space-y-1.5 list-disc list-inside text-sm text-[#0A1F44]">
                    {clinicalScenario.keyFindingsArabic.map((f, idx) => (
                      <li key={idx}>
                        <BilingualText text={f} className="inline" />
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="space-y-2">
                <h4 className="text-sm font-extrabold text-[#0A1F44]">الربط الفسيولوجي والآلية المرضية</h4>
                <BilingualText text={clinicalScenario.mechanismLinkArabic} className="text-sm" />
              </div>

              <div className="rounded-xl bg-[#ECFEFF]/70 border border-[#06B6D4]/30 px-4 py-3 text-sm text-[#0A1F44]">
                <span className="font-bold text-[#0E7490] ml-1.5">الخلاصة التعليمية:</span>
                <BilingualText text={clinicalScenario.clinicalReasoningPearlArabic} className="inline" />
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                {clinicalScenario.educationalBoundaryNoteArabic}
              </div>

              {clinicalScenario.sourceCitations && clinicalScenario.sourceCitations.length > 0 && (
                <SourceVerificationPanel citations={clinicalScenario.sourceCitations} compact />
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Notification Frequency, Quiet Hours, Preferred Subjects, Pause & Delete */}
      {tab === 'settings' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-white border border-slate-200 p-5 md:p-6 space-y-6">
            {/* Pause Notifications */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-sm font-extrabold text-[#0A1F44]">إيقاف الإشعارات مؤقتاً</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  تعطيل إرسال جميع تذكيرات الذاكرة الذكية مؤقتاً دون حذف سجل التعلم.
                </p>
              </div>
              <button
                type="button"
                onClick={() => updateProfile({ notificationsPaused: !profile.notificationsPaused })}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer ${
                  profile.notificationsPaused
                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                    : 'bg-[#0A1F44] text-white'
                }`}
              >
                {profile.notificationsPaused ? (
                  <>
                    <BellOff className="h-4 w-4" />
                    <span>متوقفة · اضغط للاستئناف</span>
                  </>
                ) : (
                  <>
                    <Bell className="h-4 w-4 text-[#22D3EE]" />
                    <span>مفعّلة · إيقاف مؤقت</span>
                  </>
                )}
              </button>
            </div>

            {/* Notification Frequency & Default Interval */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#0A1F44]">تكرار الإشعارات التعليمية</label>
                <select
                  value={profile.notificationFrequencyHours}
                  onChange={(e) =>
                    updateProfile({ notificationFrequencyHours: Number(e.target.value) })
                  }
                  className="w-full h-11 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-bold text-[#0A1F44]"
                >
                  <option value={6}>كل 6 ساعات</option>
                  <option value={12}>كل 12 ساعة</option>
                  <option value={24}>يومياً (كل 24 ساعة)</option>
                  <option value={48}>كل يومين (48 ساعة)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#0A1F44]">
                  الفاصل الافتراضي الأولي للتكرار المتباعد
                </label>
                <select
                  value={profile.defaultIntervalDays}
                  onChange={(e) => updateProfile({ defaultIntervalDays: Number(e.target.value) })}
                  className="w-full h-11 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-bold text-[#0A1F44]"
                >
                  <option value={1}>يوم واحد</option>
                  <option value={2}>يومان</option>
                  <option value={3}>3 أيام</option>
                  <option value={5}>5 أيام</option>
                  <option value={7}>أسبوع</option>
                </select>
              </div>
            </div>

            {/* Quiet Hours */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#0A1F44]">بداية ساعات الهدوء (Quiet Hours)</label>
                <select
                  value={profile.quietHoursStart}
                  onChange={(e) => updateProfile({ quietHoursStart: Number(e.target.value) })}
                  className="w-full h-11 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-bold text-[#0A1F44] tabular-nums"
                >
                  {Array.from({ length: 24 }, (_, h) => (
                    <option key={h} value={h}>
                      {String(h).padStart(2, '0')}:00
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#0A1F44]">نهاية ساعات الهدوء</label>
                <select
                  value={profile.quietHoursEnd}
                  onChange={(e) => updateProfile({ quietHoursEnd: Number(e.target.value) })}
                  className="w-full h-11 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-bold text-[#0A1F44] tabular-nums"
                >
                  {Array.from({ length: 24 }, (_, h) => (
                    <option key={h} value={h}>
                      {String(h).padStart(2, '0')}:00
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Preferred Medical Subjects */}
            <div className="space-y-2.5">
              <label className="text-xs font-bold text-[#0A1F44]">
                التخصصات الطبية المفضلة للمراجعة والإشعارات (حتى 15 تخصصاً)
              </label>
              <div className="flex flex-wrap gap-2">
                {MEDICAL_SUBJECTS.map((sub) => {
                  const selected = profile.preferredSubjects.includes(sub.id);
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => toggleSubject(sub.id)}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                        selected
                          ? 'bg-[#0A1F44] text-white border-[#0A1F44]'
                          : 'bg-[#F8FAFC] text-[#0A1F44] border-slate-200 hover:border-[#06B6D4]'
                      }`}
                    >
                      <span dir="ltr" className="font-medical-en">{sub.id}</span>
                      <span className="opacity-75">· {sub.labelAr}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Delete Learning History */}
            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-extrabold text-red-800">حذف سجل التعلم بالكامل</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  يحذف جميع المواضيع المحفوظة وجدول التكرار المتباعد والإشعارات من حسابك فوراً.
                </p>
              </div>

              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-red-300 text-red-700 hover:bg-red-50 text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>حذف سجل التعلم</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteAllLearningHistory();
                      setConfirmDelete(false);
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                  >
                    تأكيد الحذف النهائي
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Interactive Periodic Spaced Repetition Session Modal */}
      {reviewQueue.length > 0 && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[88vh] overflow-y-auto p-6 space-y-5">
            {(() => {
              const current = reviewQueue[0];
              return (
                <>
                  <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
                    <div>
                      <span className="text-xs font-bold text-[#0E7490]">
                        جلسة مراجعة دورية · المتبقي {reviewQueue.length} · {current.subject}
                      </span>
                      <h2 className="text-lg font-extrabold text-[#0A1F44] mt-0.5">
                        {current.topicTitleArabic}
                      </h2>
                      <p dir="ltr" className="font-medical-en text-xs font-semibold text-[#0E7490] text-right">
                        {current.topicTitleEnglish}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReviewQueue([])}
                      aria-label="إغلاق المراجعة"
                      className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
                    >
                      <X className="h-5 w-5 text-[#0A1F44]" />
                    </button>
                  </div>

                  {current.questionText && (
                    <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3.5 text-sm text-[#0A1F44]">
                      <span className="font-bold text-[#0E7490] ml-1">السؤال:</span>
                      {current.questionText}
                    </div>
                  )}

                  {!reviewAnswerVisible ? (
                    <div className="py-6 text-center space-y-3">
                      <p className="text-sm text-slate-600">
                        استرجع الآلية والمصطلحات الإنجليزية ذهنياً قبل كشف الشرح الكامل.
                      </p>
                      <button
                        type="button"
                        onClick={() => setReviewAnswerVisible(true)}
                        className="min-h-[44px] px-6 rounded-xl bg-[#0A1F44] hover:bg-[#132F63] text-white text-sm font-bold cursor-pointer"
                      >
                        كشف الشرح الكامل
                      </button>
                    </div>
                  ) : (
                    <>
                      <BilingualText
                        text={current.fullExplanationArabic}
                        className="text-sm md:text-[15px]"
                      />
                      <div className="pt-3 border-t border-slate-100 space-y-2.5">
                        <p className="text-xs font-bold text-[#0A1F44]">
                          كيف كان تذكّرك لهذا الموضوع؟
                        </p>
                        <div className="grid grid-cols-3 gap-2.5">
                          {(
                            [
                              { q: 'hard', label: 'صعب (غداً)', cls: 'border border-red-200 bg-red-50 text-red-800' },
                              { q: 'good', label: 'جيد (حسب الجدول)', cls: 'bg-[#0A1F44] text-white' },
                              { q: 'easy', label: 'سهل (توسيع الفاصل)', cls: 'bg-emerald-600 text-white' },
                            ] as const
                          ).map((btn) => (
                            <button
                              key={btn.q}
                              type="button"
                              onClick={async () => {
                                await reviewTopic(current.id, btn.q);
                                setReviewAnswerVisible(false);
                                setReviewQueue((prev) => prev.slice(1));
                              }}
                              className={`min-h-[44px] rounded-xl text-xs font-bold cursor-pointer ${btn.cls}`}
                            >
                              {btn.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  )}
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Modal / Sheet: Review Complete Explanation (from Topic or Opened Notification) */}
      {(openedTopic || openedNotification) && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[88vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <p dir="ltr" className="font-medical-en text-xs font-bold text-[#0E7490] text-right">
                  {openedTopic ? openedTopic.topicTitleEnglish : openedNotification?.titleEnglish}
                </p>
                <h2 className="text-lg font-extrabold text-[#0A1F44] mt-0.5">
                  {openedTopic ? openedTopic.topicTitleArabic : openedNotification?.titleArabic}
                </h2>
              </div>

            <button
              type="button"
              onClick={() => {
                setOpenedTopic(null);
                setOpenedNotification(null);
                setModalIllustrations([]);
              }}
              aria-label="إغلاق"
              className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
            >
              <X className="h-5 w-5 text-[#0A1F44]" />
            </button>
          </div>

          <BilingualText
            text={
              openedTopic
                ? openedTopic.fullExplanationArabic
                : openedNotification?.fullExplanationArabic || ''
            }
            className="text-sm md:text-[15px]"
          />

          <div className="space-y-3">
            {modalIllustrations.length === 0 ? (
              <button
                type="button"
                disabled={!isOnline || loadingModalIll}
                onClick={() =>
                  void handleLoadModalIllustrations(
                    openedTopic ? openedTopic.topicTitleArabic : openedNotification?.titleArabic || '',
                    openedTopic ? openedTopic.topicTitleEnglish : openedNotification?.titleEnglish || '',
                    openedTopic ? openedTopic.subject : openedNotification?.subject || 'Anatomy',
                    openedTopic
                      ? openedTopic.fullExplanationArabic
                      : openedNotification?.fullExplanationArabic || ''
                  )
                }
                className="min-h-[40px] px-4 py-1.5 rounded-xl border border-[#06B6D4] text-[#0E7490] hover:bg-[#ECFEFF] disabled:opacity-50 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {loadingModalIll ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ImageIcon className="h-3.5 w-3.5" />
                )}
                <span>إظهار صورة طبية استدلالية للموضوع</span>
              </button>
            ) : (
              modalIllustrations.map((ill) => (
                <MedicalIllustrationCard key={ill.id} illustration={ill} compact />
              ))
            )}
          </div>

          {(openedTopic?.clinicalScenarioArabic || openedNotification?.clinicalScenarioArabic) && (
            <div className="rounded-xl bg-[#ECFEFF]/70 border border-[#06B6D4]/30 p-4 space-y-1 text-sm text-[#0A1F44]">
              <p className="font-extrabold text-[#0E7490] text-xs">
                ربط سريري تعليمي (Clinical Connection)
              </p>
              <BilingualText
                text={
                  openedTopic?.clinicalScenarioArabic ||
                  openedNotification?.clinicalScenarioArabic ||
                  ''
                }
              />
            </div>
          )}

            {openedTopic && (
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <p className="text-xs font-bold text-[#0A1F44]">
                  تقييم المراجعة لجدولة التكرار المتباعد:
                </p>
                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={async () => {
                      await reviewTopic(openedTopic.id, 'hard');
                      if (!isOnline) await queueMemoryReviewSync(openedTopic.id, 'hard');
                      setOpenedTopic(null);
                      setModalIllustrations([]);
                    }}
                    className="min-h-[44px] rounded-xl border border-red-200 bg-red-50 text-red-800 text-xs font-bold cursor-pointer"
                  >
                    صعب (إعادة غداً)
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await reviewTopic(openedTopic.id, 'good');
                      if (!isOnline) await queueMemoryReviewSync(openedTopic.id, 'good');
                      setOpenedTopic(null);
                      setModalIllustrations([]);
                    }}
                    className="min-h-[44px] rounded-xl bg-[#0A1F44] text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Clock className="h-3.5 w-3.5 text-[#22D3EE]" />
                    <span>جيد (حسب الجدول)</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await reviewTopic(openedTopic.id, 'easy');
                      if (!isOnline) await queueMemoryReviewSync(openedTopic.id, 'easy');
                      setOpenedTopic(null);
                      setModalIllustrations([]);
                    }}
                    className="min-h-[44px] rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>سهل (توسيع الفاصل)</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <DisclaimerBanner compact />
    </div>
  );
};
