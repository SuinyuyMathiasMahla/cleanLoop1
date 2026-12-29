// Drives the mobile app on a real Android phone over adb (USB or wireless debugging),
// against the preview stand-in. Start preview mode for the phone first:
//
//   pnpm preview:phone                      stand-in plus Metro for Expo Go
//
// then, in a second terminal:
//
//   pnpm phone connect              forward ports, check Expo Go
//   pnpm phone list                 screens and scenarios
//   pnpm phone seed busy            load a scenario
//   pnpm phone open crew-tasks      open a screen, signed in
//   pnpm phone open citizen-home --scenario empty
//   pnpm phone tour --scenario busy capture every screen
//
// The phone reaches the laptop through `adb reverse`, so nothing listens on the network.
// Set ANDROID_SERIAL when more than one device is attached.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MOBILE_SCREENS } from './screens.mjs';
import { SCENARIOS } from './scenarios.mjs';

const API_PORT = Number(process.env.PREVIEW_PORT ?? 4010);
const METRO_PORT = Number(process.env.PREVIEW_METRO_PORT ?? 8081);
const API = `http://127.0.0.1:${API_PORT}`;
const EXPO_GO = 'host.exp.exponent';
// The project's own debug build (`expo run:android`), used when Expo Go on the phone is
// for a different SDK than the app. Package and scheme come from app.json.
const DEBUG_APP = 'com.cleanloop.app';
const DEBUG_SCHEME = 'cleanloop';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** adb from ANDROID_HOME, the default SDK location, or PATH. */
function adbPath() {
  const sdk =
    process.env.ANDROID_HOME ??
    process.env.ANDROID_SDK_ROOT ??
    (process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk'));
  const exe = process.platform === 'win32' ? 'adb.exe' : 'adb';
  const candidate = sdk && path.join(sdk, 'platform-tools', exe);
  return candidate && existsSync(candidate) ? candidate : 'adb';
}
const ADB = adbPath();

function adb(args, { binary = false } = {}) {
  const out = spawnSync(ADB, args, {
    encoding: binary ? 'buffer' : 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (out.error) throw new Error(`adb could not run: ${out.error.message}`);
  if (out.status !== 0) {
    const err = binary ? out.stderr.toString() : out.stderr;
    throw new Error(`adb ${args.join(' ')} failed: ${err.trim()}`);
  }
  return out.stdout;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function requireDevice() {
  const devices = adb(['devices'])
    .split('\n')
    .slice(1)
    .map((l) => l.trim().split(/\s+/))
    .filter(([serial, state]) => serial && state === 'device');
  if (devices.length === 0) {
    throw new Error(
      'No phone connected. Pair it once with `adb pair <ip>:<pairing-port>`, then ' +
        '`adb connect <ip>:<port>` (Settings > Developer options > Wireless debugging).',
    );
  }
  if (devices.length > 1 && !process.env.ANDROID_SERIAL) {
    throw new Error(
      `Several devices attached (${devices.map((d) => d[0]).join(', ')}); set ANDROID_SERIAL.`,
    );
  }
  return process.env.ANDROID_SERIAL ?? devices[0][0];
}

function connect() {
  const serial = requireDevice();
  adb(['reverse', `tcp:${METRO_PORT}`, `tcp:${METRO_PORT}`]);
  adb(['reverse', `tcp:${API_PORT}`, `tcp:${API_PORT}`]);
  const model = adb(['shell', 'getprop', 'ro.product.model']).trim();
  console.log(`Connected to ${model} (${serial}); ports ${METRO_PORT} and ${API_PORT} forwarded.`);
  const host = hostApp();
  if (host)
    console.log(`Screens open in ${host === DEBUG_APP ? 'the CleanLoop debug build' : 'Expo Go'}.`);
  else
    console.log(
      'Neither the CleanLoop debug build nor Expo Go is installed. Build it once with ' +
        'the steps in frontend/preview-server/README.md (On an Android phone).',
    );
  return Boolean(host);
}

const installed = (pkg) => adb(['shell', 'pm', 'list', 'packages', pkg]).includes(`package:${pkg}`);

/**
 * The app that runs the bundle: the project's debug build when present (it always
 * matches the app's SDK), otherwise Expo Go. PREVIEW_HOST=expo-go forces Expo Go.
 */
function hostApp() {
  if (process.env.PREVIEW_HOST !== 'expo-go' && installed(DEBUG_APP)) return DEBUG_APP;
  return installed(EXPO_GO) ? EXPO_GO : null;
}

async function seed(name) {
  if (!SCENARIOS[name]) throw new Error(`Unknown scenario "${name}". Run \`list\` to see them.`);
  const res = await fetch(`${API}/__reset?data=${encodeURIComponent(name)}`, { method: 'POST' });
  if (!res.ok)
    throw new Error(`The stand-in refused the reset (${res.status}). Is preview running?`);
  console.log(`Loaded scenario "${name}".`);
}

function linkFor(host, screen, scenario) {
  const params = new URLSearchParams({ as: screen.as, to: screen.to });
  if (scenario) params.set('scenario', scenario);
  return host === DEBUG_APP
    ? `${DEBUG_SCHEME}://preview?${params}`
    : `exp://127.0.0.1:${METRO_PORT}/--/preview?${params}`;
}

function open(screen, scenario) {
  requireDevice();
  const host = hostApp();
  if (!host) throw new Error('No app to open screens in. Run `pnpm phone connect` for details.');
  const url = linkFor(host, screen, scenario);
  // Quoted for the device shell, which would otherwise split the query string on '&'
  adb(['shell', `am start -W -a android.intent.action.VIEW -d '${url}' ${host}`]);
  console.log(`Opened ${screen.title}${scenario ? ` with "${scenario}"` : ''}.`);
}

function findScreen(id) {
  const screen = MOBILE_SCREENS.find((s) => s.id === id);
  if (!screen) throw new Error(`Unknown screen "${id}". Run \`list\` to see them.`);
  return screen;
}

/** Opens every screen in turn and saves a device screenshot of each. */
async function tour(scenario = 'sample', settleMs = 4000) {
  connect();
  await seed(scenario);
  // Start from a cold app: a red error screen left over from an earlier crash would
  // otherwise cover every screenshot, and a restart also loads the latest bundle
  const host = hostApp();
  if (host) adb(['shell', 'am', 'force-stop', host]);
  const dir = path.join(root, 'e2e', '.screens', 'phone', scenario);
  mkdirSync(dir, { recursive: true });
  for (const screen of MOBILE_SCREENS) {
    if (screen.scenarios && !screen.scenarios.includes(scenario)) continue;
    open(screen);
    await sleep(settleMs);
    const png = adb(['exec-out', 'screencap', '-p'], { binary: true });
    writeFileSync(path.join(dir, `${screen.id}.png`), png);
  }
  console.log(`Saved screenshots to ${path.relative(root, dir)}.`);
}

function list() {
  console.log('Screens:');
  for (const s of MOBILE_SCREENS) console.log(`  ${s.id.padEnd(24)} ${s.title}`);
  console.log('\nScenarios:');
  for (const [name, s] of Object.entries(SCENARIOS))
    console.log(`  ${name.padEnd(24)} ${s.description}`);
}

function option(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

const [command, arg] = process.argv.slice(2);
try {
  if (command === 'connect') connect();
  else if (command === 'list') list();
  else if (command === 'seed') await seed(arg ?? 'sample');
  else if (command === 'open') open(findScreen(arg), option('scenario'));
  else if (command === 'tour') await tour(option('scenario'), Number(option('wait') ?? 4000));
  else {
    console.log(
      'Usage: phone.mjs connect | list | seed <scenario> | open <screen> [--scenario <name>] | tour [--scenario <name>] [--wait <ms>]',
    );
    process.exitCode = command ? 1 : 0;
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
