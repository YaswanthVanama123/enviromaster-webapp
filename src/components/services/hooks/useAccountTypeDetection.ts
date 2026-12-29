import { useCallback, useEffect, useRef, useState } from 'react';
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

  detectingMessage: string | null;

  error: string | null;

  isCompanyMapped: boolean;
}

const NEW_LOCATION_POLL_MS = 2500;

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

  const newLocationPollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [newLocationMessage, setNewLocationMessage] = useState<string | null>(null);

  const jobStorageKey = agreementId ? `em-new-location-job:${agreementId}` : null;

  useEffect(() => {
    return () => {
      if (newLocationPollRef.current) clearInterval(newLocationPollRef.current);
    };
  }, []);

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

  const applyDetectionResults = useCallback((results: Record<number, FrequencyDetectionResult>) => {
    const updatedCache: Record<number, AccountTypeCacheEntry> = { ...accountTypeCache };

    Object.entries(results).forEach(([freqKey, detection]) => {
      const freqNum = parseInt(freqKey, 10);
      const entry: AccountTypeCacheEntry = {
        accountType: detection.accountType,
        confidence: detection.confidence,
        reason: detection.reason,
        drivingTimeMinutes: detection.drivingTimeMinutes,
        nearestDestination: detection.nearestDestination,
        nearestDestinationAddress: detection.nearestDestinationAddress,
        cachedAt: Date.now(),
        usedFallback: detection.usedFallback,
        fallbackReason: detection.fallbackReason,
      };

      setAccountTypeForFrequency(freqNum, entry);
      updatedCache[freqNum] = entry;
      console.log(`[ACCOUNT-TYPE] Cached freq ${freqNum}: ${detection.accountType}`);
    });

    if (agreementId && Object.keys(updatedCache).length > 0) {
      pdfApi.saveAccountTypeCache(agreementId, updatedCache).catch((saveErr) => {
        console.error('[ACCOUNT-TYPE] Failed to save cache to backend:', saveErr);
      });
    }
  }, [accountTypeCache, agreementId, setAccountTypeForFrequency]);

  const pollNewLocationJob = useCallback((jobId: string) => {
    if (newLocationPollRef.current) clearInterval(newLocationPollRef.current);

    newLocationPollRef.current = setInterval(async () => {
      const job = await accountTypeApi.getNewLocationDetectionStatus(jobId);
      if (!job) return;

      if (job.status === 'running') {
        setNewLocationMessage(
          job.totalCandidates > 0
            ? `Comparing driving time to ${job.totalCandidates} existing customers…`
            : 'Looking up existing customers near the new location…'
        );
        return;
      }

      if (newLocationPollRef.current) {
        clearInterval(newLocationPollRef.current);
        newLocationPollRef.current = null;
      }
      setIsDetectingAccountTypes(false);
      setNewLocationMessage(null);
      if (jobStorageKey) localStorage.removeItem(jobStorageKey);

      if (job.status === 'completed' && job.results) {
        applyDetectionResults(job.results);
      } else {
        setAccountTypeDetectionError(job.error || 'Failed to calculate commission for the new location');
      }
    }, NEW_LOCATION_POLL_MS);
  }, [applyDetectionResults, jobStorageKey, setAccountTypeDetectionError, setIsDetectingAccountTypes]);

  useEffect(() => {
    if (!jobStorageKey || !alternateLocation) return;
    const existingJobId = localStorage.getItem(jobStorageKey);
    if (existingJobId) {
      setIsDetectingAccountTypes(true);
      setNewLocationMessage('Resuming location scan…');
      pollNewLocationJob(existingJobId);
    }
  }, [jobStorageKey, alternateLocation, pollNewLocationJob, setIsDetectingAccountTypes]);

  const detectAccountTypes = useCallback(async () => {
    if (!biginCompanyId && !alternateLocation) {
      console.log('[ACCOUNT-TYPE] No biginCompanyId or alternateLocation, skipping detection');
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

    if (alternateLocation) {
      setNewLocationMessage('Starting location scan…');
      try {
        const start = await accountTypeApi.startNewLocationDetection(alternateLocation, missingFrequencies);
        if (!start.success || !start.jobId) {
          setIsDetectingAccountTypes(false);
          setNewLocationMessage(null);
          setAccountTypeDetectionError(start.error || 'Failed to start location detection');
          return;
        }
        if (jobStorageKey) localStorage.setItem(jobStorageKey, start.jobId);
        pollNewLocationJob(start.jobId);
      } catch (err) {
        setIsDetectingAccountTypes(false);
        setNewLocationMessage(null);
        setAccountTypeDetectionError(err instanceof Error ? err.message : 'Failed to start location detection');
      }
      return;
    }

    try {
      const result = await accountTypeApi.detectWithMapboxBatch(biginCompanyId, missingFrequencies);

      if (!result.success) {
        setAccountTypeDetectionError(result.error || 'Failed to detect account types');
        console.error('[ACCOUNT-TYPE] Detection failed:', result.error);
        return;
      }

      if (result.results) {
        applyDetectionResults(result.results);
      }

      console.log('[ACCOUNT-TYPE] Detection complete, thresholds:', result.thresholds);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Unknown error during detection';
      setAccountTypeDetectionError(errorMsg);
      console.error('[ACCOUNT-TYPE] Detection error:', err);
    } finally {
      setIsDetectingAccountTypes(false);
    }
  }, [biginCompanyId, alternateLocation, getMissingFrequencies, applyDetectionResults, jobStorageKey, pollNewLocationJob, setIsDetectingAccountTypes, setAccountTypeDetectionError]);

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
    if (!autoDetect || (!biginCompanyId && !alternateLocation) || isDetectingAccountTypes) {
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
  }, [autoDetect, biginCompanyId, alternateLocation, getUniqueFrequencies, getMissingFrequencies, detectAccountTypes, isDetectingAccountTypes, accountTypeCacheLoadedFromSaved, accountTypeCacheLoadedFromSavedRef]);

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
    detectingMessage: newLocationMessage,
    error: accountTypeDetectionError,
    isCompanyMapped: !!biginCompanyId,
  };
}

export default useAccountTypeDetection;
