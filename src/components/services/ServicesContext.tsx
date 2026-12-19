
import React, { createContext, useContext, useState, useCallback, useMemo, useEffect, useRef } from "react";
import type { SanicleanFormState } from "./saniclean/sanicleanTypes";
import type { ServiceConfig } from "../../backendservice/types/serviceConfig.types";
import type { AccountType } from "../../backendservice/api/accountTypeApi";
import {
  calculateCommissionableRevenue,
  formatCurrency,
} from "../../backendservice/utils/commissionCalculatorV2";
import { DEFAULT_COMMISSION_RULES_V2 } from "../../backendservice/types/commission.types.v2";
import type { AgreementTerm } from "../../backendservice/types/commission.types.v2";
import { resolveCommissionRules, type ResolvedCommissionRules } from "../../backendservice/types/commission.types";
import { buildFrozenRulesSnapshot } from "../../shared/commission-engine/freezeRules";
import { commissionApi } from "../../backendservice/api/commissionApi";
import { companyMappingApi } from "../../backendservice/api/companyMappingApi";
import { computeGlobalCommission } from "./hooks/useServiceCommission";

export type QuotaLevel = 'below' | 'above' | 'double';

export const QUOTA_COMMISSION_RATES: Record<QuotaLevel, number> = {
  below: 3,
  above: 6,
  double: 9,
};

export interface QuotaLevelData {
  quotaLevel: QuotaLevel;
  quotaPercentage: number;
  quotaTarget: number;
  actualSales: number;
  commissionRate: number;
  salesPersonId: string;
  salesPersonName: string;
}

export interface AccountTypeCacheEntry {
  accountType: AccountType;
  confidence: 'high' | 'low';
  reason: string;
  drivingTimeMinutes: number | null;
  nearestDestination: string | null;
  cachedAt: number;
  usedFallback?: boolean;
  fallbackReason?: string;
}

export interface AccountTypeCache {
  [frequencyKey: number]: AccountTypeCacheEntry;
}

export interface CommissionDataForSave {
  weeklyCommission: number;
  annualCommission: number;
  contractCommission: number;
  finalCommissionRate: number;
  agreementMultiplier: number;
  baseRate: number;
  rulesSnapshot: ResolvedCommissionRules;
  isNewLocation: boolean;
  priorQuotaCredit: number;
  farAnnualRedline: number;
  farAnnualGreenline: number;
  priorFarRedline: number;
  priorFarGreenline: number;
  serviceBreakdown: Array<{
    serviceName: string;
    accountType: AccountType | null;
    perVisitRevenue: number;
    commissionableRevenue: number;
    weeklyCommission: number;
    annualCommission: number;
  }>;
}

export interface ServicesState {
  saniclean?: any;
  foamingDrain?: any;
  saniscrub?: any;
  microfiberMopping?: any;
  rpmWindows?: any;
  refreshPowerScrub?: any;
  sanipod?: any;
  carpetclean?: any;
  pureJanitorial?: any;
  stripwax?: any;
  greaseTrap?: any;
  electrostaticSpray?: any;
  customServices?: any;
}

interface ServicesContextValue {
  servicesState: ServicesState;
  updateSaniclean: (update: Partial<ServicesState["saniclean"]>) => void;
  updateService: (serviceName: keyof ServicesState, data: any) => void;

  backendPricingData: ServiceConfig[];
  getBackendPricingForService: (serviceId: string) => ServiceConfig | null;

  isSanicleanAllInclusive: boolean;
  sanicleanPaperCreditPerWeek: number;
  /** Total SaniClean restroom fixtures (sinks + urinals + male/female toilets). */
  sanicleanFixtureCount: number;

  globalContractMonths: number;
  setGlobalContractMonths: (months: number) => void;
  getTotalAgreementAmount: () => number;
  getTotalPerVisitAmount: () => number;
  getTotalMonthlyRecurringRevenue: () => number;
  allServicesOneTime: boolean;

  getTotalOriginalContractTotal: () => number;

  globalTripCharge: number;
  setGlobalTripCharge: (charge: number) => void;
  globalParkingCharge: number;
  setGlobalParkingCharge: (charge: number) => void;

  globalTripChargeFrequency: number;
  setGlobalTripChargeFrequency: (frequency: number) => void;
  globalParkingChargeFrequency: number;
  setGlobalParkingChargeFrequency: (frequency: number) => void;

  biginCompanyId: string | null;
  setBiginCompanyId: (id: string | null) => void;
  isRouteStarMapped: boolean;
  agreementId: string | null;
  setAgreementId: (id: string | null) => void;
  accountTypeCache: AccountTypeCache;
  setAccountTypeForFrequency: (frequencyKey: number, entry: AccountTypeCacheEntry) => void;
  getAccountTypeForFrequency: (frequencyKey: number) => AccountTypeCacheEntry | null;
  initializeAccountTypeCache: (cache: AccountTypeCache) => void;
  clearAccountTypeCache: () => void;
  isDetectingAccountTypes: boolean;
  setIsDetectingAccountTypes: (detecting: boolean) => void;
  accountTypeDetectionError: string | null;
  setAccountTypeDetectionError: (error: string | null) => void;
  
  accountTypeCacheLoadedFromSaved: boolean;
  
  accountTypeCacheLoadedFromSavedRef: React.MutableRefObject<boolean>;

  getCommissionDataForSave: (baseCommissionRate?: number) => CommissionDataForSave | null;
  getQuotaCreditForSave: (baseCommissionRate?: number) => number;

  quotaLevel: QuotaLevel;
  quotaLevelData: QuotaLevelData | null;
  baseCommissionRate: number;
  setQuotaLevel: (level: QuotaLevel) => void;
  setQuotaLevelData: (data: QuotaLevelData | null) => void;

  effectivePriorQuotaCredit: number;
  setLoadedPriorQuotaCredit: (value: number | null) => void;

  effectiveCommissionRules: ResolvedCommissionRules;
  setLoadedCommissionRules: (rules: ResolvedCommissionRules | null) => void;
  setLoadedRawRulesSnapshot: (snapshot: Partial<ResolvedCommissionRules> | null) => void;

  isNewLocation: boolean;
  setIsNewLocation: (value: boolean) => void;
  isLocationTypeAuto: boolean;
  priorFarRedline: number;
  priorFarGreenline: number;
  setLoadedPriorFar: (redline: number | null, greenline: number | null) => void;

  // Alternate (Mapbox-selected) company location for companies not yet mapped
  // to a RouteStar customer. When set, commission detection uses this address
  // instead of the RouteStar-mapped customer's address, but otherwise follows
  // the exact same calculation workflow. Distinct from `isNewLocation` above,
  // which is an unrelated FAR-carryover toggle for already-mapped companies.
  useAlternateLocation: boolean;
  setUseAlternateLocation: (value: boolean) => void;
  alternateLocation: AlternateLocation | null;
  setAlternateLocation: (value: AlternateLocation | null) => void;
}

export interface AlternateLocation {
  formattedAddress: string;
  lat: number;
  lng: number;
}

const ServicesContext = createContext<ServicesContextValue | undefined>(
  undefined
);

export const ServicesProvider: React.FC<{
  children: React.ReactNode;
  backendPricingData?: ServiceConfig[];
  biginCompanyId?: string | null;
  initialAccountTypeCache?: AccountTypeCache | null;
}> = ({
  children,
  backendPricingData = [],
  biginCompanyId: initialBiginCompanyId = null,
  initialAccountTypeCache = null,
}) => {
  const [servicesState, setServicesState] = useState<ServicesState>({});

  const [globalContractMonths, setGlobalContractMonths] = useState<number>(36);

  const [globalTripCharge, setGlobalTripCharge] = useState<number>(0);
  const [globalParkingCharge, setGlobalParkingCharge] = useState<number>(0);

  const [globalTripChargeFrequency, setGlobalTripChargeFrequency] = useState<number>(4);
  const [globalParkingChargeFrequency, setGlobalParkingChargeFrequency] = useState<number>(4);

  const [biginCompanyId, setBiginCompanyId] = useState<string | null>(initialBiginCompanyId);

  // Commission/quota only count once the Bigin company is mapped to a RouteStar
  // customer. Bigin-connected-but-unmapped agreements must NOT be calculated.
  const [isRouteStarMapped, setIsRouteStarMapped] = useState<boolean>(false);
  const [isNewLocation, setIsNewLocation] = useState<boolean>(false);
  const [isLocationTypeAuto, setIsLocationTypeAuto] = useState<boolean>(false);
  const [useAlternateLocation, setUseAlternateLocationState] = useState<boolean>(false);
  const [alternateLocation, setAlternateLocation] = useState<AlternateLocation | null>(null);
  const setUseAlternateLocation = useCallback((value: boolean) => {
    setUseAlternateLocationState(value);
    if (!value) {
      setAlternateLocation(null);
    }
  }, []);
  const prevBiginCompanyIdForAltLocRef = useRef<string | null>(null);
  useEffect(() => {
    // A new biginCompanyId means a different company — any alternate location
    // picked for the previous company must not carry over. Skip the very
    // first transition (component mount / initial load setting biginCompanyId
    // for the first time) so a restored alternateLocation from a saved draft
    // isn't immediately wiped out by the same effect that sets biginCompanyId.
    if (prevBiginCompanyIdForAltLocRef.current !== null && prevBiginCompanyIdForAltLocRef.current !== biginCompanyId) {
      setUseAlternateLocationState(false);
      setAlternateLocation(null);
    }
    prevBiginCompanyIdForAltLocRef.current = biginCompanyId;
  }, [biginCompanyId]);
  useEffect(() => {
    let cancelled = false;
    if (!biginCompanyId) {
      setIsRouteStarMapped(false);
      setIsLocationTypeAuto(false);
      return;
    }
    companyMappingApi
      .getStatusByBigin(biginCompanyId)
      .then((status: any) => {
        if (cancelled) return;
        setIsRouteStarMapped(!!status?.isMapped);
        setIsNewLocation(!status?.isExistingLocation);
        setIsLocationTypeAuto(true);
      })
      .catch(() => {
        if (!cancelled) {
          setIsRouteStarMapped(false);
          setIsLocationTypeAuto(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [biginCompanyId]);
  const [agreementId, setAgreementId] = useState<string | null>(null);

  const [fetchedPriorFarRedline, setFetchedPriorFarRedline] = useState<number>(0);
  const [fetchedPriorFarGreenline, setFetchedPriorFarGreenline] = useState<number>(0);
  const [loadedPriorFarRedline, setLoadedPriorFarRedline] = useState<number | null>(null);
  const [loadedPriorFarGreenline, setLoadedPriorFarGreenline] = useState<number | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!biginCompanyId) {
      setFetchedPriorFarRedline(0);
      setFetchedPriorFarGreenline(0);
      return;
    }
    companyMappingApi
      .getPriorFarByBigin(biginCompanyId, agreementId || undefined)
      .then((prior: any) => {
        if (cancelled) return;
        setFetchedPriorFarRedline(Number(prior?.redline) || 0);
        setFetchedPriorFarGreenline(Number(prior?.greenline) || 0);
      })
      .catch(() => {
        if (!cancelled) {
          setFetchedPriorFarRedline(0);
          setFetchedPriorFarGreenline(0);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [biginCompanyId, agreementId]);
  const setLoadedPriorFar = useCallback((redline: number | null, greenline: number | null) => {
    setLoadedPriorFarRedline(redline);
    setLoadedPriorFarGreenline(greenline);
  }, []);
  const priorFarRedline = loadedPriorFarRedline != null ? loadedPriorFarRedline : fetchedPriorFarRedline;
  const priorFarGreenline = loadedPriorFarGreenline != null ? loadedPriorFarGreenline : fetchedPriorFarGreenline;

  const [accountTypeCache, setAccountTypeCache] = useState<AccountTypeCache>({});
  const [isDetectingAccountTypes, setIsDetectingAccountTypes] = useState(false);
  const [accountTypeDetectionError, setAccountTypeDetectionError] = useState<string | null>(null);
  
  const [accountTypeCacheLoadedFromSaved, setAccountTypeCacheLoadedFromSaved] = useState(false);
  
  const accountTypeCacheLoadedFromSavedRef = useRef(false);

  const [quotaLevel, setQuotaLevel] = useState<QuotaLevel>('above');
  const [quotaLevelData, setQuotaLevelData] = useState<QuotaLevelData | null>(null);
  const baseCommissionRate = QUOTA_COMMISSION_RATES[quotaLevel];

  // The rep's weekly quota credit BEFORE this agreement. For a new agreement this
  // is the live value; for a saved/reopened agreement it is frozen to the value
  // stored at first calculation so the commission does not drift (the agreement's
  // own credit must never count as its own "prior").
  const [loadedPriorQuotaCredit, setLoadedPriorQuotaCredit] = useState<number | null>(null);
  let effectivePriorQuotaCredit = 0;
  if (loadedPriorQuotaCredit !== null) {
    effectivePriorQuotaCredit = loadedPriorQuotaCredit;
  } else if (quotaLevelData && typeof quotaLevelData.actualSales === "number") {
    effectivePriorQuotaCredit = quotaLevelData.actualSales;
  }

  const [activeCommissionRules, setActiveCommissionRules] = useState<ResolvedCommissionRules>(
    () => resolveCommissionRules(null),
  );

  // The commission rules (quota target, tier rates, multipliers, deductions,
  // pricing tiers …) are frozen at first calculation and stored with the
  // agreement. A saved/reopened agreement keeps that snapshot so that later
  // admin rule changes never retroactively alter an already-created agreement.
  // A new agreement uses the live active rules.
  const [loadedCommissionRules, setLoadedCommissionRules] = useState<ResolvedCommissionRules | null>(null);
  const [loadedRawRulesSnapshot, setLoadedRawRulesSnapshot] = useState<Partial<ResolvedCommissionRules> | null>(null);
  const usedAccountTypes = useMemo(
    () =>
      Array.from(
        new Set(
          Object.values(accountTypeCache || {})
            .map((e: any) => e?.accountType)
            .filter(Boolean),
        ),
      ) as string[],
    [accountTypeCache],
  );
  const effectiveCommissionRules = useMemo(
    () => buildFrozenRulesSnapshot(loadedRawRulesSnapshot, activeCommissionRules, usedAccountTypes),
    [loadedRawRulesSnapshot, activeCommissionRules, usedAccountTypes],
  );

  // Whether this agreement is a brand-new location vs. an upsell/conversion of an
  // existing location. New locations apply the Pit/Bread per-visit deductions;
  // converting an existing small account (Pit) to a larger one (Anchor) pays
  // commission on the full value (no deduction). Persisted & frozen with the
  // agreement; only meaningful once Bigin-connected and RouteStar-mapped.

  useEffect(() => {
    let cancelled = false;
    commissionApi
      .getActiveRules()
      .then(response => {
        if (cancelled) return;
        if (response?.data) {
          setActiveCommissionRules(resolveCommissionRules(response.data));
        }
      })
      .catch(err => {
        console.error('[RULES] ServicesContext failed to load active rules:', err);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const setAccountTypeForFrequency = useCallback((frequencyKey: number, entry: AccountTypeCacheEntry) => {
    setAccountTypeCache(prev => ({
      ...prev,
      [frequencyKey]: entry
    }));
  }, []);

  const getAccountTypeForFrequency = useCallback((frequencyKey: number): AccountTypeCacheEntry | null => {
    return accountTypeCache[frequencyKey] || null;
  }, [accountTypeCache]);

  const clearAccountTypeCache = useCallback(() => {
    setAccountTypeCache({});
    setAccountTypeDetectionError(null);
    setAccountTypeCacheLoadedFromSaved(false);
    accountTypeCacheLoadedFromSavedRef.current = false; 
  }, []);

  const initializeAccountTypeCache = useCallback((cache: AccountTypeCache) => {
    if (cache && Object.keys(cache).length > 0) {
      console.log('[ACCOUNT-TYPE] Initializing cache from saved data:', Object.keys(cache));
      
      accountTypeCacheLoadedFromSavedRef.current = true;
      setAccountTypeCache(cache);
      setAccountTypeCacheLoadedFromSaved(true);
    }
  }, []);

  useEffect(() => {
    if (initialAccountTypeCache && Object.keys(initialAccountTypeCache).length > 0) {
      console.log('[ACCOUNT-TYPE] Loading saved account type cache on mount:', initialAccountTypeCache);
      accountTypeCacheLoadedFromSavedRef.current = true; 
      setAccountTypeCache(initialAccountTypeCache);
      setAccountTypeCacheLoadedFromSaved(true);
    }
  }, []); 

  const updateSaniclean = useCallback(
    (update: Partial<ServicesState["saniclean"]>) => {
      setServicesState((prev) => ({
        ...prev,
        saniclean: {
          ...(prev.saniclean ?? {}),
          ...update,
        },
      }));
    },
    []
  );

  const updateService = useCallback(
    (serviceName: keyof ServicesState, data: any) => {
      setServicesState((prev) => ({
        ...prev,
        [serviceName]: data,
      }));
    },
    []
  );

  const getBackendPricingForService = useCallback((serviceId: string): ServiceConfig | null => {
    return backendPricingData.find(config => config.serviceId === serviceId) || null;
  }, [backendPricingData]);

  const normalizeFrequencyKey = (value: any): string | null => {
    if (value === undefined || value === null) return null;
    const raw = typeof value === "object"
      ? value.frequencyKey ?? value.value ?? value.label ?? value.name ?? value.frequency ?? ""
      : value;
    const text = String(raw).trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    return text || null;
  };

  const isOneTimeService = (serviceData: any): boolean => {
    if (!serviceData) return false;
    const candidates = [
      serviceData.frequency,
      serviceData.frequencyKey,
      serviceData.frequency?.frequencyKey,
      serviceData.frequency?.value,
      serviceData.frequency?.label,
      serviceData.frequencyDisplay?.frequencyKey,
      serviceData.frequencyDisplay?.value,
      serviceData.frequencyDisplay?.label,
    ];
    return candidates.some((candidate) => {
      const normalized = normalizeFrequencyKey(candidate);
      return normalized === "onetime" || normalized === "1time";
    });
  };

  const getOneTimePrice = (serviceData: any): number | null => {
    const candidates = [
      serviceData.totalPrice,
      serviceData.calc?.totalPrice,
      serviceData.totals?.totalPrice?.amount,
      serviceData.totals?.perVisit?.amount,
      serviceData.totals?.firstVisit?.amount,
      serviceData.perVisit,
    ];
    for (const candidate of candidates) {
      if (typeof candidate === "number" && candidate > 0) {
        return candidate;
      }
    }
    return null;
  };

  const getTotalAgreementAmount = useCallback((): number => {
    let totalAmount = 0;

    Object.keys(servicesState).forEach((serviceName) => {
      const serviceData = servicesState[serviceName as keyof ServicesState];

      if (serviceData?.isActive) {

        let contractTotal = 0;

        if (typeof serviceData.contractTotal === 'number') {
          contractTotal = serviceData.contractTotal;
          console.log(`📊 [TOTAL CALC] ${serviceName} found contractTotal: $${contractTotal.toFixed(2)}`);
        }

        else if (serviceData.totals?.contract?.amount && typeof serviceData.totals.contract.amount === 'number') {
          contractTotal = serviceData.totals.contract.amount;
          console.log(`📊 [TOTAL CALC] ${serviceName} found totals.contract.amount: $${contractTotal.toFixed(2)}`);
        }

        else if (serviceData.totals?.annual?.amount && typeof serviceData.totals.annual.amount === 'number') {
          contractTotal = serviceData.totals.annual.amount;
          console.log(`📊 [TOTAL CALC] ${serviceName} found totals.annual.amount: $${contractTotal.toFixed(2)}`);
        }

        const oneTime = isOneTimeService(serviceData);
        if (oneTime) {
          const oneTimePrice = getOneTimePrice(serviceData);
          if (oneTimePrice !== null) {
            contractTotal = oneTimePrice;
            console.log(`ÐY"S [TOTAL CALC] ${serviceName} one-time override: $${contractTotal.toFixed(2)}`);
          }
        }

        if (contractTotal <= 0) {
          const fallbackFields = [
            serviceData.totals?.firstMonth?.amount,
            serviceData.perVisitCharge,
            serviceData.perVisit,
            serviceData.calc?.perVisit,
            serviceData.calc?.contractTotal,
            serviceData.calc?.total,
            serviceData.totalPrice,
            serviceData.calc?.totalPrice,
            serviceData.totals?.perVisit?.amount,
            serviceData.totals?.perVisit?.total,
          ];
          for (const fallback of fallbackFields) {
            if (typeof fallback === "number" && fallback > 0) {
              contractTotal = fallback;
              console.log(
                `📊 [TOTAL CALC] ${serviceName} fallback contract total: $${contractTotal.toFixed(2)}`
              );
              break;
            }
          }
        }

        if (contractTotal > 0) {
          totalAmount += contractTotal;
        } else {
          console.warn(
            `⚠️ [TOTAL CALC] ${serviceName} is active but no contract total found. Service data keys:`,
            Object.keys(serviceData)
          );
        }
      }
    });

    const tripChargeContractTotal = globalTripChargeFrequency === 0
      ? globalTripCharge 
      : globalTripCharge * globalTripChargeFrequency * globalContractMonths;

    const parkingChargeContractTotal = globalParkingChargeFrequency === 0
      ? globalParkingCharge 
      : globalParkingCharge * globalParkingChargeFrequency * globalContractMonths;

    totalAmount += tripChargeContractTotal;
    totalAmount += parkingChargeContractTotal;

    if (tripChargeContractTotal > 0) {
      const freqLabel = globalTripChargeFrequency === 0 ? 'One-time' :
                       globalTripChargeFrequency === 4 ? 'Weekly' :
                       globalTripChargeFrequency === 2 ? 'Bi-weekly' :
                       globalTripChargeFrequency === 1 ? 'Monthly' :
                       globalTripChargeFrequency === 0.5 ? 'Every 2 months' :
                       globalTripChargeFrequency === 0.33 ? 'Quarterly' :
                       globalTripChargeFrequency === 0.17 ? 'Bi-annually' :
                       globalTripChargeFrequency === 0.08 ? 'Annually' :
                       `${globalTripChargeFrequency}×/mo`;

      console.log(`📊 [TOTAL CALC] Global Trip Charge ($${globalTripCharge} - ${freqLabel}): $${tripChargeContractTotal.toFixed(2)}`);
    }
    if (parkingChargeContractTotal > 0) {
      const freqLabel = globalParkingChargeFrequency === 0 ? 'One-time' :
                       globalParkingChargeFrequency === 4 ? 'Weekly' :
                       globalParkingChargeFrequency === 2 ? 'Bi-weekly' :
                       globalParkingChargeFrequency === 1 ? 'Monthly' :
                       globalParkingChargeFrequency === 0.5 ? 'Every 2 months' :
                       globalParkingChargeFrequency === 0.33 ? 'Quarterly' :
                       globalParkingChargeFrequency === 0.17 ? 'Bi-annually' :
                       globalParkingChargeFrequency === 0.08 ? 'Annually' :
                       `${globalParkingChargeFrequency}×/mo`;

      console.log(`📊 [TOTAL CALC] Global Parking Charge ($${globalParkingCharge} - ${freqLabel}): $${parkingChargeContractTotal.toFixed(2)}`);
    }

    console.log(`📊 [TOTAL CALC] Total Agreement Amount: $${totalAmount.toFixed(2)}`);
    return totalAmount;
  }, [servicesState, globalContractMonths, globalTripCharge, globalParkingCharge, globalTripChargeFrequency, globalParkingChargeFrequency]);

  const getTotalPerVisitAmount = useCallback((): number => {
    let totalPerVisit = 0;
    Object.keys(servicesState).forEach((serviceName) => {
      const serviceData = servicesState[serviceName as keyof ServicesState];
      if (serviceData?.isActive && !isOneTimeService(serviceData)) {
        const perVisit =
          (typeof serviceData.perVisit === 'number' && serviceData.perVisit > 0
            ? serviceData.perVisit
            : typeof serviceData.totals?.perVisit?.amount === 'number' && serviceData.totals.perVisit.amount > 0
              ? serviceData.totals.perVisit.amount
              : 0);
        if (perVisit > 0) {
          totalPerVisit += perVisit;
        }
      }
    });
    return totalPerVisit;
  }, [servicesState]);

  
  const getTotalMonthlyRecurringRevenue = useCallback((): number => {
    let totalMonthlyRecurring = 0;

    Object.keys(servicesState).forEach((serviceName) => {
      const serviceData = servicesState[serviceName as keyof ServicesState];

      if (serviceData?.isActive && !isOneTimeService(serviceData)) {
        
        const monthlyRecurring =
          serviceData.totals?.monthlyRecurring?.amount ??
          serviceData.monthlyRecurring ??
          serviceData.calc?.monthlyRecurring ??
          serviceData.calc?.monthlyBillRated;

        if (typeof monthlyRecurring === 'number' && monthlyRecurring > 0) {
          totalMonthlyRecurring += monthlyRecurring;
          console.log(`📊 [MONTHLY RECURRING] ${serviceName}: $${monthlyRecurring.toFixed(2)} (from pre-calculated)`);
        } else {
          
          const perVisit =
            (typeof serviceData.perVisit === 'number' && serviceData.perVisit > 0
              ? serviceData.perVisit
              : typeof serviceData.totals?.perVisit?.amount === 'number' && serviceData.totals.perVisit.amount > 0
                ? serviceData.totals.perVisit.amount
                : 0);

          if (perVisit > 0) {
            
            const frequencyKey = normalizeFrequencyKey(
              serviceData.frequency ??
              serviceData.frequencyKey ??
              serviceData.frequencyDisplay?.value
            );

            const frequencyMultipliers: Record<string, number> = {
              'weekly': 4.33,
              'biweekly': 2.17,
              'twicepermonth': 2,
              'monthly': 1,
              'everyfourweeks': 1,
              'bimonthly': 0.5,
              'quarterly': 0.33,
              'biannual': 0.17,
              'annual': 0.08,
            };

            const visitsPerMonth = frequencyMultipliers[frequencyKey || 'monthly'] ?? 1;
            const calculatedMonthly = perVisit * visitsPerMonth;
            totalMonthlyRecurring += calculatedMonthly;
            console.log(`📊 [MONTHLY RECURRING] ${serviceName}: $${calculatedMonthly.toFixed(2)} (perVisit: $${perVisit} × ${visitsPerMonth} visits/month)`);
          }
        }
      }
    });

    console.log(`📊 [MONTHLY RECURRING] Total: $${totalMonthlyRecurring.toFixed(2)}`);
    return totalMonthlyRecurring;
  }, [servicesState]);

  const getTotalOriginalContractTotal = useCallback((): number => {
    let totalOriginal = 0;

    Object.keys(servicesState).forEach((serviceName) => {
      const serviceData = servicesState[serviceName as keyof ServicesState];

      if (serviceData?.isActive) {
        let originalTotal = 0;

        if (typeof serviceData.originalContractTotal === 'number' && serviceData.originalContractTotal > 0) {
          originalTotal = serviceData.originalContractTotal;
        }

        else if (typeof serviceData.contractTotal === 'number') {
          originalTotal = serviceData.contractTotal;
        } else if (serviceData.totals?.contract?.amount && typeof serviceData.totals.contract.amount === 'number') {
          originalTotal = serviceData.totals.contract.amount;
        } else if (serviceData.totals?.annual?.amount && typeof serviceData.totals.annual.amount === 'number') {
          originalTotal = serviceData.totals.annual.amount;
        }

        totalOriginal += originalTotal;
      }
    });

    const tripChargeContractTotal = globalTripChargeFrequency === 0
      ? globalTripCharge
      : globalTripCharge * globalTripChargeFrequency * globalContractMonths;
    const parkingChargeContractTotal = globalParkingChargeFrequency === 0
      ? globalParkingCharge
      : globalParkingCharge * globalParkingChargeFrequency * globalContractMonths;

    totalOriginal += tripChargeContractTotal;
    totalOriginal += parkingChargeContractTotal;

    console.log(`📊 [ORIGINAL CONTRACT TOTAL] $${totalOriginal.toFixed(2)}`);
    return totalOriginal;
  }, [servicesState, globalContractMonths, globalTripCharge, globalParkingCharge, globalTripChargeFrequency, globalParkingChargeFrequency]);

  const getFrequencyNum = (serviceData: any): number | null => {
    
    const freqCandidates = [
      
      serviceData.frequencyKey,
      serviceData.frequencyNum,
      
      serviceData.frequency?.frequencyKey,
      serviceData.frequency?.value,
      serviceData.frequency?.label,
      
      typeof serviceData.frequency === 'string' || typeof serviceData.frequency === 'number'
        ? serviceData.frequency
        : null,
      
      serviceData.frequencyDisplay?.frequencyKey,
      serviceData.frequencyDisplay?.value,
    ];

    const freqMap: Record<string, number> = {
      'weekly': 1, 'biweekly': 2, 'bi-weekly': 2, 'monthly': 3, 'quarterly': 4,
      'semi-annual': 5, 'annual': 6, 'twice-per-month': 13, 'bi-monthly': 14,
      'bimonthly': 14, 'one-time': 0, 'onetime': 0
    };

    for (const candidate of freqCandidates) {
      if (candidate === null || candidate === undefined) continue;

      if (typeof candidate === 'number') return candidate;

      if (typeof candidate === 'string') {
        const normalized = candidate.toLowerCase().trim();
        if (freqMap[normalized] !== undefined) {
          console.log(`[COMMISSION-CALC] getFrequencyNum: Found frequency "${normalized}" -> ${freqMap[normalized]}`);
          return freqMap[normalized];
        }
      }
    }

    console.log(`[COMMISSION-CALC] getFrequencyNum: Could not find frequency in serviceData:`, {
      frequency: serviceData.frequency,
      frequencyKey: serviceData.frequencyKey,
      frequencyDisplay: serviceData.frequencyDisplay,
    });
    return null;
  };

  const getAgreementTerm = (months: number): AgreementTerm => {
    if (months >= 36) return '3-year';
    if (months >= 12) return '1-year';
    return 'MTM-with-install';
  };

  const getCommissionDataForSave = useCallback((rate: number = 6): CommissionDataForSave | null => {
    const global = computeGlobalCommission(
      servicesState,
      accountTypeCache,
      globalContractMonths,
      rate,
      effectiveCommissionRules,
      effectivePriorQuotaCredit,
      isNewLocation,
      priorFarRedline,
      priorFarGreenline,
    );

    if (!global.services.length) {
      return null;
    }

    const years = globalContractMonths / 12;

    return {
      weeklyCommission: global.totalWeeklyCommission,
      annualCommission: global.totalAnnualCommission,
      contractCommission: global.totalAnnualCommission * years,
      finalCommissionRate: global.effectiveCommissionRate,
      agreementMultiplier: global.agreementMultiplier,
      baseRate: rate,
      rulesSnapshot: effectiveCommissionRules,
      isNewLocation,
      priorQuotaCredit: effectivePriorQuotaCredit,
      farAnnualRedline: global.totalFarAnnualRedline,
      farAnnualGreenline: global.totalFarAnnualGreenline,
      priorFarRedline,
      priorFarGreenline,
      serviceBreakdown: global.services.map(s => ({
        serviceName: s.serviceName,
        accountType: s.accountType,
        perVisitRevenue: s.perVisitRevenue,
        commissionableRevenue: s.commissionableRevenue,
        weeklyCommission: s.weeklyCommission,
        annualCommission: s.annualCommission,
      })),
    };
  }, [servicesState, accountTypeCache, globalContractMonths, effectiveCommissionRules, effectivePriorQuotaCredit, isNewLocation, priorFarRedline, priorFarGreenline]);

  const getQuotaCreditForSave = useCallback((rate: number = 6): number => {
    const global = computeGlobalCommission(
      servicesState,
      accountTypeCache,
      globalContractMonths,
      rate,
      effectiveCommissionRules,
      effectivePriorQuotaCredit,
      isNewLocation,
      priorFarRedline,
      priorFarGreenline,
    );
    return Math.round((global.totalQuotaCredit || 0) * 100) / 100;
  }, [servicesState, accountTypeCache, globalContractMonths, effectiveCommissionRules, effectivePriorQuotaCredit, isNewLocation, priorFarRedline, priorFarGreenline]);

  const value = useMemo<ServicesContextValue>(() => {

    const sanicleanData = servicesState.saniclean;
    const isSanicleanAllInclusive = Boolean(
      sanicleanData?.isActive &&
      (sanicleanData?.pricingMode?.value === "All Inclusive" ||
       sanicleanData?.pricingMode === "all_inclusive")
    );

    const sanicleanFixtureCount = sanicleanData?.fixtureBreakdown?.reduce((sum: number, item: any) => sum + (item.qty || 0), 0) || 0;
    const sanicleanPaperCreditPerWeek = isSanicleanAllInclusive
      ? sanicleanFixtureCount * 5 
      : 0;

    const activeServices = Object.values(servicesState).filter((sd: any) => sd?.isActive);
    const allServicesOneTime =
      activeServices.length > 0 &&
      activeServices.every((sd: any) => isOneTimeService(sd));

    return {
      servicesState,
      updateSaniclean,
      updateService,
      backendPricingData,
      getBackendPricingForService,
      isSanicleanAllInclusive,
      sanicleanPaperCreditPerWeek,
      sanicleanFixtureCount,

      globalContractMonths,
      setGlobalContractMonths,
      getTotalAgreementAmount,
      getTotalPerVisitAmount,
      getTotalMonthlyRecurringRevenue,
      allServicesOneTime,

      getTotalOriginalContractTotal,

      globalTripCharge,
      setGlobalTripCharge,
      globalParkingCharge,
      setGlobalParkingCharge,

      globalTripChargeFrequency,
      setGlobalTripChargeFrequency,
      globalParkingChargeFrequency,
      setGlobalParkingChargeFrequency,

      biginCompanyId,
      setBiginCompanyId,
      isRouteStarMapped,
      agreementId,
      setAgreementId,
      accountTypeCache,
      setAccountTypeForFrequency,
      getAccountTypeForFrequency,
      initializeAccountTypeCache,
      clearAccountTypeCache,
      isDetectingAccountTypes,
      setIsDetectingAccountTypes,
      accountTypeDetectionError,
      setAccountTypeDetectionError,
      accountTypeCacheLoadedFromSaved,
      accountTypeCacheLoadedFromSavedRef,

      getCommissionDataForSave,
      getQuotaCreditForSave,

      quotaLevel,
      quotaLevelData,
      baseCommissionRate,
      setQuotaLevel,
      setQuotaLevelData,

      effectivePriorQuotaCredit,
      setLoadedPriorQuotaCredit,

      effectiveCommissionRules,
      setLoadedCommissionRules,
      setLoadedRawRulesSnapshot,

      isNewLocation,
      setIsNewLocation,
      isLocationTypeAuto,
      priorFarRedline,
      priorFarGreenline,
      setLoadedPriorFar,
      useAlternateLocation,
      setUseAlternateLocation,
      alternateLocation,
      setAlternateLocation,
    };
  }, [servicesState, updateSaniclean, updateService, backendPricingData, getBackendPricingForService, globalContractMonths, getTotalAgreementAmount, getTotalPerVisitAmount, getTotalMonthlyRecurringRevenue, getTotalOriginalContractTotal, globalTripCharge, globalParkingCharge, globalTripChargeFrequency, globalParkingChargeFrequency, biginCompanyId, agreementId, accountTypeCache, setAccountTypeForFrequency, getAccountTypeForFrequency, initializeAccountTypeCache, clearAccountTypeCache, isDetectingAccountTypes, accountTypeDetectionError, accountTypeCacheLoadedFromSaved, accountTypeCacheLoadedFromSavedRef, getCommissionDataForSave, getQuotaCreditForSave, quotaLevel, quotaLevelData, baseCommissionRate, effectivePriorQuotaCredit, isRouteStarMapped, effectiveCommissionRules, isNewLocation, isLocationTypeAuto, priorFarRedline, priorFarGreenline, setLoadedPriorFar, useAlternateLocation, setUseAlternateLocation, alternateLocation]);

  return (
    <ServicesContext.Provider value={value}>
      {children}
    </ServicesContext.Provider>
  );
};

export const useServicesContext = (): ServicesContextValue => {
  const context = useContext(ServicesContext);
  if (!context) {
    throw new Error(
      "useServicesContext must be used within ServicesProvider"
    );
  }
  return context;
};

export const useServicesContextOptional = ():
  | ServicesContextValue
  | undefined => {
  return useContext(ServicesContext);
};
