import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Database,
  Smartphone,
  Server,
  Sliders,
  Plus,
  Check,
  AlertCircle,
  Globe,
  Coins,
  Activity,
} from 'lucide-react';
import type {
  CostTelemetrySummary,
  FeatureFlags,
  LanguageConfigItem,
  ResolvedUserEntitlement,
} from '../types/medai';
import { useCentralConfig } from '../context/CentralConfigContext';
import { DisclaimerBanner } from '../components/DisclaimerBanner';
import { apiGet, apiPost } from '../utils/api';

type ArchTab = 'overview' | 'admin' | 'android' | 'firebase' | 'api';

const FLAG_LABELS: Record<keyof FeatureFlags, string> = {
  aiTutor: 'المعلم الطبي الذكي',
  pdfReader: 'قارئ PDF الطبي',
  imageAnalyzer: 'محلل الصور الطبية التفاعلي',
  mcqGenerator: 'مولّد أسئلة MCQ',
  summarizer: 'ملخّص المحاضرات',
  flashcardsSm2: 'البطاقات التعليمية (SM-2)',
  voiceLearning: 'التعلّم الصوتي',
  smartMemory: 'الذاكرة الطبية الذكية',
  offlineStudy: 'وضع الدراسة دون إنترنت',
  adminCatalog: 'تحديث المحتوى عن بُعد',
  teachingEngine: 'محرك التعليم والتوثيق العلمي',
  virtualPatient: 'محاكي المريض الافتراضي',
};

export const ArchitectureScreen: React.FC = () => {
  const [tab, setTab] = useState<ArchTab>('overview');
  const {
    config,
    catalog,
    updateFeatureFlag,
    updateRemoteConfigPatch,
    addDiscipline,
    addCatalogFlashcard,
  } = useCentralConfig();

  const [newDiscId, setNewDiscId] = useState('');
  const [newDiscAr, setNewDiscAr] = useState('');
  const [newFcFrontAr, setNewFcFrontAr] = useState('');
  const [newFcFrontEn, setNewFcFrontEn] = useState('');
  const [newFcBackAr, setNewFcBackAr] = useState('');
  const [newFcDisc, setNewFcDisc] = useState('Pathology');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Global Expansion Admin Controls State
  const [newLangCode, setNewLangCode] = useState('');
  const [newLangNative, setNewLangNative] = useState('');
  const [newLangEnglish, setNewLangEnglish] = useState('');
  const [newLangDir, setNewLangDir] = useState<'ltr' | 'rtl'>('ltr');

  const [graceDaysInput, setGraceDaysInput] = useState(
    String(config.regionalPolicy?.travelGraceDays ?? 30)
  );
  const [yemenCapInput, setYemenCapInput] = useState(
    String(config.regionalPolicy?.yemenDailyAiCap ?? 120)
  );
  const [freeCountriesInput, setFreeCountriesInput] = useState(
    (config.regionalPolicy?.freeAccessCountries || ['YE']).join(',')
  );

  const [burstLimitInput, setBurstLimitInput] = useState(
    String(config.costLimits?.burstRequestsPerMinute ?? 12)
  );
  const [dailyBudgetInput, setDailyBudgetInput] = useState(
    String(config.costLimits?.dailyGlobalBudgetUsd ?? 50)
  );

  const [telemetry, setTelemetry] = useState<CostTelemetrySummary | null>(null);
  const [simCountryCode, setSimCountryCode] = useState('YE');
  const [simEdgeTrusted, setSimEdgeTrusted] = useState(true);
  const [simTimezone, setSimTimezone] = useState('');
  const [simOriginDaysAgo, setSimOriginDaysAgo] = useState('');
  const [simResult, setSimResult] = useState<ResolvedUserEntitlement | null>(null);

  useEffect(() => {
    setGraceDaysInput(String(config.regionalPolicy?.travelGraceDays ?? 30));
    setYemenCapInput(String(config.regionalPolicy?.yemenDailyAiCap ?? 120));
    setFreeCountriesInput((config.regionalPolicy?.freeAccessCountries || ['YE']).join(','));
    setBurstLimitInput(String(config.costLimits?.burstRequestsPerMinute ?? 12));
    setDailyBudgetInput(String(config.costLimits?.dailyGlobalBudgetUsd ?? 50));
  }, [config]);

  useEffect(() => {
    if (tab !== 'admin') return;
    void apiGet<{ telemetry: CostTelemetrySummary }>('/api/admin/telemetry')
      .then((res) => setTelemetry(res.telemetry))
      .catch(() => {});
  }, [tab]);

  const handleToggleFlag = async (flag: keyof FeatureFlags) => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await updateFeatureFlag(flag, !config.featureFlags[flag]);
      setStatusMsg(`تم تحديث ميزة "${FLAG_LABELS[flag]}" بنجاح.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تحديث Feature Flag.');
    }
  };

  const handleToggleLanguage = async (lang: LanguageConfigItem) => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const next = (config.supportedLanguages || []).map((l) =>
        l.code === lang.code ? { ...l, enabled: !l.enabled } : l
      );
      await updateRemoteConfigPatch({ supportedLanguages: next });
      setStatusMsg(`تم تحديث حالة اللغة ${lang.nativeName} (${lang.code}) عن بُعد.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تحديث اللغات.');
    }
  };

  const handleAddLanguage = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = newLangCode.trim().toLowerCase();
    if (!code || !newLangNative.trim()) return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const filtered = (config.supportedLanguages || []).filter((l) => l.code !== code);
      await updateRemoteConfigPatch({
        supportedLanguages: [
          ...filtered,
          {
            code,
            nativeName: newLangNative.trim(),
            englishName: newLangEnglish.trim() || code.toUpperCase(),
            direction: newLangDir,
            enabled: true,
          },
        ],
      });
      setNewLangCode('');
      setNewLangNative('');
      setNewLangEnglish('');
      setStatusMsg(`تمت إضافة اللغة (${code}) في الإعدادات المركزية دون إعادة بناء التطبيق.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر إضافة اللغة.');
    }
  };

  const handleUpdatePlanLimitAndPrice = async (
    planId: 'free' | 'pro' | 'premium',
    monthlyUsd: number,
    dailyAiLimit: number
  ) => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const nextPlans = (config.subscriptionPlans || []).map((p) => {
        if (p.id !== planId) return p;
        return {
          ...p,
          monthlyUsd,
          dailyAiLimit,
          currencyOverrides: {
            ...p.currencyOverrides,
            USD: {
              ...(p.currencyOverrides.USD || { currency: 'USD', symbol: '$', monthlyAmount: monthlyUsd, yearlyAmount: p.yearlyUsd }),
              monthlyAmount: monthlyUsd,
            },
          },
        };
      });
      await updateRemoteConfigPatch({ subscriptionPlans: nextPlans });
      setStatusMsg(`تم تحديث تسعير وحدود الباقة (${planId}) عن بُعد.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تحديث الباقة.');
    }
  };

  const handleSaveRegionalAndCostPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await updateRemoteConfigPatch({
        regionalPolicy: {
          ...config.regionalPolicy,
          freeAccessCountries: freeCountriesInput
            .split(',')
            .map((c) => c.trim().toUpperCase())
            .filter(Boolean),
          travelGraceDays: Math.max(1, Number(graceDaysInput) || 30),
          yemenDailyAiCap: Math.max(10, Number(yemenCapInput) || 120),
        },
        costLimits: {
          ...config.costLimits,
          burstRequestsPerMinute: Math.max(3, Number(burstLimitInput) || 12),
          dailyGlobalBudgetUsd: Math.max(5, Number(dailyBudgetInput) || 50),
        },
      });
      setStatusMsg('تم حفظ سياسة الوصول الإقليمي (اليمن) وحدود التكلفة الذكية.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ السياسة.');
    }
  };

  const handleRunSimulator = async () => {
    setErrorMsg(null);
    try {
      const res = await apiPost<{ entitlement: ResolvedUserEntitlement }>(
        '/api/admin/entitlements/simulate',
        {
          countryCode: simCountryCode,
          trustedEdgeSignal: simEdgeTrusted,
          declaredTimezone: simTimezone,
          simCountry: simTimezone === 'Asia/Aden' ? 'YE' : '',
          verifiedOriginDaysAgo: simOriginDaysAgo ? Number(simOriginDaysAgo) : null,
        }
      );
      setSimResult(res.entitlement);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تشغيل محاكي السياسة.');
    }
  };

  const handleAddDiscipline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDiscId.trim() || !newDiscAr.trim()) return;
    setErrorMsg(null);
    try {
      await addDiscipline(newDiscId.trim(), newDiscAr.trim(), newDiscId.trim());
      setNewDiscId('');
      setNewDiscAr('');
      setStatusMsg('تمت إضافة التخصص الطبي الجديد وتحديث الإعدادات المركزية.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر إضافة التخصص.');
    }
  };

  const handleAddRemoteFlashcard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFcFrontAr.trim() || !newFcBackAr.trim()) return;
    setErrorMsg(null);
    try {
      await addCatalogFlashcard({
        discipline: newFcDisc,
        frontArabic: newFcFrontAr.trim(),
        frontEnglishTerm: newFcFrontEn.trim() || 'Medical Concept',
        backArabic: newFcBackAr.trim(),
        hintArabic: '',
      });
      setNewFcFrontAr('');
      setNewFcFrontEn('');
      setNewFcBackAr('');
      setStatusMsg('تم نشر البطاقة الجديدة في الكتالوج البعيد دون الحاجة لتحديث التطبيق.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر نشر البطاقة.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#0A1F44]">
          البنية الهندسية ولوحة الإدارة المركزية
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          معمارية معيارية لـ Android (Kotlin + Compose) و Firebase، وإدارة مركزية للغات، الباقات، سياسة اليمن، وتكلفة AI.
        </p>
      </div>

      {/* Interactive Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
        {(
          [
            { id: 'overview', label: 'نظرة معمارية' },
            { id: 'admin', label: 'الإدارة المركزية العالمية' },
            { id: 'android', label: 'Kotlin & Compose' },
            { id: 'firebase', label: 'Firebase Auth & Firestore' },
            { id: 'api', label: 'بوابة الخادم الآمنة' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === item.id ? 'bg-[#0A1F44] text-white' : 'text-slate-700 hover:text-[#0A1F44]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2.5">
            <div className="h-10 w-10 rounded-xl bg-[#0A1F44] text-[#22D3EE] flex items-center justify-center">
              <Smartphone className="h-5 w-5" />
            </div>
            <h2 className="text-base font-bold text-[#0A1F44]">تطبيق Android أصيل + Google Play Billing</h2>
            <p className="text-xs md:text-sm text-slate-600 leading-relaxed">
              واجهات Material 3 متعددة اللغات (RTL/LTR) مع Play Billing Library v7.1.1 والتحقق الخادمي للاشتراكات.
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2.5">
            <div className="h-10 w-10 rounded-xl bg-[#0A1F44] text-[#22D3EE] flex items-center justify-center">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h2 className="text-base font-bold text-[#0A1F44]">سياسة الوصول المجاني لليمن (Server-Enforced)</h2>
            <p className="text-xs md:text-sm text-slate-600 leading-relaxed">
              صلاحية خادمية مبنية على إشارات الشبكة الموثوقة مع فترة سماح سفر 30 يوماً ومقاومة للتلاعب وفرض حدود تكلفة يومية عادلة.
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2.5">
            <div className="h-10 w-10 rounded-xl bg-[#0A1F44] text-[#22D3EE] flex items-center justify-center">
              <Database className="h-5 w-5" />
            </div>
            <h2 className="text-base font-bold text-[#0A1F44]">مزامنة Firebase و Room Offline Vault</h2>
            <p className="text-xs md:text-sm text-slate-600 leading-relaxed">
              حفظ محلي لملفات PDF والشروحات والبطاقات والصور وقائمة المزامنة عند انقطاع الإنترنت، مع عزل كامل لبيانات كل مستخدم.
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2.5">
            <div className="h-10 w-10 rounded-xl bg-[#0A1F44] text-[#22D3EE] flex items-center justify-center">
              <Server className="h-5 w-5" />
            </div>
            <h2 className="text-base font-bold text-[#0A1F44]">بنية Future-Ready القابلة للتوسع</h2>
            <p className="text-xs md:text-sm text-slate-600 leading-relaxed">
              إدارة اللغات والباقات وسياسة اليمن وحدود التكلفة والمحتوى عن بُعد دون إصدار تحديث جديد للتطبيق.
            </p>
          </div>
        </div>
      )}

      {tab === 'admin' && (
        <div className="space-y-5">
          {statusMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800 flex items-center gap-2">
              <Check className="h-4 w-4" />
              <span>{statusMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-800 flex items-center gap-2">
              <AlertCircle className="h-4 w-4" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Live AI Telemetry Summary */}
          {telemetry && (
            <div className="rounded-2xl bg-white border border-slate-200 p-5 grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500 flex items-center gap-1.5">
                  <Activity className="h-3.5 w-3.5 text-[#0E7490]" />
                  <span>طلبات AI اليوم</span>
                </div>
                <div className="text-lg font-extrabold text-[#0A1F44] tabular-nums mt-1">
                  {telemetry.totalRequestsToday}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500">المستخدمون النشطون</div>
                <div className="text-lg font-extrabold text-[#0A1F44] tabular-nums mt-1">
                  {telemetry.activeUsersToday}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500">وحدات التكلفة</div>
                <div className="text-lg font-extrabold text-[#0A1F44] tabular-nums mt-1">
                  {telemetry.totalCostUnitsToday}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500">التكلفة المقدرة / الميزانية</div>
                <div className="text-lg font-extrabold text-[#0E7490] font-medical-en tabular-nums mt-1">
                  ${telemetry.estimatedUsdToday} / ${telemetry.dailyBudgetUsd}
                </div>
              </div>
            </div>
          )}

          {/* Feature Flags */}
          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-[#0E7490]" />
                <h2 className="text-base font-extrabold text-[#0A1F44]">
                  التحكم المركزي بالميزات (Feature Flags · v{config.version})
                </h2>
              </div>
              <span className="text-xs text-slate-500 tabular-nums">
                الأسئلة البعيدة: {catalog.questionPacks.length} · البطاقات: {catalog.flashcardPacks.length}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {(Object.keys(FLAG_LABELS) as Array<keyof FeatureFlags>).map((flag) => {
                const enabled = config.featureFlags[flag];
                return (
                  <button
                    key={flag}
                    type="button"
                    onClick={() => void handleToggleFlag(flag)}
                    className={`rounded-xl border p-3.5 text-start flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                      enabled
                        ? 'bg-[#ECFEFF]/70 border-[#06B6D4] text-[#0A1F44]'
                        : 'bg-slate-50 border-slate-200 text-slate-500'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-bold">{FLAG_LABELS[flag]}</p>
                      <p dir="ltr" className="font-code text-[11px] text-[#0E7490]">
                        {flag}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${
                        enabled ? 'bg-[#0A1F44] text-white' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {enabled ? 'مفعّل' : 'معطّل'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Supported Languages Remote Management */}
          <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-[#0E7490]" />
              <h2 className="text-base font-extrabold text-[#0A1F44]">
                إدارة اللغات المدعومة عن بُعد ({(config.supportedLanguages || []).length})
              </h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {(config.supportedLanguages || []).map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => void handleToggleLanguage(lang)}
                  className={`rounded-xl border p-3 text-start cursor-pointer transition-colors ${
                    lang.enabled
                      ? 'bg-[#ECFEFF]/60 border-[#06B6D4] text-[#0A1F44]'
                      : 'bg-slate-50 border-slate-200 text-slate-400'
                  }`}
                >
                  <div className="text-xs font-extrabold">{lang.nativeName}</div>
                  <div dir="ltr" className="font-code text-[11px] text-[#0E7490]">
                    {lang.code} · {lang.direction.toUpperCase()}
                  </div>
                </button>
              ))}
            </div>

            <form onSubmit={handleAddLanguage} className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-2">
              <input
                type="text"
                required
                value={newLangCode}
                onChange={(e) => setNewLangCode(e.target.value)}
                placeholder="Code (e.g. tr)"
                dir="ltr"
                className="h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-code"
              />
              <input
                type="text"
                required
                value={newLangNative}
                onChange={(e) => setNewLangNative(e.target.value)}
                placeholder="Native (Türkçe)"
                className="h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs"
              />
              <input
                type="text"
                value={newLangEnglish}
                onChange={(e) => setNewLangEnglish(e.target.value)}
                placeholder="English (Turkish)"
                dir="ltr"
                className="h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs"
              />
              <select
                value={newLangDir}
                onChange={(e) => setNewLangDir(e.target.value as 'ltr' | 'rtl')}
                className="h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-bold"
              >
                <option value="ltr">LTR</option>
                <option value="rtl">RTL</option>
              </select>
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-[#0A1F44] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>إضافة لغة</span>
              </button>
            </form>
          </div>

          {/* Subscription Pricing & Daily Limits */}
          {(config.subscriptionPlans || []).length > 0 && (
            <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Coins className="h-4 w-4 text-[#0E7490]" />
                <h2 className="text-base font-extrabold text-[#0A1F44]">
                  إدارة الباقات والأسعار والحدود اليومية عن بُعد
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {config.subscriptionPlans.map((plan) => (
                  <PlanEditorCard
                    key={plan.id}
                    planId={plan.id}
                    title={plan.name.ar || plan.id}
                    initialMonthlyUsd={plan.monthlyUsd}
                    initialDailyAiLimit={plan.dailyAiLimit}
                    onSave={handleUpdatePlanLimitAndPrice}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Regional Free Access (Yemen) & Cost Limits + Policy Simulator */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form
              onSubmit={handleSaveRegionalAndCostPolicy}
              className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3"
            >
              <h3 className="text-sm font-extrabold text-[#0A1F44]">
                سياسة اليمن المجانية وحدود تكلفة AI
              </h3>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-600 font-semibold">الدول المجانية (ISO)</span>
                  <input
                    type="text"
                    dir="ltr"
                    value={freeCountriesInput}
                    onChange={(e) => setFreeCountriesInput(e.target.value)}
                    className="w-full h-9 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 font-code"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600 font-semibold">أيام سماح السفر</span>
                  <input
                    type="number"
                    dir="ltr"
                    value={graceDaysInput}
                    onChange={(e) => setGraceDaysInput(e.target.value)}
                    className="w-full h-9 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600 font-semibold">سقف اليمن اليومي (طلب)</span>
                  <input
                    type="number"
                    dir="ltr"
                    value={yemenCapInput}
                    onChange={(e) => setYemenCapInput(e.target.value)}
                    className="w-full h-9 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600 font-semibold">الحد بالدقيقة (Burst)</span>
                  <input
                    type="number"
                    dir="ltr"
                    value={burstLimitInput}
                    onChange={(e) => setBurstLimitInput(e.target.value)}
                    className="w-full h-9 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 tabular-nums"
                  />
                </label>
                <label className="space-y-1 col-span-2">
                  <span className="text-slate-600 font-semibold">ميزانية AI اليومية ($)</span>
                  <input
                    type="number"
                    dir="ltr"
                    value={dailyBudgetInput}
                    onChange={(e) => setDailyBudgetInput(e.target.value)}
                    className="w-full h-9 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 tabular-nums"
                  />
                </label>
              </div>
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-[#0A1F44] text-white text-xs font-bold cursor-pointer"
              >
                حفظ السياسة وحدود التكلفة
              </button>
            </form>

            {/* Policy Simulator (Read-Only) */}
            <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-[#0A1F44]">
                محاكي سياسة الاستحقاق الإقليمي (للمراجعة)
              </h3>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-600 font-semibold">كود الدولة (Edge Geo)</span>
                  <input
                    type="text"
                    dir="ltr"
                    maxLength={2}
                    value={simCountryCode}
                    onChange={(e) => setSimCountryCode(e.target.value.toUpperCase())}
                    className="w-full h-9 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 font-code uppercase"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-600 font-semibold">أيام منذ مغادرة اليمن</span>
                  <input
                    type="number"
                    dir="ltr"
                    placeholder="مثال: 10 أو 45"
                    value={simOriginDaysAgo}
                    onChange={(e) => setSimOriginDaysAgo(e.target.value)}
                    className="w-full h-9 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 tabular-nums"
                  />
                </label>
                <label className="flex items-center gap-2 font-semibold text-slate-700 col-span-2">
                  <input
                    type="checkbox"
                    checked={simEdgeTrusted}
                    onChange={(e) => setSimEdgeTrusted(e.target.checked)}
                    className="accent-[#0E7490]"
                  />
                  <span>إشارة CDN/Cloud موثوقة (Trusted Edge Geo)</span>
                </label>
                <label className="flex items-center gap-2 font-semibold text-slate-700 col-span-2">
                  <input
                    type="checkbox"
                    checked={simTimezone === 'Asia/Aden'}
                    onChange={(e) => setSimTimezone(e.target.checked ? 'Asia/Aden' : '')}
                    className="accent-[#0E7490]"
                  />
                  <span>محاكاة إدعاء العميل Asia/Aden (اختبار منع التزوير)</span>
                </label>
              </div>
              <button
                type="button"
                onClick={() => void handleRunSimulator()}
                className="min-h-[38px] px-4 rounded-xl bg-[#0E7490] text-white text-xs font-bold cursor-pointer"
              >
                تشغيل المحاكاة
              </button>

              {simResult && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1 font-code" dir="ltr">
                  <div>
                    tier=<strong>{simResult.effectiveTier}</strong> · reason=<strong>{simResult.reason}</strong>
                  </div>
                  <div>
                    yemenFree={String(simResult.yemenFreeAccessActive)} · travelGrace=
                    {String(simResult.travelGraceActive)} ({simResult.travelGraceDaysRemaining}d)
                  </div>
                  <div>
                    dailyLimit={simResult.dailyAiLimit} · conflictNote=
                    {simResult.countryCode}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Add New Discipline & Remote Flashcard */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <form
              onSubmit={handleAddDiscipline}
              className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3"
            >
              <h3 className="text-sm font-extrabold text-[#0A1F44]">
                إضافة تخصص طبي جديد ({config.disciplines.length})
              </h3>
              <input
                type="text"
                required
                value={newDiscId}
                onChange={(e) => setNewDiscId(e.target.value)}
                placeholder="English ID (e.g. Hematology)"
                dir="ltr"
                className="font-medical-en w-full h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs"
              />
              <input
                type="text"
                required
                value={newDiscAr}
                onChange={(e) => setNewDiscAr(e.target.value)}
                placeholder="الاسم بالعربية (مثال: أمراض الدم)"
                className="w-full h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs"
              />
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-[#0A1F44] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>إضافة التخصص</span>
              </button>
            </form>

            <form
              onSubmit={handleAddRemoteFlashcard}
              className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3"
            >
              <h3 className="text-sm font-extrabold text-[#0A1F44]">
                نشر بطاقة تعليمية في الكتالوج البعيد
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={newFcFrontAr}
                  onChange={(e) => setNewFcFrontAr(e.target.value)}
                  placeholder="السؤال بالعربية"
                  className="h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs"
                />
                <input
                  type="text"
                  value={newFcFrontEn}
                  onChange={(e) => setNewFcFrontEn(e.target.value)}
                  placeholder="English Term"
                  dir="ltr"
                  className="font-medical-en h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs"
                />
              </div>
              <textarea
                rows={2}
                required
                value={newFcBackAr}
                onChange={(e) => setNewFcBackAr(e.target.value)}
                placeholder="الإجابة الطبية"
                className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] p-2.5 text-xs"
              />
              <div className="flex items-center justify-between gap-2">
                <select
                  value={newFcDisc}
                  onChange={(e) => setNewFcDisc(e.target.value)}
                  className="h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-bold"
                >
                  {config.disciplines.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.labelAr}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-xl bg-[#0E7490] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>نشر البطاقة</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {tab === 'android' && (
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
          <h2 className="text-base font-extrabold text-[#0A1F44]">
            هيكل مشروع Android الأصيل في مجلد <span dir="ltr" className="font-code">/android</span>
          </h2>
          <pre dir="ltr" className="font-code text-xs bg-[#0A1F44] text-slate-100 rounded-xl p-4 overflow-x-auto leading-relaxed">
{`android/
├── build.gradle.kts, settings.gradle.kts, gradle.properties
└── app/
    ├── build.gradle.kts, proguard-rules.pro, google-services.json.template
    └── src/main/
        ├── AndroidManifest.xml + res/ (strings, themes, icons, file_paths)
        └── java/com/medai/app/
            ├── billing/PlayBillingManager.kt       # Google Play Billing v7.1.1 + Server Verify
            ├── i18n/MedAiLocalization.kt           # 6 Languages (AR/EN/FR/DE/ES/ZH) + RTL/LTR
            ├── di/AppModules.kt                    # Hilt: Retrofit, Room, Firebase, Auth
            ├── notifications/SmartMemoryWorker.kt  # Quiet hours & daily notification cap
            ├── data/
            │   ├── local/ (MedAiDatabase v2 + Migrations, SettingsDataStore, EncryptedPrefs)
            │   ├── remote/ (MedAiApiService, ApiRetryHelper 429/503 Backoff)
            │   └── repository/ (Firebase, OfflineVault, SmartMemory)
            └── ui/
                ├── viewmodel/ (Tutor, PdfReader, ImageAnalyzer, Mcq, Summarizer, Flashcards, Voice, SmartMemory, Offline, Admin, Expansion)
                └── screens/ (Home, Features, ImageAnalyzer, SmartMemory, Offline, SubscriptionAndLanguageScreens, Admin)`}
          </pre>
        </div>
      )}

      {tab === 'firebase' && (
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
          <h2 className="text-base font-extrabold text-[#0A1F44]">مخطط مجموعات Firestore وقواعد الأمان</h2>
          <pre dir="ltr" className="font-code text-xs bg-[#0A1F44] text-slate-100 rounded-xl p-4 overflow-x-auto leading-relaxed">
{`// Deployed Firestore Collections (firestore.rules)
users/{uid}
  ├── consentToLearningHistory, notificationsPaused, notificationFrequencyHours,
  │   quietHoursStart, quietHoursEnd, preferredSubjects, defaultIntervalDays
  ├── learningHistory/{topicId}: { topicTitleArabic, topicTitleEnglish, subject,
  │   intervalDays, easeFactor, repetitions, nextReviewAt, mastered, ... }
  ├── smartNotifications/{notifId}: { type, titleArabic, fullExplanationArabic,
  │   clinicalScenarioArabic, read, scheduledFor }
  └── flashcards/{cardId}: { frontArabic, frontEnglishTerm, backArabic, mastered }

// Authoritative Server Entitlement & Usage Ledger (.data/ + Backend API)
// Keeps Yemen Free Access, Travel Grace, Play Subscriptions & Quotas tamper-proof on server.`}
          </pre>
        </div>
      )}

      {tab === 'api' && (
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
          <h2 className="text-base font-extrabold text-[#0A1F44]">نقاط اتصال الخادم الآمنة (OpenAPI / Retrofit)</h2>
          <pre dir="ltr" className="font-code text-xs bg-[#0A1F44] text-slate-100 rounded-xl p-4 overflow-x-auto leading-relaxed">
{`POST /api/tutor/explain                  -> 9-Step Pedagogical AI Tutor + PubMed Citations
POST /api/tutor/adapt                    -> Adaptive Follow-Up & Misconception Diagnosis
POST /api/virtual-patient/start          -> Virtual Patient Clinical Simulation Generator
POST /api/virtual-patient/step           -> History, Physical Exam & Diagnostic Test Engine
POST /api/virtual-patient/evaluate       -> Clinical Reasoning & Rubric Evaluation
POST /api/pdf/analyze                    -> Lecture vs Verified External Additions Breakdown
POST /api/image/analyze                  -> Interactive Specimens + Pins + OSPE + Citations
POST /api/mcq/generate                   -> Exam-Language MCQs + Distractor Misconception Hints
POST /api/summarize                      -> Structured Lecture vs External Summary + Citations
POST /api/flashcards/generate            -> Multilingual Flashcards + SM-2 + Citations
GET  /api/entitlements/me                -> Server Entitlement, Yemen Access & Quota
GET  /api/billing/availability?country=X -> Country Payment Method Availability Check
GET  /api/billing/plans                  -> Localized Multi-Currency Plans
POST /api/billing/google-play/verify     -> Server-Side Play Purchase Token Verification
POST /api/billing/google-play/rtdn       -> Google Play Subscription RTDN Webhook
GET  /api/admin/telemetry                -> Real-time AI Cost & Quota Telemetry
POST /api/admin/entitlements/simulate    -> Yemen / Travel Grace / Spoof Policy Simulator`}
          </pre>
        </div>
      )}

      <DisclaimerBanner compact />
    </div>
  );
};

const PlanEditorCard: React.FC<{
  planId: 'free' | 'pro' | 'premium';
  title: string;
  initialMonthlyUsd: number;
  initialDailyAiLimit: number;
  onSave: (planId: 'free' | 'pro' | 'premium', monthlyUsd: number, dailyAiLimit: number) => Promise<void>;
}> = ({ planId, title, initialMonthlyUsd, initialDailyAiLimit, onSave }) => {
  const [price, setPrice] = useState(String(initialMonthlyUsd));
  const [limit, setLimit] = useState(String(initialDailyAiLimit));

  useEffect(() => {
    setPrice(String(initialMonthlyUsd));
    setLimit(String(initialDailyAiLimit));
  }, [initialMonthlyUsd, initialDailyAiLimit]);

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5 text-xs">
      <div className="font-extrabold text-[#0A1F44] flex items-center justify-between">
        <span>{title}</span>
        <span className="font-code text-[#0E7490] uppercase">{planId}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-slate-600">USD / شهر</span>
          <input
            type="number"
            step="0.01"
            dir="ltr"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2 tabular-nums"
          />
        </label>
        <label className="space-y-1">
          <span className="text-slate-600">الحد اليومي</span>
          <input
            type="number"
            dir="ltr"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
            className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2 tabular-nums"
          />
        </label>
      </div>
      <button
        type="button"
        onClick={() => void onSave(planId, Math.max(0, Number(price) || 0), Math.max(1, Number(limit) || 10))}
        className="w-full min-h-[36px] rounded-lg bg-[#0A1F44] text-white font-bold cursor-pointer"
      >
        تحديث الباقة
      </button>
    </div>
  );
};
