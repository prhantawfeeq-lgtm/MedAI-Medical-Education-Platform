import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type {
  CountryBillingAvailability,
  ResolvedUserEntitlement,
  SubscriptionPlanConfig,
  UsageQuotaSnapshot,
} from '../types/medai';
import { apiGet } from '../utils/api';

interface EntitlementApiResponse {
  entitlement: ResolvedUserEntitlement;
  quota: UsageQuotaSnapshot;
  plans: SubscriptionPlanConfig[];
}

interface EntitlementContextValue {
  entitlement: ResolvedUserEntitlement | null;
  quota: UsageQuotaSnapshot | null;
  plans: SubscriptionPlanConfig[];
  selectedCurrency: string;
  setSelectedCurrency: (currency: string) => void;
  loading: boolean;
  refreshEntitlement: () => Promise<void>;
  updateQuotaSnapshot: (quota: UsageQuotaSnapshot) => void;
  checkCountryAvailability: (countryCode: string) => Promise<CountryBillingAvailability>;
}

const CURRENCY_KEY = 'medai_selected_currency_v1';

const EntitlementContext = createContext<EntitlementContextValue | null>(null);

export const EntitlementProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [entitlement, setEntitlement] = useState<ResolvedUserEntitlement | null>(null);
  const [quota, setQuota] = useState<UsageQuotaSnapshot | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlanConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCurrency, setSelectedCurrencyState] = useState<string>(
    () => localStorage.getItem(CURRENCY_KEY) || 'USD'
  );

  const setSelectedCurrency = (currency: string) => {
    const clean = currency.trim().toUpperCase() || 'USD';
    localStorage.setItem(CURRENCY_KEY, clean);
    setSelectedCurrencyState(clean);
  };

  const refreshEntitlement = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiGet<EntitlementApiResponse>('/api/entitlements/me');
      setEntitlement(res.entitlement);
      setQuota(res.quota);
      setPlans(res.plans || []);
      if (
        !localStorage.getItem(CURRENCY_KEY) &&
        res.entitlement?.billingAvailability?.currency &&
        res.entitlement.billingAvailability.currency !== 'YER'
      ) {
        setSelectedCurrencyState(res.entitlement.billingAvailability.currency);
      }
    } catch {
      // Retain existing state offline
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshEntitlement();
  }, [refreshEntitlement]);

  useEffect(() => {
    const handler = (ev: Event) => {
      const custom = ev as CustomEvent<UsageQuotaSnapshot>;
      if (custom.detail && typeof custom.detail.requestsToday === 'number') {
        setQuota(custom.detail);
      }
    };
    window.addEventListener('medai-quota-updated', handler);
    return () => window.removeEventListener('medai-quota-updated', handler);
  }, []);

  const updateQuotaSnapshot = useCallback((nextQuota: UsageQuotaSnapshot) => {
    if (nextQuota && typeof nextQuota.requestsToday === 'number') {
      setQuota(nextQuota);
    }
  }, []);

  const checkCountryAvailability = useCallback(async (countryCode: string) => {
    return apiGet<CountryBillingAvailability>(
      `/api/billing/availability?country=${encodeURIComponent(countryCode.trim().toUpperCase())}`
    );
  }, []);

  return (
    <EntitlementContext.Provider
      value={{
        entitlement,
        quota,
        plans,
        selectedCurrency,
        setSelectedCurrency,
        loading,
        refreshEntitlement,
        updateQuotaSnapshot,
        checkCountryAvailability,
      }}
    >
      {children}
    </EntitlementContext.Provider>
  );
};

export function useEntitlement() {
  const ctx = useContext(EntitlementContext);
  if (!ctx) {
    throw new Error('useEntitlement must be used inside EntitlementProvider');
  }
  return ctx;
}
