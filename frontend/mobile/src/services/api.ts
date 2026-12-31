import type { City } from '@/utils/areas';
import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { refreshTokens } from './cognito';

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? '';

export const api = axios.create({
  baseURL: API_URL,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

const isWeb = Platform.OS === 'web';

async function storageGet(key: string): Promise<string | null> {
  if (isWeb) return localStorage.getItem(key);
  return SecureStore.getItemAsync(key);
}

async function storageSet(key: string, value: string): Promise<void> {
  if (isWeb) {
    localStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function storageDelete(key: string): Promise<void> {
  if (isWeb) {
    localStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (value: string) => void;
  reject: (reason: unknown) => void;
}> = [];

function processQueue(error: unknown, token: string | null) {
  failedQueue.forEach(({ resolve, reject }) => {
    if (error) reject(error);
    else resolve(token!);
  });
  failedQueue = [];
}

api.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    const url = config.url ?? '';
    const isS3 = url.startsWith('https://') && url.includes('.amazonaws.com');
    if (!isS3) {
      const idToken = await storageGet('idToken');
      if (idToken) config.headers.Authorization = `Bearer ${idToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    if (error.response?.status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((token) => {
          originalRequest.headers.Authorization = `Bearer ${token}`;
          return api(originalRequest);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const storedRefreshToken = await storageGet('refreshToken');
        if (!storedRefreshToken) throw new Error('No refresh token available');

        const tokens = await refreshTokens(storedRefreshToken);
        await storageSet('idToken', tokens.idToken);
        await storageSet('accessToken', tokens.accessToken);
        if (tokens.refreshToken) await storageSet('refreshToken', tokens.refreshToken);

        processQueue(null, tokens.idToken);
        originalRequest.headers.Authorization = `Bearer ${tokens.idToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        await storageDelete('idToken');
        await storageDelete('accessToken');
        await storageDelete('refreshToken');
        await storageDelete('user');
        return Promise.reject(new AuthExpiredError());
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  },
);

export class AuthExpiredError extends Error {
  constructor() {
    super('Session expired. Please sign in again.');
    this.name = 'AuthExpiredError';
  }
}

export function getApiErrorMessage(error: unknown): string {
  if (error instanceof AuthExpiredError) return error.message;
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string; error?: string } | undefined;
    if (data?.message) return data.message;
    if (data?.error) return data.error;
    if (error.response?.status === 404) return 'Resource not found.';
    if (error.response?.status === 403) return 'You do not have permission to do this.';
    if (error.response?.status === 422) return 'Invalid data submitted.';
    if (error.response?.status === 500) return 'Server error. Please try again later.';
    if (error.code === 'ECONNABORTED') return 'Request timed out. Check your connection.';
    if (error.code === 'ERR_NETWORK') return 'No internet connection.';
  }
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Please try again.';
}

export async function uploadToS3(
  presignedUrl: string,
  localUri: string,
  contentType: string,
): Promise<void> {
  // React Native's XMLHttpRequest reads a file from a { uri, type, name } object, but a
  // browser would send that object as the text "[object Object]". On web, read the
  // local (blob: or data:) URI into a Blob and send the bytes instead.
  const body: unknown = isWeb
    ? await (await fetch(localUri)).blob()
    : { uri: localUri, type: contentType, name: 'upload' };

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', presignedUrl);
    xhr.setRequestHeader('Content-Type', contentType);

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`S3 upload failed (${xhr.status}): ${xhr.responseText}`));
      }
    };

    xhr.onerror = () => reject(new Error('S3 upload network error'));
    xhr.ontimeout = () => reject(new Error('S3 upload timed out'));

    xhr.send(body as any);
  });
}

// ---------- Reports ----------

export interface ReportPayload {
  type: 'overflow_bin' | 'illegal_dumping';
  lat: number;
  lng: number;
  locationSource?: 'gps' | 'manual';
  /** With `area`, `lat` and `lng` are the middle of an area. */
  locationPrecision?: 'exact' | 'area';
  address?: string;
  description?: string;
  photoKeys?: string[];
  guestName?: string;
  guestPhone?: string;
  /** Made once per report and sent on every try, so a retry never stores it twice. */
  clientKey?: string;
  /** "Me too": the open report this one repeats, which needs no photo. */
  sameAs?: string;
}

/** When the report reached each step; null for a step not reached or not known. */
export interface ReportSteps {
  reported: string | null;
  assigned: string | null;
  onSite: string | null;
  cleaned: string | null;
}

export interface ReportStatusView {
  reportId: string;
  trackingCode?: string | null;
  status: Report['status'];
  steps?: ReportSteps;
  crewName?: string | null;
  /** How many reports the place has, this one included. */
  siteReports?: number;
  updatedAt: string;
}

export interface Report {
  reportId: string;
  type: 'overflow' | 'dumping';
  address: string;
  lat: number;
  lng: number;
  ward?: string | null;
  /** Six characters guests type to check a report; null for older reports. */
  trackingCode?: string | null;
  description?: string;
  photoKey?: string;
  status: 'pending' | 'assigned' | 'in_progress' | 'resolved';
  steps?: ReportSteps;
  /** The crew lead's first name, once someone is on the way. */
  crewName?: string | null;
  createdAt: string;
  updatedAt: string;
  submittedBy?: string;
  assignedTaskId?: string;
  submitterName?: string;
  /** The first of `photoUrls`, for lists. */
  photoUrl?: string;
  photoUrls?: string[];
  evidencePhotoUrls?: string[];
  completedAt?: string | null;
  /** The report this one was grouped with, whose progress it shows. */
  siteId?: string | null;
  siteReports?: number;
}

/** Asking whether a place is known must never hold up a report. */
const NEARBY_TIMEOUT_MS = 4000;

/** The cities served; asked before anyone has an account. */
export const citiesApi = {
  list: () => api.get<{ cities: City[] }>('/cities'),
};

export const reportsApi = {
  /** The open report a new one here would be grouped with, or null. */
  getNearby: (type: ReportPayload['type'], lat: number, lng: number) =>
    api.get<{ report: Report | null }>('/reports/nearby', {
      params: { type, lat, lng },
      timeout: NEARBY_TIMEOUT_MS,
    }),

  submitGuest: (payload: ReportPayload) => api.post<{ report: Report }>('/reports/guest', payload),

  submit: (payload: ReportPayload) => api.post<{ report: Report }>('/reports', payload),

  getPublic: (
    limit = 50,
    lastKey?: string,
    status?: string,
    authenticated = false,
    city?: string | null,
  ) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (lastKey) params.set('lastKey', lastKey);
    if (status) params.set('status', status);
    if (city) params.set('city', city);
    const path = authenticated ? '/reports/public/authenticated' : '/reports/public';
    return api.get<{ reports: Report[]; nextKey?: string | null }>(`${path}?${params}`);
  },

  getMine: (lastKey?: string, limit = 20) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (lastKey) params.set('lastKey', lastKey);
    return api.get<{ reports: Report[]; nextKey?: string | null }>(`/reports/mine?${params}`);
  },

  getById: (id: string) => api.get<{ report: Report }>(`/reports/${id}`),

  getAll: (status?: string, limit = 500) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (status) params.set('status', status);
    return api.get<{ reports: Report[] }>(`/reports?${params}`);
  },

  /** By report ID or tracking code. */
  checkStatus: (idOrCode: string) =>
    api.get<ReportStatusView>(`/reports/${encodeURIComponent(idOrCode.trim())}/status`),

  getPresignedUpload: (contentType = 'image/jpeg') =>
    api.get<{ url: string; key: string }>(
      `/reports/presigned-upload?contentType=${encodeURIComponent(contentType)}`,
    ),

  getGuestPresignedUpload: (contentType = 'image/jpeg') =>
    api.get<{ url: string; key: string }>(
      `/reports/guest/presigned-upload?contentType=${encodeURIComponent(contentType)}`,
    ),
};

// ---------- Tasks ----------

export interface Task {
  taskId: string;
  id?: string;
  title: string;
  description?: string;
  status: 'scheduled' | 'assigned' | 'pending' | 'in_progress' | 'completed' | 'cancelled';
  scheduledAt: string;
  dueAt?: string;
  reportIds: string[];
  crewIds: string[];
  crewLeadId?: string;
  addresses: string[];
  notes?: string;
  evidencePhotoKeys?: string[];
  priority?: 'urgent' | 'high' | 'medium' | 'low';
  crewRoster?: { userId: string; name: string; isLead: boolean }[];
  companionAttendance?: { userId: string; name: string; present: boolean; markedAt: string }[];
}

export interface CompanionAttendanceInput {
  userId: string;
  present: boolean;
}

export const tasksApi = {
  getAll: () => api.get<{ tasks: Task[] }>('/tasks'),

  getById: (id: string) => api.get<{ task: Task }>(`/tasks/${id}`),

  updateStatus: (
    id: string,
    status: string,
    evidencePhotoKeys?: string[],
    companionAttendance?: CompanionAttendanceInput[],
  ) =>
    api.patch<{ taskId: string; status: string }>(`/tasks/${id}/status`, {
      status,
      ...(evidencePhotoKeys ? { evidencePhotoKeys } : {}),
      ...(companionAttendance ? { companionAttendance } : {}),
    }),

  getEvidenceUploadUrl: (id: string, contentType = 'image/jpeg', filename = 'evidence.jpg') =>
    api.get<{ url: string; key: string }>(
      `/tasks/${id}/evidence-upload?contentType=${encodeURIComponent(contentType)}&filename=${encodeURIComponent(filename)}`,
    ),

  getEvidencePhotos: (id: string) =>
    api.get<{ photos: { url: string; key: string }[] }>(`/tasks/${id}/evidence-photos`),

  deleteEvidencePhoto: (id: string, key: string) =>
    api.delete(`/tasks/${id}/evidence-photos`, { data: { key } }),
};

// ---------- Notifications ----------

export interface Notification {
  notificationId?: string;
  id: string;
  type:
    | 'task_assigned'
    | 'task_updated'
    | 'report_new'
    | 'report_resolved'
    | 'task_overdue'
    | 'general';
  title: string;
  body: string;
  read: boolean;
  reportId?: string;
  taskId?: string;
  createdAt: string;
}

export const notificationsApi = {
  getAll: () =>
    api.get<{ data?: Notification[]; notifications?: Notification[]; items?: Notification[] }>(
      '/notifications',
    ),
  markRead: (id: string) => api.patch(`/notifications/${id}/read`),
  markAllRead: () => api.post('/notifications/read-all'),
  delete: (id: string) => api.delete(`/notifications/${id}`),
  registerPushToken: (expoPushToken: string) =>
    api.post('/notifications/register-push-token', { expoPushToken }),
};

// ---------- Profile ----------

/** Missing means on. community: pushes about the citizen's own reports. tasks: crew task pushes. */
export interface AlertPrefs {
  community: boolean;
  tasks: boolean;
}

export interface Profile {
  userId: string;
  email: string;
  name: string;
  phone: string;
  role: string;
  language?: 'en' | 'fr';
  alerts?: AlertPrefs;
}

export interface ProfileUpdatePayload {
  name?: string;
  phone?: string;
  language?: 'en' | 'fr';
  alerts?: Partial<AlertPrefs>;
}

export const profileApi = {
  get: () => api.get<Profile>('/profile'),
  update: (payload: ProfileUpdatePayload) => api.patch<Profile>('/profile', payload),
  /** Citizens only: removes the sign-in and profile; reports stay without the name. */
  remove: () => api.delete<{ deleted: boolean; reportsKept: number }>('/profile'),
};
