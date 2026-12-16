import React, { useState } from 'react';
import {
  Check,
  Globe,
  ShieldCheck,
  Sparkles,
  CreditCard,
  AlertCircle,
  Plane,
  RefreshCw,
} from 'lucide-react';
import { useEntitlement } from '../context/EntitlementContext';
import { useLanguage } from '../context/LanguageContext';
import type { CountryBillingAvailability, SubscriptionPlanConfig } from '../types/medai';

const SUPPORTED_CURRENCIES = ['USD', 'EUR', 'SAR', 'AED', 'EGP', 'GBP', 'CNY'] as const;

export const SubscriptionScreen: React.FC = () => {
  const {
    entitlement,
    quota,
    plans,
    selectedCurrency,
    setSelectedCurrency,
    loading,
    refreshEntitlement,
    checkCountryAvailability,
  } = useEntitlement();
  const { t, uiLanguage } = useLanguage();

  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [countryInput, setCountryInput] = useState('YE');
  const [countryResult, setCountryResult] = useState<CountryBillingAvailability | null>(null);
  const [checkingCountry, setCheckingCountry] = useState(false);

  const handleCheckCountry = async (codeOverride?: string) => {
    const code = (codeOverride || countryInput).trim().toUpperCase();
    if (!code) return;
    setCountryInput(code);
    setCheckingCountry(true);
    try {
      const result = await checkCountryAvailability(code);
      setCountryResult(result);
    } finally {
      setCheckingCountry(false);
    }
  };

  const formatPlanPrice = (plan: SubscriptionPlanConfig) => {
    if (entitlement?.yemenFreeAccessActive) {
      return {
        display: '$0',
        suffix: t.subscription.freeForever,
      };
    }
    const override = plan.currencyOverrides?.[selectedCurrency] || plan.currencyOverrides?.USD;
    const amount =
      billingCycle === 'monthly'
        ? override?.monthlyAmount ?? plan.monthlyUsd
        : override?.yearlyAmount ?? plan.yearlyUsd;
    const symbol = override?.symbol ?? '$';
    if (amount <= 0) {
      return {
        display: `${symbol}0`,
        suffix: t.subscription.freeForever,
      };
    }
    return {
      display: `${symbol}${amount}`,
      suffix: billingCycle === 'monthly' ? t.subscription.perMonth : t.subscription.perYear,
    };
  };

  const quotaPct =
    quota && quota.dailyLimit > 0
      ? Math.min(100, Math.round((quota.requestsToday / quota.dailyLimit) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0A1F44]">{t.subscription.pageTitle}</h1>
          <p className="text-sm text-slate-600 mt-1">{t.subscription.pageSubtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => void refreshEntitlement()}
          disabled={loading}
          className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-[#0A1F44] inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>{t.subscription.currentStatusTitle}</span>
        </button>
      </div>

      {/* Entitlement + Daily Quota Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Active Entitlement Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0E7490] uppercase tracking-wider">
              <ShieldCheck className="h-4 w-4" />
              <span>{t.subscription.currentStatusTitle}</span>
            </div>
            <span className="font-medical-en text-xs font-bold text-slate-500 tabular-nums">
              {entitlement?.countryCode || 'GLOBAL'} · {entitlement?.effectiveTier?.toUpperCase() || 'FREE'}
            </span>
          </div>

          {entitlement?.yemenFreeAccessActive && !entitlement.travelGraceActive ? (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
              <div className="font-bold text-emerald-900 flex items-center gap-2">
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>{t.subscription.yemenUnlockedTitle}</span>
              </div>
              <p className="text-xs text-emerald-800 leading-relaxed">
                {t.subscription.yemenUnlockedDesc}
              </p>
            </div>
          ) : entitlement?.travelGraceActive ? (
            <div className="p-4 rounded-xl bg-cyan-50 border border-cyan-200 space-y-1">
              <div className="font-bold text-[#0A1F44] flex items-center gap-2">
                <Plane className="h-4 w-4 shrink-0 text-[#0E7490]" />
                <span>{t.subscription.travelGraceTitle}</span>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed tabular-nums">
                {t.subscription.travelGraceDesc} {entitlement.travelGraceDaysRemaining}d
              </p>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="text-sm font-bold text-[#0A1F44]">
                {t.subscription.standardTierTitle}:{' '}
                <span className="font-medical-en uppercase text-[#0E7490]">
                  {entitlement?.effectiveTier || 'free'}
                </span>
              </div>
              <p className="text-xs text-slate-600">{entitlement?.billingAvailability?.note}</p>
            </div>
          )}

          {entitlement?.tamperRiskFlag && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Region verification relies on trusted edge IP location; client timezone/SIM hints alone do not unlock regional free access.
              </span>
            </div>
          )}
        </div>

        {/* Daily AI Quota Meter */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {t.subscription.dailyUsageLabel}
            </span>
            <span className="text-sm font-extrabold text-[#0A1F44] tabular-nums">
              {quota?.requestsToday ?? 0} / {quota?.dailyLimit ?? entitlement?.dailyAiLimit ?? 10}{' '}
              {t.subscription.requestsUnit}
            </span>
          </div>

          <div className="w-full h-2.5 bg-slate-100 rounded-lg overflow-hidden border border-slate-200">
            <div
              className="h-full bg-[#0E7490] transition-all"
              style={{ width: `${quotaPct}%` }}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-slate-500">{t.subscription.costUnitsLabel}</div>
              <div className="font-bold text-[#0A1F44] tabular-nums mt-0.5">
                {quota?.costUnitsToday ?? 0} / {quota?.dailyCostUnitLimit ?? entitlement?.dailyCostUnitLimit ?? 18}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-slate-500">{t.common.quotaRemaining}</div>
              <div className="font-bold text-[#0E7490] tabular-nums mt-0.5">
                {quota?.remainingToday ?? entitlement?.dailyAiLimit ?? 10} {t.subscription.requestsUnit}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Controls: Monthly/Yearly Toggle + Currency + Country Availability Check */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                billingCycle === 'monthly' ? 'bg-[#0A1F44] text-white' : 'text-slate-600 hover:text-[#0A1F44]'
              }`}
            >
              {t.subscription.billingCycleMonthly}
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('yearly')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                billingCycle === 'yearly' ? 'bg-[#0A1F44] text-white' : 'text-slate-600 hover:text-[#0A1F44]'
              }`}
            >
              {t.subscription.billingCycleYearly}
            </button>
          </div>

          <label className="flex items-center gap-2 text-xs font-bold text-slate-600">
            <span>{t.subscription.currencyLabel}:</span>
            <select
              value={selectedCurrency}
              onChange={(e) => setSelectedCurrency(e.target.value)}
              className="min-h-[38px] px-3 rounded-xl border border-slate-300 bg-white text-[#0A1F44] font-medical-en font-bold"
            >
              {SUPPORTED_CURRENCIES.map((cur) => (
                <option key={cur} value={cur}>
                  {cur}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Globe className="h-4 w-4 text-[#0E7490] shrink-0" />
          <span className="text-xs font-bold text-slate-700">{t.subscription.countryCheckTitle}:</span>
          {(['YE', 'US', 'SA', 'DE', 'CN'] as const).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => void handleCheckCountry(code)}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-medical-en font-bold cursor-pointer ${
                countryInput === code
                  ? 'border-[#0E7490] bg-cyan-50 text-[#0E7490]'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {code}
            </button>
          ))}
          <input
            type="text"
            maxLength={2}
            value={countryInput}
            onChange={(e) => setCountryInput(e.target.value.toUpperCase())}
            className="w-14 min-h-[36px] px-2 text-center rounded-lg border border-slate-300 text-xs font-medical-en font-bold uppercase"
          />
          <button
            type="button"
            onClick={() => void handleCheckCountry()}
            disabled={checkingCountry}
            className="min-h-[36px] px-3 rounded-lg bg-[#0A1F44] text-white text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            {t.subscription.countryCheckBtn}
          </button>
        </div>
      </div>

      {countryResult && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="font-bold text-[#0A1F44]">
            <span className="font-medical-en">{countryResult.countryNameEn} ({countryResult.countryCode})</span>
            {' · '}
            {countryResult.freeAccessPolicyActive
              ? t.subscription.freeRegionTag
              : countryResult.playBillingAvailable
                ? t.subscription.playAvailable
                : t.subscription.playRestricted}
          </div>
          <div className="text-slate-600">{countryResult.note}</div>
        </div>
      )}

      {/* 3 Tier Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {plans.map((plan) => {
          const price = formatPlanPrice(plan);
          const isCurrent = entitlement?.effectiveTier === plan.id;
          const planTitle = plan.name[uiLanguage] || plan.name.en || plan.id;
          const planTagline = plan.tagline[uiLanguage] || plan.tagline.en || '';

          return (
            <div
              key={plan.id}
              className={`bg-white rounded-2xl p-6 flex flex-col justify-between gap-5 border ${
                plan.highlighted ? 'border-[#0E7490] ring-1 ring-[#0E7490]/20' : 'border-slate-200'
              }`}
            >
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-extrabold text-[#0A1F44]">{planTitle}</h2>
                    {isCurrent && (
                      <span className="text-[11px] font-bold text-[#0E7490] border border-cyan-200 bg-cyan-50 px-2 py-0.5 rounded-md">
                        {t.subscription.currentPlanBtn}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{planTagline}</p>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-baseline gap-1.5">
                  <span className="text-3xl font-extrabold text-[#0A1F44] font-medical-en tabular-nums">
                    {price.display}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">{price.suffix}</span>
                </div>

                <ul className="space-y-2 text-xs text-slate-700">
                  <li className="flex items-center justify-between py-1 border-b border-slate-100">
                    <span>{t.subscription.limitsDailyAi}</span>
                    <span className="font-bold tabular-nums">{plan.dailyAiLimit}</span>
                  </li>
                  <li className="flex items-center justify-between py-1 border-b border-slate-100">
                    <span>{t.subscription.limitsMcqMax}</span>
                    <span className="font-bold tabular-nums">{plan.maxMcqCount}</span>
                  </li>
                  <li className="flex items-center justify-between py-1 border-b border-slate-100">
                    <span>{t.subscription.limitsFlashcardsMax}</span>
                    <span className="font-bold tabular-nums">{plan.maxFlashcardsCount}</span>
                  </li>
                  <li className="flex items-center gap-2 pt-1">
                    <Check className={`h-4 w-4 shrink-0 ${plan.features.pdfMcqAndFlashcards ? 'text-emerald-600' : 'text-slate-300'}`} />
                    <span className={plan.features.pdfMcqAndFlashcards ? 'text-slate-800' : 'text-slate-400'}>
                      PDF → MCQ & Flashcards
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className={`h-4 w-4 shrink-0 ${plan.features.voiceLearning ? 'text-emerald-600' : 'text-slate-300'}`} />
                    <span className={plan.features.voiceLearning ? 'text-slate-800' : 'text-slate-400'}>
                      Voice Medical Tutor (TTS + STT)
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className={`h-4 w-4 shrink-0 ${plan.features.clinicalConnection ? 'text-emerald-600' : 'text-slate-300'}`} />
                    <span className={plan.features.clinicalConnection ? 'text-slate-800' : 'text-slate-400'}>
                      Smart Memory Clinical Connections
                    </span>
                  </li>
                </ul>
              </div>

              <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 flex items-center gap-2">
                <CreditCard className="h-3.5 w-3.5 shrink-0 text-[#0E7490]" />
                <span className="font-medical-en">
                  {plan.playProductIds?.[billingCycle] || 'free_tier'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Play Billing Architecture Notice */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs text-slate-600 flex items-center gap-3">
        <CreditCard className="h-4 w-4 text-[#0A1F44] shrink-0" />
        <span>{t.subscription.playAndroidCheckoutNote}</span>
      </div>
    </div>
  );
};
