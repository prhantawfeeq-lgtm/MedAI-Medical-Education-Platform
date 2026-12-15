import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  FlaskConical,
  HeartPulse,
  Loader2,
  MessageSquarePlus,
  RotateCcw,
  Send,
  Sparkles,
  Stethoscope,
  XCircle,
} from 'lucide-react';
import type {
  TutorMemorySeed,
  VirtualPatientCase,
  VirtualPatientEvaluation,
  VirtualPatientLogEntry,
} from '../types/medai';
import { ApiError, apiPost } from '../utils/api';
import { useLanguage } from '../context/LanguageContext';
import { useOfflineStudy } from '../context/OfflineStudyContext';
import { useSmartMemory } from '../context/FirebaseMemoryContext';
import { BilingualText } from '../components/BilingualText';
import { SourceVerificationPanel } from '../components/SourceVerificationPanel';
import { DisclaimerBanner } from '../components/DisclaimerBanner';

interface VirtualPatientScreenProps {
  onContinueInTutor?: (seed: TutorMemorySeed) => void;
}

const SIMULATION_DISCIPLINES = [
  { id: 'Cardiology', labelAr: 'أمراض القلب' },
  { id: 'Nephrology', labelAr: 'أمراض الكلى' },
  { id: 'Neurology', labelAr: 'الأعصاب' },
  { id: 'Endocrinology', labelAr: 'الغدد الصماء' },
  { id: 'Parasitology', labelAr: 'علم الطفيليات' },
  { id: 'Pathology', labelAr: 'علم الأمراض' },
  { id: 'Internal Medicine', labelAr: 'الباطنة العامة' },
] as const;

type ActionTab = 'history' | 'physical_exam' | 'diagnostic_test';

export const VirtualPatientScreen: React.FC<VirtualPatientScreenProps> = ({
  onContinueInTutor,
}) => {
  const { explanationLanguage, termLanguage, bilingualTerms } = useLanguage();
  const { isOnline } = useOfflineStudy();
  const { recordStudiedTopic } = useSmartMemory();

  const [discipline, setDiscipline] = useState<string>('Cardiology');
  const [difficulty, setDifficulty] = useState<'basic' | 'clinical'>('clinical');
  const [caseFocus, setCaseFocus] = useState('');

  const [patientCase, setPatientCase] = useState<VirtualPatientCase | null>(null);
  const [actionTab, setActionTab] = useState<ActionTab>('history');
  const [customRequest, setCustomRequest] = useState('');
  const [encounterLog, setEncounterLog] = useState<VirtualPatientLogEntry[]>([]);

  const [primaryDiagnosis, setPrimaryDiagnosis] = useState('');
  const [differentialsText, setDifferentialsText] = useState('');
  const [reasoning, setReasoning] = useState('');
  const [evaluation, setEvaluation] = useState<VirtualPatientEvaluation | null>(null);

  const [loadingStart, setLoadingStart] = useState(false);
  const [loadingStep, setLoadingStep] = useState(false);
  const [loadingEval, setLoadingEval] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const caseSummaryForServer = useMemo(() => {
    if (!patientCase) return '';
    return `${patientCase.caseTitleEnglish} (${patientCase.age}yo ${patientCase.sex}) - Chief complaint: ${patientCase.chiefComplaint}. Statement: ${patientCase.openingStatement}. Vitals: BP ${patientCase.vitalSigns.bp}, HR ${patientCase.vitalSigns.hr}, RR ${patientCase.vitalSigns.rr}, Temp ${patientCase.vitalSigns.temp}, SpO2 ${patientCase.vitalSigns.spo2}`;
  }, [patientCase]);

  const handleStartCase = async () => {
    if (inFlightRef.current) return;
    if (!isOnline) {
      setError('محاكاة المريض الافتراضي تتطلب اتصالاً بالإنترنت لتوليد الحالة التفاعلية.');
      return;
    }
    inFlightRef.current = true;
    setLoadingStart(true);
    setError(null);
    setEvaluation(null);
    setEncounterLog([]);
    setPrimaryDiagnosis('');
    setDifferentialsText('');
    setReasoning('');

    try {
      const res = await apiPost<VirtualPatientCase>(
        '/api/virtual-patient/start',
        {
          discipline,
          difficulty,
          caseFocus: caseFocus.trim(),
          explanationLanguage,
          termLanguage,
          bilingualTerms,
        },
        { maxRetries: 2 }
      );
      setPatientCase(res);
      setActionTab('history');
    } catch (err) {
      const msg =
        err instanceof ApiError && (err.status === 429 || err.status === 503)
          ? `الخدمة مشغولة حالياً (${err.status}). يرجى إعادة المحاولة بعد قليل.`
          : err instanceof Error
            ? err.message
            : 'تعذر بدء حالة المريض الافتراضي.';
      setError(msg);
    } finally {
      inFlightRef.current = false;
      setLoadingStart(false);
    }
  };

  const handlePerformAction = async (type: ActionTab, text: string) => {
    const trimmed = text.trim();
    if (!trimmed || !patientCase || inFlightRef.current) return;
    if (!isOnline) {
      setError('إجراء خطوات الفحص أو التاريخ المرضي يتطلب اتصالاً بالإنترنت.');
      return;
    }

    inFlightRef.current = true;
    setLoadingStep(true);
    setError(null);
    try {
      const res = await apiPost<{
        responseText: string;
        clinicalFindingSummary: string;
        teachingHint: string;
      }>(
        '/api/virtual-patient/step',
        {
          caseId: patientCase.caseId,
          discipline: patientCase.discipline,
          actionType: type,
          requestText: trimmed,
          caseSummary: caseSummaryForServer,
          historyLog: encounterLog.map(
            (e) => `[${e.actionType}] ${e.requestText} -> ${e.clinicalFindingSummary}`
          ),
          explanationLanguage,
          termLanguage,
          bilingualTerms,
        },
        { maxRetries: 2 }
      );

      const entry: VirtualPatientLogEntry = {
        id: `vp_step_${Date.now()}`,
        actionType: type,
        requestText: trimmed,
        responseText: res.responseText,
        clinicalFindingSummary: res.clinicalFindingSummary,
        teachingHint: res.teachingHint,
      };
      setEncounterLog((prev) => [...prev, entry]);
      setCustomRequest('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تنفيذ الخطوة السريرية.');
    } finally {
      inFlightRef.current = false;
      setLoadingStep(false);
    }
  };

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientCase || !primaryDiagnosis.trim() || inFlightRef.current) return;
    if (!isOnline) {
      setError('تقييم التشخيص النهائي يتطلب اتصالاً بالإنترنت.');
      return;
    }

    inFlightRef.current = true;
    setLoadingEval(true);
    setError(null);
    try {
      const differentials = differentialsText
        .split(/[,،\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await apiPost<VirtualPatientEvaluation>(
        '/api/virtual-patient/evaluate',
        {
          caseId: patientCase.caseId,
          discipline: patientCase.discipline,
          caseSummary: caseSummaryForServer,
          primaryDiagnosis: primaryDiagnosis.trim(),
          differentials,
          reasoning: reasoning.trim(),
          workupDone: encounterLog.map(
            (item) => `${item.actionType}: ${item.requestText} (${item.clinicalFindingSummary})`
          ),
          explanationLanguage,
          termLanguage,
          bilingualTerms,
        },
        { maxRetries: 2 }
      );
      setEvaluation(res);

      void recordStudiedTopic({
        topicTitleArabic: `${patientCase.caseTitleArabic} — ${res.finalDiagnosis}`,
        topicTitleEnglish: patientCase.caseTitleEnglish,
        subject: patientCase.discipline,
        sourceFeature: 'tutor',
        summaryFactArabic: res.pathophysiologyLink.slice(0, 320),
        fullExplanationArabic: `${res.pathophysiologyLink}\n\n${res.clinicalTakeaways.join('\n')}`,
        clinicalScenarioArabic: `${patientCase.chiefComplaint}\n${res.differentialFeedback}`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تقييم التشخيص.');
    } finally {
      inFlightRef.current = false;
      setLoadingEval(false);
    }
  };

  const handleOpenInTutor = () => {
    if (!onContinueInTutor || !patientCase) return;
    const topicTitle = evaluation?.finalDiagnosis
      ? `${patientCase.caseTitleArabic}: ${evaluation.finalDiagnosis}`
      : patientCase.caseTitleArabic;
    onContinueInTutor({
      topicId: '',
      topicTitleArabic: topicTitle,
      topicTitleEnglish: patientCase.caseTitleEnglish,
      subject: patientCase.discipline,
      summaryFactArabic: evaluation?.pathophysiologyLink || patientCase.chiefComplaint,
      teachUntilUnderstand: true,
    });
  };

  const actionItems =
    actionTab === 'history'
      ? patientCase?.suggestedHistoryQuestions || []
      : actionTab === 'physical_exam'
        ? patientCase?.availableExamSystems || []
        : patientCase?.availableDiagnosticTests || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0A1F44]">محاكي المريض الافتراضي (Virtual Patient)</h1>
          <p className="text-sm text-slate-600 mt-1">
            تدرّب على أخذ التاريخ المرضي، الفحص السريري، طلب التحاليل، وبناء التشخيص التفريقي مع تقييم الاستنتاج الطبي.
          </p>
        </div>

        {patientCase && (
          <button
            type="button"
            onClick={() => void handleStartCase()}
            disabled={loadingStart || !isOnline}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-[#06B6D4] text-[#0E7490] hover:bg-[#ECFEFF] text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer self-start"
          >
            <RotateCcw className="h-4 w-4" />
            <span>حالة جديدة</span>
          </button>
        )}
      </div>

      {/* Case Setup Controls */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <label className="md:col-span-4 space-y-1.5 text-xs">
            <span className="font-bold text-[#0A1F44]">التخصص السريري</span>
            <select
              value={discipline}
              onChange={(e) => setDiscipline(e.target.value)}
              className="w-full h-11 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-bold text-[#0A1F44]"
            >
              {SIMULATION_DISCIPLINES.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.labelAr} ({d.id})
                </option>
              ))}
            </select>
          </label>

          <div className="md:col-span-3 space-y-1.5 text-xs">
            <span className="font-bold text-[#0A1F44] block">المستوى</span>
            <div className="inline-flex w-full items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
              <button
                type="button"
                onClick={() => setDifficulty('basic')}
                className={`flex-1 min-h-[36px] px-2.5 rounded-lg text-xs font-bold cursor-pointer ${
                  difficulty === 'basic' ? 'bg-[#0A1F44] text-white' : 'text-slate-700'
                }`}
              >
                أساسي
              </button>
              <button
                type="button"
                onClick={() => setDifficulty('clinical')}
                className={`flex-1 min-h-[36px] px-2.5 rounded-lg text-xs font-bold cursor-pointer ${
                  difficulty === 'clinical' ? 'bg-[#0A1F44] text-white' : 'text-slate-700'
                }`}
              >
                سريري
              </button>
            </div>
          </div>

          <label className="md:col-span-3 space-y-1.5 text-xs">
            <span className="font-bold text-[#0A1F44]">محور اختياري للحالة</span>
            <input
              type="text"
              value={caseFocus}
              onChange={(e) => setCaseFocus(e.target.value)}
              placeholder="مثال: Chest Pain أو Fever"
              className="w-full h-11 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs text-[#0A1F44]"
            />
          </label>

          <div className="md:col-span-2">
            <button
              type="button"
              onClick={() => void handleStartCase()}
              disabled={loadingStart || !isOnline}
              className="w-full min-h-[44px] px-4 rounded-xl bg-[#0A1F44] hover:bg-[#132F63] disabled:opacity-50 text-white font-bold text-xs inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              {loadingStart ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Activity className="h-4 w-4 text-[#22D3EE]" />
              )}
              <span>{loadingStart ? 'جارٍ التجهيز...' : 'ابدأ حالة مريض'}</span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Active Virtual Patient Encounter Workspace */}
      {patientCase && (
        <div className="space-y-5">
          {/* Patient Chart & Vital Signs Strip */}
          <div className="rounded-2xl bg-[#0A1F44] text-white p-5 md:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#22D3EE]">
                  <span className="font-bold">{patientCase.discipline}</span>
                  <span aria-hidden="true">·</span>
                  <span>{patientCase.setting}</span>
                  <span aria-hidden="true">·</span>
                  <span dir="ltr" className="font-medical-en">{patientCase.caseTitleEnglish}</span>
                </div>
                <h2 className="text-xl font-extrabold">
                  {patientCase.patientAlias} — {patientCase.age} سنة ({patientCase.sex})
                </h2>
                <p className="text-xs text-slate-300 font-semibold">{patientCase.caseTitleArabic}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs" dir="ltr">
              {[
                { label: 'BP', value: patientCase.vitalSigns.bp },
                { label: 'HR', value: patientCase.vitalSigns.hr },
                { label: 'RR', value: patientCase.vitalSigns.rr },
                { label: 'Temp', value: patientCase.vitalSigns.temp },
                { label: 'SpO2', value: patientCase.vitalSigns.spo2 },
              ].map((v) => (
                <div key={v.label} className="rounded-xl bg-white/10 border border-white/15 px-3 py-2">
                  <div className="text-[11px] font-bold text-[#22D3EE]">{v.label}</div>
                  <div className="font-medical-en font-extrabold text-white tabular-nums mt-0.5">
                    {v.value || '—'}
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-xl bg-white/10 border border-white/15 p-4 space-y-1.5 text-sm">
              <p className="text-xs font-bold text-[#22D3EE]">
                الشكوى الرئيسية (Chief Complaint): {patientCase.chiefComplaint}
              </p>
              <BilingualText text={patientCase.openingStatement} className="text-slate-100" />
            </div>

            <p className="text-[11px] text-slate-300">{patientCase.educationalDisclaimer}</p>
          </div>

          {/* Interactive Investigation Tabs + Encounter Log */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
              <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-full sm:w-auto">
                {(
                  [
                    { id: 'history', label: 'أخذ التاريخ المرضي', icon: MessageSquarePlus },
                    { id: 'physical_exam', label: 'الفحص السريري', icon: Stethoscope },
                    { id: 'diagnostic_test', label: 'التحاليل والأشعة', icon: FlaskConical },
                  ] as const
                ).map((tItem) => {
                  const Icon = tItem.icon;
                  return (
                    <button
                      key={tItem.id}
                      type="button"
                      onClick={() => setActionTab(tItem.id)}
                      className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                        actionTab === tItem.id
                          ? 'bg-[#0A1F44] text-white'
                          : 'text-slate-700 hover:text-[#0A1F44]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{tItem.label}</span>
                    </button>
                  );
                })}
              </div>

              {actionItems.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-500">خيارات مقترحة سريعة:</p>
                  <div className="flex flex-wrap gap-2">
                    {actionItems.map((item) => (
                      <button
                        key={item}
                        type="button"
                        disabled={loadingStep}
                        onClick={() => void handlePerformAction(actionTab, item)}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 hover:border-[#06B6D4] bg-[#F8FAFC] text-xs font-semibold text-[#0A1F44] text-start cursor-pointer disabled:opacity-50 transition-colors"
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handlePerformAction(actionTab, customRequest);
                }}
                className="flex flex-col sm:flex-row gap-2 pt-1"
              >
                <input
                  type="text"
                  value={customRequest}
                  disabled={loadingStep}
                  onChange={(e) => setCustomRequest(e.target.value)}
                  placeholder={
                    actionTab === 'history'
                      ? 'اسأل المريض سؤالاً محدداً (مثلاً: هل ينتشر الألم إلى الذراع أو الظهر؟)...'
                      : actionTab === 'physical_exam'
                        ? 'حدد الجهاز المطلوب فحصه (مثلاً: Auscultation of heart & lungs)...'
                        : 'اطلب فحصاً مخبرياً أو تصويرياً (مثلاً: Troponin, 12-lead ECG, CBC)...'
                  }
                  className="flex-1 h-11 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 text-xs text-[#0A1F44]"
                />
                <button
                  type="submit"
                  disabled={loadingStep || customRequest.trim().length < 2}
                  className="min-h-[44px] px-4 rounded-xl bg-[#0E7490] hover:bg-[#0A1F44] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  {loadingStep ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  <span>تنفيذ</span>
                </button>
              </form>

              {/* Encounter Findings Log */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold text-[#0A1F44]">
                    سجل الاستقصاء السريري ({encounterLog.length})
                  </span>
                  {loadingStep && (
                    <span className="text-[#0E7490] font-semibold">جارٍ استرجاع النتيجة...</span>
                  )}
                </div>

                {encounterLog.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    ابدأ بطرح أسئلة التاريخ المرضي أو الفحص السريري لجمع المعطيات قبل تحديد التشخيص.
                  </p>
                ) : (
                  <div className="space-y-3 max-h-[420px] overflow-y-auto">
                    {encounterLog.map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2 text-[#0E7490] font-bold">
                          <span>
                            {entry.actionType === 'history'
                              ? 'تاريخ مرضي'
                              : entry.actionType === 'physical_exam'
                                ? 'فحص سريري'
                                : 'نتيجة فحص مخبري/تصويري'}
                          </span>
                          <span className="text-[#0A1F44]">{entry.requestText}</span>
                        </div>
                        <BilingualText text={entry.responseText} className="text-sm text-[#0A1F44]" />
                        <p className="text-[11px] font-bold text-[#0E7490]">
                          الخلاصة: {entry.clinicalFindingSummary}
                        </p>
                        <p className="text-[11px] text-slate-600">
                          إرشاد تعليمي: {entry.teachingHint}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Clinical Reasoning & Diagnosis Form */}
            <form
              onSubmit={handleEvaluate}
              className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 p-5 space-y-4"
            >
              <div className="flex items-center gap-2 text-sm font-extrabold text-[#0A1F44]">
                <ClipboardList className="h-4 w-4 text-[#0E7490]" />
                <span>تقديم التشخيص والاستنتاج السريري</span>
              </div>

              <label className="block space-y-1.5 text-xs">
                <span className="font-bold text-[#0A1F44]">التشخيص المبدئي الأرجح (Primary Diagnosis)</span>
                <input
                  type="text"
                  required
                  value={primaryDiagnosis}
                  onChange={(e) => setPrimaryDiagnosis(e.target.value)}
                  placeholder="مثال: Acute Myocardial Infarction (STEMI)"
                  className="w-full h-11 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs text-[#0A1F44]"
                />
              </label>

              <label className="block space-y-1.5 text-xs">
                <span className="font-bold text-[#0A1F44]">التشخيص التفريقي (Differential Diagnoses)</span>
                <input
                  type="text"
                  value={differentialsText}
                  onChange={(e) => setDifferentialsText(e.target.value)}
                  placeholder="افصل بين الاحتمالات بفاصلة..."
                  className="w-full h-11 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs text-[#0A1F44]"
                />
              </label>

              <label className="block space-y-1.5 text-xs">
                <span className="font-bold text-[#0A1F44]">تعليلك الفسيولوجي والسريري (Reasoning)</span>
                <textarea
                  rows={4}
                  value={reasoning}
                  onChange={(e) => setReasoning(e.target.value)}
                  placeholder="اشرح كيف ربطت بين الأعراض وعلامات الفحص والتحاليل للوصول إلى هذا التشخيص..."
                  className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs text-[#0A1F44]"
                />
              </label>

              <button
                type="submit"
                disabled={loadingEval || primaryDiagnosis.trim().length < 2}
                className="w-full min-h-[46px] px-4 rounded-xl bg-[#0A1F44] hover:bg-[#132F63] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {loadingEval ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <HeartPulse className="h-4 w-4 text-[#22D3EE]" />
                )}
                <span>{loadingEval ? 'جارٍ تقييم الاستنتاج...' : 'تقييم التشخيص والعمل السريري'}</span>
              </button>

              {patientCase.sourceCitations && !evaluation && (
                <SourceVerificationPanel citations={patientCase.sourceCitations} compact />
              )}
            </form>
          </div>

          {/* Educational Evaluation Result */}
          {evaluation && (
            <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2.5">
                  {evaluation.isPrimaryDiagnosisAccurate ? (
                    <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" />
                  ) : (
                    <XCircle className="h-6 w-6 text-amber-600 shrink-0" />
                  )}
                  <div>
                    <p className="text-xs font-bold text-[#0E7490]">
                      {evaluation.isPrimaryDiagnosisAccurate
                        ? 'تشخيص مبدئي متوافق مع معطيات الحالة'
                        : 'مراجعة تصحيحية للتشخيص المبدئي'}
                    </p>
                    <h3 className="text-lg font-extrabold text-[#0A1F44]">
                      التشخيص المرجعي للحالة: {evaluation.finalDiagnosis}
                    </h3>
                  </div>
                </div>

                {onContinueInTutor && (
                  <button
                    type="button"
                    onClick={handleOpenInTutor}
                    className="min-h-[42px] px-4 rounded-xl bg-[#06B6D4] hover:bg-[#22D3EE] text-[#0A1F44] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>علّمني هذه الحالة بعمق في المعلم الذكي</span>
                  </button>
                )}
              </div>

              {/* 4-Part Rubric Checklist */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                {(
                  [
                    { key: 'historyGathered', label: 'استيفاء التاريخ المرضي' },
                    { key: 'examTargeted', label: 'دقة الفحص السريري' },
                    { key: 'testsJustified', label: 'مبرر التحاليل المطلوبة' },
                    { key: 'reasoningSound', label: 'ترابط الاستنتاج السريري' },
                  ] as const
                ).map((r) => {
                  const ok = evaluation.rubricChecklist[r.key];
                  return (
                    <div
                      key={r.key}
                      className={`rounded-xl border p-3 flex items-center gap-2 font-bold ${
                        ok
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-amber-50 border-amber-200 text-amber-900'
                      }`}
                    >
                      {ok ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                      ) : (
                        <AlertCircle className="h-4 w-4 text-amber-700 shrink-0" />
                      )}
                      <span>{r.label}</span>
                    </div>
                  );
                })}
              </div>

              {evaluation.misconceptionDiagnosis && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs md:text-sm text-amber-950 space-y-1">
                  <p className="font-extrabold">تحليل الخطأ المعرفي أو نقاط التحسين:</p>
                  <BilingualText text={evaluation.misconceptionDiagnosis} />
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-4 space-y-2 text-xs md:text-sm">
                  <p className="font-extrabold text-[#0A1F44]">الربط الفسيولوجي المرضي (Pathophysiology)</p>
                  <BilingualText text={evaluation.pathophysiologyLink} />
                </div>

                <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-4 space-y-2 text-xs md:text-sm">
                  <p className="font-extrabold text-[#0E7490]">تقييم التشخيص التفريقي والخطوات الفائتة</p>
                  <BilingualText text={evaluation.differentialFeedback} />
                  {evaluation.missedFindings.length > 0 && (
                    <ul className="list-disc list-inside text-xs text-slate-700 pt-1 space-y-1">
                      {evaluation.missedFindings.map((m, i) => (
                        <li key={i}>{m}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {evaluation.clinicalTakeaways.length > 0 && (
                <div className="rounded-xl bg-[#ECFEFF]/70 border border-[#06B6D4]/30 p-4 space-y-1.5 text-xs md:text-sm text-[#0A1F44]">
                  <p className="font-extrabold text-[#0E7490]">خلاصات تعليمية عالية التركيز:</p>
                  <ul className="list-disc list-inside space-y-1">
                    {evaluation.clinicalTakeaways.map((tItem, i) => (
                      <li key={i}>
                        <BilingualText text={tItem} className="inline" />
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <SourceVerificationPanel citations={evaluation.sourceCitations} />
            </div>
          )}
        </div>
      )}

      <DisclaimerBanner compact />
    </div>
  );
};
