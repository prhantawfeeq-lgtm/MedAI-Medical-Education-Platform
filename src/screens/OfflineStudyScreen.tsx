import React, { useEffect, useMemo, useState } from 'react';
import {
  FileText,
  BookOpen,
  CheckSquare,
  ScanEye,
  Layers,
  Trash2,
  RefreshCw,
  CheckCircle2,
  XCircle,
  FileUp,
  Sparkles,
  WifiOff,
  Loader2,
} from 'lucide-react';
import type {
  Flashcard,
  IllustrationDiscipline,
  MedicalIllustration,
  OfflineSavedPdf,
  OfflineSavedQuiz,
} from '../types/medai';
import { useOfflineStudy } from '../context/OfflineStudyContext';
import { apiGet, apiPost, fileToBase64 } from '../utils/api';
import { BilingualText } from '../components/BilingualText';
import { MedicalIllustrationCard } from '../components/MedicalIllustrationCard';
import { DisclaimerBanner } from '../components/DisclaimerBanner';

type VaultTab = 'pdfs' | 'explanations' | 'quizzes' | 'illustrations' | 'flashcards';

const SEVEN_DISCIPLINES: Array<{ id: IllustrationDiscipline; labelAr: string }> = [
  { id: 'Anatomy', labelAr: 'التشريح' },
  { id: 'Histology', labelAr: 'الأنسجة' },
  { id: 'Physiology', labelAr: 'الفسيولوجيا' },
  { id: 'Parasitology', labelAr: 'الطفيليات' },
  { id: 'Pathology', labelAr: 'الأمراض' },
  { id: 'Embryology', labelAr: 'الأجنة' },
  { id: 'Biochemistry', labelAr: 'الكيمياء الحيوية' },
];

interface OfflineStudyScreenProps {
  cards: Flashcard[];
  onCardsChanged: () => void;
}

export const OfflineStudyScreen: React.FC<OfflineStudyScreenProps> = ({
  cards,
  onCardsChanged,
}) => {
  const {
    isOnline,
    isSyncing,
    lastSyncAt,
    pdfs,
    explanations,
    summaries,
    quizzes,
    images,
    syncQueue,
    savePdfOffline,
    deletePdfOffline,
    deleteExplanationOffline,
    deleteSummaryOffline,
    deleteQuizOffline,
    recordQuizAttempt,
    deleteImageOffline,
    queueFlashcardProgress,
    syncNow,
  } = useOfflineStudy();

  const [tab, setTab] = useState<VaultTab>('pdfs');
  const [openedPdf, setOpenedPdf] = useState<OfflineSavedPdf | null>(null);
  const [pdfSectionIdx, setPdfSectionIdx] = useState(0);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);

  const [activeQuiz, setActiveQuiz] = useState<OfflineSavedQuiz | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [quizSavedNotice, setQuizSavedNotice] = useState<string | null>(null);

  const [catalogPlates, setCatalogPlates] = useState<MedicalIllustration[]>([]);
  const [selectedDiscipline, setSelectedDiscipline] = useState<IllustrationDiscipline | 'ALL'>('ALL');
  const [loadingAtlas, setLoadingAtlas] = useState(false);

  // Load 7-discipline medical illustrations atlas (cached by service worker offline too)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingAtlas(true);
      try {
        const res = await apiGet<{ plates: MedicalIllustration[] }>('/api/illustrations/catalog');
        if (!cancelled && Array.isArray(res.plates)) {
          setCatalogPlates(res.plates);
        }
      } catch {
        // Offline or server unavailable; fallback to saved offline images
      } finally {
        if (!cancelled) setLoadingAtlas(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Build local Blob URL when opening a saved PDF offline
  useEffect(() => {
    if (!openedPdf?.fileBase64) {
      setPdfBlobUrl(null);
      return;
    }
    try {
      const binary = atob(openedPdf.fileBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: openedPdf.mimeType || 'application/pdf' });
      const url = URL.createObjectURL(blob);
      setPdfBlobUrl(url);
      return () => URL.revokeObjectURL(url);
    } catch {
      setPdfBlobUrl(null);
    }
  }, [openedPdf]);

  const handleUploadLocalPdfForOffline = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const b64 = isPdf ? await fileToBase64(file) : undefined;
    const rawText = !isPdf ? await file.text() : undefined;
    const saved: OfflineSavedPdf = {
      id: `pdf_${Date.now()}`,
      fileName: file.name,
      mimeType: file.type || (isPdf ? 'application/pdf' : 'text/plain'),
      fileSizeBytes: file.size,
      fileBase64: b64,
      rawText,
      savedAt: Date.now(),
    };
    await savePdfOffline(saved);
    setOpenedPdf(saved);
  };

  const handleStartQuiz = (quiz: OfflineSavedQuiz) => {
    setActiveQuiz(quiz);
    setQuizAnswers({});
    setQuizSavedNotice(null);
  };

  const handleSelectQuizOption = (questionId: string, label: string) => {
    setQuizAnswers((prev) => ({ ...prev, [questionId]: label }));
  };

  const handleCompleteOfflineQuiz = async () => {
    if (!activeQuiz) return;
    const total = activeQuiz.questions.length;
    const answered = Object.keys(quizAnswers).length;
    const correct = activeQuiz.questions.reduce((acc, q) => {
      const picked = quizAnswers[q.id];
      const ok = q.options.find((o) => o.isCorrect)?.label === picked;
      return ok ? acc + 1 : acc;
    }, 0);

    await recordQuizAttempt(activeQuiz.id, quizAnswers, {
      answered,
      correct,
      total,
      completedAt: Date.now(),
    });
    setQuizSavedNotice(
      isOnline
        ? `تم حفظ نتيجتك (${correct}/${total}) ومزامنتها مع Firebase.`
        : `تم حفظ نتيجتك (${correct}/${total}) محلياً وستُزامن تلقائياً عند عودة الإنترنت.`
    );
  };

  const handleToggleOfflineFlashcard = async (card: Flashcard) => {
    await queueFlashcardProgress(card, !card.mastered);
    onCardsChanged();
  };

  const handleResolveLiveIllustration = async (discipline: IllustrationDiscipline) => {
    if (!isOnline) return;
    setLoadingAtlas(true);
    try {
      const res = await apiPost<{ illustrations: MedicalIllustration[] }>(
        '/api/illustrations/resolve',
        {
          disciplineHint: discipline,
          topicTitleArabic: SEVEN_DISCIPLINES.find((d) => d.id === discipline)?.labelAr || discipline,
          topicTitleEnglish: discipline,
          paragraphText: `${discipline} medical education illustration`,
        }
      );
      if (res.illustrations?.length) {
        setCatalogPlates((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          const merged = [...res.illustrations.filter((x) => !existingIds.has(x.id)), ...prev];
          return merged;
        });
      }
    } finally {
      setLoadingAtlas(false);
    }
  };

  const filteredAtlas = useMemo(() => {
    if (selectedDiscipline === 'ALL') return catalogPlates;
    return catalogPlates.filter((p) => p.discipline === selectedDiscipline);
  }, [catalogPlates, selectedDiscipline]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0A1F44]">
            الدراسة دون إنترنت والصور الطبية الاستدلالية
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            مكتبة محلية لملفات PDF، الشروحات، الملخصات، الاختبارات، والرسومات الطبية مع مزامنة تلقائية عند عودة الإنترنت.
          </p>
        </div>

        <button
          type="button"
          disabled={!isOnline || isSyncing || syncQueue.length === 0}
          onClick={() => void syncNow()}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0A1F44] hover:bg-[#132F63] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer self-start"
        >
          <RefreshCw className={`h-4 w-4 text-[#22D3EE] ${isSyncing ? 'animate-spin' : ''}`} />
          <span>
            {syncQueue.length > 0
              ? `مزامنة التقدم المعلّق (${syncQueue.length})`
              : lastSyncAt
              ? 'جميع البيانات متزامنة'
              : 'المزامنة جاهزة'}
          </span>
        </button>
      </div>

      {/* Honest Offline AI Boundary Banner */}
      {!isOnline && (
        <div className="rounded-2xl bg-[#0A1F44] text-white p-4 md:p-5 flex items-start gap-3">
          <WifiOff className="h-5 w-5 text-[#22D3EE] shrink-0 mt-0.5" />
          <div className="text-xs md:text-sm space-y-1 leading-relaxed">
            <p className="font-extrabold text-[#22D3EE]">
              أنت تدرس الآن في وضع عدم الاتصال بالإنترنت (Offline Study Mode)
            </p>
            <p className="text-slate-200">
              جميع المحاضرات والملخصات والاختبارات والبطاقات والصور المحفوظة متاحة للمراجعة الكاملة دون إنترنت، وتُسجّل نتائجك محلياً لمزامنتها تلقائياً مع Firebase فور عودة الاتصال. ملاحظة: توليد شروحات جديدة بالذكاء الاصطناعي في المعلم الطبي يتطلب اتصالاً بالإنترنت لعدم وجود نموذج ذكاء اصطناعي محلي على الجهاز.
            </p>
          </div>
        </div>
      )}

      {/* Vault KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <p className="text-xs text-slate-500 font-medium">ملفات PDF محفوظة</p>
          <p className="text-2xl font-extrabold text-[#0A1F44] tabular-nums mt-1">{pdfs.length}</p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <p className="text-xs text-slate-500 font-medium">شروحات وملخصات</p>
          <p className="text-2xl font-extrabold text-[#0A1F44] tabular-nums mt-1">
            {explanations.length + summaries.length}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <p className="text-xs text-slate-500 font-medium">اختبارات MCQ</p>
          <p className="text-2xl font-extrabold text-[#0E7490] tabular-nums mt-1">{quizzes.length}</p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <p className="text-xs text-slate-500 font-medium">صور ورسومات</p>
          <p className="text-2xl font-extrabold text-[#0A1F44] tabular-nums mt-1">{images.length}</p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <p className="text-xs text-slate-500 font-medium">بانتظار المزامنة</p>
          <p className="text-2xl font-extrabold text-[#0E7490] tabular-nums mt-1">
            {syncQueue.length}
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-200/70 rounded-xl w-fit max-w-full">
        {(
          [
            { id: 'pdfs', label: `ملفات PDF (${pdfs.length})`, icon: FileText },
            {
              id: 'explanations',
              label: `الشروحات والملخصات (${explanations.length + summaries.length})`,
              icon: BookOpen,
            },
            { id: 'quizzes', label: `الاختبارات (${quizzes.length})`, icon: CheckSquare },
            { id: 'illustrations', label: `الصور الاستدلالية والمحفوظة`, icon: ScanEye },
            { id: 'flashcards', label: `البطاقات والمزامنة (${cards.length})`, icon: Layers },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                tab === item.id ? 'bg-[#0A1F44] text-white' : 'text-slate-700 hover:text-[#0A1F44]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Saved Offline PDFs */}
      {tab === 'pdfs' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs md:text-sm text-slate-600">
              افتح محاضرات PDF التي سبق حفظها دون إنترنت، أو أضف ملفاً من جهازك للمراجعة المحلية.
            </p>
            <label className="min-h-[40px] px-4 py-2 rounded-xl border border-[#06B6D4] text-[#0E7490] hover:bg-[#ECFEFF] text-xs font-bold inline-flex items-center gap-2 cursor-pointer">
              <FileUp className="h-4 w-4" />
              <span>حفظ PDF من جهازك للأوفلاين</span>
              <input
                type="file"
                accept=".pdf,.txt,.md"
                onChange={(e) => void handleUploadLocalPdfForOffline(e)}
                className="sr-only"
              />
            </label>
          </div>

          {pdfs.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
              لا توجد ملفات PDF محفوظة بعد. استخدم قارئ PDF واضغط &quot;حفظ المحاضرة دون إنترنت&quot; أو ارفع ملفاً هنا.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pdfs.map((pdf) => (
                <div
                  key={pdf.id}
                  className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-extrabold text-[#0A1F44]">
                        {pdf.analysis?.lectureTitleArabic || pdf.fileName}
                      </h3>
                      <p dir="ltr" className="font-medical-en text-xs text-[#0E7490] text-right mt-0.5">
                        {pdf.fileName} · {(pdf.fileSizeBytes / 1024).toFixed(0)} KB
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void deletePdfOffline(pdf.id)}
                      className="text-slate-400 hover:text-red-600 cursor-pointer p-1"
                      aria-label="حذف الملف"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenedPdf(pdf);
                        setPdfSectionIdx(0);
                      }}
                      className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#0A1F44] text-white text-xs font-bold cursor-pointer"
                    >
                      فتح دون إنترنت
                    </button>
                    {pdf.analysis && (
                      <span className="text-xs font-semibold text-emerald-700">
                        يتضمن {pdf.analysis.sections.length} أقسام مشروحة
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {openedPdf && (
            <div className="rounded-2xl bg-white border border-[#06B6D4] p-5 md:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-extrabold text-[#0A1F44]">
                    {openedPdf.analysis?.lectureTitleArabic || openedPdf.fileName}
                  </h3>
                  <p className="text-xs text-slate-500">عرض محلي دون اتصال بالإنترنت</p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenedPdf(null)}
                  className="text-xs font-bold text-[#0E7490] underline cursor-pointer"
                >
                  إغلاق العارض
                </button>
              </div>

              {pdfBlobUrl && (
                <iframe
                  title={openedPdf.fileName}
                  src={pdfBlobUrl}
                  className="w-full h-[420px] rounded-xl border border-slate-200 bg-slate-50"
                />
              )}

              {openedPdf.rawText && !pdfBlobUrl && (
                <pre className="whitespace-pre-wrap text-xs md:text-sm text-[#0A1F44] bg-[#F8FAFC] rounded-xl p-4 border border-slate-200 max-h-[320px] overflow-y-auto">
                  {openedPdf.rawText}
                </pre>
              )}

              {openedPdf.analysis && openedPdf.analysis.sections.length > 0 && (
                <div className="space-y-3 pt-2">
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {openedPdf.analysis.sections.map((sec, idx) => (
                      <button
                        key={sec.sectionNumber}
                        type="button"
                        onClick={() => setPdfSectionIdx(idx)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer border ${
                          pdfSectionIdx === idx
                            ? 'bg-[#0A1F44] text-white border-[#0A1F44]'
                            : 'bg-[#F8FAFC] text-[#0A1F44] border-slate-200'
                        }`}
                      >
                        {idx + 1}. {sec.sectionTitleArabic}
                      </button>
                    ))}
                  </div>
                  {openedPdf.analysis.sections[pdfSectionIdx] && (
                    <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-4 space-y-2">
                      <h4 className="text-sm font-extrabold text-[#0A1F44]">
                        {openedPdf.analysis.sections[pdfSectionIdx].sectionTitleArabic}
                      </h4>
                      <BilingualText
                        text={openedPdf.analysis.sections[pdfSectionIdx].detailedExplanationArabic}
                        className="text-sm"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Saved Explanations & Summaries */}
      {tab === 'explanations' && (
        <div className="space-y-5">
          <div className="space-y-3">
            <h2 className="text-base font-extrabold text-[#0A1F44]">
              شروحات المعلم الطبي المحفوظة ({explanations.length})
            </h2>
            {explanations.length === 0 ? (
              <div className="rounded-2xl bg-white border border-slate-200 p-6 text-sm text-slate-500">
                لا توجد شروحات محفوظة بعد. اضغط &quot;حفظ دون إنترنت&quot; أسفل أي شرح في المعلم الطبي.
              </div>
            ) : (
              explanations.map((exp) => (
                <div
                  key={exp.id}
                  className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <p dir="ltr" className="font-medical-en text-xs font-bold text-[#0E7490] text-right">
                        {exp.subject} · {exp.topicTitleEnglish}
                      </p>
                      <h3 className="text-base font-extrabold text-[#0A1F44] mt-0.5">
                        {exp.topicTitleArabic}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => void deleteExplanationOffline(exp.id)}
                      className="text-slate-400 hover:text-red-600 cursor-pointer p-1"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <BilingualText text={exp.explanationArabic} className="text-sm" />
                  {exp.illustrations?.map((ill) => (
                    <MedicalIllustrationCard key={ill.id} illustration={ill} compact />
                  ))}
                </div>
              ))
            )}
          </div>

          <div className="space-y-3">
            <h2 className="text-base font-extrabold text-[#0A1F44]">
              ملخصات المحاضرات المحفوظة ({summaries.length})
            </h2>
            {summaries.length === 0 ? (
              <div className="rounded-2xl bg-white border border-slate-200 p-6 text-sm text-slate-500">
                لا توجد ملخصات محفوظة دون إنترنت بعد.
              </div>
            ) : (
              summaries.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p dir="ltr" className="font-medical-en text-xs font-bold text-[#0E7490] text-right">
                        {item.summary.titleEnglish}
                      </p>
                      <h3 className="text-base font-extrabold text-[#0A1F44]">
                        {item.summary.titleArabic}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => void deleteSummaryOffline(item.id)}
                      className="text-slate-400 hover:text-red-600 cursor-pointer p-1"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {item.summary.sections.map((s, idx) => (
                      <div key={idx} className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3.5">
                        <p className="text-xs font-extrabold text-[#0A1F44]">{s.headingArabic}</p>
                        <ul className="mt-2 space-y-1 text-xs text-slate-700 list-disc list-inside">
                          {s.bulletPointsArabic.map((b, bIdx) => (
                            <li key={bIdx}>{b}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Interactive Saved Offline MCQ Quizzes */}
      {tab === 'quizzes' && (
        <div className="space-y-4">
          {quizzes.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
              لا توجد اختبارات MCQ محفوظة بعد. ولّد اختباراً في &quot;أسئلة MCQ&quot; ثم اضغط &quot;حفظ الاختبار دون إنترنت&quot;.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {quizzes.map((qz) => (
                <div
                  key={qz.id}
                  className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-extrabold text-[#0A1F44]">{qz.topic}</h3>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {qz.questions.length} أسئلة ·{' '}
                        {qz.lastScore
                          ? `آخر نتيجة: ${qz.lastScore.correct}/${qz.lastScore.total}`
                          : 'لم يُحل بعد'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void deleteQuizOffline(qz.id)}
                      className="text-slate-400 hover:text-red-600 cursor-pointer p-1"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleStartQuiz(qz)}
                    className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#0A1F44] text-white text-xs font-bold cursor-pointer"
                  >
                    حل الاختبار دون إنترنت
                  </button>
                </div>
              ))}
            </div>
          )}

          {activeQuiz && (
            <div className="rounded-2xl bg-white border border-[#06B6D4] p-5 md:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-extrabold text-[#0A1F44]">{activeQuiz.topic}</h3>
                  <p className="text-xs text-slate-500">اختبار تفاعلي دون اتصال بالإنترنت</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCompleteOfflineQuiz()}
                  className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#0E7490] text-white text-xs font-bold cursor-pointer"
                >
                  حفظ النتيجة ومزامنتها
                </button>
              </div>

              {quizSavedNotice && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-bold text-emerald-900">
                  {quizSavedNotice}
                </div>
              )}

              <div className="space-y-4">
                {activeQuiz.questions.map((q, qIdx) => {
                  const picked = quizAnswers[q.id];
                  const revealed = Boolean(picked);
                  return (
                    <div
                      key={q.id || qIdx}
                      className="rounded-xl border border-slate-200 p-4 space-y-3"
                    >
                      <p className="text-sm font-bold text-[#0A1F44]">
                        {qIdx + 1}. <BilingualText text={q.stemArabic} className="inline" />
                      </p>
                      <div className="space-y-2">
                        {q.options.map((opt) => (
                          <button
                            key={opt.label}
                            type="button"
                            disabled={revealed}
                            onClick={() => handleSelectQuizOption(q.id, opt.label)}
                            className={`w-full text-right rounded-xl border p-3 text-xs flex items-center justify-between gap-2 cursor-pointer ${
                              revealed
                                ? opt.isCorrect
                                  ? 'bg-emerald-50 border-emerald-400'
                                  : picked === opt.label
                                  ? 'bg-red-50 border-red-300'
                                  : 'bg-[#F8FAFC] border-slate-200'
                                : 'bg-[#F8FAFC] border-slate-200 hover:border-[#06B6D4]'
                            }`}
                          >
                            <span>
                              <strong className="ml-1.5">{opt.label}.</strong>
                              {opt.textArabic}
                            </span>
                            {revealed && opt.isCorrect && (
                              <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                            )}
                            {revealed && !opt.isCorrect && picked === opt.label && (
                              <XCircle className="h-4 w-4 text-red-700 shrink-0" />
                            )}
                          </button>
                        ))}
                      </div>
                      {revealed && (
                        <div className="text-xs text-slate-700 bg-[#ECFEFF]/70 rounded-lg p-3">
                          {q.options.map((o) => (
                            <p key={o.label} className="mt-1">
                              <strong>({o.label}):</strong> {o.explanationArabic}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Saved Offline Images & 7-Discipline Illustrative Images Explorer */}
      {tab === 'illustrations' && (
        <div className="space-y-6">
          {/* Saved Offline Images */}
          {images.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-base font-extrabold text-[#0A1F44]">
                الصور والرسومات المحفوظة دون إنترنت ({images.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {images.map((img) => (
                  <div
                    key={img.id}
                    className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p dir="ltr" className="font-medical-en text-xs font-bold text-[#0E7490] text-right">
                          {img.discipline} · {img.titleEnglish}
                        </p>
                        <h3 className="text-sm font-extrabold text-[#0A1F44]">{img.titleArabic}</h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => void deleteImageOffline(img.id)}
                        className="text-slate-400 hover:text-red-600 cursor-pointer p-1"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <img
                      src={img.imageDataUrl}
                      alt={img.titleEnglish}
                      className="w-full max-h-[220px] object-contain rounded-xl border border-slate-100 bg-[#F8FAFC]"
                    />
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {img.scientificCaptionArabic}
                    </p>
                    <p className="text-[11px] text-slate-500">{img.sourceAttribution}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 7-Discipline Illustrative Images Explorer */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-[#0A1F44]">
                  أطلس الصور الطبية الاستدلالية (7 تخصصات طبية)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  تصفّح الصور والمخططات التوضيحية مع المؤشرات والتسميات الإنجليزية واحفظها للمراجعة دون إنترنت.
                </p>
              </div>
              {loadingAtlas && <Loader2 className="h-4 w-4 animate-spin text-[#0E7490]" />}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedDiscipline('ALL')}
                className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-bold border cursor-pointer ${
                  selectedDiscipline === 'ALL'
                    ? 'bg-[#0A1F44] text-white border-[#0A1F44]'
                    : 'bg-white text-[#0A1F44] border-slate-200'
                }`}
              >
                الكل (7 تخصصات)
              </button>
              {SEVEN_DISCIPLINES.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedDiscipline(d.id)}
                  className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-bold border cursor-pointer ${
                    selectedDiscipline === d.id
                      ? 'bg-[#0A1F44] text-white border-[#0A1F44]'
                      : 'bg-white text-[#0A1F44] border-slate-200 hover:border-[#06B6D4]'
                  }`}
                >
                  {d.labelAr} · <span dir="ltr">{d.id}</span>
                </button>
              ))}

              {isOnline && selectedDiscipline !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => void handleResolveLiveIllustration(selectedDiscipline)}
                  className="min-h-[36px] px-3 py-1 rounded-xl bg-[#ECFEFF] border border-[#06B6D4] text-[#0E7490] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>جلب صورة علمية من Wikimedia</span>
                </button>
              )}
            </div>

            <div className="space-y-4">
              {filteredAtlas.map((plate) => (
                <MedicalIllustrationCard key={plate.id} illustration={plate} />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: Offline Flashcards & Sync Queue */}
      {tab === 'flashcards' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2">
            <h2 className="text-base font-extrabold text-[#0A1F44]">
              البطاقات التعليمية المحفوظة محلياً ({cards.length})
            </h2>
            <p className="text-xs text-slate-600">
              يمكنك مراجعة البطاقات وتحديد إتقانها دون إنترنت، وسيتم حفظ التعديلات في طابور المزامنة ({syncQueue.length}) وإرسالها تلقائياً عند عودة الاتصال.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {cards.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5"
              >
                <p dir="ltr" className="font-medical-en text-xs font-bold text-[#0E7490] text-right">
                  {c.frontEnglishTerm}
                </p>
                <p className="text-sm font-bold text-[#0A1F44]">{c.frontArabic}</p>
                <p className="text-xs text-slate-600 leading-relaxed">{c.backArabic}</p>
                <button
                  type="button"
                  onClick={() => void handleToggleOfflineFlashcard(c)}
                  className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-bold cursor-pointer ${
                    c.mastered
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-200 text-[#0A1F44]'
                  }`}
                >
                  {c.mastered ? 'تم الإتقان' : 'تحديد كمتقنة (أوفلاين)'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <DisclaimerBanner compact />
    </div>
  );
};
