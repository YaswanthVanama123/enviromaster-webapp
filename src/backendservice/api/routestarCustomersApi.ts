

import { apiClient } from '../utils/apiClient';

export interface RouteStarCustomer {
  _id: string;
  routeStarId: string;
  name: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
  phone: string;
  email: string;
  company: string;
  accountNumber: string | null;
  accountNumberFetchedAt: string | null;
  isActive: boolean;
  isPaperless: boolean;
  grouping: string;
  onRoute: string;
  createdInRouteStar: string;
  account: string;
  salesRep: string;
  customerType: string;
  balance: number;
  detailUrl: string;
  lastSyncedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerSyncStatus {
  isRunning: boolean;
  lastSyncAt: string | null;
  lastSyncResult: 'success' | 'partial' | 'failed' | null;
  progress: number;
  message: string;
  totalCustomers: number;
}

export interface CustomerStats {
  total: number;
  active: number;
  inactive: number;
  uniqueCities: number;
  uniqueStates: number;
  recentlyAdded: number;
  states: string[];
}

export interface AccountSyncStatus {
  isRunning: boolean;
  lastSyncAt: string | null;
  lastSyncResult: 'success' | 'failed' | null;
  progress: number;
  message: string;
  total: number;
  fetched: number;
  remaining: number;
}

export interface CustomerSyncJob {
  _id: string;
  status: 'running' | 'success' | 'partial' | 'failed';
  startedBy: string;
  startedAt: string | null;
  completedAt: string | null;
  readCount: number;
  savedCount: number;
  skippedCount: number;
  mappedCount: number;
  distanceBackfillTotal: number;
  message: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
}

const BASE_PATH = '/api/routestar-customers';

export const routestarCustomersApi = {
  
  async getAll(params?: {
    search?: string;
    city?: string;
    state?: string;
    isActive?: boolean;
    limit?: number;
    skip?: number;
  }): Promise<{
    data: RouteStarCustomer[];
    pagination: { total: number; limit: number; skip: number; hasMore: boolean };
  } | null> {
    try {
      const queryParams = new URLSearchParams();
      if (params?.search) queryParams.set('search', params.search);
      if (params?.city) queryParams.set('city', params.city);
      if (params?.state) queryParams.set('state', params.state);
      if (params?.isActive !== undefined) queryParams.set('isActive', String(params.isActive));
      if (params?.limit) queryParams.set('limit', String(params.limit));
      if (params?.skip) queryParams.set('skip', String(params.skip));

      const response = await apiClient.get<{
        success: boolean;
        data: RouteStarCustomer[];
        pagination: { total: number; limit: number; skip: number; hasMore: boolean };
      }>(`${BASE_PATH}?${queryParams.toString()}`);

      const result = response.data;
      return result?.success ? { data: result.data, pagination: result.pagination } : null;
    } catch (error) {
      console.error('Error fetching customers:', error);
      return null;
    }
  },

  async getById(id: string): Promise<RouteStarCustomer | null> {
    try {
      const response = await apiClient.get<{ success: boolean; data: RouteStarCustomer }>(
        `${BASE_PATH}/${id}`
      );
      const result = response.data;
      return result?.success ? result.data : null;
    } catch (error) {
      console.error('Error fetching customer:', error);
      return null;
    }
  },

  async getSyncStatus(): Promise<CustomerSyncStatus | null> {
    try {
      const response = await apiClient.get<{ success: boolean; data: CustomerSyncStatus }>(
        `${BASE_PATH}/sync/status`
      );
      const result = response.data;
      return result?.success ? result.data : null;
    } catch (error) {
      console.error('Error fetching sync status:', error);
      return null;
    }
  },

  async startSync(): Promise<{ success: boolean; message: string } | null> {
    try {
      const response = await apiClient.post<{ success: boolean; message: string }>(
        `${BASE_PATH}/sync/start`,
        {}
      );
      const result = response.data;
      return result?.success ? result : null;
    } catch (error) {
      console.error('Error starting sync:', error);
      return null;
    }
  },

  async getStats(): Promise<CustomerStats | null> {
    try {
      const response = await apiClient.get<{ success: boolean; data: CustomerStats }>(
        `${BASE_PATH}/stats`
      );
      const result = response.data;
      return result?.success ? result.data : null;
    } catch (error) {
      console.error('Error fetching stats:', error);
      return null;
    }
  },

  async fetchAccountNumber(
    id: string
  ): Promise<{ _id: string; routeStarId: string; accountNumber: string | null } | null> {
    try {
      const response = await apiClient.post<{
        success: boolean;
        data: { _id: string; routeStarId: string; accountNumber: string | null };
      }>(`${BASE_PATH}/${id}/account-number`, {});
      const result = response.data;
      return result?.success ? result.data : null;
    } catch (error) {
      console.error('Error fetching account number:', error);
      return null;
    }
  },

  async getAccountSyncStatus(): Promise<AccountSyncStatus | null> {
    try {
      const response = await apiClient.get<{ success: boolean; data: AccountSyncStatus }>(
        `${BASE_PATH}/sync/account-numbers/status`
      );
      const result = response.data;
      return result?.success ? result.data : null;
    } catch (error) {
      console.error('Error fetching account sync status:', error);
      return null;
    }
  },

  async startAccountSync(): Promise<{ success: boolean; message: string; total?: number; remaining?: number } | null> {
    try {
      const response = await apiClient.post<{ success: boolean; message: string; total?: number; remaining?: number }>(
        `${BASE_PATH}/sync/account-numbers/start`,
        {}
      );
      const result = response.data;
      return result?.success ? result : null;
    } catch (error) {
      console.error('Error starting account sync:', error);
      return null;
    }
  },

  async getSyncHistory(): Promise<CustomerSyncJob[]> {
    try {
      const response = await apiClient.get<{ success: boolean; data: CustomerSyncJob[] }>(
        `${BASE_PATH}/sync/history`
      );
      return response.data?.data || [];
    } catch (error) {
      console.error('Error fetching customer sync history:', error);
      return [];
    }
  },
};

export default routestarCustomersApi;
