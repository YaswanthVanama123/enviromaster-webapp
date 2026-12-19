import { useCallback, useEffect, useRef } from 'react';
import { useServicesContext } from '../ServicesContext';
import { accountTypeApi } from '../../../backendservice/api/accountTypeApi';
import { pdfApi } from '../../../backendservice/api';
import type { AccountType, FrequencyDetectionResult } from '../../../backendservice/api/accountTypeApi';
import type { AccountTypeCacheEntry } from '../ServicesContext';

export {
  BACKEND_TO_FREQUENCY,
  FREQUENCY_TO_BACKEND,
  normalizeFrequencyKey,
  getFrequencyNumber,
} from '../../../shared/commission-engine/frequency';
import { getFrequencyNumber, expandServiceAreas } from '../../../shared/commission-engine/frequency';


export interface UseAccountTypeDetectionOptions {
  
  autoDetect?: boolean;
}

export interface UseAccountTypeDetectionResult {
  
  detectAccountTypes: () => Promise<void>;

  getAccountTypeForService: (serviceData: any) => AccountType | null;

  getCacheEntryForService: (serviceData: any) => AccountTypeCacheEntry | null;

  isDetecting: boolean;

  error: string | null;

  isCompanyMapped: boolean;
}

export function useAccountTypeDetection(
  options: UseAccountTypeDetectionOptions = {}
): UseAccountTypeDetectionResult {
  const { autoDetect = true } = options;

  const {
    servicesState,
    biginCompanyId,
    agreementId,
    accountTypeCache,
    setAccountTypeForFrequency,
    isDetectingAccountTypes,
    setIsDetectingAccountTypes,
    accountTypeDetectionError,
    setAccountTypeDetectionError,
    clearAccountTypeCache,
    accountTypeCacheLoadedFromSaved,
    accountTypeCacheLoadedFromSavedRef,
    alternateLocation,
  } = useServicesContext();

  const prevBiginCompanyIdRef = useRef<string | null>(null);

  const prevAlternateLocationKeyRef = useRef<string | null>(null);

  const prevFrequenciesRef = useRef<string>('');

  const initialDetectionDoneRef = useRef(false);

  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (prevBiginCompanyIdRef.current !== null && prevBiginCompanyIdRef.current !== biginCompanyId) {
      clearAccountTypeCache();
      initialDetectionDoneRef.current = false;
    }
    prevBiginCompanyIdRef.current = biginCompanyId;
  }, [biginCompanyId, clearAccountTypeCache]);

  const getUniqueFrequencies = useCallback((): number[] => {
    const frequencies = new Set<number>();

    Object.values(expandServiceAreas(servicesState)).forEach((serviceData: any) => {
      if (serviceData?.isActive) {
        const freqNum = getFrequencyNumber(serviceData);

        if (freqNum !== null && freqNum !== 0) {
          frequencies.add(freqNum);
        }
      }
    });

    return Array.from(frequencies).sort((a, b) => a - b);
  }, [servicesState]);

  const getMissingFrequencies = useCallback((): number[] => {
    const allFrequencies = getUniqueFrequencies();
    return allFrequencies.filter(freq => !accountTypeCache[freq]);
  }, [getUniqueFrequencies, accountTypeCache]);

  const detectAccountTypes = useCallback(async () => {
    if (!biginCompanyId) {
      console.log('[ACCOUNT-TYPE] No biginCompanyId, skipping detection');
      return;
    }

    const missingFrequencies = getMissingFrequencies();

    if (missingFrequencies.length === 0) {
      console.log('[ACCOUNT-TYPE] All frequencies already cached');
      return;
    }

    console.log('[ACCOUNT-TYPE] Detecting for frequencies:', missingFrequencies);

    setIsDetectingAccountTypes(true);
    setAccountTypeDetectionError(null);

    try {
      const result = await accountTypeApi.detectWithMapboxBatch(
        biginCompanyId,
        missingFrequencies,
        alternateLocation || undefined
      );

      if (!result.success) {
        setAccountTypeDetectionError(result.error || 'Failed to detect account types');
        console.error('[ACCOUNT-TYPE] Detection failed:', result.error);
        return;
      }

      const updatedCache: Record<number, AccountTypeCacheEntry> = { ...accountTypeCache };

      if (result.results) {
        Object.entries(result.results).forEach(([freqKey, detection]) => {
          const freqNum = parseInt(freqKey, 10);
          const entry: AccountTypeCacheEntry = {
            accountType: detection.accountType,
            confidence: detection.confidence,
            reason: detection.reason,
            drivingTimeMinutes: detection.drivingTimeMinutes,
            nearestDestination: detection.nearestDestination,
            cachedAt: Date.now(),
            usedFallback: detection.usedFallback,
            fallbackReason: detection.fallbackReason,
          };

          setAccountTypeForFrequency(freqNum, entry);
          updatedCache[freqNum] = entry;
          console.log(`[ACCOUNT-TYPE] Cached freq ${freqNum}: ${detection.accountType}`);
        });
      }

      console.log('[ACCOUNT-TYPE] Detection complete, thresholds:', result.thresholds);

      if (agreementId && Object.keys(updatedCache).length > 0) {
        try {
          console.log('[ACCOUNT-TYPE] Auto-saving cache to backend for agreement:', agreementId);
          await pdfApi.saveAccountTypeCache(agreementId, updatedCache);
          console.log('[ACCOUNT-TYPE] Cache saved to backend successfully');
        } catch (saveErr) {
          console.error('[ACCOUNT-TYPE] Failed to save cache to backend:', saveErr);
          
        }
      }
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Unknown error during detection';
      setAccountTypeDetectionError(errorMsg);
      console.error('[ACCOUNT-TYPE] Detection error:', err);
    } finally {
      setIsDetectingAccountTypes(false);
    }
  }, [biginCompanyId, agreementId, accountTypeCache, alternateLocation, getMissingFrequencies, setIsDetectingAccountTypes, setAccountTypeDetectionError, setAccountTypeForFrequency]);

  // Switching the "New Location" checkbox on/off, or picking a different
  // Mapbox address, changes which address commission detection should use —
  // any cached account types were computed for the previous location and are
  // stale. Clearing the cache and resetting prevFrequenciesRef makes the main
  // auto-detect effect below treat this exactly like a fresh initial load, so
  // it re-triggers detection through the same debounced path it already uses.
  // The very first observation of a non-null alternateLocation is treated as
  // a restore (not a user change) when a saved cache was already hydrated for
  // it — otherwise reopening a saved draft would immediately wipe out and
  // re-run detection for a location that was already calculated.
  useEffect(() => {
    const key = alternateLocation ? `${alternateLocation.lat},${alternateLocation.lng}` : '';
    const isFirstObservation = prevAlternateLocationKeyRef.current === null;
    const cacheWasLoadedFromSaved = accountTypeCacheLoadedFromSavedRef.current || accountTypeCacheLoadedFromSaved;
    const isRestore = isFirstObservation && cacheWasLoadedFromSaved;
    if (!isRestore && prevAlternateLocationKeyRef.current !== key) {
      clearAccountTypeCache();
      initialDetectionDoneRef.current = false;
      prevFrequenciesRef.current = '';
    }
    prevAlternateLocationKeyRef.current = key;
  }, [alternateLocation, clearAccountTypeCache, accountTypeCacheLoadedFromSaved, accountTypeCacheLoadedFromSavedRef]);

  
  const cacheLoadedFromSavedRef = useRef(accountTypeCacheLoadedFromSavedRef.current);
  useEffect(() => {
    cacheLoadedFromSavedRef.current = accountTypeCacheLoadedFromSavedRef.current || accountTypeCacheLoadedFromSaved;
  }, [accountTypeCacheLoadedFromSaved, accountTypeCacheLoadedFromSavedRef]);

  useEffect(() => {
    if (!autoDetect || !biginCompanyId || isDetectingAccountTypes) {
      return;
    }

    const currentFrequencies = getUniqueFrequencies();
    const currentFreqKey = currentFrequencies.join(',');
    const missingFrequencies = getMissingFrequencies();

    const hasNewFrequencies = missingFrequencies.length > 0;
    const isInitialLoad = prevFrequenciesRef.current === '';
    const frequenciesChanged = !isInitialLoad && prevFrequenciesRef.current !== currentFreqKey;

    const cacheWasLoadedFromSaved = accountTypeCacheLoadedFromSavedRef.current || accountTypeCacheLoadedFromSaved;

    if (isInitialLoad && cacheWasLoadedFromSaved) {
      console.log('[ACCOUNT-TYPE] Initial load with saved cache, skipping detection');
      initialDetectionDoneRef.current = true;
      prevFrequenciesRef.current = currentFreqKey;
      return;
    }

    if (isInitialLoad && !cacheWasLoadedFromSaved && hasNewFrequencies) {
      console.log('[ACCOUNT-TYPE] First time setup - auto-detecting for frequencies:', missingFrequencies);

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }

      debounceTimerRef.current = setTimeout(() => {
        
        if (accountTypeCacheLoadedFromSavedRef.current) {
          console.log('[ACCOUNT-TYPE] Cache was loaded during debounce, skipping first-time detection');
          return;
        }
        console.log('[ACCOUNT-TYPE] Executing first-time detection for:', missingFrequencies);
        detectAccountTypes();
      }, 500);

      prevFrequenciesRef.current = currentFreqKey;
      initialDetectionDoneRef.current = true;
      return;
    }

    if (frequenciesChanged && hasNewFrequencies) {
      console.log('[ACCOUNT-TYPE] Frequency change detected - new frequencies:', missingFrequencies);

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }

      debounceTimerRef.current = setTimeout(() => {
        console.log('[ACCOUNT-TYPE] Executing detection for changed frequencies:', missingFrequencies);
        detectAccountTypes();
      }, 500);
    }

    if (prevFrequenciesRef.current !== currentFreqKey) {
      prevFrequenciesRef.current = currentFreqKey;
    }
    initialDetectionDoneRef.current = true;

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [autoDetect, biginCompanyId, getUniqueFrequencies, getMissingFrequencies, detectAccountTypes, isDetectingAccountTypes, accountTypeCacheLoadedFromSaved, accountTypeCacheLoadedFromSavedRef]);

  const getAccountTypeForService = useCallback((serviceData: any): AccountType | null => {
    if (!serviceData?.isActive) return null;

    const freqNum = getFrequencyNumber(serviceData);
    if (freqNum === null || freqNum === 0) return null;

    const cached = accountTypeCache[freqNum];
    return cached?.accountType || null;
  }, [accountTypeCache]);

  const getCacheEntryForService = useCallback((serviceData: any): AccountTypeCacheEntry | null => {
    if (!serviceData?.isActive) return null;

    const freqNum = getFrequencyNumber(serviceData);
    if (freqNum === null || freqNum === 0) return null;

    return accountTypeCache[freqNum] || null;
  }, [accountTypeCache]);

  return {
    detectAccountTypes,
    getAccountTypeForService,
    getCacheEntryForService,
    isDetecting: isDetectingAccountTypes,
    error: accountTypeDetectionError,
    isCompanyMapped: !!biginCompanyId,
  };
}

export default useAccountTypeDetection;
