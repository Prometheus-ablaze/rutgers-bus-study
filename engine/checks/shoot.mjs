#!/usr/bin/env node
/* Takes the fixed shot set (engine/docs/guides/ops_view_workflow.md, section 4) and measures the 3D view's frame rate,
   using the Chrome or Edge already installed, driven headless over the DevTools protocol. No packages.
   Needs dist/ served at http://localhost:8765 (node engine/build/site.js, then the "site" preview). Three.js is vendored in assets/vendor/three, so no network is needed.

   Usage (from the project root):  node engine/checks/shoot.mjs <iteration-name>
   Writes assets/shots/<date>_<iteration-name>/ : one PNG per shot, the spec files used, and report.json. */
import fs from 'fs';
import path from 'path';
import os from 'os';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');   // repo root
const BASE = process.env.OPS_BASE || 'http://localhost:8765/ops/';
const PERF_ONLY = process.argv.includes('--perf');
const name = (process.argv.filter(a => !a.startsWith('--'))[2] || 'shots').replace(/[^\w.-]+/g, '-');
const now = new Date(), day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;   // local date, not UTC: evening runs in New Jersey were landing on tomorrow's date
const out = path.join(root, 'assets', 'shots', `${day}_${name}`);
const W = 1600, H = 1000, PORT = 9300 + Math.floor(Math.random() * 400);

const BROWSERS = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
];

// the fixed set: same cameras, loads and data every time, so folders line up file for file.
// A-E and G use the default scheme (Blueprint since iteration 2); F shows every scheme
const LAB = q => `bus_lab.html?${q}`;
const SHOTS = [
  ['A_34front', LAB('load=35&wait=12&lod=0&scheme=blueprint&route=LX&cam=34front')],
  ['B_side', LAB('load=35&wait=12&lod=0&scheme=blueprint&route=LX&cam=side')],
  ['C_top', LAB('load=35&wait=12&lod=0&scheme=blueprint&route=LX&cam=top')],
  ['D_load0', LAB('load=0&wait=0&lod=0&scheme=blueprint&route=LX&cam=34front')],
  ['D_load35', LAB('load=35&wait=12&lod=0&scheme=blueprint&route=LX&cam=34front')],
  ['D_load70', LAB('load=70&wait=40&lod=0&scheme=blueprint&route=LX&cam=34front')],
  ['E_lod0', LAB('load=35&wait=12&lod=0&scheme=blueprint&route=LX&cam=34front')],
  ['E_lod1', LAB('load=35&wait=12&lod=1&scheme=blueprint&route=LX&cam=34front')],
  ['E_lod2', LAB('load=35&wait=12&lod=2&scheme=blueprint&route=LX&cam=34front')],
  ['F_matrix', LAB('load=35&wait=12&lod=0&scheme=matrix&route=LX&cam=34front')],
  ['F_blueprint', LAB('load=35&wait=12&lod=0&scheme=blueprint&route=LX&cam=34front')],
  ['F_red', LAB('load=35&wait=12&lod=0&scheme=red&route=LX&cam=34front')],
  ['F_amber', LAB('load=35&wait=12&lod=0&scheme=amber&route=LX&cam=34front')],
  ['F_day', LAB('load=35&wait=12&lod=0&scheme=day&route=LX&cam=34front')],
  ['G_reduced', LAB('load=35&wait=12&lod=0&scheme=blueprint&route=LX&cam=34front'), { reduced: true }],
  ['S_0800_overview', 'index.html?day=class&t=8:00&play=0'],
  ['S_1500_overview', 'index.html?day=class&t=15:00&play=0'],
  ['S_2030_overview', 'index.html?day=class&t=20:30&play=0'],
  ['S_1206_street_A1', 'index.html?day=class&t=12:06&play=0&bus=A-1&cam=street'],
  ['S_0820_finals_follow_LX5', 'index.html?day=finals&t=8:20&play=0&bus=LX-5&cam=follow'],
  ['S_1210_plan_EE4_day', 'index.html?day=class&t=12:10&play=0&bus=EE-4&cam=plan&scheme=day'],
];
// frame-rate runs: playing, stats overlay on, measured after the view settles
const PERF = process.env.OPS_PERF ? JSON.parse(process.env.OPS_PERF) : [
  ['overview_1x', 'index.html?day=class&t=8:30&speed=1&stats=1'],
  ['follow_LX5_quarter', 'index.html?day=class&t=8:40&speed=0.25&bus=LX-5&cam=follow&stats=1'],
  ['street_A1_tenth', 'index.html?day=class&t=12:00&speed=0.1&bus=A-1&cam=street&stats=1'],
  // the same with adaptive quality off: what the full look (bloom on) costs
  ['overview_1x_full', 'index.html?day=class&t=8:30&speed=1&stats=1&adaptive=0'],
  ['follow_LX5_quarter_full', 'index.html?day=class&t=8:40&speed=0.25&bus=LX-5&cam=follow&stats=1&adaptive=0'],
  ['street_A1_tenth_full', 'index.html?day=class&t=12:00&speed=0.1&bus=A-1&cam=street&stats=1&adaptive=0'],
];

const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = BROWSERS.find(p => fs.existsSync(p));
if (!browser) { console.error('No Chrome or Edge found.'); process.exit(1); }
try { const r = await fetch(BASE + 'index.html'); if (!r.ok) throw new Error(r.status); }
catch (e) { console.error(`The local server isn't answering at ${BASE} (${e.message}). Start the "sim" preview first.`); process.exit(1); }

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ops-shoot-'));
const proc = spawn(browser, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, `--window-size=${W},${H}`,
  '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore' });

let ws, nextId = 1;
const pending = new Map(), consoleErrors = [];
async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find(t => t.type === 'page');
      if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }); break; }
    } catch { /* browser still starting */ }
    await sleep(200);
  }
  if (!ws) throw new Error('could not reach the headless browser');
  ws.onmessage = m => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { const { ok, no } = pending.get(msg.id); pending.delete(msg.id); msg.error ? no(new Error(msg.error.message)) : ok(msg.result); }
    else if (msg.method === 'Runtime.exceptionThrown') consoleErrors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') consoleErrors.push(msg.params.args.map(a => a.value ?? a.description).join(' '));
  };
}
const send = (method, params = {}) => new Promise((ok, no) => { const id = nextId++; pending.set(id, { ok, no }); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async expr => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.value;

async function open(url, { reduced = false } = {}) {
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }] });
  await send('Page.navigate', { url: BASE + url });
  for (let i = 0; i < 100; i++) { if ((await evaluate('document.readyState')) === 'complete') break; await sleep(100); }
}

try {
  await connect();
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  fs.mkdirSync(out, { recursive: true });
  const report = { taken: new Date().toISOString(), browser: path.basename(browser), viewport: `${W}x${H}`, base: BASE, shots: [], perf: [], errors: [] };
  // GPU in use? (software rendering makes the frame rate meaningless)
  await open('bus_lab.html');
  report.gpu = await evaluate(`(() => { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return 'no WebGL2'; const d = g.getExtension('WEBGL_debug_renderer_info'); return d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'unknown'; })()`);

  const only = process.env.OPS_ONLY ? new RegExp(process.env.OPS_ONLY) : null;   // e.g. OPS_ONLY=S_1206 retakes one shot
  for (const [id, url, opts] of PERF_ONLY ? [] : SHOTS.filter(([id]) => !only || only.test(id))) {
    const before = consoleErrors.length;
    await open(url, opts);
    await sleep(url.startsWith('index') ? 4500 : 2500);       // models load, intro finishes, camera settles
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(out, id + '.png'), Buffer.from(shot.data, 'base64'));
    report.shots.push({ id, url, errors: consoleErrors.slice(before) });
    console.log(`shot ${id}${consoleErrors.length > before ? '  (console errors!)' : ''}`);
  }
  for (const [id, url] of PERF) {
    await open(url);
    await sleep(9000);                                          // past the intro and the first adaptive-quality window
    const stats = await evaluate(`document.getElementById('stats').textContent`);
    const m = /([\d.]+) fps, ([\d.]+) ms of work per frame, (\d+) draw calls, (\d+)k line segments, quality step (\d)/.exec(stats || '') || [];
    report.perf.push({ id, url, fps: +m[1], workMs: +m[2], drawCalls: +m[3], kSegments: +m[4], qualityStep: +m[5], raw: stats });
    console.log(`perf ${id}: ${stats}`);
  }
  report.errors = [...new Set(consoleErrors)];
  for (const f of ['models/bus_spec.json', 'theme/look.json', 'theme/palette.js']) fs.copyFileSync(path.join(root, 'assets', f), path.join(out, path.basename(f)));
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(`\nGPU: ${report.gpu}\n${report.shots.length} shots and report.json in ${path.relative(root, out)}`);
  console.log(report.errors.length ? `console errors:\n  ${report.errors.join('\n  ')}` : 'no console errors');
  process.exitCode = report.errors.length ? 1 : 0;
} catch (e) {
  console.error('shoot failed:', e.message); process.exitCode = 1;
} finally {
  try { ws && ws.close(); } catch { /* closing anyway */ }
  proc.kill();
  await sleep(500);
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* profile still locked; the OS temp cleaner removes it */ }
}
