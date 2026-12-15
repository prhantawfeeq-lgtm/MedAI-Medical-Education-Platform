import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  Plus,
  RotateCw,
  CheckCircle2,
  Trash2,
  Loader2,
  AlertCircle,
  Layers,
  FileUp,
  X,
  Clock,
  Database,
} from 'lucide-react';
import type { Flashcard, TutorMemorySeed } from '../types/medai';
import { apiDelete, apiPatch, apiPost, fileToBase64 } from '../utils/api';
import { calculateNextSm2State } from '../utils/sm2';
import { useOfflineStudy } from '../context/OfflineStudyContext';
import { useCentralConfig } from '../context/CentralConfigContext';
import { DisclaimerBanner } from '../components/DisclaimerBanner';

interface FlashcardsScreenProps {
  cards: Flashcard[];
  onCardsChanged: () => void;
  onContinueInTutor?: (seed: TutorMemorySeed) => void;
}

export const FlashcardsScreen: React.FC<FlashcardsScreenProps> = ({
  cards,
  onCardsChanged,
  onContinueInTutor,
}) => {
  const [topic, setTopic] = useState('');
  const [pdfFile, setPdfFile] = useState<{ name: string; base64: string } | null>(null);
  const [filter, setFilter] = useState<'all' | 'due' | 'review' | 'mastered'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [reviewMode, setReviewMode] = useState(false);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [flippedIds, setFlippedIds] = useState<Record<string, boolean>>({});
  const [generating, setGenerating] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [manualFrontAr, setManualFrontAr] = useState('');
  const [manualFrontEn, setManualFrontEn] = useState('');
  const [manualBackAr, setManualBackAr] = useState('');
  const [manualCategory, setManualCategory] = useState('Pharmacology');
  const [error, setError] = useState<string | null>(null);
  const { isOnline, queueFlashcardProgress } = useOfflineStudy();
  const { catalog } = useCentralConfig();

  const [renderNow] = useState(() => Date.now());

  const categories = useMemo(() => {
    const unique = new Set(cards.map((c) => c.category).filter(Boolean));
    return ['ALL', ...Array.from(unique)];
  }, [cards]);

  const dueCards = useMemo(
    () => cards.filter((c) => (c.nextReviewAt ?? 0) <= renderNow),
    [cards, renderNow]
  );

  const filteredCards = cards.filter((c) => {
    if (categoryFilter !== 'ALL' && c.category !== categoryFilter) return false;
    if (filter === 'mastered') return c.mastered;
    if (filter === 'review') return !c.mastered;
    if (filter === 'due') return (c.nextReviewAt ?? 0) <= renderNow;
    return true;
  });

  const masteredCount = cards.filter((c) => c.mastered).length;
  const activeReviewQueue = dueCards.length > 0 ? dueCards : filteredCards;
  const activeReviewCard = activeReviewQueue[reviewIndex % Math.max(activeReviewQueue.length, 1)];

  const handlePickPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const b64 = await fileToBase64(file);
      setPdfFile({ name: file.name, base64: b64 });
      if (!topic.trim()) setTopic(file.name.replace(/\.pdf$/i, ''));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر قراءة ملف PDF.');
    }
  };

  const handleGenerateAndSave = async () => {
    if ((!topic.trim() && !pdfFile) || generating) return;
    setGenerating(true);
    setError(null);
    try {
      const gen = await apiPost<{
        cards: Array<{
          frontArabic: string;
          frontEnglishTerm: string;
          backArabic: string;
          hintArabic: string;
          category: string;
        }>;
      }>('/api/flashcards/generate', {
        topic: topic.trim(),
        pdfBase64: pdfFile?.base64,
        fileName: pdfFile?.name,
        count: 4,
      });

      if (gen.cards?.length) {
        await apiPost('/api/flashcards', { cards: gen.cards });
        setTopic('');
        setPdfFile(null);
        onCardsChanged();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر توليد البطاقات.');
    } finally {
      setGenerating(false);
    }
  };

  const handleImportCatalogCards = async () => {
    if (!catalog.flashcardPacks.length || generating) return;
    setGenerating(true);
    setError(null);
    try {
      await apiPost('/api/flashcards', {
        cards: catalog.flashcardPacks.map((fc) => ({
          frontArabic: fc.frontArabic,
          frontEnglishTerm: fc.frontEnglishTerm,
          backArabic: fc.backArabic,
          hintArabic: fc.hintArabic,
          category: fc.discipline,
        })),
      });
      onCardsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر استيراد البطاقات المحدثة.');
    } finally {
      setGenerating(false);
    }
  };

  const handleManualSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualFrontAr.trim() || !manualBackAr.trim()) return;
    setError(null);
    try {
      await apiPost('/api/flashcards', {
        cards: [
          {
            frontArabic: manualFrontAr.trim(),
            frontEnglishTerm: manualFrontEn.trim() || 'Medical Card',
            backArabic: manualBackAr.trim(),
            hintArabic: '',
            category: manualCategory,
          },
        ],
      });
      setManualFrontAr('');
      setManualFrontEn('');
      setManualBackAr('');
      setShowManual(false);
      onCardsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ البطاقة.');
    }
  };

  const handleSm2Review = async (card: Flashcard, quality: 'hard' | 'good' | 'easy') => {
    const nextSm2 = calculateNextSm2State(
      {
        easeFactor: card.easeFactor ?? 2.5,
        intervalDays: card.intervalDays ?? 1,
        repetitions: card.repetitions ?? 0,
      },
      quality
    );
    if (!isOnline) {
      await queueFlashcardProgress(card, nextSm2.mastered);
      onCardsChanged();
      setReviewIndex((i) => i + 1);
      return;
    }
    try {
      await apiPatch(`/api/flashcards/${card.id}`, {
        ...nextSm2,
        incrementReview: true,
      });
      onCardsChanged();
      setReviewIndex((i) => i + 1);
    } catch {
      await queueFlashcardProgress(card, nextSm2.mastered);
      onCardsChanged();
    }
  };

  const toggleMastered = async (card: Flashcard) => {
    const nextMastered = !card.mastered;
    if (!isOnline) {
      await queueFlashcardProgress(card, nextMastered);
      onCardsChanged();
      return;
    }
    try {
      await apiPatch(`/api/flashcards/${card.id}`, {
        mastered: nextMastered,
        incrementReview: true,
      });
      onCardsChanged();
    } catch {
      await queueFlashcardProgress(card, nextMastered);
      onCardsChanged();
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiDelete(`/api/flashcards/${id}`);
      onCardsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حذف البطاقة.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0A1F44]">البطاقات التعليمية ونظام SM-2</h1>
          <p className="text-sm text-slate-600 mt-1">
            بطاقات استذكار نشط بالتكرار المتباعد (SM-2) من المواضيع أو ملفات PDF أو الإضافة اليدوية.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          {cards.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setReviewMode((v) => !v);
                setReviewIndex(0);
              }}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer ${
                reviewMode
                  ? 'bg-[#0A1F44] text-white'
                  : 'bg-[#ECFEFF] border border-[#06B6D4] text-[#0E7490]'
              }`}
            >
              <Clock className="h-4 w-4" />
              <span>{reviewMode ? 'العودة لعرض الشبكة' : `وضع المراجعة المتباعدة (${dueCards.length})`}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowManual((v) => !v)}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#06B6D4] text-[#0E7490] hover:bg-[#ECFEFF] text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>إضافة بطاقة يدوياً</span>
          </button>
        </div>
      </div>

      {/* AI Generator Bar + PDF Import */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 md:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="أدخل موضوعاً طبياً لتوليد 4 بطاقات تلقائياً (مثال: Cranial Nerves أو Beta-Blockers)..."
            className="flex-1 h-12 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-sm text-[#0A1F44] focus:outline-none focus:border-[#06B6D4]"
          />

          <label className="min-h-[48px] px-4 rounded-xl border border-slate-200 hover:border-[#06B6D4] bg-[#F8FAFC] text-xs font-bold text-[#0A1F44] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0">
            <FileUp className="h-4 w-4 text-[#0E7490]" />
            <span>{pdfFile ? pdfFile.name : 'استيراد من PDF'}</span>
            <input type="file" accept="application/pdf" onChange={handlePickPdf} className="sr-only" />
          </label>

          <button
            type="button"
            onClick={handleGenerateAndSave}
            disabled={generating || (!topic.trim() && !pdfFile) || !isOnline}
            className="min-h-[48px] px-6 rounded-xl bg-[#0A1F44] hover:bg-[#132F63] disabled:opacity-50 text-white font-bold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            <span>{generating ? 'جارٍ التوليد والحفظ...' : 'توليد وحفظ بطاقات'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          {pdfFile ? (
            <button
              type="button"
              onClick={() => setPdfFile(null)}
              className="text-red-700 font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              <span>إزالة ملف: {pdfFile.name}</span>
            </button>
          ) : (
            <span className="text-slate-500">يمكنك التوليد من موضوع مباشر أو استيراد البطاقات من محاضرة PDF.</span>
          )}

          {catalog.flashcardPacks.length > 0 && (
            <button
              type="button"
              onClick={() => void handleImportCatalogCards()}
              className="text-[#0E7490] font-bold inline-flex items-center gap-1.5 cursor-pointer hover:underline"
            >
              <Database className="h-3.5 w-3.5" />
              <span>استيراد حزمة البطاقات المحدّثة ({catalog.flashcardPacks.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* Manual Card Form */}
      {showManual && (
        <form
          onSubmit={handleManualSave}
          className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3"
        >
          <h2 className="text-sm font-extrabold text-[#0A1F44]">إنشاء بطاقة مراجعة جديدة</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={manualFrontAr}
              onChange={(e) => setManualFrontAr(e.target.value)}
              placeholder="السؤال / الوجه الأمامي بالعربية"
              className="h-11 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm"
            />
            <input
              type="text"
              value={manualFrontEn}
              onChange={(e) => setManualFrontEn(e.target.value)}
              placeholder="English Medical Term (e.g. Frank-Starling Law)"
              dir="ltr"
              className="font-medical-en h-11 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-sm"
            />
          </div>
          <textarea
            rows={3}
            required
            value={manualBackAr}
            onChange={(e) => setManualBackAr(e.target.value)}
            placeholder="الإجابة المفصلة / الوجه الخلفي للبطاقة"
            className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 text-sm"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value={manualCategory}
              onChange={(e) => setManualCategory(e.target.value)}
              placeholder="التصنيف"
              className="h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-semibold"
            />
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-[#0E7490] text-white text-xs font-bold cursor-pointer"
            >
              حفظ البطاقة
            </button>
          </div>
        </form>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* SM-2 Active Review Mode */}
      {reviewMode && activeReviewCard ? (
        <div className="rounded-3xl bg-[#0A1F44] text-white p-6 md:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#22D3EE]">
            <span className="font-bold">{activeReviewCard.category}</span>
            <span className="tabular-nums">
              البطاقة {(reviewIndex % activeReviewQueue.length) + 1} من {activeReviewQueue.length} · الفاصل الحالي:{' '}
              {activeReviewCard.intervalDays ?? 1} يوم
            </span>
          </div>

          <button
            type="button"
            onClick={() =>
              setFlippedIds((prev) => ({
                ...prev,
                [activeReviewCard.id]: !prev[activeReviewCard.id],
              }))
            }
            className="w-full rounded-2xl bg-white/10 hover:bg-white/15 p-6 text-right space-y-3 min-h-[160px] flex flex-col justify-center cursor-pointer transition-colors"
          >
            {!flippedIds[activeReviewCard.id] ? (
              <>
                <p dir="ltr" className="font-medical-en text-xs font-bold text-[#22D3EE]">
                  {activeReviewCard.frontEnglishTerm}
                </p>
                <h3 className="text-lg font-extrabold">{activeReviewCard.frontArabic}</h3>
                <p className="text-xs text-slate-300">اضغط لقلب البطاقة وإظهار الإجابة</p>
              </>
            ) : (
              <>
                <p className="text-xs font-bold text-[#22D3EE]">الإجابة الطبية</p>
                <p className="text-base leading-relaxed">{activeReviewCard.backArabic}</p>
              </>
            )}
          </button>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-300">قيّم درجة تذكّرك لحساب موعد المراجعة القادم (SM-2):</span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleSm2Review(activeReviewCard, 'hard')}
                className="min-h-[40px] px-4 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-bold cursor-pointer"
              >
                صعب (إعادة خلال يوم)
              </button>
              <button
                type="button"
                onClick={() => void handleSm2Review(activeReviewCard, 'good')}
                className="min-h-[40px] px-4 rounded-xl bg-[#06B6D4] text-[#0A1F44] text-xs font-bold cursor-pointer"
              >
                جيد (SM-2 قياسي)
              </button>
              <button
                type="button"
                onClick={() => void handleSm2Review(activeReviewCard, 'easy')}
                className="min-h-[40px] px-4 rounded-xl bg-emerald-500 text-white text-xs font-bold cursor-pointer"
              >
                سهل (متقن)
              </button>
              {onContinueInTutor && (
                <button
                  type="button"
                  onClick={() =>
                    onContinueInTutor({
                      topicId: '',
                      topicTitleArabic: activeReviewCard.frontArabic,
                      topicTitleEnglish: activeReviewCard.frontEnglishTerm,
                      subject: activeReviewCard.category || 'Internal Medicine',
                      summaryFactArabic: activeReviewCard.backArabic,
                      teachUntilUnderstand: true,
                    })
                  }
                  className="min-h-[40px] px-4 rounded-xl border border-white/25 hover:border-[#22D3EE] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#22D3EE]" />
                  <span>اشرح هذه البطاقة في المعلم</span>
                </button>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Filter Tabs & Deck Summary */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
            {(
              [
                { id: 'all', label: `الكل (${cards.length})` },
                { id: 'due', label: `مستحقة (${dueCards.length})` },
                { id: 'review', label: `للمراجعة (${cards.length - masteredCount})` },
                { id: 'mastered', label: `متقنة (${masteredCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-bold tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === tab.id ? 'bg-[#0A1F44] text-white' : 'text-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {categories.length > 1 && (
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#0A1F44]"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'ALL' ? 'جميع التخصصات' : cat}
                </option>
              ))}
            </select>
          )}
        </div>

        <span className="text-xs font-semibold text-slate-500 tabular-nums">
          نسبة الإتقان: {cards.length ? Math.round((masteredCount / cards.length) * 100) : 0}%
        </span>
      </div>

      {/* Empty State or Cards Grid */}
      {filteredCards.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center space-y-3">
          <div className="h-12 w-12 rounded-2xl bg-[#F8FAFC] text-[#0E7490] flex items-center justify-center mx-auto">
            <Layers className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-[#0A1F44]">لا توجد بطاقات في هذا القسم بعد</h3>
          <p className="text-xs md:text-sm text-slate-500 max-w-md mx-auto">
            اكتب أي موضوع طبي أو ارفع ملف PDF في الأعلى لتوليد بطاقات مراجعة وحفظها فوراً.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredCards.map((card) => {
            const isFlipped = Boolean(flippedIds[card.id]);
            return (
              <div
                key={card.id}
                className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
                  isFlipped
                    ? 'bg-[#0A1F44] text-white border-[#0A1F44]'
                    : 'bg-white text-[#0A1F44] border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className={isFlipped ? 'text-[#22D3EE] font-semibold' : 'text-[#0E7490] font-semibold'}>
                      {card.category}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={`tabular-nums ${isFlipped ? 'text-slate-300' : 'text-slate-400'}`}>
                      مراجعة {card.reviewCount} · فاصل {card.intervalDays ?? 1}ي
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDelete(card.id)}
                    aria-label="حذف البطاقة"
                    className={`min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                      isFlipped ? 'text-slate-300 hover:text-red-300' : 'text-slate-400 hover:text-red-600'
                    }`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {/* Card Face */}
                <button
                  type="button"
                  onClick={() =>
                    setFlippedIds((prev) => ({ ...prev, [card.id]: !prev[card.id] }))
                  }
                  className="text-right space-y-2.5 py-2 cursor-pointer min-h-[120px] flex flex-col justify-center"
                >
                  {!isFlipped ? (
                    <>
                      <p dir="ltr" className="font-medical-en text-xs font-bold text-[#0E7490] text-right">
                        {card.frontEnglishTerm}
                      </p>
                      <h3 className="text-base font-extrabold leading-relaxed text-[#0A1F44]">
                        {card.frontArabic}
                      </h3>
                      {card.hintArabic && (
                        <p className="text-xs text-slate-500">تلميح: {card.hintArabic}</p>
                      )}
                    </>
                  ) : (
                    <div className="space-y-2">
                      <p className="text-xs font-bold text-[#22D3EE]">الإجابة الطبية</p>
                      <div className="text-sm leading-relaxed text-slate-100">
                        {card.backArabic}
                      </div>
                    </div>
                  )}
                </button>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200/20">
                  <button
                    type="button"
                    onClick={() =>
                      setFlippedIds((prev) => ({ ...prev, [card.id]: !prev[card.id] }))
                    }
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                      isFlipped
                        ? 'bg-white/10 text-white hover:bg-white/20'
                        : 'bg-[#F8FAFC] text-[#0A1F44] hover:bg-slate-100'
                    }`}
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>{isFlipped ? 'عرض السؤال' : 'اقلب للإجابة'}</span>
                  </button>

                  {onContinueInTutor && (
                    <button
                      type="button"
                      onClick={() =>
                        onContinueInTutor({
                          topicId: '',
                          topicTitleArabic: card.frontArabic,
                          topicTitleEnglish: card.frontEnglishTerm,
                          subject: card.category || 'Internal Medicine',
                          summaryFactArabic: card.backArabic,
                          teachUntilUnderstand: true,
                        })
                      }
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                        isFlipped
                          ? 'bg-white/10 text-[#22D3EE] hover:bg-white/20'
                          : 'border border-slate-200 text-[#0E7490] hover:border-[#06B6D4]'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>اشرح في المعلم</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleMastered(card)}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                      card.mastered
                        ? 'bg-emerald-600 text-white'
                        : isFlipped
                          ? 'bg-[#06B6D4] text-[#0A1F44]'
                          : 'border border-slate-200 text-[#0A1F44] hover:border-[#06B6D4]'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{card.mastered ? 'تم الإتقان' : 'تحديد كمتقنة'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <DisclaimerBanner compact />
    </div>
  );
};
