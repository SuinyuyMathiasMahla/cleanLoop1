import { create } from 'zustand';
import { reportsApi } from '../services/api';
import { dayEdge, fetchAll, fetchPage } from '../utils/paging';

export type ReportStatus = 'pending' | 'assigned' | 'in_progress' | 'resolved';
export type ReportType = 'overflow' | 'dumping';

export interface Report {
  reportId: string;
  type: ReportType;
  address: string;
  description: string;
  status: ReportStatus;
  lat: number;
  lng: number;
  photoUrl?: string;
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
  fetchReport: (id: string) => Promise<void>;
  updateStatus: (id: string, status: ReportStatus) => Promise<void>;
  deleteReport: (id: string) => Promise<void>;
  setFilters: (filters: Partial<ReportFilters>) => void;
  setSelectedReport: (report: Report | null) => void;
}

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
    const { page, limit, status, type, search, dateFrom, dateTo } = filters;
    set({ listLoading: true, listError: null });
    try {
      const { items, next } = await fetchPage<Report>(
        reportsApi.list,
        'reports',
        {
          ...(status ? { status } : {}),
          ...(type ? { type } : {}),
          ...(search ? { search } : {}),
          ...(dateFrom ? { dateFrom: dayEdge(dateFrom, 'start') } : {}),
          ...(dateTo ? { dateTo: dayEdge(dateTo, 'end') } : {}),
        },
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

  fetchReport: async (id: string) => {
    try {
      const res = await reportsApi.get(id);
      set({ selectedReport: res.data });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to fetch report' });
    }
  },

  updateStatus: async (id: string, status: ReportStatus) => {
    try {
      await reportsApi.updateStatus(id, status);
      set((state) => ({
        reports: state.reports.map((r) => (r.reportId === id ? { ...r, status } : r)),
        list: state.list.map((r) => (r.reportId === id ? { ...r, status } : r)),
        selectedReport:
          state.selectedReport?.reportId === id
            ? { ...state.selectedReport, status }
            : state.selectedReport,
      }));
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to update status' });
      throw err;
    }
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
