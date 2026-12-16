import React, { useRef, useState } from 'react';
import {
  ImagePlus,
  ScanEye,
  Loader2,
  AlertCircle,
  Microscope,
  HardDriveDownload,
  Check,
  ZoomIn,
  ZoomOut,
  Eye,
  EyeOff,
  HelpCircle,
  Sparkles,
} from 'lucide-react';
import type {
  ImageCategoryKind,
  ImageDiscipline,
  MedicalImageAnalysis,
  TutorMemorySeed,
} from '../types/medai';
import { apiPost, fileToBase64 } from '../utils/api';
import { useSmartMemory } from '../context/FirebaseMemoryContext';
import { useOfflineStudy } from '../context/OfflineStudyContext';
import { BilingualText } from '../components/BilingualText';
import { SourceVerificationPanel } from '../components/SourceVerificationPanel';
import { DisclaimerBanner } from '../components/DisclaimerBanner';

interface ImageAnalyzerScreenProps {
  onContinueInTutor?: (seed: TutorMemorySeed) => void;
}

interface BuiltinSpecimen {
  id: string;
  discipline: ImageDiscipline;
  titleAr: string;
  titleEn: string;
  imageUrl: string;
  category: ImageCategoryKind;
}

const BUILTIN_SPECIMENS: BuiltinSpecimen[] = [
  {
    id: 'anatomy_cardiac_chambers',
    discipline: 'anatomy',
    titleAr: 'مقطع تشريحي لحجرات القلب والصمامات',
    titleEn: 'Cardiac Chambers & Valves',
    imageUrl: '/src/assets/images/anatomy_cardiac_chambers_1796591084666.jpg',
    category: 'educational_diagram',
  },
  {
    id: 'histology_renal_corpuscle',
    discipline: 'histology',
    titleAr: 'شريحة نسيجية للكلية (H&E)',
    titleEn: 'Renal Glomerulus & Tubules',
    imageUrl: '/src/assets/images/histology_renal_corpuscle_1796591086883.jpg',
    category: 'real_scientific',
  },
  {
    id: 'parasitology_blood_smear',
    discipline: 'parasitology',
    titleAr: 'مسحة دموية لطفيلي الملاريا',
    titleEn: 'Plasmodium Ring Forms',
    imageUrl: '/src/assets/images/parasitology_blood_smear_1796591086480.jpg',
    category: 'real_scientific',
  },
  {
    id: 'pathology_tissue_injury',
    discipline: 'pathology',
    titleAr: 'شريحة علم الأمراض: التغيرات النسيجية لإصابة الخلايا',
    titleEn: 'Pathology Tissue Injury & Necrosis',
    imageUrl: '/src/assets/images/pathology_tissue_injury_1796594042910.jpg',
    category: 'real_scientific',
  },
];

const CATEGORY_LABELS: Record<ImageCategoryKind, { labelAr: string; badgeClass: string }> = {
  real_clinical: {
    labelAr: 'صورة سريرية حقيقية',
    badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
  },
  real_scientific: {
    labelAr: 'صورة علمية حقيقية',
    badgeClass: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40',
  },
  educational_diagram: {
    labelAr: 'مخطط تعليمي طبي',
    badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
  },
  ai_illustration: {
    labelAr: 'رسم توضيحي بالذكاء الاصطناعي',
    badgeClass: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40',
  },
};

export const ImageAnalyzerScreen: React.FC<ImageAnalyzerScreenProps> = ({
  onContinueInTutor,
}) => {
  const [discipline, setDiscipline] = useState<ImageDiscipline>('anatomy');
  const [selectedSpecimenId, setSelectedSpecimenId] = useState<string>('anatomy_cardiac_chambers');
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string>('');
  const [uploadedBase64, setUploadedBase64] = useState<string>('');
  const [uploadedMime, setUploadedMime] = useState<string>('image/jpeg');
  const [question, setQuestion] = useState('');
  const [analysis, setAnalysis] = useState<MedicalImageAnalysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [retryText, setRetryText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedOffline, setSavedOffline] = useState(false);
  const [activePin, setActivePin] = useState<number | null>(null);
  const [showPins, setShowPins] = useState(true);
  const [zoomScale, setZoomScale] = useState(1);
  const [revealedOspe, setRevealedOspe] = useState<Record<number, boolean>>({});
  const inFlightRef = useRef(false);
  const { recordStudiedTopic } = useSmartMemory();
  const { saveImageOffline } = useOfflineStudy();

  const activeBuiltin = BUILTIN_SPECIMENS.find((s) => s.id === selectedSpecimenId);
  const activePreviewUrl = uploadedPreviewUrl || activeBuiltin?.imageUrl || '';

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setSavedOffline(false);
    try {
      const b64 = await fileToBase64(file);
      setUploadedBase64(b64);
      setUploadedMime(file.type || 'image/jpeg');
      setUploadedPreviewUrl(URL.createObjectURL(file));
      setSelectedSpecimenId('');
      setActivePin(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل الصورة.');
    }
  };

  const handleSelectBuiltin = (spec: BuiltinSpecimen) => {
    setSelectedSpecimenId(spec.id);
    setDiscipline(spec.discipline);
    setUploadedPreviewUrl('');
    setUploadedBase64('');
    setSavedOffline(false);
    setActivePin(null);
    setError(null);
  };

  const handleAnalyze = async () => {
    if (inFlightRef.current || !activePreviewUrl) return;
    inFlightRef.current = true;
    setLoading(true);
    setError(null);
    setRetryText(null);
    setSavedOffline(false);
    setRevealedOspe({});
    setActivePin(null);

    try {
      const result = await apiPost<MedicalImageAnalysis>(
        '/api/image/analyze',
        {
          imageBase64: uploadedBase64 || undefined,
          mimeType: uploadedBase64 ? uploadedMime : undefined,
          specimenId: uploadedBase64 ? undefined : selectedSpecimenId,
          discipline,
          question: question.trim() || undefined,
        },
        {
          maxRetries: 2,
          onRetry: (attempt, max, status) => {
            setRetryText(`الخدمة مشغولة (${status}) — جارٍ إعادة التحليل (${attempt}/${max})...`);
          },
        }
      );
      setAnalysis(result);
      if (result.structures?.length) {
        setActivePin(result.structures[0].pinNumber ?? 1);
      }
      void recordStudiedTopic({
        topicTitleArabic: result.specimenTitleArabic,
        topicTitleEnglish: result.specimenTitleEnglish,
        subject: discipline.charAt(0).toUpperCase() + discipline.slice(1),
        sourceFeature: 'image',
        summaryFactArabic: result.overviewArabic,
        fullExplanationArabic: `${result.overviewArabic}\n\n${result.structures
          .map((s) => `${s.nameArabic} (${s.nameEnglish}): ${s.functionOrSignificanceArabic}`)
          .join('\n')}`,
        clinicalScenarioArabic: result.examPearlsArabic?.[0] || '',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحليل الصورة الطبية.');
    } finally {
      inFlightRef.current = false;
      setLoading(false);
      setRetryText(null);
    }
  };

  const handleSaveImageOffline = async () => {
    if (!analysis || !activePreviewUrl || savedOffline) return;
    const resolvedCategory = analysis.imageCategory || activeBuiltin?.category || 'real_clinical';
    await saveImageOffline({
      id: `specimen_${Date.now()}`,
      titleArabic: analysis.specimenTitleArabic,
      titleEnglish: analysis.specimenTitleEnglish,
      discipline: analysis.discipline,
      imageDataUrl: uploadedBase64
        ? `data:${uploadedMime};base64,${uploadedBase64}`
        : activePreviewUrl,
      sourceKind:
        uploadedBase64
          ? 'user_specimen'
          : resolvedCategory === 'real_clinical' || resolvedCategory === 'real_scientific'
            ? 'real_scientific'
            : 'ai_illustration',
      sourceAttribution: uploadedBase64
        ? 'صورة مرفوعة من الطالب · تحليل MedAI'
        : `${CATEGORY_LABELS[resolvedCategory]?.labelAr || 'عينة تعليمية'} · MedAI`,
      scientificCaptionArabic: analysis.overviewArabic,
      pins: (analysis.structures || []).map((st, idx) => ({
        id: `pin_${idx + 1}`,
        xPercent: st.xPercent ?? 20 + idx * 15,
        yPercent: st.yPercent ?? 30 + (idx % 3) * 18,
        labelEnglish: st.nameEnglish,
        explanationArabic: `${st.nameArabic}: ${st.functionOrSignificanceArabic}`,
      })),
      analysis,
      savedAt: Date.now(),
    });
    setSavedOffline(true);
  };

  const categoryMeta =
    CATEGORY_LABELS[analysis?.imageCategory || activeBuiltin?.category || 'real_clinical'];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#0A1F44]">محلل الصور الطبية التفاعلي</h1>
        <p className="text-sm text-slate-600 mt-1">
          ارفع صور التشريح والأنسجة والطفيليات وعلم الأمراض أو اختر عينة مرجعية مع مؤشرات رقمية تفاعلية وأسئلة OSPE.
        </p>
      </div>

      {/* Discipline Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
          {(
            [
              { id: 'anatomy', label: 'التشريح Anatomy' },
              { id: 'histology', label: 'الأنسجة Histology' },
              { id: 'parasitology', label: 'الطفيليات Parasitology' },
              { id: 'pathology', label: 'علم الأمراض Pathology' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setDiscipline(item.id);
                const matching = BUILTIN_SPECIMENS.find((s) => s.discipline === item.id);
                if (matching && !uploadedBase64) {
                  setSelectedSpecimenId(matching.id);
                }
              }}
              className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                discipline === item.id
                  ? 'bg-[#0A1F44] text-white'
                  : 'text-slate-700 hover:text-[#0A1F44]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <label className="min-h-[44px] px-4 py-2 rounded-xl border border-[#06B6D4] text-[#0E7490] hover:bg-[#ECFEFF] text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0">
          <ImagePlus className="h-4 w-4" />
          <span>رفع صورة من جهازك</span>
          <input type="file" accept="image/*" onChange={handleUpload} className="sr-only" />
        </label>
      </div>

      {/* Built-in Medical Specimens Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {BUILTIN_SPECIMENS.map((spec) => {
          const isActive = !uploadedBase64 && selectedSpecimenId === spec.id;
          return (
            <button
              key={spec.id}
              type="button"
              onClick={() => handleSelectBuiltin(spec)}
              className={`text-right rounded-2xl border overflow-hidden bg-white transition-all cursor-pointer ${
                isActive
                  ? 'border-[#06B6D4] ring-2 ring-[#06B6D4]/25'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="aspect-[4/3] w-full bg-slate-100 overflow-hidden">
                <img
                  src={spec.imageUrl}
                  alt={spec.titleEn}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-3.5">
                <p className="text-xs font-bold text-[#0A1F44]">{spec.titleAr}</p>
                <p dir="ltr" className="font-medical-en text-[11px] text-[#0E7490] font-semibold mt-0.5 text-right">
                  {spec.titleEn}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Specimen Preview + Interactive Pins + Zoom + Question Input */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-6 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setZoomScale((z) => Math.min(2.2, Number((z + 0.3).toFixed(1))))}
                className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 bg-[#F8FAFC] text-[#0A1F44] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <ZoomIn className="h-3.5 w-3.5" />
                <span>تكبير</span>
              </button>
              <button
                type="button"
                onClick={() => setZoomScale((z) => Math.max(1, Number((z - 0.3).toFixed(1))))}
                className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 bg-[#F8FAFC] text-[#0A1F44] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <ZoomOut className="h-3.5 w-3.5" />
                <span>تصغير</span>
              </button>
            </div>

            {analysis?.structures?.length ? (
              <button
                type="button"
                onClick={() => setShowPins((v) => !v)}
                className="min-h-[34px] px-3 rounded-lg border border-slate-200 bg-[#F8FAFC] text-[#0E7490] font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {showPins ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                <span>{showPins ? 'عرض الصورة الأصلية' : 'إظهار المؤشرات التفاعلية'}</span>
              </button>
            ) : null}
          </div>

          <div className="rounded-xl overflow-auto bg-slate-100 border border-slate-200 flex items-center justify-center min-h-[260px] max-h-[380px] relative">
            {activePreviewUrl ? (
              <div
                className="relative inline-block transition-transform duration-200 origin-center"
                style={{ transform: `scale(${zoomScale})` }}
              >
                <img
                  src={activePreviewUrl}
                  alt="Medical specimen preview"
                  referrerPolicy="no-referrer"
                  className="max-h-[340px] w-auto object-contain block"
                />
                {showPins &&
                  analysis?.structures?.map((st, idx) => {
                    const num = st.pinNumber ?? idx + 1;
                    const x = Math.min(92, Math.max(8, st.xPercent ?? 20 + idx * 16));
                    const y = Math.min(90, Math.max(10, st.yPercent ?? 25 + (idx % 3) * 20));
                    const isSelected = activePin === num;
                    return (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setActivePin(num)}
                        style={{ left: `${x}%`, top: `${y}%` }}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 h-7 w-7 rounded-full text-xs font-extrabold flex items-center justify-center shadow-md border-2 cursor-pointer transition-transform ${
                          isSelected
                            ? 'bg-[#06B6D4] text-[#0A1F44] border-white scale-110 z-20'
                            : 'bg-[#0A1F44] text-white border-white/90 hover:scale-105 z-10'
                        }`}
                        title={`${st.nameArabic} (${st.nameEnglish})`}
                      >
                        {num}
                      </button>
                    );
                  })}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 text-slate-400 p-6">
                <Microscope className="h-8 w-8" />
                <span className="text-xs">اختر عينة أو ارفع صورة طبية</span>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <h2 className="text-base font-bold text-[#0A1F44]">إعدادات التحليل التعليمي للصورة</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              يتعرف المساعد الطبي على التراكيب التشريحية أو النسيجية أو الطفيلية أو المرضية الظاهرة، ويرقمها بمؤشرات تفاعلية مع أسئلة OSPE عملية.
            </p>
            <textarea
              rows={4}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="سؤال اختياري حول الصورة (مثال: ما العلامات المميزة التي تفرّق هذا التركيب في الامتحان العملي OSPE؟)"
              className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-sm text-[#0A1F44] placeholder:text-slate-400 focus:outline-none focus:border-[#06B6D4]"
            />
          </div>

          <button
            type="button"
            onClick={handleAnalyze}
            disabled={loading || !activePreviewUrl}
            className="min-h-[48px] px-6 rounded-xl bg-[#0A1F44] hover:bg-[#132F63] disabled:opacity-50 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanEye className="h-4 w-4" />}
            <span>
              {loading ? retryText || 'جارٍ تحليل التراكيب الطبية...' : 'تحليل الصورة وشرح التراكيب'}
            </span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
          {analysis?.sourceCitations && analysis.sourceCitations.length > 0 && (
            <SourceVerificationPanel citations={analysis.sourceCitations} compact />
          )}
        </div>
      )}

      {/* Structured Analysis Output */}
      {analysis && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-[#0A1F44] text-white p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#22D3EE]">
                <span className={`px-2.5 py-0.5 rounded-lg border font-bold ${categoryMeta.badgeClass}`}>
                  {categoryMeta.labelAr}
                </span>
                <span className="font-semibold">{analysis.modalityOrStain}</span>
                <span aria-hidden="true">·</span>
                <span dir="ltr" className="font-medical-en">{analysis.specimenTitleEnglish}</span>
              </div>
              <h2 className="text-xl font-extrabold">{analysis.specimenTitleArabic}</h2>
              <p className="text-sm text-slate-200 leading-relaxed">{analysis.overviewArabic}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start shrink-0">
              {onContinueInTutor && (
                <button
                  type="button"
                  onClick={() =>
                    onContinueInTutor({
                      topicId: '',
                      topicTitleArabic: analysis.specimenTitleArabic,
                      topicTitleEnglish: analysis.specimenTitleEnglish,
                      subject:
                        analysis.discipline.charAt(0).toUpperCase() + analysis.discipline.slice(1),
                      summaryFactArabic: analysis.overviewArabic,
                      teachUntilUnderstand: true,
                    })
                  }
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-white/25 hover:border-[#22D3EE] text-white font-bold text-xs inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <Sparkles className="h-4 w-4 text-[#22D3EE]" />
                  <span>تعمّق في هذه العينة مع المعلم</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleSaveImageOffline()}
                disabled={savedOffline}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#06B6D4] hover:bg-[#22D3EE] text-[#0A1F44] font-bold text-xs inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {savedOffline ? <Check className="h-4 w-4" /> : <HardDriveDownload className="h-4 w-4" />}
                <span>{savedOffline ? 'محفوظة دون إنترنت' : 'حفظ الصورة والتحليل أوفلاين'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {analysis.structures.map((st, idx) => {
              const pinNum = st.pinNumber ?? idx + 1;
              const isHighlighted = activePin === pinNum;
              return (
                <div
                  key={idx}
                  onClick={() => setActivePin(pinNum)}
                  className={`rounded-2xl bg-white border p-5 space-y-3 cursor-pointer transition-all ${
                    isHighlighted
                      ? 'border-[#06B6D4] ring-2 ring-[#06B6D4]/25'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                    <div>
                      <h3 className="text-base font-bold text-[#0A1F44]">{st.nameArabic}</h3>
                      <p dir="ltr" className="font-medical-en text-xs font-bold text-[#0E7490] text-right">
                        {st.nameEnglish}
                      </p>
                    </div>
                    <span className="h-7 w-7 rounded-full bg-[#0A1F44] text-white text-xs font-extrabold flex items-center justify-center tabular-nums shrink-0">
                      {pinNum}
                    </span>
                  </div>

                  <div className="space-y-2 text-xs md:text-sm">
                    <div>
                      <span className="font-bold text-[#0A1F44] ml-1">الوصف والموقع البصري:</span>
                      <BilingualText text={st.visualLocationArabic} className="inline" />
                    </div>
                    <div>
                      <span className="font-bold text-[#0E7490] ml-1">الأهمية الوظيفية والسريرية:</span>
                      <BilingualText text={st.functionOrSignificanceArabic} className="inline" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Interactive OSPE Exam Questions */}
          {analysis.ospeQuestions && analysis.ospeQuestions.length > 0 && (
            <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-extrabold text-[#0A1F44]">
                <HelpCircle className="h-4 w-4 text-[#0E7490]" />
                <span>أسئلة OSPE التفاعلية من هذه الصورة</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {analysis.ospeQuestions.map((ospe, oIdx) => {
                  const isOpen = Boolean(revealedOspe[oIdx]);
                  return (
                    <div key={oIdx} className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-4 space-y-3">
                      <p className="text-sm font-bold text-[#0A1F44]">{ospe.questionArabic}</p>
                      <p dir="ltr" className="font-medical-en text-xs text-[#0E7490] font-semibold">
                        {ospe.questionEnglish}
                      </p>
                      <button
                        type="button"
                        onClick={() => setRevealedOspe((prev) => ({ ...prev, [oIdx]: !prev[oIdx] }))}
                        className="min-h-[36px] px-3 py-1 rounded-lg bg-[#0A1F44] text-white text-xs font-bold cursor-pointer"
                      >
                        {isOpen ? 'إخفاء الإجابة النموذجية' : 'عرض الإجابة النموذجية'}
                      </button>
                      {isOpen && (
                        <div className="pt-2 border-t border-slate-200 space-y-1.5 text-xs text-slate-700">
                          <p className="font-bold text-emerald-700">الإجابة النموذجية: {ospe.modelAnswerArabic}</p>
                          <p className="text-[#0E7490]">العلامة المفتاحية: {ospe.keyFindingArabic}</p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {analysis.examPearlsArabic?.length > 0 && (
            <div className="rounded-2xl bg-[#ECFEFF]/70 border border-[#06B6D4]/30 p-5 space-y-2">
              <h3 className="text-sm font-extrabold text-[#0A1F44]">نقاط الامتحان العملي (OSPE / Practical Pearls)</h3>
              <ul className="space-y-1.5 text-sm text-[#0A1F44] list-disc list-inside">
                {analysis.examPearlsArabic.map((pearl, pIdx) => (
                  <li key={pIdx} className="leading-relaxed">
                    <BilingualText text={pearl} className="inline" />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <DisclaimerBanner compact />
    </div>
  );
};
