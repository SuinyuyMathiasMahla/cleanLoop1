// Starts preview mode: the stand-in backend plus one or both apps pointed at it.
//
//   node frontend/preview-server/start.mjs          admin portal and mobile app (web)
//   node frontend/preview-server/start.mjs web      admin portal only
//   node frontend/preview-server/start.mjs mobile   mobile app only (web build)
//   node frontend/preview-server/start.mjs phone    mobile app in Expo Go on a phone over adb
//   node frontend/preview-server/start.mjs server   stand-in backend only
//   add --empty to start with the accounts but no reports, tasks or alerts, or
//   --scenario <name> to start with any scenario from scenarios.mjs
//
// The apps get their settings from environment variables set here, which take
// precedence over any .env file, so a real .env with dev values is never used.

import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PORT, resetPreviewData, startPreviewServer } from './server.mjs';

const args = process.argv.slice(2);
const scenarioArg = args.indexOf('--scenario');
const which =
  args.find((a, i) => !a.startsWith('--') && (scenarioArg === -1 || i !== scenarioArg + 1)) ??
  'all';
if (args.includes('--empty')) resetPreviewData('empty');
if (scenarioArg > -1) resetPreviewData(args[scenarioArg + 1]);
const here = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.resolve(here, '..');
const api = `http://127.0.0.1:${PORT}`;
const WEB_PORT = Number(process.env.PREVIEW_WEB_PORT ?? 3100);
const MOBILE_PORT = Number(process.env.PREVIEW_MOBILE_PORT ?? 8090);
const METRO_PORT = Number(process.env.PREVIEW_METRO_PORT ?? 8081);

startPreviewServer();

const children = [];
function run(name, cwd, args, env) {
  // One command string, so Windows can run pnpm.cmd; the arguments are fixed above.
  const child = spawn(['pnpm', ...args].join(' '), {
    cwd,
    env: { ...process.env, ...env },
    stdio: 'inherit',
    shell: true,
  });
  child.on('exit', (code) => console.log(`[preview] ${name} stopped (${code ?? 'signal'})`));
  children.push(child);
}

if (which === 'all' || which === 'web') {
  run(
    'admin portal',
    path.join(frontend, 'web'),
    ['exec', 'vite', '--port', String(WEB_PORT), '--strictPort'],
    {
      VITE_PREVIEW: 'true',
      VITE_API_URL: api,
      VITE_COGNITO_ENDPOINT: `${api}/cognito/`,
      VITE_COGNITO_REGION: 'preview',
      VITE_COGNITO_CLIENT_ID: 'preview',
    },
  );
  console.log(
    `[preview] admin portal on http://localhost:${WEB_PORT}  (sign in as admin@preview.test, any password)`,
  );
}
if (which === 'all' || which === 'mobile') {
  run(
    'mobile app',
    path.join(frontend, 'mobile'),
    ['exec', 'expo', 'start', '--web', '--port', String(MOBILE_PORT)],
    {
      EXPO_PUBLIC_PREVIEW: 'true',
      EXPO_PUBLIC_API_URL: api,
      EXPO_PUBLIC_COGNITO_ENDPOINT: `${api}/cognito/`,
      EXPO_PUBLIC_COGNITO_REGION: 'preview',
      EXPO_PUBLIC_COGNITO_CLIENT_ID: 'preview',
      EXPO_PUBLIC_COGNITO_DOMAIN: 'preview',
      BROWSER: 'none',
    },
  );
  console.log(
    `[preview] mobile app on http://localhost:${MOBILE_PORT}  (citizen@preview.test or crew@preview.test, any password)`,
  );
}

if (which === 'phone') {
  // Expo Go on the phone reaches Metro and the stand-in through `adb reverse`, so both
  // stay bound to this machine. phone.mjs sets up the forwarding and opens screens.
  const forward = spawnSync(process.execPath, [path.join(here, 'phone.mjs'), 'connect'], {
    stdio: 'inherit',
  });
  if (forward.status !== 0) {
    console.log('[preview] phone not ready; fix the message above, then run `pnpm phone connect`');
  }
  run(
    'mobile app (Expo Go)',
    path.join(frontend, 'mobile'),
    ['exec', 'expo', 'start', '--localhost', '--port', String(METRO_PORT)],
    {
      EXPO_PUBLIC_PREVIEW: 'true',
      EXPO_PUBLIC_API_URL: api,
      EXPO_PUBLIC_COGNITO_ENDPOINT: `${api}/cognito/`,
      EXPO_PUBLIC_COGNITO_REGION: 'preview',
      EXPO_PUBLIC_COGNITO_CLIENT_ID: 'preview',
      EXPO_PUBLIC_COGNITO_DOMAIN: 'preview',
      BROWSER: 'none',
      // Bind and advertise IPv4 loopback: `adb reverse` connects to 127.0.0.1, and Node
      // otherwise resolves "localhost" to ::1 on Windows.
      NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --dns-result-order=ipv4first`.trim(),
      REACT_NATIVE_PACKAGER_HOSTNAME: '127.0.0.1',
    },
  );
  console.log(
    `[preview] Metro on 127.0.0.1:${METRO_PORT} for Expo Go; open a screen with ` +
      '`pnpm phone open <screen>` (list them with `pnpm phone list`)',
  );
}

const stop = () => {
  children.forEach((c) => c.kill());
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
