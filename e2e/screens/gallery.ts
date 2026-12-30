import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { OUT, type Shot } from './capture';
import { ADMIN_SCREENS, MOBILE_SCREENS } from '../../frontend/preview-server/screens.mjs';
import { SCENARIOS } from '../../frontend/preview-server/scenarios.mjs';

// Gallery order: mobile then admin, scenarios and screens as listed in their catalogues
const SCREEN_ORDER = [...MOBILE_SCREENS, ...ADMIN_SCREENS].map((s) => s.id);
const SCENARIO_ORDER = Object.keys(SCENARIOS);
const APP_ORDER = ['mobile', 'admin'];
const rank = (s: Shot) => [
  APP_ORDER.indexOf(s.app),
  SCENARIO_ORDER.indexOf(s.scenario),
  SCREEN_ORDER.indexOf(s.screen),
];

const escape = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Reads every manifest written by the capture, newest run of each screen only. */
function readShots(): Shot[] {
  const shots: Shot[] = [];
  for (const app of ['admin', 'mobile']) {
    const appDir = path.join(OUT, app);
    if (!existsSync(appDir)) continue;
    for (const scenario of readdirSync(appDir)) {
      const dir = path.join(appDir, scenario);
      for (const f of readdirSync(dir).filter((n) => n.endsWith('.json'))) {
        shots.push(...(JSON.parse(readFileSync(path.join(dir, f), 'utf8')) as Shot[]));
      }
    }
  }
  return shots;
}

/**
 * Builds e2e/.screens/index.html: every screen side by side across viewports, filterable
 * by app, scenario and device, with pages that scroll sideways marked.
 */
export default function buildGallery() {
  const shots = readShots();
  if (shots.length === 0) return;
  const unique = (key: keyof Shot) => [...new Set(shots.map((s) => String(s[key])))];
  const overflowing = shots.filter((s) => s.overflowX > 0);

  const groups = new Map<string, Shot[]>();
  for (const s of shots) {
    const key = `${s.app}|${s.scenario}|${s.screen}`;
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }

  const sections = [...groups.values()]
    .sort((a, b) => {
      const [x, y] = [rank(a[0]), rank(b[0])];
      return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
    })
    .map((list) => {
      const first = list[0];
      const cards = list
        .map(
          (s) => `
        <figure class="shot${s.overflowX ? ' flagged' : ''}" data-viewport="${s.viewport}">
          <a href="${s.file}" target="_blank" rel="noopener"><img loading="lazy" src="${s.file}" alt="${escape(`${s.title} at ${s.viewportLabel}`)}" style="aspect-ratio:${s.width}/${s.height}"></a>
          <figcaption><span>${escape(s.viewportLabel)}</span><span class="dim">${s.width} x ${s.height}</span>${
            s.overflowX ? `<span class="chip">${s.overflowX}px sideways</span>` : ''
          }</figcaption>
        </figure>`,
        )
        .join('');
      return `
    <section class="screen" data-app="${first.app}" data-scenario="${first.scenario}">
      <header><h2>${escape(first.title)}</h2><span class="tag">${first.app}</span><span class="tag">${first.scenario}</span></header>
      <div class="row">${cards}</div>
    </section>`;
    })
    .join('');

  const select = (name: string, values: string[]) =>
    `<label class="field"><span>${name}</span><select data-filter="${name.toLowerCase()}"><option value="">All</option>${values
      .map((v) => `<option>${escape(v)}</option>`)
      .join('')}</select></label>`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>CleanLoop screens</title>
<style>
  :root { color-scheme: light dark; --surface:#f8faf5; --container:#eceee8; --on:#191d17; --dim:#42493f; --primary:#2b6a46; --error:#ba1a1a; --error-c:#ffdad6; --outline:#72796f; }
  @media (prefers-color-scheme: dark) { :root { --surface:#10140f; --container:#1d211b; --on:#e0e4db; --dim:#c2c9bd; --primary:#92d5a9; --error:#ffb4ab; --error-c:#93000a; --outline:#8c9388; } }
  * { box-sizing: border-box; }
  body { margin:0; font:16px/1.5 "Google Sans","Roboto Flex",system-ui,sans-serif; background:var(--surface); color:var(--on); }
  .top { position:sticky; top:0; z-index:1; display:flex; flex-wrap:wrap; gap:16px; align-items:end; padding:16px 24px; background:var(--container); }
  h1 { margin:0 24px 0 0; font-size:28px; font-weight:500; }
  .summary { color:var(--dim); margin:0; flex-basis:100%; }
  .field { display:grid; gap:4px; font-size:12px; color:var(--dim); }
  select { font:inherit; font-size:14px; padding:8px 12px; border-radius:12px; border:1px solid var(--outline); background:var(--surface); color:var(--on); }
  main { padding:8px 24px 48px; }
  .screen { margin:24px 0; }
  .screen header { display:flex; gap:8px; align-items:center; }
  h2 { margin:0 8px 0 0; font-size:20px; font-weight:500; }
  .tag { font-size:12px; padding:2px 10px; border-radius:8px; background:var(--container); color:var(--dim); }
  .row { display:flex; gap:16px; overflow-x:auto; padding:12px 0; align-items:flex-start; }
  .shot { margin:0; flex:none; width:220px; }
  .shot img { width:100%; display:block; border-radius:16px; background:var(--container); outline:1px solid color-mix(in srgb, var(--outline) 40%, transparent); transition:transform 200ms cubic-bezier(.34,.80,.34,1); }
  .shot a:hover img { transform:scale(1.02); }
  .shot.flagged img { outline:3px solid var(--error); }
  figcaption { display:flex; flex-wrap:wrap; gap:6px; font-size:13px; padding-top:6px; }
  .dim { color:var(--dim); }
  .chip { background:var(--error-c); color:var(--on); border-radius:8px; padding:0 8px; }
  [hidden] { display:none !important; }
  @media (prefers-reduced-motion: reduce) { .shot img { transition:none; } }
</style>
</head>
<body>
<div class="top">
  <h1>CleanLoop screens</h1>
  ${select('App', unique('app'))}
  ${select('Scenario', unique('scenario'))}
  ${select('Viewport', unique('viewport'))}
  <p class="summary">${groups.size} screen states, ${shots.length} screenshots. ${
    overflowing.length
      ? `${overflowing.length} scroll sideways (outlined in red).`
      : 'None scroll sideways.'
  }</p>
</div>
<main>${sections}</main>
<script>
  const filters = [...document.querySelectorAll('[data-filter]')];
  const apply = () => {
    const f = Object.fromEntries(filters.map((s) => [s.dataset.filter, s.value]));
    document.querySelectorAll('.screen').forEach((sec) => {
      sec.hidden = (f.app && sec.dataset.app !== f.app) || (f.scenario && sec.dataset.scenario !== f.scenario);
      sec.querySelectorAll('.shot').forEach((s) => { s.hidden = !!f.viewport && s.dataset.viewport !== f.viewport; });
    });
  };
  filters.forEach((s) => s.addEventListener('change', apply));
</script>
</body>
</html>`;
  writeFileSync(path.join(OUT, 'index.html'), html);
  console.log(`Screen gallery: ${path.join(OUT, 'index.html')}`);
}
