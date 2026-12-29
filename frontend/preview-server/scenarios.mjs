// Named data scenarios for preview mode. Each one starts from the seed in seed.mjs and
// reshapes it so a particular screen state can be reached on demand: long lists, overdue
// work, a crew with nothing to do, and so on.
//
// Load one with `POST /__reset?data=<name>`, `pnpm preview:seed <name>`, or the
// `scenario` parameter of the preview sign-in link. Add new scenarios here; the server,
// the phone helper and the screen capture all read this list.

import { createSeed, REPORT_PHOTOS } from './seed.mjs';

const hoursAgo = (h) => new Date(Date.now() - h * 3600_000).toISOString();

const WARDS = [
  ['Molyko', 4.1527, 9.2906],
  ['Bonduma', 4.1452, 9.2736],
  ['Great Soppo', 4.1745, 9.2385],
  ['Buea Town', 4.1594, 9.2311],
  ['Mile 17', 4.1386, 9.2958],
  ['Bokwango', 4.1702, 9.2265],
];
const STATUSES = ['pending', 'assigned', 'in_progress', 'resolved'];

/** Adds `count` citizen reports spread over wards, statuses and the last few weeks. */
function addReports(db, count) {
  const start = db.reports.length + 1;
  for (let i = 0; i < count; i += 1) {
    const n = start + i;
    const [ward, lat, lng] = WARDS[i % WARDS.length];
    const status = STATUSES[i % STATUSES.length];
    const own = i % 3 === 0;
    db.reports.push({
      reportId: `r-${String(n).padStart(3, '0')}`,
      type: i % 2 ? 'dumping' : 'overflow',
      status,
      address:
        i % 5 === 0
          ? `Carrefour de la chefferie, derrière l'ancienne boulangerie, quartier ${ward}`
          : `${ward}, plot ${10 + i}`,
      ward,
      lat: lat + (i % 7) * 0.001,
      lng: lng - (i % 5) * 0.001,
      description:
        i % 4 === 0
          ? 'Les sacs débordent sur la chaussée depuis plusieurs jours et les taxis doivent contourner le tas. Bags spill onto the road and taxis drive around the pile.'
          : '',
      photoKey: REPORT_PHOTOS[i % REPORT_PHOTOS.length],
      likedBy: i % 6 === 0 ? ['u-citizen-2', 'u-crew-2'] : [],
      comments: [],
      assignedTaskId: null,
      trackingCode: `PB${String(n).padStart(4, '0').replace(/0/g, 'C').replace(/1/g, 'D')}`,
      submittedBy: own ? 'u-citizen-1' : 'u-citizen-2',
      submittedByName: own ? 'Ada Preview' : 'Ben Sample',
      createdAt: hoursAgo(8 + i * 9),
      updatedAt: hoursAgo(6 + i * 9),
      ...(status === 'resolved' ? { completedAt: hoursAgo(6 + i * 9) } : {}),
    });
  }
}

/** Adds `count` alerts to one user, alternating read and unread. */
function addNotifications(db, userId, count) {
  for (let i = 0; i < count; i += 1) {
    db.notifications.push({
      notificationId: `n-bulk-${userId}-${i}`,
      userId,
      type: ['general', 'task_updated', 'report_resolved'][i % 3],
      title: ['Cleanup day', 'Work started', 'Report resolved'][i % 3],
      body: `Update ${i + 1} for a report in ${WARDS[i % WARDS.length][0]}.`,
      taskId: null,
      reportId: null,
      read: i % 2 === 1,
      createdAt: hoursAgo(10 + i * 5),
    });
  }
}

export const SCENARIOS = {
  sample: {
    description: 'The standard sample data: reports in every status, three crews, a few alerts.',
    build: () => createSeed(),
  },
  empty: {
    description: 'Accounts only, no reports, tasks or alerts: the first-day empty states.',
    build: () => createSeed({ empty: true }),
  },
  'first-login': {
    description:
      'A city in use, seen by a citizen who has just joined: no reports or alerts of theirs.',
    build: () => {
      const db = createSeed();
      for (const r of db.reports) {
        if (r.submittedBy !== 'u-citizen-1') continue;
        r.submittedBy = 'u-citizen-2';
        r.submittedByName = 'Ben Sample';
      }
      db.notifications = db.notifications.filter((n) => n.userId !== 'u-citizen-1');
      return db;
    },
  },
  busy: {
    description:
      'Long lists for paging and overflow: 47 reports, 30 alerts each, long French text.',
    build: () => {
      const db = createSeed();
      addReports(db, 40);
      for (const id of ['u-citizen-1', 'u-crew-lead', 'u-crew-2', 'u-admin']) {
        addNotifications(db, id, 30);
      }
      const r4 = db.reports.find((r) => r.reportId === 'r-004');
      for (let i = 0; i < 8; i += 1) {
        r4.comments.push({
          commentId: `c-bulk-${i}`,
          userId: i % 2 ? 'u-citizen-2' : 'u-crew-lead',
          name: i % 2 ? 'Ben Sample' : 'Chi Fieldlead',
          text: `Commentaire ${i + 1}: toujours visible ce matin près du pont.`,
          createdAt: hoursAgo(24 - i * 2),
        });
      }
      return db;
    },
  },
  overdue: {
    description: 'Work running late: every active task past due, old pending reports, alerts sent.',
    sweep: true,
    build: () => {
      const db = createSeed();
      for (const t of db.tasks) {
        if (t.status !== 'completed') t.dueAt = hoursAgo(2);
      }
      for (const r of db.reports) {
        if (r.status === 'pending') r.createdAt = r.updatedAt = hoursAgo(5);
      }
      return db;
    },
  },
  'crew-idle': {
    description: 'Every task finished and every report resolved: crews with nothing to do.',
    build: () => {
      const db = createSeed();
      for (const t of db.tasks) {
        t.status = 'completed';
        t.completedAt ??= hoursAgo(3);
      }
      for (const r of db.reports) {
        r.status = 'resolved';
        r.completedAt ??= hoursAgo(3);
      }
      return db;
    },
  },
};

export const DEFAULT_SCENARIO = 'sample';
