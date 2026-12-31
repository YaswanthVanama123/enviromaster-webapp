

import { apiClient, ApiResponse } from '../utils/apiClient';
import type {
  AccountTypeDetectionInput,
  AccountTypeDetectionResponse,
  BatchDetectionInput,
  BatchDetectionResponse,
  ThresholdsResponse,
  AccountType,
} from '../types/accountType.types';

export type { AccountType } from '../types/accountType.types';

const BASE_PATH = '/api/account-type';
const MAP_DISTANCE_PATH = '/api/map-distance';

export interface DestinationResult {
  destination: string;
  address?: string;
  storedDistanceMiles?: number;
  mapboxDistanceMiles?: number;
  drivingTimeMinutes?: number;
  error?: string;
}

export interface MapboxDetectionResult {
  success: boolean;
  biginCompany?: string;
  routeStarCustomer?: string;
  fromAddress?: string;
  destinations?: DestinationResult[];
  accountType?: AccountType;
  shortestDrivingTime?: number | null;
  nearestDestination?: string | null;
  reason?: string;
  error?: string;
  thresholds?: {
    bread5MaxMinutes: number;
    bread15MaxMinutes: number;
  };
}

export interface FrequencyDetectionResult {
  accountType: AccountType;
  confidence: 'high' | 'low';
  reason: string;
  drivingTimeMinutes: number | null;
  nearestDestination: string | null;
  nearestDestinationAddress?: string | null;
  destinations?: DestinationResult[];
  usedFallback?: boolean;
  fallbackReason?: string;
  error?: string;
}

export interface BatchFrequencyDetectionResult {
  success: boolean;
  biginCompany?: string;
  routeStarCustomer?: string;
  fromAddress?: string;
  results?: Record<number, FrequencyDetectionResult>;
  error?: string;
  thresholds?: {
    bread5MaxMinutes: number;
    bread15MaxMinutes: number;
  };
}

export interface ManualLocation {
  formattedAddress: string;
  lat: number;
  lng: number;
}

export interface NewLocationDetectionJob {
  _id: string;
  manualLocation: ManualLocation;
  frequencies: number[];
  status: 'running' | 'completed' | 'failed';
  totalCandidates: number;
  results: Record<number, FrequencyDetectionResult> | null;
  startedAt: string | null;
  completedAt: string | null;
  error: string | null;
}

export interface NewLocationHistoryEntry {
  jobId: string;
  formattedAddress: string;
  lat: number | null;
  lng: number | null;
  totalCandidates: number;
  accountType: AccountType | null;
  nearestDestination: string | null;
  nearestDestinationAddress: string | null;
  drivingTimeMinutes: number | null;
  completedAt: string | null;
}

export const accountTypeApi = {
  
  async getThresholds(): Promise<ApiResponse<ThresholdsResponse>> {
    return apiClient.get<ThresholdsResponse>(`${BASE_PATH}/thresholds`);
  },

  async detect(input: AccountTypeDetectionInput): Promise<ApiResponse<AccountTypeDetectionResponse>> {
    return apiClient.post<AccountTypeDetectionResponse>(`${BASE_PATH}/detect`, input);
  },

  async detectBatch(locations: AccountTypeDetectionInput[]): Promise<ApiResponse<BatchDetectionResponse>> {
    const input: BatchDetectionInput = { locations };
    return apiClient.post<BatchDetectionResponse>(`${BASE_PATH}/detect-batch`, input);
  },

  async detectWithMapbox(biginCompanyId: string, frequency?: number): Promise<MapboxDetectionResult> {
    try {
      const payload: { biginCompanyId: string; frequency?: number } = { biginCompanyId };
      if (frequency !== undefined) {
        payload.frequency = frequency;
      }
      const response = await apiClient.post<MapboxDetectionResult>(
        `${MAP_DISTANCE_PATH}/detect-account-type-mapbox`,
        payload
      );
      return response.data || { success: false, error: 'No response data' };
    } catch (error) {
      console.error('Error detecting account type with Mapbox:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to detect account type'
      };
    }
  },

  async detectWithMapboxBatch(
    biginCompanyId: string | null,
    frequencies: number[],
    manualLocation?: ManualLocation
  ): Promise<BatchFrequencyDetectionResult> {
    try {
      const payload: { biginCompanyId: string | null; frequencies: number[]; manualLocation?: ManualLocation } = {
        biginCompanyId,
        frequencies,
      };
      if (manualLocation) {
        payload.manualLocation = manualLocation;
      }
      const response = await apiClient.post<BatchFrequencyDetectionResult>(
        `${MAP_DISTANCE_PATH}/detect-account-type-batch`,
        payload
      );
      return response.data || { success: false, error: 'No response data' };
    } catch (error) {
      console.error('Error detecting batch account types with Mapbox:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to detect account types'
      };
    }
  },

  async startNewLocationDetection(
    manualLocation: ManualLocation,
    frequencies: number[]
  ): Promise<{ success: boolean; jobId?: string; error?: string }> {
    try {
      const response = await apiClient.post<{ success: boolean; jobId?: string; error?: string }>(
        `${MAP_DISTANCE_PATH}/new-location/detect`,
        { manualLocation, frequencies }
      );
      return response.data || { success: false, error: 'No response data' };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to start location detection'
      };
    }
  },

  async getNewLocationDetectionStatus(jobId: string): Promise<NewLocationDetectionJob | null> {
    try {
      const response = await apiClient.get<{ success: boolean; data: NewLocationDetectionJob }>(
        `${MAP_DISTANCE_PATH}/new-location/detect/${jobId}`
      );
      return response.data?.success ? response.data.data : null;
    } catch (error) {
      console.error('Error fetching new location detection status:', error);
      return null;
    }
  },

  async getNewLocationHistory(): Promise<NewLocationHistoryEntry[]> {
    try {
      const response = await apiClient.get<{ success: boolean; data: NewLocationHistoryEntry[] }>(
        `${MAP_DISTANCE_PATH}/new-location/history`
      );
      return response.data?.data || [];
    } catch (error) {
      console.error('Error fetching new location history:', error);
      return [];
    }
  },

  async deleteNewLocationHistory(formattedAddress: string): Promise<boolean> {
    try {
      const response = await apiClient.delete<{ success: boolean }>(
        `${MAP_DISTANCE_PATH}/new-location/history`,
        { body: { formattedAddress } }
      );
      return !!response.data?.success;
    } catch (error) {
      console.error('Error deleting new location history:', error);
      return false;
    }
  },
};

export default accountTypeApi;
