import { create } from 'zustand';
import { useCityStore } from '@/store/cityStore';
import { reportsApi, uploadToS3 } from '@/services/api';
import { photoToSend } from '@/services/photos';
import { useAuthStore } from '@/store/authStore';

interface Report {
  reportId?: string;
  id?: string;
  type: string;
  status: string;
  address?: string;
  location?: string;
  createdAt?: string;
  updatedAt?: string;
  assignedTaskId?: string;
  [key: string]: any;
}

interface ReportStore {
  publicReports: Report[];
  publicNextKey: string | null;
  publicStatus: string | undefined;
  myReports: Report[];
  myNextKey: string | null;
  /** False until the list has arrived once, so "no reports" is never shown by guess. */
  myLoaded: boolean;
  publicLoaded: boolean;
  allReports: Report[];
  isLoading: boolean;
  isSubmitting: boolean;
  /** The stored report the last send gave back, which may have joined another one. */
  lastSent: Report | null;
  error: string | null;

  fetchPublicReports: (status?: string, append?: boolean) => Promise<void>;
  loadMorePublicReports: () => Promise<void>;
  fetchMyReports: (append?: boolean) => Promise<void>;
  loadMoreMyReports: () => Promise<void>;
  fetchAllReports: (status?: string) => Promise<void>;
  submitReport: (data: any) => Promise<string | undefined>;
  submitGuestReport: (data: any) => Promise<string>;
  clearError: () => void;
}

/** Sends the photo on its own and gives back the key a report is submitted with. */
export async function uploadReportPhoto(uri: string, guest?: boolean): Promise<string> {
  const { uri: file, contentType } = await photoToSend(uri);
  const { data } = guest
    ? await reportsApi.getGuestPresignedUpload(contentType)
    : await reportsApi.getPresignedUpload(contentType);
  await uploadToS3(data.url, file, contentType);
  return data.key;
}

/** A photo of a report; it has a key once it is on the server. */
export interface ReportPhoto {
  uri: string;
  key?: string;
}

/**
 * Uploads the photos that are not there yet, one after the other so a weak connection
 * finishes some of them. Each key is written on its photo, so a later try skips it.
 */
async function sendPhotos(photos: ReportPhoto[] = [], guest?: boolean): Promise<string[]> {
  const keys: string[] = [];
  for (const photo of photos) {
    photo.key ??= await uploadReportPhoto(photo.uri, guest);
    keys.push(photo.key);
  }
  return keys;
}

export const useReportStore = create<ReportStore>((set, get) => ({
  publicReports: [],
  publicNextKey: null,
  publicStatus: undefined,
  myReports: [],
  myNextKey: null,
  myLoaded: false,
  publicLoaded: false,
  allReports: [],
  isLoading: false,
  isSubmitting: false,
  lastSent: null,
  error: null,

  fetchPublicReports: async (status, append = false) => {
    const { cityId } = useCityStore.getState();
    set({ isLoading: true, error: null });
    try {
      const selectedStatus = append ? get().publicStatus : status;
      const response = await reportsApi.getPublic(
        50,
        append ? (get().publicNextKey ?? undefined) : undefined,
        selectedStatus,
        !!useAuthStore.getState().user,
        cityId,
      );
      // Another city was chosen while this one loaded
      if (cityId !== useCityStore.getState().cityId) return;
      set((state) => ({
        publicReports: append
          ? [...state.publicReports, ...(response.data.reports ?? [])]
          : (response.data.reports ?? []),
        publicNextKey: response.data.nextKey ?? null,
        publicLoaded: true,
        publicStatus: selectedStatus,
      }));
    } catch (err: any) {
      set({ error: err.message ?? 'Failed to fetch reports' });
    } finally {
      set({ isLoading: false });
    }
  },

  loadMorePublicReports: async () => {
    const { publicNextKey, publicStatus, isLoading } = get();
    if (publicNextKey && !isLoading) await get().fetchPublicReports(publicStatus, true);
  },

  fetchMyReports: async (append = false) => {
    set({ isLoading: true, error: null });
    try {
      const response = await reportsApi.getMine(
        append ? (get().myNextKey ?? undefined) : undefined,
      );
      set((state) => ({
        myReports: append
          ? [...state.myReports, ...(response.data.reports ?? [])]
          : (response.data.reports ?? []),
        myNextKey: response.data.nextKey ?? null,
        myLoaded: true,
      }));
    } catch (err: any) {
      set({ error: err.message ?? 'Failed to fetch reports' });
    } finally {
      set({ isLoading: false });
    }
  },

  loadMoreMyReports: async () => {
    const { myNextKey, isLoading } = get();
    if (myNextKey && !isLoading) await get().fetchMyReports(true);
  },

  fetchAllReports: async (status?: string) => {
    set({ isLoading: true, error: null });
    try {
      const response = await reportsApi.getAll(status);
      set({ allReports: response.data.reports ?? [] });
    } catch (err: any) {
      set({ error: err.message ?? 'Failed to fetch reports' });
    } finally {
      set({ isLoading: false });
    }
  },

  submitReport: async (data: any) => {
    set({ isSubmitting: true, error: null });
    try {
      const photoKeys = await sendPhotos(data.photos);
      const response = await reportsApi.submit({
        type: data.type,
        lat: data.latitude,
        lng: data.longitude,
        locationSource: data.locationSource,
        locationPrecision: data.locationPrecision,
        address: data.address,
        description: data.description,
        photoKeys,
        clientKey: data.clientKey,
        sameAs: data.sameAs,
      });
      set({ lastSent: response.data?.report ?? null });
      return response.data?.report?.reportId;
    } catch (err: any) {
      set({ error: err.message ?? 'Failed to submit report' });
      throw err;
    } finally {
      set({ isSubmitting: false });
    }
  },

  submitGuestReport: async (data: any) => {
    set({ isSubmitting: true, error: null });
    try {
      const photoKeys = await sendPhotos(data.photos, true);
      const response = await reportsApi.submitGuest({
        type: data.type,
        lat: data.latitude,
        lng: data.longitude,
        locationSource: data.locationSource,
        locationPrecision: data.locationPrecision,
        address: data.address,
        description: data.description,
        photoKeys,
        guestName: data.guestName,
        guestPhone: data.guestPhone,
        clientKey: data.clientKey,
        sameAs: data.sameAs,
      });
      set({ lastSent: response.data?.report ?? null });
      // Guests keep the short tracking code; older API versions only give the ID
      return response.data.report.trackingCode ?? response.data.report.reportId;
    } catch (err: any) {
      set({ error: err.message ?? 'Failed to submit report' });
      throw err;
    } finally {
      set({ isSubmitting: false });
    }
  },

  clearError: () => set({ error: null }),
}));

// The feed belongs to one city: choosing another empties it and asks again
useCityStore.subscribe(({ cityId }, before) => {
  if (cityId === before.cityId) return;
  useReportStore.setState({ publicReports: [], publicNextKey: null, publicLoaded: false });
  if (cityId) useReportStore.getState().fetchPublicReports();
});
