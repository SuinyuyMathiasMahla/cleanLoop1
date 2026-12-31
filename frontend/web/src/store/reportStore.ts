import { create } from 'zustand';
import { reportsApi } from '../services/api';
import { dayEdge, fetchAll, fetchPage } from '../utils/paging';

export type ReportStatus = 'pending' | 'assigned' | 'in_progress' | 'resolved';
export type ReportType = 'overflow' | 'dumping';

export const PRIORITIES = ['urgent', 'high', 'medium', 'low'] as const;
export type Priority = (typeof PRIORITIES)[number];

export interface Report {
  reportId: string;
  type: ReportType;
  address: string;
  description: string;
  status: ReportStatus;
  lat: number;
  lng: number;
  /** With `area`, `lat` and `lng` are only the middle of the area named. */
  locationPrecision?: 'exact' | 'area';
  /** The first of `photoUrls`, for lists. */
  photoUrl?: string;
  photoUrls?: string[];
  // Display name from the reports API; the submitter's ID and contact details are never returned
  submitterName?: string;
  assignedTo?: string; // legacy field, kept for backwards compatibility
  assignedCrewId?: string;
  assignedCrewName?: string;
  assignedTaskId?: string;
  assignedDistanceKm?: number;
  createdAt: string;
  updatedAt: string;
  ward?: string;
  trackingCode?: string | null;
  /** How many reports the place has, this one included. */
  siteReports?: number;
  /** The reports grouped with this one, oldest first; only when one report is read. */
  repeats?: Report[];
  /** Other open reports close by, for merging; only when one report is read. */
  nearby?: (Report & { metres: number })[];
  priority?: Priority;
  /** True when enough people reported the place to raise its priority. */
  priorityRaised?: boolean;
}

export interface ReportFilters {
  status?: string;
  type?: string;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  page: number;
  limit: number;
}

interface ReportState {
  /** Every report, for the Board, the task form and the waiting count. */
  reports: Report[];
  isLoading: boolean;
  error: string | null;
  /** The page the Reports screen shows, through its filters. */
  list: Report[];
  /** Where each page starts, by page number less one; the last entry is the next page. */
  cursors: (string | undefined)[];
  listLoading: boolean;
  listError: string | null;
  filters: ReportFilters;
  selectedReport: Report | null;
  fetchReports: () => Promise<void>;
  fetchList: () => Promise<void>;
  /** Every report the filters let through, not only the page on screen. */
  fetchMatching: () => Promise<Report[]>;
  fetchReport: (id: string) => Promise<void>;
  reopenReport: (id: string, reason: string) => Promise<void>;
  /** One report with what is grouped with it and what is near it. */
  readReport: (id: string) => Promise<Report>;
  /** Gives a report that names only its area its spot on the map. */
  placeReport: (id: string, lat: number, lng: number) => Promise<void>;
  /** Makes a grouped report one of its own. */
  separateReport: (id: string) => Promise<void>;
  /** Merges two reports of one place and gives back the ID of the one that stays. */
  mergeReports: (id: string, otherId: string) => Promise<string>;
  deleteReport: (id: string) => Promise<void>;
  setFilters: (filters: Partial<ReportFilters>) => void;
  setSelectedReport: (report: Report | null) => void;
}

const query = ({ status, type, search, dateFrom, dateTo }: ReportFilters) => ({
  ...(status ? { status } : {}),
  ...(type ? { type } : {}),
  ...(search ? { search } : {}),
  ...(dateFrom ? { dateFrom: dayEdge(dateFrom, 'start') } : {}),
  ...(dateTo ? { dateTo: dayEdge(dateTo, 'end') } : {}),
});

// Typing fires several searches; only the last one may fill the list.
let latestList = 0;

export const useReportStore = create<ReportState>((set, get) => ({
  reports: [],
  isLoading: false,
  error: null,
  list: [],
  cursors: [undefined],
  listLoading: false,
  listError: null,
  selectedReport: null,
  filters: { page: 1, limit: 20 },

  fetchReports: async () => {
    set({ isLoading: true, error: null });
    try {
      set({ reports: await fetchAll<Report>(reportsApi.list, 'reports'), isLoading: false });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to fetch reports',
        isLoading: false,
      });
    }
  },

  fetchList: async () => {
    const request = ++latestList;
    const { filters, cursors } = get();
    const { page, limit } = filters;
    set({ listLoading: true, listError: null });
    try {
      const { items, next } = await fetchPage<Report>(
        reportsApi.list,
        'reports',
        query(filters),
        limit,
        cursors[page - 1],
      );
      if (request !== latestList) return;
      set({
        list: items,
        cursors: [...cursors.slice(0, page), ...(next ? [next] : [])],
        listLoading: false,
      });
    } catch (err) {
      if (request !== latestList) return;
      set({
        list: [],
        listError: err instanceof Error ? err.message : 'Failed to fetch reports',
        listLoading: false,
      });
    }
  },

  fetchMatching: () => fetchAll<Report>(reportsApi.list, 'reports', query(get().filters)),

  fetchReport: async (id: string) => {
    try {
      const res = await reportsApi.get(id);
      set({ selectedReport: res.data });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to fetch report' });
    }
  },

  reopenReport: async (id: string, reason: string) => {
    await reportsApi.reopen(id, reason);
    const reopen = (r: Report): Report =>
      r.reportId === id
        ? {
            ...r,
            status: 'pending',
            assignedTo: undefined,
            assignedCrewId: undefined,
            assignedCrewName: undefined,
            assignedTaskId: undefined,
          }
        : r;
    set((state) => ({ reports: state.reports.map(reopen), list: state.list.map(reopen) }));
  },

  readReport: async (id: string) => (await reportsApi.get(id)).data.report,

  placeReport: async (id: string, lat: number, lng: number) => {
    await reportsApi.place(id, lat, lng);
    await get().fetchList();
  },

  separateReport: async (id: string) => {
    await reportsApi.separate(id);
    // The separated report belongs in the list now, and its place has one fewer
    await get().fetchList();
  },

  mergeReports: async (id: string, otherId: string) => {
    const { data } = await reportsApi.merge(id, otherId);
    await get().fetchList();
    return data.siteId;
  },

  deleteReport: async (id: string) => {
    try {
      await reportsApi.delete(id);
      set((state) => ({
        reports: state.reports.filter((report) => report.reportId !== id),
        list: state.list.filter((report) => report.reportId !== id),
        selectedReport: state.selectedReport?.reportId === id ? null : state.selectedReport,
      }));
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to delete report and image' });
      throw err;
    }
  },

  setFilters: (filters: Partial<ReportFilters>) => {
    set((state) => ({
      filters: { ...state.filters, ...filters, page: filters.page ?? 1 },
      // Another filter is another list, with its own page positions.
      ...(filters.page === undefined ? { cursors: [undefined] } : {}),
    }));
  },

  setSelectedReport: (report: Report | null) => set({ selectedReport: report }),
}));
