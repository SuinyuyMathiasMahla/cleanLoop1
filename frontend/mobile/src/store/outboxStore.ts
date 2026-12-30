import { Platform } from 'react-native';
import { create } from 'zustand';
import * as Notifications from 'expo-notifications';
import { Directory, File, Paths } from 'expo-file-system';
import { useAuthStore } from '@/store/authStore';
import { useGuestReportStore } from './guestReportStore';
import { ReportPhoto, useReportStore } from '@/store/reportStore';
import { t } from '@/i18n';

// Reports made without signal. When sending fails because the phone is offline (or the
// server is down), the report is kept here with its photos and sent again on its own
// when the connection comes back (see useOutboxSync). Nothing is lost if the app closes:
// on phones the list and photos live in the app's document folder, which the system
// does not clear. The web preview keeps the list in localStorage, and photos only
// until the tab reloads.

export type ReportKind = 'citizen' | 'guest';

export interface QueuedPayload {
  type: string;
  latitude?: number | null;
  longitude?: number | null;
  locationSource?: 'gps' | 'manual';
  locationPrecision?: 'exact' | 'area';
  address?: string;
  description?: string;
  guestName?: string;
  guestPhone?: string;
  /** From the first try, which may have reached the server before the connection dropped. */
  clientKey?: string;
  /** Set when the person said "me too", so there is no photo to send. */
  sameAs?: string;
}

export interface QueuedReport {
  id: string;
  kind: ReportKind;
  /** The citizen who made it; their report is only sent while they are signed in. */
  ownerId?: string;
  payload: QueuedPayload;
  photos: ReportPhoto[];
  createdAt: string;
  attempts: number;
  /** The server answered and said no, so waiting for signal will not help. */
  refused?: boolean;
}

export interface SentReport {
  id: string;
  kind: ReportKind;
  /** The report ID for citizens, the tracking code for guests. */
  ref?: string;
  address?: string;
  sentAt: string;
}

/** Errors worth trying again later: no answer at all, a timeout, or a server fault. */
export function isRetryable(err: unknown): boolean {
  const e = err as { response?: { status?: number }; code?: string; message?: string };
  if (!e?.response) return true;
  const status = e.response.status ?? 0;
  return status === 0 || status === 408 || status === 429 || status >= 500;
}

// ---------- Where the list is kept ----------

const WEB_KEY = 'cl-outbox';
const isWeb = Platform.OS === 'web';

/** Phones only; the web preview uses localStorage instead. */
function folder() {
  const dir = new Directory(Paths.document, 'outbox');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return { dir, list: new File(dir, 'outbox.json') };
}

/** App versions that took one photo saved it as `photo`. */
type SavedReport = Omit<QueuedReport, 'photos'> & { photos?: ReportPhoto[]; photo?: string };

function parseSaved(raw: string): { items: QueuedReport[]; sent: SentReport[] } {
  const { items, sent } = JSON.parse(raw) as { items: SavedReport[]; sent: SentReport[] };
  return {
    items: items.map(({ photo, ...item }) => ({
      ...item,
      photos: item.photos ?? (photo ? [{ uri: photo }] : []),
    })),
    sent,
  };
}

async function readAll(): Promise<{ items: QueuedReport[]; sent: SentReport[] }> {
  try {
    if (isWeb) {
      const raw = globalThis.localStorage?.getItem(WEB_KEY);
      return raw ? parseSaved(raw) : { items: [], sent: [] };
    }
    const { list } = folder();
    return list.exists ? parseSaved(await list.text()) : { items: [], sent: [] };
  } catch {
    return { items: [], sent: [] };
  }
}

async function writeAll(items: QueuedReport[], sent: SentReport[]) {
  const json = JSON.stringify({ items, sent });
  try {
    if (isWeb) globalThis.localStorage?.setItem(WEB_KEY, json);
    else {
      const { list } = folder();
      if (!list.exists) list.create();
      list.write(json);
    }
  } catch (err) {
    console.warn('Could not save the waiting reports', err);
  }
}

/** Copies the camera's photo out of the cache, which the system may clear. */
async function keepPhoto(uri: string, id: string): Promise<string> {
  if (isWeb) return uri;
  const { dir } = folder();
  const ext = uri.toLowerCase().endsWith('.png') ? 'png' : 'jpg';
  const kept = new File(dir, `${id}.${ext}`);
  await new File(uri).copy(kept);
  return kept.uri;
}

function dropPhotos(photos: ReportPhoto[] = []) {
  if (isWeb) return;
  for (const { uri } of photos) {
    try {
      const file = new File(uri);
      if (file.exists) file.delete();
    } catch {
      // A leftover photo only takes space; it is never sent twice.
    }
  }
}

async function tellSent(item: QueuedReport) {
  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') return;
    const tr = t();
    await Notifications.scheduleNotificationAsync({
      content: { title: tr.outbox.sentTitle, body: tr.outbox.sentBody(item.payload.address) },
      trigger: null,
    });
  } catch {
    // The card in the app says it too.
  }
}

// ---------- The store ----------

interface OutboxState {
  items: QueuedReport[];
  /** Sent since the person last looked, so the app can say so once. */
  sent: SentReport[];
  sending: boolean;
  loaded: boolean;
  load: () => Promise<void>;
  add: (kind: ReportKind, payload: QueuedPayload, photos?: ReportPhoto[]) => Promise<void>;
  flush: () => Promise<void>;
  dismissSent: (id: string) => Promise<void>;
  /** The person gives up on a report the server keeps refusing. */
  discard: (id: string) => Promise<void>;
}

/** Most recent sends kept for the "it went through" card. */
const SENT_KEPT = 5;

export const useOutboxStore = create<OutboxState>((set, get) => ({
  items: [],
  sent: [],
  sending: false,
  loaded: false,

  load: async () => {
    if (get().loaded) return;
    const { items, sent } = await readAll();
    set({ items, sent, loaded: true });
  },

  add: async (kind, payload, photos = []) => {
    await get().load();
    const id = `q-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const item: QueuedReport = {
      id,
      kind,
      ownerId: kind === 'citizen' ? useAuthStore.getState().user?.userId : undefined,
      payload,
      photos: await Promise.all(
        photos.map(async (p, i) => ({ ...p, uri: await keepPhoto(p.uri, `${id}-${i + 1}`) })),
      ),
      createdAt: new Date().toISOString(),
      attempts: 0,
    };
    const items = [...get().items, item];
    set({ items });
    await writeAll(items, get().sent);
  },

  flush: async () => {
    await get().load();
    if (get().sending) return;
    const me = useAuthStore.getState().user?.userId;
    const ready = get().items.filter((i) => i.kind === 'guest' || (!!me && i.ownerId === me));
    if (!ready.length) return;
    set({ sending: true });
    const reports = useReportStore.getState();
    try {
      // One at a time, oldest first, stopping at the first failure: if one cannot go,
      // the connection is still bad and the rest would fail too.
      for (const item of ready) {
        const data = { ...item.payload, photos: item.photos };
        try {
          const ref =
            item.kind === 'guest'
              ? await reports.submitGuestReport(data)
              : await reports.submitReport(data);
          dropPhotos(item.photos);
          const sent = [
            {
              id: item.id,
              kind: item.kind,
              ref,
              address: item.payload.address,
              sentAt: new Date().toISOString(),
            },
            ...get().sent,
          ].slice(0, SENT_KEPT);
          const items = get().items.filter((i) => i.id !== item.id);
          set({ items, sent });
          await writeAll(items, sent);
          tellSent(item);
          if (item.kind === 'guest' && ref) {
            useGuestReportStore
              .getState()
              .remember({ code: ref, address: item.payload.address, type: item.payload.type });
          }
        } catch (err) {
          const items = get().items.map((i) =>
            i.id === item.id ? { ...i, attempts: i.attempts + 1, refused: !isRetryable(err) } : i,
          );
          set({ items });
          await writeAll(items, get().sent);
          if (isRetryable(err)) break;
          // The server refused it (a photo it could not read, say). Keep it, so the
          // person can see it and nothing is silently thrown away, and go on.
        }
      }
      if (me) useReportStore.getState().fetchMyReports();
    } finally {
      set({ sending: false });
    }
  },

  discard: async (id) => {
    const item = get().items.find((i) => i.id === id);
    dropPhotos(item?.photos);
    const items = get().items.filter((i) => i.id !== id);
    set({ items });
    await writeAll(items, get().sent);
  },

  dismissSent: async (id) => {
    const sent = get().sent.filter((s) => s.id !== id);
    set({ sent });
    await writeAll(get().items, sent);
  },
}));
