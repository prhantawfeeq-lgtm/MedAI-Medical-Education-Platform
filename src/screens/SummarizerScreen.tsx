import React, { useState } from 'react';
import {
  FileUp,
  ListChecks,
  Loader2,
  AlertCircle,
  Layers,
  Check,
  HardDriveDownload,
  Image as ImageIcon,
  Sparkles,
} from 'lucide-react';
import type { LectureSummary, MedicalIllustration, TutorMemorySeed } from '../types/medai';
import { apiPost, fileToBase64 } from '../utils/api';
import { useSmartMemory } from '../context/FirebaseMemoryContext';
import { useOfflineStudy } from '../context/OfflineStudyContext';
import { BilingualText } from '../components/BilingualText';
import { MedicalIllustrationCard } from '../components/MedicalIllustrationCard';
import { SourceVerificationPanel } from '../components/SourceVerificationPanel';
import { DisclaimerBanner } from '../components/DisclaimerBanner';

interface SummarizerScreenProps {
  onFlashcardAdded: () => void;
  onContinueInTutor?: (seed: TutorMemorySeed) => void;
}

const SAMPLE_NOTES = `Acute Kidney Injury (AKI) is a rapid decline in glomerular filtration rate (GFR) over hours to days, marked by elevated serum creatinine and/or oliguria (<0.5 mL/kg/hr).
Etiologies are divided into:
1. Prerenal AKI: Hypoperfusion (hypovolemia, heart failure, sepsis). FENa < 1%, BUN/Cr > 20:1, hyaline casts.
2. Intrinsic Renal AKI: Acute Tubular Necrosis (ATN - ischemic or nephrotoxic such as aminoglycosides, contrast), Acute Interstitial Nephritis (AIN - drug hypersensitivity with eosinophils and white cell casts), Glomerulonephritis (RBC casts). In ATN, FENa > 2% and muddy brown granular casts appear.
3. Postrenal AKI: Bilateral ureteral obstruction, BPH, stones. Hydronephrosis on renal ultrasound.`;

export const SummarizerScreen: React.FC<SummarizerScreenProps> = ({
  onFlashcardAdded,
  onContinueInTutor,
}) => {
  const [pdfBase64, setPdfBase64] = useState('');
  const [fileName, setFileName] = useState('');
  const [textContent, setTextContent] = useState('');
  const [style, setStyle] = useState<'structured' | 'high-yield' | 'comparison'>('structured');
  const [summary, setSummary] = useState<LectureSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [creatingCards, setCreatingCards] = useState(false);
  const [cardsCreated, setCardsCreated] = useState(false);
  const [savedOffline, setSavedOffline] = useState(false);
  const [illustrations, setIllustrations] = useState<MedicalIllustration[]>([]);
  const [loadingIll, setLoadingIll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { recordStudiedTopic } = useSmartMemory();
  const { isOnline, saveSummaryOffline } = useOfflineStudy();

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setError(null);
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      setPdfBase64(await fileToBase64(file));
      setTextContent('');
    } else {
      setTextContent(await file.text());
      setPdfBase64('');
    }
  };

  const handleSummarize = async (overrideText?: string) => {
    const txt = overrideText ?? textContent;
    if (!pdfBase64 && txt.trim().length < 20) {
      setError('يرجى إدخال نص المحاضرة أو رفع ملف PDF.');
      return;
    }

    setLoading(true);
    setError(null);
    setCardsCreated(false);
    try {
      const res = await apiPost<LectureSummary>('/api/summarize', {
        pdfBase64: overrideText ? undefined : pdfBase64 || undefined,
        textContent: txt || undefined,
        style,
      });
      setSummary(res);
      void recordStudiedTopic({
        topicTitleArabic: res.titleArabic,
        topicTitleEnglish: res.titleEnglish,
        subject: 'Medical Lecture Summary',
        sourceFeature: 'summarizer',
        summaryFactArabic: res.learningObjectivesArabic?.[0] || res.titleArabic,
        fullExplanationArabic: res.sections
          .map((s) => `${s.headingArabic} (${s.headingEnglish}):\n${s.bulletPointsArabic.join('\n')}`)
          .join('\n\n'),
        clinicalScenarioArabic: res.clinicalPearlsArabic?.[0] || '',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تلخيص المحاضرة.');
    } finally {
      setLoading(false);
    }
  };

  const handleConvertToFlashcards = async () => {
    if (!summary || creatingCards) return;
    setCreatingCards(true);
    setError(null);
    try {
      const combined = summary.sections
        .map((s) => `${s.headingEnglish}: ${s.bulletPointsArabic.join(' ')}`)
        .join('\n');
      const gen = await apiPost<{
        cards: Array<{
          frontArabic: string;
          frontEnglishTerm: string;
          backArabic: string;
          hintArabic: string;
          category: string;
        }>;
      }>('/api/flashcards/generate', {
        topic: summary.titleEnglish,
        sourceText: combined,
        count: 4,
      });

      if (gen.cards?.length) {
        await apiPost('/api/flashcards', { cards: gen.cards });
        onFlashcardAdded();
        setCardsCreated(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحويل الملخص إلى بطاقات.');
    } finally {
      setCreatingCards(false);
    }
  };

  const handleLoadIllustration = async () => {
    if (!summary || !isOnline || loadingIll) return;
    setLoadingIll(true);
    try {
      const res = await apiPost<{ illustrations: MedicalIllustration[] }>(
        '/api/illustrations/resolve',
        {
          topicTitleArabic: summary.titleArabic,
          topicTitleEnglish: summary.titleEnglish,
          paragraphText: summary.sections
            .slice(0, 2)
            .map((s) => s.bulletPointsArabic.join(' '))
            .join(' '),
        }
      );
      setIllustrations(res.illustrations || []);
    } catch {
      // Optional visual enrichment
    } finally {
      setLoadingIll(false);
    }
  };

  const handleSaveOffline = async () => {
    if (!summary || savedOffline) return;
    await saveSummaryOffline({
      id: `sum_${Date.now()}`,
      summary,
      illustrations,
      savedAt: Date.now(),
    });
    setSavedOffline(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0A1F44]">ملخّص المحاضرات المنظم</h1>
          <p className="text-sm text-slate-600 mt-1">
            تلخيص المحاضرات الطبية إلى أهداف تعليمية ونقاط مركزة وجداول مقارنة عالية الإنتاجية.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setTextContent(SAMPLE_NOTES);
            setPdfBase64('');
            setFileName('AKI_Nephrology_Sample.txt');
            handleSummarize(SAMPLE_NOTES);
          }}
          disabled={loading}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-[#06B6D4] text-[#0E7490] hover:bg-[#ECFEFF] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer self-start"
        >
          تجربة تلخيص نموذج (Acute Kidney Injury)
        </button>
      </div>

      {/* Input Panel */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 md:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
            {(
              [
                { id: 'structured', label: 'ملخص منظم' },
                { id: 'high-yield', label: 'نقاط الامتحان السريعة' },
                { id: 'comparison', label: 'مقارنات وفروقات' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStyle(opt.id)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  style === opt.id ? 'bg-[#0A1F44] text-white' : 'text-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 hover:border-[#06B6D4] text-xs font-bold text-[#0A1F44] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0">
            <FileUp className="h-4 w-4 text-[#0E7490]" />
            <span>{fileName || 'رفع ملف PDF أو نص'}</span>
            <input type="file" accept=".pdf,.txt,.md" onChange={handleFile} className="sr-only" />
          </label>
        </div>

        <textarea
          rows={5}
          value={textContent}
          onChange={(e) => {
            setTextContent(e.target.value);
            if (e.target.value) setPdfBase64('');
          }}
          placeholder="الصق نص المحاضرة أو الملاحظات الدراسية هنا..."
          className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 text-sm text-[#0A1F44] focus:outline-none focus:border-[#06B6D4]"
        />

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => handleSummarize()}
            disabled={loading || (!pdfBase64 && textContent.trim().length < 20)}
            className="min-h-[48px] px-6 rounded-xl bg-[#0A1F44] hover:bg-[#132F63] disabled:opacity-50 text-white font-bold text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ListChecks className="h-4 w-4" />}
            <span>{loading ? 'جارٍ تنظيم الملخص...' : 'إنشاء ملخص منظم'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Structured Summary Output */}
      {summary && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-[#0A1F44] text-white p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <p dir="ltr" className="font-medical-en text-xs font-semibold text-[#22D3EE] text-right">
                {summary.titleEnglish}
              </p>
              <h2 className="text-xl font-extrabold mt-1">{summary.titleArabic}</h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleSaveOffline()}
                disabled={savedOffline}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-white/25 hover:border-[#22D3EE] text-white font-bold text-xs inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {savedOffline ? <Check className="h-4 w-4 text-[#22D3EE]" /> : <HardDriveDownload className="h-4 w-4 text-[#22D3EE]" />}
                <span>{savedOffline ? 'محفوظ دون إنترنت' : 'حفظ الملخص دون إنترنت'}</span>
              </button>

              {onContinueInTutor && (
                <button
                  type="button"
                  onClick={() =>
                    onContinueInTutor({
                      topicId: '',
                      topicTitleArabic: summary.titleArabic,
                      topicTitleEnglish: summary.titleEnglish,
                      subject: 'Internal Medicine',
                      summaryFactArabic:
                        summary.learningObjectivesArabic?.[0] || summary.titleArabic,
                      teachUntilUnderstand: true,
                    })
                  }
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-white/25 hover:border-[#22D3EE] text-white font-bold text-xs inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles className="h-4 w-4 text-[#22D3EE]" />
                  <span>تعمّق في الملخص مع المعلم</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleConvertToFlashcards}
                disabled={creatingCards || cardsCreated}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#06B6D4] hover:bg-[#22D3EE] text-[#0A1F44] font-bold text-xs inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-75"
              >
                {creatingCards ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : cardsCreated ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Layers className="h-4 w-4" />
                )}
                <span>
                  {cardsCreated ? 'تم حفظ 4 بطاقات في مجموعتك' : 'توليد بطاقات مراجعة من الملخص'}
                </span>
              </button>
            </div>
          </div>

          {summary.learningObjectivesArabic?.length > 0 && (
            <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2.5">
              <h3 className="text-sm font-extrabold text-[#0A1F44]">الأهداف التعليمية الرئيسية</h3>
              <ul className="space-y-1.5 list-disc list-inside text-sm text-slate-700">
                {summary.learningObjectivesArabic.map((obj, idx) => (
                  <li key={idx}>
                    <BilingualText text={obj} className="inline" />
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {summary.sections.map((sec, idx) => (
              <div key={idx} className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
                <div className="border-b border-slate-100 pb-2.5">
                  <h3 className="text-base font-bold text-[#0A1F44]">{sec.headingArabic}</h3>
                  <p dir="ltr" className="font-medical-en text-xs font-semibold text-[#0E7490] text-right">
                    {sec.headingEnglish}
                  </p>
                </div>
                <ul className="space-y-2 text-sm text-slate-700 list-disc list-inside">
                  {sec.bulletPointsArabic.map((b, bIdx) => (
                    <li key={bIdx} className="leading-relaxed">
                      <BilingualText text={b} className="inline" />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {summary.highYieldComparisons?.length > 0 && (
            <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 bg-[#F8FAFC]">
                <h3 className="text-sm font-extrabold text-[#0A1F44]">مقارنات ومفاهيم عالية التركيز</h3>
              </div>
              <div className="divide-y divide-slate-100">
                {summary.highYieldComparisons.map((row, rIdx) => (
                  <div key={rIdx} className="p-4 grid grid-cols-1 md:grid-cols-3 gap-2 md:gap-4">
                    <div dir="ltr" className="font-medical-en text-xs font-bold text-[#0E7490] text-right md:text-left">
                      {row.conceptEnglish}
                    </div>
                    <div className="md:col-span-2 text-sm text-[#0A1F44]">
                      <BilingualText text={row.arabicSummary} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {summary.clinicalPearlsArabic?.length > 0 && (
            <div className="rounded-2xl bg-[#ECFEFF]/70 border border-[#06B6D4]/30 p-5 space-y-2">
              <h3 className="text-sm font-extrabold text-[#0A1F44]">نقاط ذهبية للمراجعة السريعة</h3>
              <ul className="space-y-1.5 list-disc list-inside text-sm text-[#0A1F44]">
                {summary.clinicalPearlsArabic.map((p, idx) => (
                  <li key={idx}>
                    <BilingualText text={p} className="inline" />
                  </li>
                ))}
              </ul>
            </div>
          )}
          {illustrations.length === 0 ? (
            <button
              type="button"
              disabled={loadingIll || !isOnline}
              onClick={() => void handleLoadIllustration()}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-[#06B6D4] text-[#0E7490] hover:bg-[#ECFEFF] disabled:opacity-50 text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              {loadingIll ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
              <span>إرفاق صورة طبية استدلالية للملخص</span>
            </button>
          ) : (
              <div className="space-y-3">
                {illustrations.map((ill) => (
                  <MedicalIllustrationCard key={ill.id} illustration={ill} compact />
                ))}
              </div>
            )}

          {(summary.fromLectureContent?.length || summary.verifiedExternalAdditions?.length) ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {summary.fromLectureContent?.length ? (
                <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2">
                  <h3 className="text-xs font-extrabold text-[#0A1F44]">
                    نقاط مستخلصة مباشرة من نص المحاضرة
                  </h3>
                  <ul className="space-y-1.5 list-disc list-inside text-xs md:text-sm text-slate-700">
                    {summary.fromLectureContent.map((item, idx) => (
                      <li key={idx}>
                        <BilingualText text={item} className="inline" />
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {summary.verifiedExternalAdditions?.length ? (
                <div className="rounded-2xl bg-[#ECFEFF]/50 border border-[#06B6D4]/40 p-5 space-y-2">
                  <h3 className="text-xs font-extrabold text-[#0E7490]">
                    توضيحات علمية موثّقة مضافة من MedAI
                  </h3>
                  <ul className="space-y-1.5 list-disc list-inside text-xs md:text-sm text-[#0A1F44]">
                    {summary.verifiedExternalAdditions.map((item, idx) => (
                      <li key={idx}>
                        <BilingualText text={item} className="inline" />
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}

          {summary.sourceCitations && summary.sourceCitations.length > 0 && (
            <SourceVerificationPanel citations={summary.sourceCitations} compact />
          )}
        </div>
      )}

      <DisclaimerBanner compact />
    </div>
  );
};
