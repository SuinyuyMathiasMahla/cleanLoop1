// Catalogue of every screen in the admin portal and the mobile app, for design review.
// The phone helper (phone.mjs) opens these on a device, and the screen capture
// (e2e/screens) photographs each one at every review viewport and scenario.
//
// `as` is the sample account to sign in with (empty for signed out); `to` is the route.
// Add a screen here when you add a route, so review and capture pick it up.

export const MOBILE_SCREENS = [
  { id: 'city', title: 'Choose a city', as: '', to: '/city' },
  { id: 'guest-home', title: 'Guest home', as: '', to: '/(guest)' },
  { id: 'guest-report', title: 'Guest report', as: '', to: '/(guest)/report' },
  { id: 'guest-status', title: 'Check a report', as: '', to: '/(guest)/status' },
  {
    id: 'guest-status-found',
    title: 'Check a report, found',
    as: '',
    to: '/(guest)/status?code=PVAAA4',
    scenarios: ['sample'],
  },
  { id: 'login', title: 'Sign in', as: '', to: '/auth/login' },
  { id: 'register', title: 'Create account', as: '', to: '/auth/register' },
  { id: 'verify', title: 'Verify email', as: '', to: '/auth/verify' },

  { id: 'citizen-home', title: 'Citizen home', as: 'citizen@preview.test', to: '/(citizen)/tabs' },
  {
    id: 'citizen-report',
    title: 'Citizen new report',
    as: 'citizen@preview.test',
    to: '/(citizen)/tabs/report',
  },
  {
    id: 'citizen-reports',
    title: 'My reports',
    as: 'citizen@preview.test',
    to: '/(citizen)/tabs/my-reports',
  },
  {
    id: 'citizen-alerts',
    title: 'Citizen alerts',
    as: 'citizen@preview.test',
    to: '/(citizen)/tabs/notifications',
  },
  {
    id: 'citizen-profile',
    title: 'Citizen profile',
    as: 'citizen@preview.test',
    to: '/(citizen)/tabs/profile',
  },
  {
    id: 'citizen-report-detail',
    title: 'Report details',
    as: 'citizen@preview.test',
    to: '/(citizen)/report/r-004',
    scenarios: ['sample', 'busy', 'overdue'],
  },

  { id: 'crew-home', title: 'Crew home', as: 'crew@preview.test', to: '/(crew)/tabs' },
  { id: 'crew-tasks', title: 'Crew tasks', as: 'crew@preview.test', to: '/(crew)/tabs/tasks' },
  {
    id: 'crew-alerts',
    title: 'Crew alerts',
    as: 'crew@preview.test',
    to: '/(crew)/tabs/notifications',
  },
  {
    id: 'crew-profile',
    title: 'Crew profile',
    as: 'crew@preview.test',
    to: '/(crew)/tabs/profile',
  },
  { id: 'crew-report', title: 'Crew report', as: 'crew@preview.test', to: '/(crew)/tabs/report' },
  {
    id: 'crew-task-detail',
    title: 'Task details',
    as: 'crew@preview.test',
    to: '/(crew)/task/t-002',
    scenarios: ['sample', 'busy', 'overdue', 'crew-idle'],
  },
];

export const ADMIN_SCREENS = [
  { id: 'admin-login', title: 'Sign in', as: '', to: '/login' },
  { id: 'admin-dashboard', title: 'Dashboard', as: 'admin@preview.test', to: '/dashboard' },
  { id: 'admin-reports', title: 'Reports', as: 'admin@preview.test', to: '/reports' },
  { id: 'admin-tasks', title: 'Tasks', as: 'admin@preview.test', to: '/tasks' },
  {
    id: 'admin-task-records',
    title: 'Task records',
    as: 'admin@preview.test',
    to: '/task-records',
  },
  { id: 'admin-crew', title: 'Crew', as: 'admin@preview.test', to: '/crew' },
  {
    id: 'admin-crew-statistics',
    title: 'Crew statistics',
    as: 'admin@preview.test',
    to: '/crew-statistics',
  },
  {
    id: 'admin-notifications',
    title: 'Alerts and announcements',
    as: 'admin@preview.test',
    to: '/notifications',
  },
];

// Chrome DevTools device sizes used for responsive review, plus a laptop screen.
export const VIEWPORTS = [
  { id: 'iphone-se', label: 'iPhone SE', width: 375, height: 667 },
  { id: 'iphone-12-pro', label: 'iPhone 12 Pro', width: 390, height: 844 },
  { id: 'pixel-7', label: 'Pixel 7', width: 412, height: 915 },
  { id: 'galaxy-z-fold-5', label: 'Galaxy Z Fold 5', width: 344, height: 882 },
  { id: 'surface-duo', label: 'Surface Duo', width: 540, height: 720 },
  { id: 'ipad-mini', label: 'iPad Mini', width: 768, height: 1024 },
  { id: 'ipad-air', label: 'iPad Air', width: 820, height: 1180 },
  { id: 'zenbook-fold', label: 'Asus Zenbook Fold', width: 853, height: 1280 },
  { id: 'ipad-pro', label: 'iPad Pro', width: 1024, height: 1366 },
  // The team laptop: 1920x1080 at 150% scaling
  { id: 'laptop', label: 'Laptop', width: 1280, height: 720 },
];

/** A guest tracking code that exists in the sample data, for the status screen. */
export const SAMPLE_TRACKING_CODE = 'PVAAA4';
