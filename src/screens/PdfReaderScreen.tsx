import React, { useState } from 'react';
import {
  FileUp,
  FileText,
  Loader2,
  ChevronRight,
  ChevronLeft,
  Volume2,
  AlertCircle,
  BookOpenCheck,
  HardDriveDownload,
  Check,
  Image as ImageIcon,
  Sparkles,
} from 'lucide-react';
import type { MedicalIllustration, PdfLectureAnalysis, TutorMemorySeed } from '../types/medai';
import { apiPost, fileToBase64 } from '../utils/api';
import { useSmartMemory } from '../context/FirebaseMemoryContext';
import { useOfflineStudy } from '../context/OfflineStudyContext';
import { BilingualText } from '../components/BilingualText';
import { MedicalIllustrationCard } from '../components/MedicalIllustrationCard';
import { SourceVerificationPanel } from '../components/SourceVerificationPanel';
import { DisclaimerBanner } from '../components/DisclaimerBanner';

interface PdfReaderScreenProps {
  onContinueInTutor?: (seed: TutorMemorySeed) => void;
}

const SAMPLE_LECTURE_TEXT = `Lecture: Cardiac Cycle and Heart Sounds (Physiology)
Section 1: Overview of Systole and Diastole
The cardiac cycle consists of ventricular systole (contraction and ejection) and ventricular diastole (relaxation and filling). At a heart rate of 75 bpm, each cycle lasts approximately 0.8 seconds (0.3s systole, 0.5s diastole).

Section 2: Isovolumetric Contraction and S1 Heart Sound
When ventricular pressure exceeds atrial pressure at the onset of systole, the atrioventricular (AV) valves (mitral and tricuspid) snap shut, producing the first heart sound (S1). All four valves are closed during isovolumetric contraction, causing a rapid rise in intraventricular pressure without volume change.

Section 3: Ventricular Ejection and Semilunar Valves
Once left ventricular pressure exceeds aortic pressure (~80 mmHg), the aortic valve opens and rapid ejection begins. Stroke volume (~70 mL) is ejected while end-systolic volume (~50 mL) remains.

Section 4: Isovolumetric Relaxation and S2 Heart Sound
As ventricles relax, pressure falls below aortic and pulmonary pressures, closing the semilunar valves (aortic and pulmonic) and producing the second heart sound (S2). Physiologic splitting of S2 occurs during inspiration due to increased venous return to the right heart delaying pulmonic valve closure.`;

export const PdfReaderScreen: React.FC<PdfReaderScreenProps> = ({ onContinueInTutor }) => {
  const [fileName, setFileName] = useState<string>('');
  const [fileSize, setFileSize] = useState<number>(0);
  const [pdfBase64, setPdfBase64] = useState<string>('');
  const [textInput, setTextInput] = useState<string>('');
  const [analysis, setAnalysis] = useState<PdfLectureAnalysis | null>(null);
  const [sectionIllustrations, setSectionIllustrations] = useState<Record<number, MedicalIllustration[]>>({});
  const [loadingIll, setLoadingIll] = useState(false);
  const [savedOffline, setSavedOffline] = useState(false);
  const [activeSectionIdx, setActiveSectionIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const { recordStudiedTopic } = useSmartMemory();
  const { isOnline, savePdfOffline } = useOfflineStudy();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setFileName(file.name);
    setFileSize(file.size);
    setSavedOffline(false);

    try {
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        const b64 = await fileToBase64(file);
        setPdfBase64(b64);
        setTextInput('');
      } else {
        const txt = await file.text();
        setTextInput(txt);
        setPdfBase64('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر قراءة الملف.');
    }
  };

  const handleAnalyze = async (overrideText?: string, overrideName?: string) => {
    const contentText = overrideText ?? textInput;
    if (!pdfBase64 && contentText.trim().length < 20) {
      setError('يرجى رفع ملف PDF أو لصق نص المحاضرة أولاً.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const result = await apiPost<PdfLectureAnalysis>('/api/pdf/analyze', {
        pdfBase64: overrideText ? undefined : pdfBase64 || undefined,
        textContent: contentText || undefined,
        fileName: overrideName ?? (fileName || 'Medical Lecture'),
      });
      setAnalysis(result);
      setActiveSectionIdx(0);
      const firstSection = result.sections?.[0];
      void recordStudiedTopic({
        topicTitleArabic: result.lectureTitleArabic,
        topicTitleEnglish: result.lectureTitleEnglish,
        subject: result.subjectArea || 'Medical Lecture',
        sourceFeature: 'pdf',
        summaryFactArabic: result.overviewArabic,
        fullExplanationArabic: firstSection
          ? `${result.overviewArabic}\n\n${firstSection.detailedExplanationArabic}`
          : result.overviewArabic,
        clinicalScenarioArabic: firstSection?.clinicalPearlArabic || '',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحليل المحاضرة.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadSample = () => {
    setFileName('Cardiac_Cycle_Physiology.txt');
    setPdfBase64('');
    setTextInput(SAMPLE_LECTURE_TEXT);
    handleAnalyze(SAMPLE_LECTURE_TEXT, 'Cardiac Cycle & Heart Sounds');
  };

  const speakActiveSection = async () => {
    if (!analysis || speaking) return;
    const section = analysis.sections[activeSectionIdx];
    if (!section) return;
    setSpeaking(true);
    try {
      const res = await apiPost<{ audioBase64: string; mimeType: string }>('/api/voice/tts', {
        text: `${section.sectionTitleArabic}. ${section.detailedExplanationArabic}`,
      });
      const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
      audio.onended = () => setSpeaking(false);
      audio.onerror = () => setSpeaking(false);
      await audio.play();
    } catch {
      setSpeaking(false);
    }
  };

  const handleLoadSectionIllustration = async () => {
    if (!analysis || !activeSection || !isOnline || loadingIll) return;
    setLoadingIll(true);
    try {
      const res = await apiPost<{ illustrations: MedicalIllustration[] }>(
        '/api/illustrations/resolve',
        {
          topicTitleArabic: activeSection.sectionTitleArabic,
          topicTitleEnglish: activeSection.sectionTitleEnglish,
          subject: analysis.subjectArea,
          paragraphText: activeSection.detailedExplanationArabic.slice(0, 700),
        }
      );
      setSectionIllustrations((prev) => ({
        ...prev,
        [activeSectionIdx]: res.illustrations || [],
      }));
    } catch {
      // Optional visual lookup
    } finally {
      setLoadingIll(false);
    }
  };

  const handleSavePdfOffline = async () => {
    if (!analysis && !pdfBase64 && textInput.trim().length < 20) return;
    await savePdfOffline({
      id: `pdf_${Date.now()}`,
      fileName: fileName || `${analysis?.lectureTitleEnglish || 'Medical_Lecture'}.txt`,
      mimeType: pdfBase64 ? 'application/pdf' : 'text/plain',
      fileSizeBytes: fileSize || (textInput ? textInput.length : pdfBase64.length),
      fileBase64: pdfBase64 || undefined,
      rawText: textInput || undefined,
      analysis: analysis || undefined,
      illustrations: Object.values(sectionIllustrations).flat(),
      savedAt: Date.now(),
    });
    setSavedOffline(true);
  };

  const activeSection = analysis?.sections?.[activeSectionIdx];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0A1F44]">قارئ محاضرات PDF</h1>
          <p className="text-sm text-slate-600 mt-1">
            ارفع محاضرة PDF أو نصاً طبياً ليتم تفكيكه وشرحه قسماً تلو الآخر مع المصطلحات الإنجليزية.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLoadSample}
          disabled={loading}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-[#06B6D4] text-[#0E7490] hover:bg-[#ECFEFF] text-xs font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start"
        >
          <BookOpenCheck className="h-4 w-4" />
          <span>تجربة محاضرة نموذجية (الدورة القلبية)</span>
        </button>
      </div>

      {/* Upload & Input Card */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 md:p-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="rounded-2xl border-2 border-dashed border-slate-300 hover:border-[#06B6D4] bg-[#F8FAFC] p-6 flex flex-col items-center justify-center text-center gap-2.5 cursor-pointer transition-colors min-h-[150px]">
            <input
              type="file"
              accept=".pdf,.txt,.md"
              onChange={handleFileChange}
              className="sr-only"
            />
            <div className="h-11 w-11 rounded-xl bg-[#0A1F44] text-[#22D3EE] flex items-center justify-center">
              <FileUp className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#0A1F44]">
                {fileName ? fileName : 'اختر ملف محاضرة PDF أو نص'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {pdfBase64 ? 'ملف PDF جاهز للتحليل' : 'يدعم ملفات PDF والشرائح الطبية حتى 20 ميجابايت'}
              </p>
            </div>
          </label>

          <div className="flex flex-col gap-2">
            <label className="text-xs font-bold text-[#0A1F44]">أو الصق نص المحاضرة مباشرة</label>
            <textarea
              rows={5}
              value={textInput}
              onChange={(e) => {
                setTextInput(e.target.value);
                if (e.target.value) setPdfBase64('');
              }}
              placeholder="الصق فقرات المحاضرة بالإنجليزية أو العربية هنا..."
              className="flex-1 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-sm text-[#0A1F44] placeholder:text-slate-400 focus:outline-none focus:border-[#06B6D4]"
            />
          </div>
        </div>

        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={() => handleAnalyze()}
            disabled={loading || (!pdfBase64 && textInput.trim().length < 20)}
            className="min-h-[48px] px-6 rounded-xl bg-[#0A1F44] hover:bg-[#132F63] disabled:opacity-50 text-white font-bold text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
            <span>{loading ? 'جارٍ تحليل المحاضرة قسماً بقسم...' : 'شرح المحاضرة قسماً بقسم'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Section-by-Section Interactive Reader */}
      {analysis && (
        <div className="space-y-5">
          {/* Lecture Overview */}
          <div className="rounded-2xl bg-[#0A1F44] text-white p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#22D3EE]">
                <span className="font-semibold">{analysis.subjectArea}</span>
                <span aria-hidden="true">·</span>
                <span dir="ltr" className="font-medical-en">{analysis.lectureTitleEnglish}</span>
              </div>
              <h2 className="text-xl font-extrabold">{analysis.lectureTitleArabic}</h2>
              <p className="text-sm text-slate-200 leading-relaxed">{analysis.overviewArabic}</p>
            </div>

            <button
              type="button"
              onClick={() => void handleSavePdfOffline()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#06B6D4] hover:bg-[#22D3EE] text-[#0A1F44] font-bold text-xs inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer self-start"
            >
              {savedOffline ? <Check className="h-4 w-4" /> : <HardDriveDownload className="h-4 w-4" />}
              <span>{savedOffline ? 'محفوظة دون إنترنت' : 'حفظ المحاضرة دون إنترنت'}</span>
            </button>
          </div>

          {/* Section Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {analysis.sections.map((sec, idx) => (
              <button
                key={sec.sectionNumber}
                type="button"
                onClick={() => setActiveSectionIdx(idx)}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                  idx === activeSectionIdx
                    ? 'bg-[#0A1F44] text-white border-[#0A1F44]'
                    : 'bg-white text-[#0A1F44] border-slate-200 hover:border-[#06B6D4]'
                }`}
              >
                <span className="tabular-nums ml-1.5">0{idx + 1}.</span>
                <span>{sec.sectionTitleArabic}</span>
              </button>
            ))}
          </div>

          {/* Active Section Card */}
          {activeSection && (
            <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-lg font-extrabold text-[#0A1F44]">
                    {activeSection.sectionTitleArabic}
                  </h3>
                  <p dir="ltr" className="font-medical-en text-xs font-semibold text-[#0E7490] mt-1 text-right">
                    {activeSection.sectionTitleEnglish}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {onContinueInTutor && (
                    <button
                      type="button"
                      onClick={() =>
                        onContinueInTutor({
                          topicId: '',
                          topicTitleArabic: activeSection.sectionTitleArabic,
                          topicTitleEnglish: activeSection.sectionTitleEnglish,
                          subject: analysis.subjectArea || 'Internal Medicine',
                          summaryFactArabic:
                            activeSection.fromLectureContent ||
                            activeSection.detailedExplanationArabic.slice(0, 260),
                          teachUntilUnderstand: true,
                        })
                      }
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-[#06B6D4] hover:bg-[#22D3EE] text-[#0A1F44] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Sparkles className="h-4 w-4" />
                      <span>علّمني هذا القسم حتى أفهم</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={speakActiveSection}
                    disabled={speaking}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 hover:border-[#06B6D4] text-xs font-bold text-[#0A1F44] inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {speaking ? (
                      <Loader2 className="h-4 w-4 animate-spin text-[#0E7490]" />
                    ) : (
                      <Volume2 className="h-4 w-4 text-[#0E7490]" />
                    )}
                    <span>قراءة القسم صوتياً</span>
                  </button>
                </div>
              </div>

              {activeSection.fromLectureContent || activeSection.verifiedExternalAdditions ? (
                <div className="space-y-4">
                  {activeSection.fromLectureContent && (
                    <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-4 space-y-1.5">
                      <h4 className="text-xs font-extrabold text-[#0A1F44]">
                        من محتوى المحاضرة المرفوعة
                      </h4>
                      <BilingualText
                        text={activeSection.fromLectureContent}
                        className="text-sm md:text-[15px]"
                      />
                    </div>
                  )}

                  {activeSection.verifiedExternalAdditions && (
                    <div className="rounded-xl bg-[#ECFEFF]/50 border border-[#06B6D4]/40 p-4 space-y-1.5">
                      <h4 className="text-xs font-extrabold text-[#0E7490]">
                        إضافات وتوضيحات علمية موثّقة من MedAI (خارج نص المحاضرة)
                      </h4>
                      <BilingualText
                        text={activeSection.verifiedExternalAdditions}
                        className="text-sm md:text-[15px]"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <BilingualText text={activeSection.detailedExplanationArabic} className="text-[15px]" />
              )}

              {activeSection.keyTerms?.length > 0 && (
                <div className="space-y-2.5 pt-2">
                  <h4 className="text-xs font-bold text-slate-500">مصطلحات هذا القسم</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {activeSection.keyTerms.map((term, i) => (
                      <div
                        key={i}
                        className="rounded-xl bg-[#F8FAFC] border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-2"
                      >
                        <span className="text-xs font-semibold text-[#0A1F44]">{term.arabic}</span>
                        <span dir="ltr" className="font-medical-en text-xs font-bold text-[#0E7490]">
                          {term.english}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-xl bg-[#ECFEFF]/70 border border-[#06B6D4]/30 px-4 py-3 text-sm text-[#0A1F44]">
                <span className="font-bold text-[#0E7490] ml-1.5">خلاصة سريرية وامتحانية:</span>
                <BilingualText text={activeSection.clinicalPearlArabic} className="inline" />
              </div>

              {/* Linked Medical Illustration for this Section */}
              <div className="space-y-3 pt-1">
                {!sectionIllustrations[activeSectionIdx]?.length ? (
                  <button
                    type="button"
                    disabled={loadingIll || !isOnline}
                    onClick={() => void handleLoadSectionIllustration()}
                    className="min-h-[42px] px-4 py-2 rounded-xl border border-[#06B6D4] text-[#0E7490] hover:bg-[#ECFEFF] disabled:opacity-50 text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    {loadingIll ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ImageIcon className="h-4 w-4" />
                    )}
                    <span>إظهار صورة طبية استدلالية لهذا القسم</span>
                  </button>
                ) : (
                  sectionIllustrations[activeSectionIdx].map((ill) => (
                    <MedicalIllustrationCard key={ill.id} illustration={ill} compact />
                  ))
                )}
              </div>

              {/* Prev / Next Section Controls */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={activeSectionIdx === 0}
                  onClick={() => setActiveSectionIdx((i) => Math.max(0, i - 1))}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 disabled:opacity-40 text-xs font-bold text-[#0A1F44] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                  <span>القسم السابق</span>
                </button>

                <span className="text-xs font-semibold text-slate-500 tabular-nums">
                  {activeSectionIdx + 1} / {analysis.sections.length}
                </span>

                <button
                  type="button"
                  disabled={activeSectionIdx === analysis.sections.length - 1}
                  onClick={() =>
                    setActiveSectionIdx((i) => Math.min(analysis.sections.length - 1, i + 1))
                  }
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0A1F44] disabled:opacity-40 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>القسم التالي</span>
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {analysis.sourceCitations && analysis.sourceCitations.length > 0 && (
            <SourceVerificationPanel citations={analysis.sourceCitations} compact />
          )}
        </div>
      )}

      <DisclaimerBanner compact />
    </div>
  );
};
