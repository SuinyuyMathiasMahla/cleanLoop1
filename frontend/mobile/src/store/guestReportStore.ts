import { create } from 'zustand';
import { readSetting, writeSetting } from '@/utils/storage';

// The report codes a guest got on this phone, so nobody has to write one down to see what
// happened. Only the code, the place and the type are kept; clearing the app clears them.

export interface GuestReport {
  code: string;
  address?: string;
  type?: string;
  sentAt: string;
}

const KEY = 'cl-guest-reports';
/** SecureStore keeps about 2 KB per entry, which this many short records stay under. */
const KEEP = 8;
const ADDRESS_MAX = 60;

interface GuestReportState {
  reports: GuestReport[];
  load: () => Promise<void>;
  remember: (report: Omit<GuestReport, 'sentAt'>) => void;
  forget: (code: string) => void;
}

export const useGuestReportStore = create<GuestReportState>((set, get) => {
  const save = (reports: GuestReport[]) => {
    set({ reports });
    writeSetting(KEY, JSON.stringify(reports));
  };
  const load = async () => {
    try {
      const saved = JSON.parse((await readSetting(KEY)) ?? '[]');
      if (Array.isArray(saved)) set({ reports: saved });
    } catch {
      // Unreadable: the codes still work when typed.
    }
  };
  return {
    reports: [],
    load,
    remember: async (report) => {
      await load();
      save(
        [
          {
            ...report,
            address: report.address?.slice(0, ADDRESS_MAX),
            sentAt: new Date().toISOString(),
          },
          ...get().reports.filter((r) => r.code !== report.code),
        ].slice(0, KEEP),
      );
    },
    forget: (code) => save(get().reports.filter((r) => r.code !== code)),
  };
});
