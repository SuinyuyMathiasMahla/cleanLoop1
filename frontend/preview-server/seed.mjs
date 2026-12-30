// Fictional sample data for preview mode. Every name, email and phone number here is
// made up; none belongs to a real person. Places are real neighbourhoods of Buea so the
// distance-based assignment behaves as it would in the field.

const hoursAgo = (h) => new Date(Date.now() - h * 3600_000).toISOString();
const hoursAhead = (h) => new Date(Date.now() + h * 3600_000).toISOString();

// Openly licensed photos from ./photos; README.md credits each one.
const photo = (name) => `__seed/${name}.jpg`;

/** One photo per sample report, in order; longer lists go round again. */
export const REPORT_PHOTOS = [
  'street-bags',
  'roadside-heap',
  'full-container',
  'blocked-drain',
  'loose-litter',
  'market-street',
  'dumped-bags',
].map(photo);

// `empty: true` keeps the accounts but no reports, tasks or alerts, to see every screen
// as a brand-new council and brand-new users would.
export function createSeed({ empty = false } = {}) {
  const users = [
    {
      userId: 'u-citizen-1',
      email: 'citizen@preview.test',
      name: 'Ada Preview',
      phone: '+237 600 000 001',
      role: 'CITIZEN',
      status: 'active',
    },
    {
      userId: 'u-citizen-2',
      email: 'neighbour@preview.test',
      name: 'Ben Sample',
      phone: '+237 600 000 002',
      role: 'CITIZEN',
      status: 'active',
    },
    {
      userId: 'u-crew-lead',
      email: 'crew@preview.test',
      name: 'Chi Fieldlead',
      phone: '+237 600 000 101',
      role: 'CREW',
      status: 'active',
      locationText: 'Molyko',
      locationLat: 4.1527,
      locationLng: 9.2906,
    },
    {
      userId: 'u-crew-2',
      email: 'crew2@preview.test',
      name: 'Dan Collector',
      phone: '+237 600 000 102',
      role: 'CREW',
      status: 'active',
      locationText: 'Great Soppo',
      locationLat: 4.1745,
      locationLng: 9.2385,
    },
    {
      userId: 'u-crew-3',
      email: 'crew3@preview.test',
      name: 'Eve Sweeper',
      phone: '+237 600 000 103',
      role: 'CREW',
      status: 'active',
      locationText: 'Bonduma',
      locationLat: 4.1452,
      locationLng: 9.2736,
    },
    {
      userId: 'u-admin',
      email: 'admin@preview.test',
      name: 'Fay Admin',
      phone: '+237 600 000 900',
      role: 'ADMIN',
      status: 'active',
    },
  ];

  const report = (n, fields) => ({
    reportId: `r-${String(n).padStart(3, '0')}`,
    description: '',
    photoKey: REPORT_PHOTOS[(n - 1) % REPORT_PHOTOS.length],
    assignedTaskId: null,
    // Fixed codes, so the guest tracker can be tried with the same code every time
    trackingCode: `PV${String(n).padStart(4, '0').replace(/0/g, 'A').replace(/1/g, 'B')}`,
    ...fields,
    updatedAt: fields.updatedAt ?? fields.createdAt,
  });

  const reports = [
    report(1, {
      type: 'overflow',
      status: 'pending',
      address: 'Molyko market, near the taxi park',
      ward: 'Molyko',
      lat: 4.1531,
      lng: 9.2891,
      description: 'Bin has been full for three days, bags on the road.',
      submittedBy: 'u-citizen-1',
      submittedByName: 'Ada Preview',
      createdAt: hoursAgo(1),
    }),
    report(2, {
      type: 'dumping',
      status: 'pending',
      address: 'Behind Bonduma junction',
      ward: 'Bonduma',
      lat: 4.1449,
      lng: 9.2741,
      description: 'Construction rubble and household waste dumped overnight.',
      submittedByName: null,
      guestName: 'Guest reporter',
      createdAt: hoursAgo(3),
    }),
    report(3, {
      type: 'overflow',
      status: 'assigned',
      address: 'Great Soppo roundabout',
      ward: 'Great Soppo',
      lat: 4.1751,
      lng: 9.2391,
      submittedBy: 'u-citizen-2',
      submittedByName: 'Ben Sample',
      assignedTaskId: 't-001',
      createdAt: hoursAgo(20),
      updatedAt: hoursAgo(19),
    }),
    report(4, {
      type: 'dumping',
      status: 'in_progress',
      address: 'Checkpoint, along the stream',
      ward: 'Molyko',
      lat: 4.1573,
      lng: 9.2643,
      description: 'Plastic bottles blocking the drain.',
      submittedBy: 'u-citizen-1',
      submittedByName: 'Ada Preview',
      assignedTaskId: 't-002',
      assignedAt: hoursAgo(28),
      startedAt: hoursAgo(4),
      createdAt: hoursAgo(30),
      updatedAt: hoursAgo(4),
    }),
    report(5, {
      type: 'overflow',
      status: 'resolved',
      address: 'University of Buea main gate',
      ward: 'Molyko',
      lat: 4.1488,
      lng: 9.2867,
      submittedBy: 'u-citizen-1',
      submittedByName: 'Ada Preview',
      assignedTaskId: 't-003',
      createdAt: hoursAgo(72),
      updatedAt: hoursAgo(50),
      completedAt: hoursAgo(50),
    }),
    report(6, {
      type: 'dumping',
      status: 'resolved',
      address: 'Mile 17 motor park',
      ward: 'Mile 17',
      lat: 4.1386,
      lng: 9.2958,
      submittedBy: 'u-citizen-2',
      submittedByName: 'Ben Sample',
      createdAt: hoursAgo(120),
      updatedAt: hoursAgo(96),
      completedAt: hoursAgo(96),
    }),
    report(7, {
      type: 'overflow',
      status: 'pending',
      address: 'Buea Town, near the council',
      ward: 'Buea Town',
      lat: 4.1594,
      lng: 9.2311,
      submittedBy: 'u-citizen-2',
      submittedByName: 'Ben Sample',
      createdAt: hoursAgo(6),
    }),
  ];

  const tasks = [
    {
      taskId: 't-001',
      title: 'Clean overflowing bin',
      description: 'Great Soppo roundabout',
      reportIds: ['r-003'],
      crewLeadId: 'u-crew-2',
      crewIds: [],
      scheduledAt: hoursAgo(19),
      dueAt: hoursAhead(29),
      status: 'assigned',
      notes: '',
      evidencePhotoKeys: [],
      createdBy: 'automatic-assignment',
      createdAt: hoursAgo(19),
      updatedAt: hoursAgo(19),
    },
    {
      taskId: 't-002',
      title: 'Clean illegal dumping',
      description: 'Checkpoint, along the stream',
      reportIds: ['r-004'],
      crewLeadId: 'u-crew-lead',
      crewIds: ['u-crew-3'],
      scheduledAt: hoursAgo(5),
      dueAt: hoursAhead(43),
      status: 'in_progress',
      notes: 'Bring gloves for the drain.',
      evidencePhotoKeys: [],
      createdBy: 'u-admin',
      createdAt: hoursAgo(6),
      updatedAt: hoursAgo(4),
    },
    {
      taskId: 't-003',
      title: 'Clean overflowing bin',
      description: 'University of Buea main gate',
      reportIds: ['r-005'],
      crewLeadId: 'u-crew-lead',
      crewIds: [],
      scheduledAt: hoursAgo(70),
      dueAt: hoursAgo(22),
      status: 'completed',
      notes: '',
      evidencePhotoKeys: [photo('clean-gate')],
      companionAttendance: [],
      createdBy: 'automatic-assignment',
      createdAt: hoursAgo(70),
      updatedAt: hoursAgo(50),
      completedAt: hoursAgo(50),
    },
  ];

  const note = (n, userId, type, title, body, extra = {}) => ({
    notificationId: `n-${n}`,
    userId,
    type,
    title,
    body,
    taskId: null,
    reportId: null,
    read: false,
    createdAt: hoursAgo(n),
    ...extra,
  });

  const notifications = [
    note(
      1,
      'u-citizen-1',
      'general',
      'Cleanup day on Saturday',
      'Bring gloves and meet at Bonduma junction at 8:00.',
    ),
    note(
      4,
      'u-citizen-1',
      'task_updated',
      'Work started',
      'A crew has started on your report at Checkpoint.',
      { reportId: 'r-004', taskId: 't-002' },
    ),
    note(
      50,
      'u-citizen-1',
      'report_resolved',
      'Report resolved',
      'The bin at the University of Buea main gate has been emptied.',
      { reportId: 'r-005', read: true },
    ),
    note(
      19,
      'u-crew-2',
      'task_assigned',
      'New task assigned',
      'You have been assigned to a report at Great Soppo roundabout.',
      { taskId: 't-001', reportId: 'r-003' },
    ),
    note(
      6,
      'u-crew-lead',
      'task_assigned',
      'New task assigned',
      'You lead the clean-up at Checkpoint.',
      { taskId: 't-002', reportId: 'r-004' },
    ),
    note(
      2,
      'u-admin',
      'general',
      'Manual assignment required',
      'Report r-007 at Buea Town is still pending and needs a crew.',
      { reportId: 'r-007' },
    ),
  ];

  if (empty) return { users, reports: [], tasks: [], notifications: [], uploads: new Map() };
  return { users, reports, tasks, notifications, uploads: new Map() };
}
