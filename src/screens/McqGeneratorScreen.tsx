import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Loader2,
  Sparkles,
  AlertCircle,
  RotateCcw,
  HardDriveDownload,
  Check,
  FileUp,
  X,
  Database,
} from 'lucide-react';
import type { McqQuestion, SourceCitation, TutorMemorySeed } from '../types/medai';
import { ApiError, apiPost, fileToBase64 } from '../utils/api';
import { useOfflineStudy } from '../context/OfflineStudyContext';
import { useCentralConfig } from '../context/CentralConfigContext';
import { useLanguage } from '../context/LanguageContext';
import { BilingualText } from '../components/BilingualText';
import { SourceVerificationPanel } from '../components/SourceVerificationPanel';
import { DisclaimerBanner } from '../components/DisclaimerBanner';

interface McqGeneratorScreenProps {
  onContinueInTutor?: (seed: TutorMemorySeed) => void;
}

const QUICK_TOPICS = [
  'Pharmacology of Autonomic Nervous System',
  'Renal Physiology & Acid-Base Balance',
  'Acute Coronary Syndrome & ECG Changes',
  'Medical Parasitology: Protozoa & Helminths',
];

export const McqGeneratorScreen: React.FC<McqGeneratorScreenProps> = ({
  onContinueInTutor,
}) => {
  const [topic, setTopic] = useState('Pharmacology of Autonomic Nervous System');
  const [sourceText, setSourceText] = useState('');
  const [pdfFile, setPdfFile] = useState<{ name: string; base64: string } | null>(null);
  const [count, setCount] = useState(4);
  const [difficulty, setDifficulty] = useState<'basic' | 'clinical'>('clinical');
  const [questions, setQuestions] = useState<McqQuestion[]>([]);
  const [sourceCitations, setSourceCitations] = useState<SourceCitation[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [retryText, setRetryText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [canRetry, setCanRetry] = useState(false);
  const [savedQuizId, setSavedQuizId] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const { isOnline, quizzes: offlineQuizzes, saveQuizOffline, recordQuizAttempt } = useOfflineStudy();
  const { catalog } = useCentralConfig();
  const { examLanguage, setExamLanguage, supportedLanguages, t } = useLanguage();

  const handlePickPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (file.size > 15 * 1024 * 1024) {
      setError('حجم ملف PDF يتجاوز 15 ميجابايت. يرجى اختيار ملف أصغر.');
      return;
    }
    try {
      const b64 = await fileToBase64(file);
      setPdfFile({ name: file.name, base64: b64 });
      if (!topic.trim()) {
        setTopic(file.name.replace(/\.pdf$/i, ''));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر قراءة ملف PDF.');
    }
  };

  const handleGenerate = async () => {
    if (inFlightRef.current) return;
    if (!isOnline) {
      setError('توليد أسئلة MCQ بالذكاء الاصطناعي يتطلب اتصالاً بالإنترنت. يمكنك حل الاختبارات المحفوظة أوفلاين أدناه.');
      return;
    }
    if (!pdfFile && !topic.trim() && sourceText.trim().length < 20) {
      setError('يرجى إدخال موضوع طبي أو لصق نص المحاضرة أو رفع ملف PDF.');
      return;
    }

    inFlightRef.current = true;
    setLoading(true);
    setError(null);
    setCanRetry(false);
    setRetryText(null);

    try {
      const res = await apiPost<{ questions: McqQuestion[]; sourceCitations?: SourceCitation[] }>(
        '/api/mcq/generate',
        {
          topic: topic.trim(),
          sourceText: sourceText.trim(),
          pdfBase64: pdfFile?.base64,
          fileName: pdfFile?.name,
          count,
          difficulty,
          examLanguage,
        },
        {
          maxRetries: 2,
          onRetry: (attempt, max, status) => {
            setRetryText(`الخدمة مشغولة (${status}) — إعادة المحاولة تلقائياً (${attempt}/${max})...`);
          },
        }
      );
      setQuestions(res.questions || []);
      setSourceCitations(res.sourceCitations || []);
      setAnswers({});
      setSavedQuizId(null);
    } catch (err) {
      const msg =
        err instanceof ApiError && err.status === 429
          ? 'تم تجاوز حد الطلبات المؤقت (429). تم الاحتفاظ ببياناتك — يمكنك الضغط على "إعادة المحاولة".'
          : err instanceof ApiError && err.status === 503
            ? 'خدمة توليد الأسئلة مشغولة مؤقتاً (503). تم الاحتفاظ ببياناتك — يمكنك الضغط على "إعادة المحاولة".'
            : err instanceof Error
              ? err.message
              : 'تعذر توليد الأسئلة.';
      setError(msg);
      setCanRetry(true);
    } finally {
      inFlightRef.current = false;
      setLoading(false);
      setRetryText(null);
    }
  };

  const handleLoadRemoteCatalogPack = () => {
    if (!catalog.questionPacks.length) return;
    const mapped: McqQuestion[] = catalog.questionPacks.map((p) => ({
      id: p.id,
      stemArabic: p.stemArabic,
      englishKeyPhrase: p.titleEnglish,
      systemTag: p.discipline,
      options: p.options,
      takeawayArabic: p.takeawayArabic,
    }));
    setTopic(`حزمة الأسئلة المحدثة (${catalog.questionPacks.length})`);
    setQuestions(mapped);
    setAnswers({});
    setSavedQuizId(null);
    setError(null);
  };

  const answeredCount = Object.keys(answers).length;
  const correctCount = questions.reduce((acc, q) => {
    const selectedLabel = answers[q.id];
    const correctOpt = q.options.find((o) => o.isCorrect);
    return selectedLabel && correctOpt?.label === selectedLabel ? acc + 1 : acc;
  }, 0);

  const handleSaveQuizOffline = async () => {
    if (questions.length === 0) return;
    const id = savedQuizId || `quiz_${Date.now()}`;
    await saveQuizOffline({
      id,
      topic: topic.trim() || pdfFile?.name || 'اختبار طبي محفوظ',
      difficulty,
      questions,
      lastAnswers: answers,
      lastScore:
        answeredCount > 0
          ? {
              answered: answeredCount,
              correct: correctCount,
              total: questions.length,
              completedAt: Date.now(),
            }
          : undefined,
      savedAt: Date.now(),
    });
    setSavedQuizId(id);
  };

  const handleSelectOption = (questionId: string, label: string) => {
    const next = { ...answers, [questionId]: label };
    setAnswers(next);
    if (savedQuizId && Object.keys(next).length === questions.length) {
      const nextCorrect = questions.reduce((acc, q) => {
        const picked = next[q.id];
        const ok = q.options.find((o) => o.isCorrect)?.label === picked;
        return ok ? acc + 1 : acc;
      }, 0);
      void recordQuizAttempt(savedQuizId, next, {
        answered: Object.keys(next).length,
        correct: nextCorrect,
        total: questions.length,
        completedAt: Date.now(),
      });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#0A1F44]">مولّد أسئلة الاختيار (MCQ)</h1>
        <p className="text-sm text-slate-600 mt-1">
          ولّد أسئلة من موضوع طبي أو نص محاضرة أو ملف PDF، مع شرح تفصيلي لكل خيار وسجل الدرجات.
        </p>
      </div>

      {/* Config Panel */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 md:p-6 space-y-4">
        <div className="space-y-2">
          <label className="text-xs font-bold text-[#0A1F44]">الموضوع الطبي</label>
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="مثال: Pathophysiology of Heart Failure أو أضف اسم المحاضرة"
            className="w-full h-11 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-sm text-[#0A1F44] focus:outline-none focus:border-[#06B6D4]"
          />
          <div className="flex flex-wrap gap-2 pt-1">
            {QUICK_TOPICS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTopic(t)}
                dir="ltr"
                className="font-medical-en min-h-[36px] px-3 py-1 rounded-lg border border-slate-200 hover:border-[#06B6D4] bg-[#F8FAFC] text-xs font-medium text-[#0A1F44] cursor-pointer transition-colors"
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-8 space-y-2">
            <label className="text-xs font-bold text-[#0A1F44]">
              نص محاضرة اختياري (لتوليد أسئلة مخصصة من محاضرتك)
            </label>
            <textarea
              rows={3}
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              placeholder="اختياري: الصق فقرات من محاضرتك هنا..."
              className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-sm text-[#0A1F44] focus:outline-none focus:border-[#06B6D4]"
            />
          </div>

          <div className="lg:col-span-4 flex flex-col justify-between gap-2">
            <label className="text-xs font-bold text-[#0A1F44]">أو رفع محاضرة PDF</label>
            <label className="flex-1 rounded-xl border-2 border-dashed border-slate-300 hover:border-[#06B6D4] bg-[#F8FAFC] p-3 flex flex-col items-center justify-center text-center gap-1.5 cursor-pointer transition-colors">
              <FileUp className="h-5 w-5 text-[#0E7490]" />
              <span className="text-xs font-bold text-[#0A1F44]">
                {pdfFile ? pdfFile.name : 'اختر ملف PDF للمحاضرة'}
              </span>
              <span className="text-[11px] text-slate-500">حتى 15 ميجابايت</span>
              <input type="file" accept="application/pdf" onChange={handlePickPdf} className="sr-only" />
            </label>
            {pdfFile && (
              <button
                type="button"
                onClick={() => setPdfFile(null)}
                className="text-xs text-red-700 font-bold inline-flex items-center gap-1 self-start cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span>إزالة ملف PDF</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
              <button
                type="button"
                onClick={() => setDifficulty('basic')}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  difficulty === 'basic' ? 'bg-[#0A1F44] text-white' : 'text-slate-700'
                }`}
              >
                مباشر ومفاهيمي
              </button>
              <button
                type="button"
                onClick={() => setDifficulty('clinical')}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  difficulty === 'clinical' ? 'bg-[#0A1F44] text-white' : 'text-slate-700'
                }`}
              >
                حالات سريرية
              </button>
            </div>

            <select
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-bold text-[#0A1F44]"
            >
              <option value={3}>3 أسئلة</option>
              <option value={4}>4 أسئلة</option>
              <option value={6}>6 أسئلة</option>
            </select>

            <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0A1F44]">
              <span>{t.langControls.examLanguageLabel}:</span>
              <select
                aria-label={t.langControls.examLanguageLabel}
                value={examLanguage}
                onChange={(e) => setExamLanguage(e.target.value)}
                className="h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-bold text-[#0A1F44]"
              >
                {supportedLanguages.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.nativeName} ({lang.englishName})
                  </option>
                ))}
              </select>
            </label>

            {catalog.questionPacks.length > 0 && (
              <button
                type="button"
                onClick={handleLoadRemoteCatalogPack}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#06B6D4] text-[#0E7490] hover:bg-[#ECFEFF] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Database className="h-3.5 w-3.5" />
                <span>بنك الأسئلة المحدّث ({catalog.questionPacks.length})</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={loading || !isOnline}
            className="min-h-[48px] px-6 rounded-xl bg-[#0A1F44] hover:bg-[#132F63] disabled:opacity-50 text-white font-bold text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            <span>
              {loading
                ? retryText || 'جارٍ بناء الأسئلة والتفسيرات...'
                : isOnline
                  ? 'توليد الأسئلة'
                  : 'التوليد يتطلب إنترنت'}
            </span>
          </button>
        </div>

        {offlineQuizzes.length > 0 && (
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-[#0E7490]">اختبارات وسجل الدرجات المحفوظة:</span>
            {offlineQuizzes.slice(0, 5).map((qz) => (
              <button
                key={qz.id}
                type="button"
                onClick={() => {
                  setTopic(qz.topic);
                  setDifficulty(qz.difficulty);
                  setQuestions(qz.questions);
                  setAnswers(qz.lastAnswers || {});
                  setSavedQuizId(qz.id);
                }}
                className="min-h-[34px] px-3 py-1 rounded-lg bg-[#F8FAFC] border border-slate-200 hover:border-[#06B6D4] font-semibold text-[#0A1F44] cursor-pointer"
              >
                {qz.topic} ({qz.questions.length})
                {qz.lastScore ? ` · ${qz.lastScore.correct}/${qz.lastScore.total}` : ''}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          {canRetry && (
            <button
              type="button"
              disabled={loading || !isOnline}
              onClick={() => void handleGenerate()}
              className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>إعادة المحاولة</span>
            </button>
          )}
        </div>
      )}

      {/* Live Quiz Score Strip */}
      {questions.length > 0 && (
        <div className="rounded-2xl bg-[#0A1F44] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 text-sm">
            <span>
              تمت الإجابة على{' '}
              <strong className="tabular-nums text-[#22D3EE]">
                {answeredCount} / {questions.length}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              الإجابات الصحيحة:{' '}
              <strong className="tabular-nums text-[#22D3EE]">{correctCount}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSaveQuizOffline()}
              className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#06B6D4] hover:bg-[#22D3EE] text-[#0A1F44] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {savedQuizId ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>محفوظ دون إنترنت</span>
                </>
              ) : (
                <>
                  <HardDriveDownload className="h-3.5 w-3.5" />
                  <span>حفظ الاختبار دون إنترنت</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setAnswers({})}
              className="min-h-[40px] px-3.5 py-1.5 rounded-lg border border-white/25 hover:border-[#22D3EE] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>إعادة المحاولة</span>
            </button>
          </div>
        </div>
      )}

      {/* Interactive Questions with Per-Option Detailed Explanations */}
      <div className="space-y-5">
        {questions.map((q, qIdx) => {
          const selected = answers[q.id];
          const isRevealed = Boolean(selected);

          return (
            <div key={q.id || qIdx} className="rounded-2xl bg-white border border-slate-200 p-5 md:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#0A1F44] tabular-nums">السؤال {qIdx + 1}</span>
                  <span aria-hidden="true">·</span>
                  <span>{q.systemTag}</span>
                </div>
                <span dir="ltr" className="font-medical-en font-semibold text-[#0E7490]">
                  {q.englishKeyPhrase}
                </span>
              </div>

              <div className="text-base font-bold text-[#0A1F44]">
                <BilingualText text={q.stemArabic} />
              </div>

              <div className="space-y-2.5">
                {q.options.map((opt) => {
                  const isPicked = selected === opt.label;
                  let borderClass = 'border-slate-200 hover:border-[#06B6D4] bg-[#F8FAFC]';
                  if (isRevealed) {
                    if (opt.isCorrect) {
                      borderClass = 'border-emerald-500 bg-emerald-50/70';
                    } else if (isPicked && !opt.isCorrect) {
                      borderClass = 'border-red-400 bg-red-50/70';
                    } else {
                      borderClass = 'border-slate-200 bg-white opacity-90';
                    }
                  }

                  return (
                    <div key={opt.label} className={`rounded-xl border p-4 transition-colors ${borderClass}`}>
                      <button
                        type="button"
                        disabled={isRevealed}
                        onClick={() => handleSelectOption(q.id, opt.label)}
                        className="w-full text-right flex items-start justify-between gap-3 cursor-pointer disabled:cursor-default min-h-[36px]"
                      >
                        <div className="flex items-start gap-3">
                          <span
                            dir="ltr"
                            className="font-medical-en h-7 w-7 rounded-lg bg-[#0A1F44] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5"
                          >
                            {opt.label}
                          </span>
                          <div className="space-y-0.5">
                            <p className="text-sm font-semibold text-[#0A1F44]">{opt.textArabic}</p>
                            {opt.englishHighlight && (
                              <p dir="ltr" className="font-medical-en text-xs text-[#0E7490] font-semibold text-right">
                                {opt.englishHighlight}
                              </p>
                            )}
                          </div>
                        </div>

                        {isRevealed && (
                          <div className="flex items-center gap-1.5 shrink-0 text-xs font-bold">
                            {opt.isCorrect ? (
                              <>
                                <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                                <span className="text-emerald-700">إجابة صحيحة</span>
                              </>
                            ) : isPicked ? (
                              <>
                                <XCircle className="h-4 w-4 text-red-700" />
                                <span className="text-red-700">اختيارك خاطئ</span>
                              </>
                            ) : (
                              <span className="text-slate-500">خيار غير صحيح</span>
                            )}
                          </div>
                        )}
                      </button>

                      {isRevealed && (
                        <div className="mt-3 pt-3 border-t border-slate-200/70 space-y-2 text-xs md:text-sm text-slate-700">
                          <div>
                            <span className="font-bold text-[#0A1F44] ml-1">
                              تفسير الخيار ({opt.label}):
                            </span>
                            <BilingualText text={opt.explanationArabic} className="inline" />
                          </div>
                          {!opt.isCorrect && opt.misconceptionHint && (
                            <p className="text-xs text-amber-800 bg-amber-50/80 border border-amber-200 rounded-lg px-2.5 py-1.5">
                              <span className="font-bold ml-1">سبب الالتباس الشائع:</span>
                              {opt.misconceptionHint}
                            </p>
                          )}
                          {isPicked && !opt.isCorrect && onContinueInTutor && (
                            <button
                              type="button"
                              onClick={() =>
                                onContinueInTutor({
                                  topicId: '',
                                  topicTitleArabic: q.stemArabic.slice(0, 110),
                                  topicTitleEnglish: q.englishKeyPhrase || q.systemTag,
                                  subject: q.systemTag || 'Internal Medicine',
                                  questionText: `لماذا كان اختياري (${opt.label}: ${opt.textArabic}) خاطئاً في هذا السؤال: ${q.stemArabic}`,
                                  summaryFactArabic: q.takeawayArabic,
                                  teachUntilUnderstand: true,
                                })
                              }
                              className="min-h-[36px] px-3 py-1 rounded-lg bg-[#0A1F44] hover:bg-[#132F63] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Sparkles className="h-3.5 w-3.5 text-[#22D3EE]" />
                              <span>لم أفهم لماذا خياري خاطئ — اشرحها في المعلم</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {isRevealed && q.takeawayArabic && (
                <div className="rounded-xl bg-[#ECFEFF]/70 border border-[#06B6D4]/30 px-4 py-3 text-xs md:text-sm text-[#0A1F44]">
                  <span className="font-bold text-[#0E7490] ml-1.5">القاعدة الذهبية:</span>
                  <BilingualText text={q.takeawayArabic} className="inline" />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {sourceCitations.length > 0 && <SourceVerificationPanel citations={sourceCitations} compact />}

      <DisclaimerBanner compact />
    </div>
  );
};
