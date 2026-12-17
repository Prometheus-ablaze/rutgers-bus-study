/* 3D Ops view: a wireframe replay of a simulated day.
   Data: STORY.replay (class day) or FINALS.replay (finals day), GEO (route shapes, bundles/geo_data.js),
   OPS_PALETTE (palette.js), bus_spec.json, look.json. Shapes come from models.js; time from replay.js.
   World axes: x east, y up, z south (geo north = -z), metres. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as MODELS from './models.js?v=20261205m';
import * as RP from './replay.js?v=20261205m';

const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
// ?embed=1: the view sits inside the story page, whose player drives the clock (see the message handler near the end)
const EMBED = Q.get('embed') === '1';
if (EMBED) document.documentElement.classList.add('embed');
const toParent = m => { if (EMBED && parent !== window) parent.postMessage(Object.assign({ ru: true }, m), location.origin); };
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SIM_SEC_PER_MS = 60 / 90;            // 1x = the 2D map's pace, about 11 simulated minutes per second
const REAL = 1 / (SIM_SEC_PER_MS * 1000);  // speed factor for one simulated second per second
const SPEEDS = [['Real-time', REAL], ['2×', 20 * REAL], ['Fast', 100 * REAL]];  // labels as asked: 2x is 20x real time
const CAMS = [['overview', 'Overview', '1'], ['follow', 'Follow', '2'], ['street', 'Street', '3'], ['plan', 'Plan', '4']];
const easeOut = x => 1 - Math.pow(1 - x, 4);
const easeInOut = x => (x < 0.5 ? 16 * x ** 5 : 1 - Math.pow(-2 * x + 2, 5) / 2); // close to cubic-bezier(.77,0,.175,1)
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/* ------------------------------------------------------------------ boot */
const [SPEC, LOOK] = await Promise.all(['bus_spec.json', 'look.json'].map(f => fetch(f, { cache: 'no-cache' }).then(r => r.json())));
const PAL = window.OPS_PALETTE;
let schemeName = PAL.schemes[Q.get('scheme')] ? Q.get('scheme') : (PAL.defaultScheme || 'matrix');
let C = PAL.schemes[schemeName];
const CAP = SPEC.capacity.total, SEATED = SPEC.capacity.seated, BUS_L = SPEC.body.length;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  if (!renderer.capabilities.isWebGL2) throw new Error('no webgl2');
} catch (e) {
  $('fallback').hidden = false;
  toParent({ type: 'nowebgl' });
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.info.autoReset = false; // count draw calls across all render passes of a frame
$('stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 2, 60000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.maxPolarAngle = THREE.MathUtils.degToRad(86);
controls.minDistance = 30;
controls.maxDistance = 22000;
// embedded in the scrolling story, the wheel and vertical touch drags scroll the page instead of zooming or turning
// the view; drag with the mouse (or sideways with a finger) still turns it, and the full-screen view keeps zoom
if (EMBED) { controls.enableZoom = false; renderer.domElement.style.touchAction = 'pan-y'; }
scene.fog = new THREE.Fog(0x000000, 3000, 14000);

// 8-bit buffers: the look has no high-dynamic-range lighting, and half-float buffers cost a third of the
// frame rate on integrated graphics (measured with engine/checks/shoot.mjs, see engine/docs/logs/ops_view_log.md)
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.UnsignedByteType }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), LOOK.bloom.strength, LOOK.bloom.radius, LOOK.bloom.threshold);
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* ------------------------------------------------------------------ materials, recoloured on scheme change */
const basicMats = {}, fatMats = [];
// a scheme may leave out optional roles (halo): they fall back to signal
const col = token => C[token] ?? C.signal;
function mat(token, opacity = 1) {
  const k = token + '@' + opacity;
  if (!basicMats[k]) basicMats[k] = Object.assign(new THREE.LineBasicMaterial({ color: col(token), transparent: opacity < 1, opacity, fog: true }), { userData: { token } });
  return basicMats[k];
}
function fatMat(token, width, opacity = 1) {
  const m = new LineMaterial({ color: col(token), linewidth: width, transparent: true, opacity, worldUnits: false, fog: true });
  m.userData.token = token; fatMats.push(m); return m;
}
const pointMats = {};
function pointMat(token, size) {
  const k = token + size;
  if (!pointMats[k]) pointMats[k] = Object.assign(new THREE.PointsMaterial({ color: col(token), size, sizeAttenuation: false, transparent: true, fog: true }), { userData: { token } });
  return pointMats[k];
}
function applyScheme(name) {
  schemeName = name; C = PAL.schemes[name];
  for (const m of [...Object.values(basicMats), ...fatMats, ...Object.values(pointMats)]) m.color.set(col(m.userData.token));
  scene.background = new THREE.Color(C.bg); scene.fog.color.set(C.bg);
  inspect && (inspect.sc.background = new THREE.Color(C.bg));
  const r = document.documentElement.style;
  for (const [k, v] of Object.entries({ bg: C.bg, ember: C.ember, rust: C.rust, brick: C.brick, signal: C.signal, 'signal-text': C.signalText, paper: C.paper, hot: C.hot })) r.setProperty('--' + k, v);
  r.setProperty('--panel', C.panel || (C.bg === '#000000' ? 'rgba(0,0,0,0.78)' : 'rgba(247,243,238,0.88)'));
  document.documentElement.classList.toggle('light', !!C.light);
  bloom.enabled = C.bloom && quality.bloom;
  drawScrub();
}

const tagEls = {};   // HTML tags that follow 3D points (stops, campuses, the followed bus)

/* ------------------------------------------------------------------ geometry helpers */
function geom(segs) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(segs, 3));
  return g;
}
const lines = (segs, m) => new THREE.LineSegments(geom(segs), m);
function fat(segs, m) { const g = new LineSegmentsGeometry(); g.setPositions(segs); return new LineSegments2(g, m); }
const concat = (...arrs) => arrs.flat();
function translate(segs, dx, dy, dz) { const o = segs.slice(); for (let i = 0; i < o.length; i += 3) { o[i] += dx; o[i + 1] += dy; o[i + 2] += dz; } return o; }
function rotY(segs, a) { const o = segs.slice(), c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < o.length; i += 3) { const x = o[i], z = o[i + 2]; o[i] = x * c + z * s; o[i + 2] = -x * s + z * c; } return o; }
const geoToWorld = (x, y) => new THREE.Vector3(x, 0, -y);

/* ------------------------------------------------------------------ shared models */
const BUS = [0, 1, 2].map(l => MODELS.buildBus(SPEC, l));
// standing riders face the front of the bus (-x in bus coordinates), seated ones turn by their seat's yaw; people at stops face the road
const PERSON_SIT = MODELS.buildPerson('sit', -1), PERSON_STAND_BUS = MODELS.buildPerson('stand', -1), PERSON_STAND = MODELS.buildPerson('stand');
const SIT_RISE = MODELS.SIT_RISE ?? 0;
const VERTS_SIT = PERSON_SIT.length / 3, VERTS_STAND = PERSON_STAND.length / 3;
// riders in boarding order: seats front to back, then standing places; one merged geometry, shown with a draw range
const riderSegs = [];
const riderStarts = [0];
BUS[0].seatAnchors.forEach(([x, y, z, yaw = 0]) => { riderSegs.push(...translate(rotY(PERSON_SIT, yaw), x, y - SIT_RISE, z)); riderStarts.push(riderStarts.at(-1) + VERTS_SIT); });
BUS[0].standAnchors.slice(0, CAP - SEATED).forEach(([x, y, z]) => { riderSegs.push(...translate(PERSON_STAND_BUS, x, y, z)); riderStarts.push(riderStarts.at(-1) + VERTS_STAND); });
const RIDER_GEOM = geom(riderSegs);
// the driver is drawn at the middle detail level too, so every bus on the road visibly has one
const lod1Segs = concat(BUS[1].parts.body, BUS[1].parts.windows, BUS[1].parts.wheels, MODELS.buildDriver(SPEC));
const G = {
  lod1: geom(lod1Segs), lod2: geom(concat(...Object.values(BUS[2].parts))),
  lod0lit: geom(concat(BUS[0].parts.body, BUS[0].parts.windows, BUS[0].parts.doors, BUS[0].parts.wheels)),
  lod0dim: geom(concat(BUS[0].parts.seats, BUS[0].parts.sign || [])),
  driver: geom(BUS[0].parts.driver),
  loadLine: geom([0, SPEC.body.floorHeight + 0.05, 0, 1, SPEC.body.floorHeight + 0.05, 0]),
};
// spokes split per wheel so each wheel can turn about its own centre
const spokeGeoms = BUS[0].wheelCentres.map(c => {
  const sp = BUS[0].parts.spokes, out = [];
  for (let i = 0; i < sp.length; i += 6) {
    const mx = (sp[i] + sp[i + 3]) / 2, my = (sp[i + 1] + sp[i + 4]) / 2, mz = (sp[i + 2] + sp[i + 5]) / 2;
    const nearest = BUS[0].wheelCentres.reduce((b, w) => (Math.hypot(w[0] - mx, w[1] - my, w[2] - mz) < Math.hypot(b[0] - mx, b[1] - my, b[2] - mz) ? w : b));
    if (nearest === c) out.push(...translate(sp.slice(i, i + 6), -c[0], -c[1], -c[2]));
  }
  return { geom: geom(out), c };
});
const STOP = MODELS.buildStop({});
const STOP_SEGS = concat(...Object.values(STOP.parts));
const queueSegs = [];
STOP.queueAnchors.forEach(([x, y, z]) => queueSegs.push(...translate(PERSON_STAND, x, y, z)));
const QUEUE_MAX = STOP.queueAnchors.length;

/* ------------------------------------------------------------------ world */
const GEO = window.GEO;
const world = new THREE.Group(); scene.add(world);
const bounds = GEO.bounds;
const centre = geoToWorld((bounds.minX + bounds.maxX) / 2, (bounds.minY + bounds.maxY) / 2);
const span = Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY);
{ // ground grid, 250 m
  const s = [], pad = 1500, step = 250;
  const x0 = Math.floor((bounds.minX - pad) / step) * step, x1 = Math.ceil((bounds.maxX + pad) / step) * step;
  const y0 = Math.floor((bounds.minY - pad) / step) * step, y1 = Math.ceil((bounds.maxY + pad) / step) * step;
  for (let x = x0; x <= x1; x += step) s.push(x, 0, -y0, x, 0, -y1);
  for (let y = y0; y <= y1; y += step) s.push(x0, 0, -y, x1, 0, -y);
  world.add(lines(s, mat('ember')));
}
for (const c of GEO.campuses) {
  const s = [];
  for (const ring of c.rings) for (let i = 1; i < ring.length; i++) s.push(ring[i - 1][0], 0.5, -ring[i - 1][1], ring[i][0], 0.5, -ring[i][1]);
  world.add(lines(s, mat('rust')));
  const all = c.rings.flat(), cx = all.reduce((a, p) => a + p[0], 0) / all.length, cy = all.reduce((a, p) => a + p[1], 0) / all.length;
  addTag('campus:' + c.name, c.name, geoToWorld(cx, cy), 'campus');
}
const routeObjs = {};
const routeMat = { rust: fatMat('rust', LOOK.lines.routeWidth ?? 2, 1), brick: fatMat('brick', LOOK.lines.routeWidth ?? 2, 1) };
for (const [name, r] of Object.entries(GEO.routes)) {
  RP.prepareShape(r);
  const s = [];
  for (let i = 1; i < r.shape.length; i++) s.push(r.shape[i - 1][0], 1.5, -r.shape[i - 1][1], r.shape[i][0], 1.5, -r.shape[i][1]);
  const idle = fat(s, routeMat.rust);
  const lit = fat(s.map((v, i) => (i % 3 === 1 ? 2 : v)), fatMat('signal', 2.2, 0.9)); lit.visible = false;
  world.add(idle, lit);
  routeObjs[name] = { idle, lit, total: s.length / 3 };
}

/* stops: shelter + queue of people, both scaled up when zoomed out (cosmetic) */
const stopObjs = GEO.stops.map((st, i) => {
  const pos = geoToWorld(st.x, st.y);
  // face the shelter along the street of the first route that serves the stop
  let heading = 0;
  for (const r of Object.values(GEO.routes)) if (r.stopAt[i] !== undefined) { heading = RP.pointAt(r, r.stopAt[i]).heading; break; }
  const g = new THREE.Group();
  g.position.copy(pos); g.rotation.y = heading;
  const shelter = lines(STOP_SEGS, mat('brick'));
  const qg = geom(queueSegs); qg.setDrawRange(0, 0);
  const queue = new THREE.LineSegments(qg, mat('signal'));
  g.add(shelter, queue); world.add(g);
  const tag = addTag('stop' + i, '', pos, 'stop');
  return { g, queue, tag, pos, name: st.name, hotUntil: 0 };
});

/* ------------------------------------------------------------------ replay and fleet */
let R = null, dayName = Q.get('day') === 'finals' ? 'finals' : 'class';
let fleet = [];
const fleetRoot = new THREE.Group(); scene.add(fleetRoot);
const busState = { normal: 'signal', full: 'hot', dim: 'brick' };

function makeBus(v) {
  const root = new THREE.Group(), inner = new THREE.Group();
  inner.position.x = -BUS_L / 2; root.add(inner);
  const lod2 = lines([], mat('signal')); lod2.geometry = G.lod2;
  const lod1 = new THREE.LineSegments(G.lod1, mat('signal'));
  const load = new THREE.LineSegments(G.loadLine, mat('hot', 0.9));
  const lod0 = new THREE.Group(); lod0.visible = false;
  inner.add(lod2, lod1, load, lod0);
  fleetRoot.add(root);
  return { v, root, inner, lod2, lod1, load, lod0, lod0Built: false, pos: new THREE.Vector3(), heading: 0, dist: 0, visible: false, p: null, state: 'normal' };
}
function buildLod0(b) {
  const lit = new THREE.LineSegments(G.lod0lit, mat('signal'));
  const dim = new THREE.LineSegments(G.lod0dim, mat('brick'));
  const drv = new THREE.LineSegments(G.driver, mat('paper'));
  const rg = RIDER_GEOM.clone(); rg.setDrawRange(0, 0);
  const riders = new THREE.LineSegments(rg, mat('signal'));
  const wheels = spokeGeoms.map(({ geom: sg, c }) => { const w = new THREE.LineSegments(sg, mat('brick')); w.position.set(c[0], c[1], c[2]); return w; });
  b.lod0.add(lit, dim, drv, riders, ...wheels);
  Object.assign(b, { lod0Built: true, lod0lit: lit, riders, wheels });
}

function loadDay(name, rep, cap) {
  dayName = name;
  const src = rep || (name === 'finals' ? window.FINALS : window.STORY).replay;
  R = RP.buildReplay(src, cap || CAP);
  for (const b of fleet) fleetRoot.remove(b.root);
  fleet = R.vehicles.map(makeBus);
  precomputeScrub();
  buildFleetList();
  lastEventIdx = -1;
  if (tracked && !R.byId[tracked.v.id]) release(true);
  else if (tracked) tracked = fleet.find(b => b.v.id === tracked.v.id);
  if (name !== 'custom') $('day').value = name;
}
async function ensureFinals() {
  if (window.FINALS) return;
  await new Promise((ok, fail) => { const s = document.createElement('script'); s.src = '../data/finals_data.js?v=20261205a'; s.onload = ok; s.onerror = fail; document.head.appendChild(s); });
}

/* position, heading and riders for every bus at time t */
const tmpV = new THREE.Vector3();
function placeBus(b, t, scale) {
  const p = RP.busAt(b.v, t);
  b.p = p;
  if (!p) { b.root.visible = false; b.visible = false; return; }
  const route = GEO.routes[b.v.route];
  const d = RP.distanceAlong(route, p);
  let x, y, h;
  if (d !== null) { const pt = RP.pointAt(route, d); x = pt.x; y = pt.y; h = pt.heading; }
  else { // no shape for this stop pair: straight line between stops
    const a = GEO.stops[p.stop], n = p.next !== undefined ? GEO.stops[p.next] : a;
    x = a.x + (n.x - a.x) * p.f; y = a.y + (n.y - a.y) * p.f; h = n === a ? b.heading : Math.atan2(n.y - a.y, n.x - a.x);
  }
  const prev = b.pos.clone();
  b.pos.copy(geoToWorld(x, y));
  b.heading = h;
  // bus-local front is -x; the model's doors (+z) must face the right-hand curb, hence the mirrored z scale
  b.root.position.copy(b.pos);
  b.root.rotation.y = h - Math.PI;
  b.root.scale.set(scale, scale, -scale);
  b.root.visible = true; b.visible = true;
  b.travel = (b.travel || 0) + (b.lastT !== undefined && Math.abs(t - b.lastT) < 120 ? prev.distanceTo(b.pos) : 0);
  b.lastT = t;
}

/* ------------------------------------------------------------------ tags layer */
function addTag(key, html, pos, cls) {
  const el = document.createElement('div'); el.className = 'tag ' + (cls || ''); el.innerHTML = html;
  $('tags').appendChild(el);
  tagEls[key] = { el, pos: pos.clone(), show: true };
  return tagEls[key];
}
function placeTag(tag, w, h) {
  if (!tag.show) { tag.el.style.display = 'none'; return; }
  tmpV.copy(tag.pos).project(camera);
  if (tmpV.z > 1 || tmpV.x < -1.1 || tmpV.x > 1.1 || tmpV.y < -1.1 || tmpV.y > 1.1) { tag.el.style.display = 'none'; return; }
  tag.el.style.display = '';
  tag.el.style.transform = `translate(${((tmpV.x + 1) / 2 * w).toFixed(1)}px, ${((1 - tmpV.y) / 2 * h).toFixed(1)}px) translate(-50%, -130%)`;
}
const busTag = addTag('bus', '', new THREE.Vector3(), 'bus'); busTag.show = false;
const gapTags = [addTag('gapA', '', new THREE.Vector3(), 'gap'), addTag('gapB', '', new THREE.Vector3(), 'gap')];
gapTags.forEach(g => (g.show = false));

/* ------------------------------------------------------------------ left-behind bursts and bunching links */
const bursts = [];
const burstGeom = (() => { const p = []; for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; p.push(Math.cos(a), 1, Math.sin(a)); } return geom(p); })();
function burst(stopIdx, waiting) {  // size 6: the strongest mark on screen
  const s = stopObjs[stopIdx];
  const pts = new THREE.Points(burstGeom, new THREE.PointsMaterial({ color: C.hot, size: 6, sizeAttenuation: false, transparent: true, fog: true }));
  pts.position.copy(s.pos); scene.add(pts);
  bursts.push({ pts, born: performance.now(), stopIdx });
  s.hotUntil = performance.now() + 6000;
  if (bursts.length > 16) { const old = bursts.shift(); scene.remove(old.pts); old.pts.material.dispose(); }
}
const bunchGeom = new THREE.BufferGeometry();
bunchGeom.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(60 * 6), 3));
const bunchMat = new THREE.LineDashedMaterial({ color: C.hot, dashSize: 25, gapSize: 18, fog: true });
bunchMat.userData.token = 'hot'; basicMats['bunch'] = bunchMat;
const bunchLines = new THREE.LineSegments(bunchGeom, bunchMat); scene.add(bunchLines);

/* ------------------------------------------------------------------ time */
const START_T = 13.75 * 3600;             // 1:45 pm, the default opening time (the story page uses the same)
const state = { t: RP.parseTime(Q.get('t')) ?? START_T, playing: Q.get('play') !== '0', speed: +(Q.get('speed') || 1) };
let lastFrame = performance.now(), lastEventIdx = -1;

function buildSpeedChips() {
  const box = $('speeds');
  for (const [label, s] of SPEEDS) {
    const b = document.createElement('button');
    b.className = 'chip'; b.textContent = label; b.dataset.speed = s;
    const n = Math.round(s / REAL);
    b.title = n === 1 ? 'One simulated second per second' : `${n} simulated seconds per second`;
    b.setAttribute('aria-label', n === 1 ? 'Real-time speed' : `${n} times real time`);
    b.onclick = () => setSpeed(s);
    box.appendChild(b);
  }
}
function setSpeed(s) {
  state.speed = s;
  for (const b of $('speeds').children) b.setAttribute('aria-pressed', Math.abs(+b.dataset.speed - s) < 1e-9);
}
function setPlaying(p) {
  state.playing = p;
  $('play').textContent = p ? 'Pause' : 'Play';
  $('play').setAttribute('aria-label', p ? 'Pause' : 'Play');
}
function seek(t) {
  state.t = clamp(t, R.tMin - 600, R.tMax + 600);
  lastEventIdx = R.events.findIndex(e => e.t > state.t) - 1;
  if (lastEventIdx < -1) lastEventIdx = R.events.length - 1;
  for (const b of fleet) b.lastT = undefined;
}

/* ------------------------------------------------------------------ camera */
let camMode = 'overview', tracked = null, glide = null;
function overviewPose() {
  const dist = span / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.95;
  const tilt = THREE.MathUtils.degToRad(55);
  return { pos: centre.clone().add(new THREE.Vector3(0, dist * Math.sin(tilt), dist * Math.cos(tilt))), target: centre.clone() };
}
function startGlide(to, ms = LOOK.motion.cameraGlideMs) {
  if (REDUCED || ms === 0) { camera.position.copy(to.pos); controls.target.copy(to.target); glide = null; return; }
  glide = { from: { pos: camera.position.clone(), target: controls.target.clone() }, to, t0: performance.now(), ms };
}
function busPose(b, mode) {
  const fwd = new THREE.Vector3(Math.cos(b.heading), 0, -Math.sin(b.heading));
  const right = new THREE.Vector3(Math.sin(b.heading), 0, Math.cos(b.heading));
  if (mode === 'follow') return { pos: b.pos.clone().addScaledVector(fwd, -42).add(new THREE.Vector3(0, 20, 0)), target: b.pos.clone().addScaledVector(fwd, 30).add(new THREE.Vector3(0, 2, 0)) };
  if (mode === 'street') return { pos: b.pos.clone().addScaledVector(right, 16).addScaledVector(fwd, -9).add(new THREE.Vector3(0, 5, 0)), target: b.pos.clone().add(new THREE.Vector3(0, 1.5, 0)) };
  if (mode === 'plan') return { pos: b.pos.clone().add(new THREE.Vector3(0, 700, 0.01)), target: b.pos.clone() };
  return null;
}
function setCam(mode, viaKeyboard = false) {
  if (mode !== 'overview' && !tracked) return;
  camMode = mode;
  for (const b of $('cams').children) b.setAttribute('aria-pressed', b.dataset.cam === mode);
  controls.enabled = mode === 'overview';
  camera.up.set(0, 1, 0);
  if (mode === 'plan') camera.up.set(0, 0, -1);
  if (mode === 'overview') startGlide(tracked ? { pos: tracked.pos.clone().add(new THREE.Vector3(0, 900, 900)), target: tracked.pos.clone() } : overviewPose(), viaKeyboard ? 0 : undefined);
  else { const pose = busPose(tracked, mode); startGlide(pose, viaKeyboard ? 0 : undefined); }
}
function buildCamButtons() {
  for (const [id, label, key] of CAMS.filter(([id]) => id !== 'plan')) {
    const b = document.createElement('button');
    b.className = 'chip'; b.textContent = label; b.dataset.cam = id; b.title = `${label} (${key})`;
    b.onclick = () => setCam(id);
    $('cams').appendChild(b);
  }
}

/* ------------------------------------------------------------------ tracking */
function track(b, viaKeyboard = false) {
  if (!b) return;
  tracked = b;
  $('track').hidden = false;
  $('trackTitle').textContent = 'Bus ' + b.v.sign;
  for (const [name, o] of Object.entries(routeObjs)) { o.lit.visible = name === b.v.route; o.idle.material = routeMat[name === b.v.route ? 'brick' : 'rust']; }
  busTag.show = true;
  inspectSetBus(b);
  if (camMode === 'overview') setCam('follow', viaKeyboard);
  else setCam(camMode, viaKeyboard);
  markFleetList();
  syncUrl(true);
}
function release(viaKeyboard = false) {
  if (!tracked) return;
  tracked = null;
  $('track').hidden = true;
  for (const o of Object.values(routeObjs)) { o.lit.visible = false; o.idle.material = routeMat.rust; }
  busTag.show = false; gapTags.forEach(g => (g.show = false));
  setCam('overview', viaKeyboard);
  markFleetList();
  syncUrl(true);
}
function stepRoute(dir, viaKeyboard) {
  const list = (tracked ? fleet.filter(b => b.v.route === tracked.v.route) : fleet).filter(b => RP.busAt(b.v, state.t));
  if (!list.length) return;
  const i = tracked ? list.indexOf(tracked) : -1;
  track(list[(i + dir + list.length) % list.length], viaKeyboard);
}

/* picking: nearest visible bus to the pointer, within 24 px */
let downAt = null;
renderer.domElement.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;
  const w = innerWidth, h = innerHeight;
  let best = null, bd = 24;
  for (const b of fleet) {
    if (!b.visible) continue;
    tmpV.copy(b.pos).project(camera);
    if (tmpV.z > 1) continue;
    const d = Math.hypot((tmpV.x + 1) / 2 * w - e.clientX, (1 - tmpV.y) / 2 * h - e.clientY);
    if (d < bd) { bd = d; best = b; }
  }
  if (best) track(best);
  else if (tracked) release();
});

/* ------------------------------------------------------------------ inspection window */
let inspect = null;
function initInspect() {
  const box = $('inspect');
  const r = new THREE.WebGLRenderer({ antialias: true });
  r.setPixelRatio(Math.min(devicePixelRatio, 2));
  box.prepend(r.domElement);
  const sc = new THREE.Scene(); sc.background = new THREE.Color(C.bg);
  const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
  cam.position.set(-9.5, 5.2, 11); cam.lookAt(0, 1.4, 0);
  const comp = new EffectComposer(r);
  comp.addPass(new RenderPass(sc, cam));
  const bl = new UnrealBloomPass(new THREE.Vector2(256, 256), LOOK.bloom.strength * 0.45, LOOK.bloom.radius, LOOK.bloom.threshold);
  comp.addPass(bl); comp.addPass(new OutputPass());
  const turn = new THREE.Group(); sc.add(turn);
  const body = new THREE.Group(); body.position.x = -BUS_L / 2; body.scale.z = -1; turn.add(body);
  const P = BUS[0].parts;
  const litSegs = concat(P.body, P.windows, P.wheels);
  const haloM = fatMat('halo', LOOK.lines.haloWidth, LOOK.lines.haloOpacity), coreM = fatMat('paper', LOOK.lines.coreWidth, 1);
  const doorHalo = fatMat('halo', LOOK.lines.haloWidth, LOOK.lines.haloOpacity), doorCore = fatMat('paper', LOOK.lines.coreWidth, 1);
  body.add(fat(litSegs, haloM), fat(litSegs, coreM), fat(P.doors, doorHalo), fat(P.doors, doorCore));
  body.add(lines(P.seats, mat('brick')), lines(P.spokes, mat('brick')), fat(P.driver, fatMat('paper', 1.4, 1)));
  // in the small close-up each rider is one dot (head height), so the seats stay readable
  const heads = [...BUS[0].seatAnchors.map(([x, y, z]) => [x, y + 0.35, z]), ...BUS[0].standAnchors.slice(0, CAP - SEATED).map(([x, y, z]) => [x, y + 1.6, z])];
  const rg = geom(heads.flat()); rg.setDrawRange(0, 0);
  const riders = new THREE.Points(rg, pointMat('signal', 4)); body.add(riders);
  // destination sign: every dot dim, lit ones drawn over it
  const signAll = new THREE.Points(geom(BUS[0].signDots.flat()), pointMat('brick', 2.5));
  const signOn = new THREE.Points(new THREE.BufferGeometry(), pointMat('signal', 3));
  body.add(signAll, signOn);
  inspect = { r, sc, cam, comp, bl, turn, body, riders, signOn, haloM, coreM, doorHalo, doorCore, angle: THREE.MathUtils.degToRad(LOOK.inspect.restAngleDeg), drag: null, resumeAt: 0, lastDraw: 0, route: null };
  // drag to turn; it resumes turning on its own after a pause
  r.domElement.addEventListener('pointerdown', e => { inspect.drag = e.clientX; r.domElement.setPointerCapture(e.pointerId); });
  r.domElement.addEventListener('pointermove', e => { if (inspect.drag === null) return; inspect.angle += (e.clientX - inspect.drag) * 0.01; inspect.drag = e.clientX; inspect.resumeAt = performance.now() + LOOK.inspect.resumeAfterDragMs; });
  r.domElement.addEventListener('pointerup', () => { inspect.drag = null; });
  sizeInspect();
}
function sizeInspect() {
  if (!inspect) return;
  const box = $('inspect'), w = box.clientWidth || 320, h = box.clientHeight || 230;
  inspect.r.setSize(w, h, false); inspect.comp.setSize(w, h);
  inspect.bl.setSize(Math.round(w * inspect.r.getPixelRatio() * 0.5), Math.round(h * inspect.r.getPixelRatio() * 0.5));
  inspect.cam.aspect = w / h; inspect.cam.updateProjectionMatrix();
  for (const m of [inspect.haloM, inspect.coreM, inspect.doorHalo, inspect.doorCore]) m.resolution.set(w, h);
}
function inspectSetBus(b) {
  if (!inspect) initInspect();
  if (inspect.route !== b.v.route) {
    const sg = MODELS.signText(b.v.route, SPEC.sign.dotsWide, SPEC.sign.dotsHigh);
    const litIdx = sg.lit instanceof Set ? [...sg.lit] : (sg.lit || []).map((on, i) => (on ? i : -1)).filter(i => i >= 0);
    inspect.signOn.geometry.dispose();
    inspect.signOn.geometry = geom(litIdx.flatMap(i => BUS[0].signDots[i] || []));
    inspect.route = b.v.route;
  }
  requestAnimationFrame(sizeInspect);
}
const CALLOUTS = [
  { key: 'sign', side: 'left', y: 0.16 }, { key: 'driver', side: 'left', y: 0.5 },
  { key: 'seated', side: 'right', y: 0.14 }, { key: 'standing', side: 'right', y: 0.42 }, { key: 'door', side: 'right', y: 0.72 },
];
const calloutEls = {};
for (const c of CALLOUTS) { const el = document.createElement('div'); el.className = 'callout'; $('callouts').appendChild(el); calloutEls[c.key] = el; }
function drawInspect(now, dt) {
  if (!tracked || !inspect || now - inspect.lastDraw < 1000 / LOOK.inspect.fps) return;
  inspect.lastDraw = now;
  const b = tracked, p = b.p, load = p ? p.load : 0, full = load >= CAP;
  if (!REDUCED && inspect.drag === null && now > inspect.resumeAt) inspect.angle += (2 * Math.PI / LOOK.inspect.secondsPerTurn) * (now - (inspect.lastTurn || now)) / 1000;
  inspect.lastTurn = now;
  inspect.turn.rotation.y = inspect.angle;
  inspect.riders.geometry.setDrawRange(0, Math.min(load, CAP));
  inspect.riders.material = pointMat(full ? 'hot' : 'signal', 4);
  const dwell = p && p.dwelling;
  inspect.doorCore.color.set(dwell ? C.hot : C.paper);
  inspect.coreM.color.set(full ? C.hot : C.paper);
  // the close-up gets its glow from the drawn halo lines, not a second bloom pass: bloom is the costliest
  // part of a frame on integrated graphics, and two of them halved the frame rate
  inspect.r.render(inspect.sc, inspect.cam);
  // callouts with leader lines to the parts they describe
  const box = $('inspect'), w = box.clientWidth, h = box.clientHeight;
  const seats = BUS[0].seatAnchors, stands = BUS[0].standAnchors;
  const nSeat = Math.min(load, SEATED), nStand = Math.max(0, load - SEATED);
  const avg = pts => pts.reduce((a, q) => [a[0] + q[0] / pts.length, a[1] + q[1] / pts.length, a[2] + q[2] / pts.length], [0, 0, 0]);
  const sd = BUS[0].signDots;
  const e = p && b.v.ev[p.i];
  const anchors = {
    sign: [sd[0], `Route <b>${b.v.route}</b>`],
    driver: [BUS[0].driverSeat, 'Driver'],
    seated: [avg(seats.slice(0, Math.max(1, nSeat))), `<b>${nSeat}</b> seated of ${SEATED}`],
    standing: [avg(stands.slice(0, Math.max(1, nStand))), `<b>${nStand}</b> standing`],
    door: [BUS[0].doorCentres.front, e ? `${e.net >= 0 ? '+' : ''}<b>${e.net}</b> at ${R.stops[e[1]].name}` : 'Doors'],
  };
  let svg = '';
  inspect.body.updateMatrixWorld(true);
  for (const c of CALLOUTS) {
    const [pt, html] = anchors[c.key];
    tmpV.set(pt[0], pt[1], pt[2]).applyMatrix4(inspect.body.matrixWorld).project(inspect.cam);
    const ax = (tmpV.x + 1) / 2 * w, ay = (1 - tmpV.y) / 2 * h;
    const el = calloutEls[c.key];
    el.innerHTML = html;
    const lx = c.side === 'left' ? 6 : w - el.offsetWidth - 6, ly = c.y * h;
    el.style.transform = `translate(${lx}px, ${ly - 9}px)`;
    const ex = c.side === 'left' ? lx + el.offsetWidth + 2 : lx - 2;
    svg += `<path d="M${ex} ${ly} H${(ex + ax) / 2} L${ax} ${ay}" fill="none" stroke="${C.brick}" stroke-width="1"/><circle cx="${ax}" cy="${ay}" r="2" fill="${C.signal}"/>`;
  }
  $('leaders').innerHTML = svg;
}

/* ------------------------------------------------------------------ HUD: fleet list, facts, log, scrubber */
const routeHeads = {};
function buildFleetList() {
  const ul = $('fleetList'); ul.innerHTML = '';
  let route = null;
  for (const b of fleet) {
    if (b.v.route !== route) { route = b.v.route; const li = document.createElement('li'); li.className = 'route'; li.textContent = 'Route ' + route; ul.appendChild(li); routeHeads[route] = li; }
    const li = document.createElement('li');
    li.innerHTML = `<button type="button"><span>${b.v.sign}</span><span class="bar"><i></i></span><span class="n"></span></button>`;
    li.firstChild.onclick = e => track(b, e.detail === 0);
    b.li = li; ul.appendChild(li);
  }
}
function updateFleetList() {
  const q = $('search').value.trim().toLowerCase();
  let on = 0;
  for (const b of fleet) {
    const p = b.p, load = p ? p.load : 0;
    if (p) on++;
    const btn = b.li.firstChild;
    btn.className = !p ? 'off' : load >= CAP ? 'full' : '';
    btn.querySelector('i').style.width = (100 * Math.min(1, load / CAP)) + '%';
    btn.querySelector('.n').textContent = p ? load : 'off';
    btn.setAttribute('aria-label', `${b.v.sign}, ${p ? load + ' riders' : 'not in service'}`);
    b.li.hidden = !p || (q && !b.v.sign.toLowerCase().includes(q) && !b.v.route.toLowerCase().startsWith(q));
  }
  for (const [r, li] of Object.entries(routeHeads)) li.hidden = !fleet.some(b => b.v.route === r && !b.li.hidden);
  $('fleetCount').textContent = `${on} of ${fleet.length}`;
  $('inservice').textContent = `${on} buses on the road`;
}
function markFleetList() { for (const b of fleet) b.li && b.li.firstChild.setAttribute('aria-current', b === tracked); }

function updateFacts() {
  if (!tracked) return;
  const b = tracked, p = b.p, rows = [];
  if (!p) {
    const last = b.v.ev[b.v.ev.length - 1];
    const nextBlock = b.v.ev.find(e => e[2] > state.t);
    rows.push(['Status', nextBlock ? `Between trips, back at ${RP.hhmm(nextBlock[2])}` : `Out of service since ${RP.hhmm(last[3])}`]);
  } else {
    const ns = RP.nextStop(b.v, state.t), gaps = RP.gapsAt(R, b.v, state.t);
    rows.push(['Riders', `<span class="big">${p.load}</span> of ${CAP}${p.load >= CAP ? ', full' : ''}`]);
    rows.push([ns.here ? 'At' : 'Next stop', R.stops[ns.stop].name]);
    rows.push([ns.here ? 'Leaves' : 'Arrives', RP.hhmm(ns.here ? ns.dep : ns.arr, true)]);
    const leftToday = R.events.filter(e => e.v === b.v.id && e.t <= state.t);
    rows.push(['Left full today', leftToday.length ? `${leftToday.length} time${leftToday.length > 1 ? 's' : ''}, ${leftToday.reduce((a, e) => a + e.waiting, 0)} people still waiting` : 'Not yet']);
    if (gaps) {
      const med = R.medianHeadway[b.v.route];
      rows.push(['Bus ahead left', gaps.ahead === null ? 'None today yet' : `<span class="${gaps.ahead < med / 4 ? 'warn' : ''}">${(gaps.ahead / 60).toFixed(1)} min earlier</span>`]);
      rows.push(['Bus behind due', gaps.behind === null ? 'None later today' : `${(gaps.behind / 60).toFixed(1)} min later`]);
      rows.push(['Usual gap on this route', `${(med / 60).toFixed(1)} min`]);
    }
  }
  $('facts').innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  drawSpark();
}
function drawSpark() {
  const cv = $('spark'), w = cv.clientWidth, h = 44, dpr = devicePixelRatio || 1;
  cv.width = w * dpr; cv.height = h * dpr;
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const ev = tracked.v.ev, t0 = 5.5 * 3600, t1 = 27.75 * 3600;
  const X = t => (t - t0) / (t1 - t0) * w, Y = l => h - 2 - l / CAP * (h - 4);
  ctx.strokeStyle = C.brick; ctx.beginPath(); ctx.moveTo(0, Y(CAP)); ctx.lineTo(w, Y(CAP)); ctx.stroke();
  ctx.strokeStyle = C.signal; ctx.lineWidth = 1.2; ctx.beginPath();
  let started = false;
  for (const e of ev) { if (e[2] > state.t) break; if (!started) { ctx.moveTo(X(e[2]), Y(e[4])); started = true; } else ctx.lineTo(X(e[2]), Y(e[4])); }
  ctx.stroke();
  ctx.fillStyle = C.hot; ctx.fillRect(X(state.t) - 0.5, 0, 1, h);
}

function updateLog(force) {
  const mine = $('logMine').checked && tracked;
  const idx = R.events.findIndex(e => e.t > state.t);
  const upto = idx < 0 ? R.events.length : idx;
  if (!force && upto === updateLog.last && mine === updateLog.mine) return;
  updateLog.last = upto; updateLog.mine = mine;
  const list = [];
  for (let i = upto - 1; i >= 0 && list.length < 14; i--) { const e = R.events[i]; if (mine && e.v !== tracked.v.id) continue; list.push(e); }
  $('log').innerHTML = list.length ? list.map(e => `<li><time>${RP.hhmm(e.t)}</time>${R.byId[e.v].sign} left ${R.stops[e.stop].name} full, <span class="hot">${e.waiting} still waiting</span></li>`).join('')
    : `<li class="muted">No full buses ${mine ? 'for this bus ' : ''}yet today. Full buses that leave people waiting show up here.</li>`;
}

let scrubData = null;
function precomputeScrub() {
  const t0 = 5.5 * 3600, t1 = 27.75 * 3600, bin = 600, n = Math.ceil((t1 - t0) / bin);
  const on = new Array(n).fill(0), full = new Array(n).fill(0);
  for (let i = 0; i < n; i++) on[i] = RP.inService(R, t0 + (i + 0.5) * bin);
  for (const e of R.events) { const i = Math.floor((e.t - t0) / bin); if (i >= 0 && i < n) full[i]++; }
  scrubData = { t0, t1, bin, n, on, full, maxOn: Math.max(...on, 1), maxFull: Math.max(...full, 1) };
  drawScrub();
}
function drawScrub() {
  if (!scrubData) return;
  const cv = $('scrub'), w = cv.clientWidth, h = 54, dpr = devicePixelRatio || 1;
  cv.width = w * dpr; cv.height = h * dpr;
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const { t0, t1, n, on, full, maxOn, maxFull } = scrubData, bw = w / n;
  ctx.font = `12px ${getComputedStyle(document.body).fontFamily}`;
  for (let i = 0; i < n; i++) {
    const hOn = on[i] / maxOn * 30; ctx.fillStyle = C.rust; ctx.fillRect(i * bw, 34 - hOn, Math.max(1, bw - 1), hOn);
    if (full[i]) { const hf = full[i] / maxFull * 14; ctx.fillStyle = C.hot; ctx.fillRect(i * bw, 36, Math.max(1, bw - 1), hf); }
  }
  ctx.fillStyle = C.paper; ctx.globalAlpha = 0.75;
  for (let hr = 6; hr <= 27; hr += 3) { const x = (hr * 3600 - t0) / (t1 - t0) * w; ctx.fillText(RP.hhmm(hr * 3600), x + 2, 53); ctx.fillRect(x, 0, 1, 4); }
  ctx.globalAlpha = 1;
  const x = (state.t - t0) / (t1 - t0) * w;
  ctx.fillStyle = C.signal; ctx.fillRect(x - 1, 0, 2, 50);
  cv.setAttribute('aria-valuetext', RP.hhmm(state.t));
}
{
  const cv = $('scrub');
  const at = e => { const r = cv.getBoundingClientRect(); return scrubData.t0 + (e.clientX - r.left) / r.width * (scrubData.t1 - scrubData.t0); };
  let dragging = false;
  cv.addEventListener('pointerdown', e => { dragging = true; cv.setPointerCapture(e.pointerId); seek(at(e)); });
  cv.addEventListener('pointermove', e => { if (dragging) seek(at(e)); });
  cv.addEventListener('pointerup', () => { dragging = false; });
  cv.setAttribute('role', 'slider'); cv.tabIndex = 0;
  cv.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') seek(state.t - 300); if (e.key === 'ArrowRight') seek(state.t + 300); });
}

/* ------------------------------------------------------------------ URL */
let lastUrl = 0;
function syncUrl(now) {
  if (EMBED) return;
  if (!now && performance.now() - lastUrl < 1000) return;
  lastUrl = performance.now();
  const u = new URLSearchParams();
  u.set('day', dayName); u.set('t', RP.hhmm(state.t, true)); u.set('speed', +state.speed.toPrecision(4));
  if (tracked) u.set('bus', tracked.v.sign.replace(' ', '-'));
  if (camMode !== 'overview') u.set('cam', camMode);
  if (schemeName !== (PAL.defaultScheme || 'matrix')) u.set('scheme', schemeName);
  if (Q.get('stats')) u.set('stats', 1);
  history.replaceState(null, '', '?' + u);
}

/* ------------------------------------------------------------------ quality and size */
const quality = { level: 0, bloom: true, lowSince: 0, fps: 60, workMs: 0 };
function degrade() {
  quality.level++;
  if (quality.level === 1) { if (renderer.getPixelRatio() > 1) { renderer.setPixelRatio(1); resize(); } else quality.level++; }
  if (quality.level === 2) { quality.bloom = false; bloom.enabled = false; }
  if (quality.level === 3) { for (const b of fleet) b.maxLod = 1; }
}
function resize() {
  const w = innerWidth, h = innerHeight;
  document.documentElement.style.setProperty('--top-h', (document.querySelector('.top').offsetHeight + 18) + 'px');
  renderer.setSize(w, h, false); composer.setSize(w, h);
  // composer.setSize resizes the bloom pass to full size; put it back to the cheaper scale from look.json
  const pr = renderer.getPixelRatio(), bs = LOOK.bloom.resolutionScale;
  bloom.setSize(Math.round(w * pr * bs), Math.round(h * pr * bs));
  camera.aspect = w / h; camera.updateProjectionMatrix();
  for (const m of fatMats) if (!inspect || ![inspect.haloM, inspect.coreM, inspect.doorHalo, inspect.doorCore].includes(m)) m.resolution.set(w, h);
  drawScrub(); sizeInspect();
}
addEventListener('resize', resize);

/* ------------------------------------------------------------------ intro: the view plots itself in, once per visit */
function intro() {
  if (REDUCED || sessionStorage.getItem('opsIntro')) return null;
  sessionStorage.setItem('opsIntro', '1');
  const cv = $('rain'), ctx = cv.getContext('2d'), dpr = devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.scale(dpr, dpr);
  const glyphs = 'ABCEFHLXR0123456789:.-';
  const cols = Math.ceil(innerWidth / 18), drops = Array.from({ length: cols }, () => -Math.random() * 40);
  const start = performance.now(), dur = LOOK.motion.drawInMs;
  cv.style.opacity = 1;
  return now => {
    const k = clamp((now - start) / dur, 0, 1);
    for (const o of Object.values(routeObjs)) o.idle.geometry.instanceCount = Math.floor(easeOut(k) * o.total / 2);
    fleetRoot.visible = k > 0.55;
    ctx.globalAlpha = 0.18; ctx.fillStyle = C.bg; ctx.fillRect(0, 0, innerWidth, innerHeight); ctx.globalAlpha = 1;
    ctx.fillStyle = col(C.rain || 'signal'); ctx.font = '15px ' + getComputedStyle(document.body).fontFamily;
    drops.forEach((d, i) => { ctx.fillText(glyphs[(Math.random() * glyphs.length) | 0], i * 18, d * 18); drops[i] = d + 1; });
    cv.style.opacity = String(1 - easeOut(k));
    if (k >= 1) { cv.style.opacity = 0; for (const o of Object.values(routeObjs)) o.idle.geometry.instanceCount = Infinity; fleetRoot.visible = true; return true; }
    return false;
  };
}

/* ------------------------------------------------------------------ frame */
const bootAt = performance.now(), FX = Q.get('fx');
let introStep = null, lastHud = 0, lastBunch = 0, frames = 0, fpsT0 = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const work0 = performance.now();
  renderer.info.reset();
  const dtMs = Math.min(100, now - lastFrame); lastFrame = now;
  const prevT = state.t;
  if (EMBED && embedT !== null) { state.t = embedT; embedT = null; }
  if (state.playing) state.t += dtMs * SIM_SEC_PER_MS * state.speed;
  if (state.t > R.tMax + 600) { state.t = R.tMax + 600; setPlaying(false); }

  // camera
  if (glide) {
    const k = clamp((now - glide.t0) / glide.ms, 0, 1), e = easeInOut(k);
    const to = camMode !== 'overview' && tracked ? busPose(tracked, camMode) : glide.to;
    camera.position.lerpVectors(glide.from.pos, to.pos, e); controls.target.lerpVectors(glide.from.target, to.target, e);
    if (k >= 1) glide = null;
  }
  const camDist = camera.position.distanceTo(controls.target);
  const scale = camMode === 'overview' ? clamp(camDist / 320, 1, 6) : (camMode === 'plan' ? 3 : 1);

  // buses
  const h = innerHeight, pxPerM = d => h / (2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  for (const b of fleet) {
    placeBus(b, state.t, scale);
    if (!b.visible) continue;
    const d = camera.position.distanceTo(b.pos), px = BUS_L * scale * pxPerM(d);
    let lod = px < 14 ? 2 : px < 150 ? 1 : 0;
    if (b.maxLod) lod = Math.max(lod, b.maxLod);
    const load = b.p.load, full = load >= CAP;
    const st = tracked && tracked !== b && tracked.v.route !== b.v.route ? 'dim' : full ? 'full' : 'normal';
    const m = mat(busState[st]);
    b.lod2.visible = lod === 2; b.lod1.visible = lod === 1; b.lod0.visible = lod === 0;
    b.lod2.material = m; b.lod1.material = m;
    b.load.visible = lod === 1 && load > 0; b.load.scale.x = BUS_L * load / CAP; b.load.material = mat(full ? 'hot' : 'paper', st === 'dim' ? 0.3 : 0.9);
    if (lod === 0) {
      if (!b.lod0Built) buildLod0(b);
      b.lod0lit.material = tracked === b && !full ? mat('paper') : m;
      b.riders.geometry.setDrawRange(0, riderStarts[Math.min(load, riderStarts.length - 1)]);
      b.riders.material = mat(full ? 'hot' : 'signal');
      const rot = -(b.travel || 0) / SPEC.wheels.radius;
      for (const w of b.wheels) w.rotation.z = rot;
    }
  }
  if (tracked && camMode !== 'overview' && !glide && tracked.visible) {
    const pose = busPose(tracked, camMode), k = 1 - Math.exp(-dtMs / 1000 * 3.5);
    camera.position.lerp(pose.pos, k); controls.target.lerp(pose.target, k);
  }
  if (camMode === 'overview') controls.update(); else camera.lookAt(controls.target);
  scene.fog.near = camDist * 0.8; scene.fog.far = camDist * 3.2 + 2000;
  // close up, many bright lines fill the frame and the widest bloom levels wash it grey; the glow
  // fades toward look.json bloom.nearFactor as the camera comes in, so close views stay crisp
  const B = LOOK.bloom, nearK = clamp((camDist - B.nearDistance) / (B.farDistance - B.nearDistance), 0, 1);
  bloom.strength = B.strength * (B.nearFactor + (1 - B.nearFactor) * nearK);

  // stops
  for (let i = 0; i < stopObjs.length; i++) {
    const s = stopObjs[i], n = RP.waitingAt(R, i, state.t), hot = now < s.hotUntil;
    s.g.scale.setScalar(scale);
    s.queue.geometry.setDrawRange(0, Math.min(n, QUEUE_MAX) * VERTS_STAND);
    s.queue.material = mat(hot ? 'hot' : 'signal');
    const near = camDist < 2600 || (tracked && GEO.routes[tracked.v.route].stopAt[i] !== undefined);
    s.tag.show = near || n > 0;
    s.tag.el.className = 'tag stop' + (hot ? ' hot' : '');
    const html = near ? `${s.name}${n ? ` <b>${n} waiting</b>` : ''}` : `<b>${n}</b>`;
    if (s.tag.html !== html) { s.tag.el.innerHTML = html; s.tag.html = html; }
  }

  // events crossed this frame: full departures leave a burst at the stop
  if (state.t > prevT) {
    while (lastEventIdx + 1 < R.events.length && R.events[lastEventIdx + 1].t <= state.t) {
      const e = R.events[++lastEventIdx];
      if (e.t > prevT && state.t - prevT < 1800) burst(e.stop, e.waiting);
    }
  } else if (state.t < prevT) seek(state.t);
  for (const bu of bursts) {
    const k = (now - bu.born) / LOOK.motion.leftBehindBurstMs;
    bu.pts.visible = k < 1;
    if (k < 1) { const r = (REDUCED ? 30 : 10 + 50 * easeOut(k)) * scale; bu.pts.scale.set(r, 1, r); bu.pts.material.opacity = REDUCED ? 0.9 : 1 - k; }
  }

  // bunching: same-route buses much closer than the route's usual gap
  if (now - lastBunch > 500) {
    lastBunch = now;
    const pos = bunchGeom.attributes.position.array; let n = 0;
    for (const b of fleet) {
      if (!b.visible || n >= 60) continue;
      const g = RP.gapsAt(R, b.v, state.t);
      if (!g || g.ahead === null || g.ahead >= R.medianHeadway[b.v.route] / 4) continue;
      const a = fleet.find(x => x.v.id === g.aheadV);
      if (!a || !a.visible || a.pos.distanceTo(b.pos) > 2500) continue;
      pos.set([b.pos.x, 4, b.pos.z, a.pos.x, 4, a.pos.z], n * 6); n++;
    }
    bunchGeom.setDrawRange(0, n * 2); bunchGeom.attributes.position.needsUpdate = true;
    bunchLines.computeLineDistances();
  }

  // tags
  const w = innerWidth;
  if (tracked && tracked.visible) {
    busTag.pos.copy(tracked.pos).y += 6 * scale; busTag.el.textContent = tracked.v.sign;
    const g = RP.gapsAt(R, tracked.v, state.t);
    [[g && g.aheadV, g && g.ahead, 'left'], [g && g.behindV, g && g.behind, 'due']].forEach(([id, sec, word], k) => {
      const o = id !== null && id !== undefined && fleet.find(x => x.v.id === id);
      gapTags[k].show = !!(o && o.visible);
      if (o && o.visible) { gapTags[k].pos.copy(o.pos).y += 6 * scale; gapTags[k].el.textContent = `${o.v.sign}, ${word} ${(sec / 60).toFixed(1)} min ${k ? 'after' : 'before'}`; }
    });
  } else if (tracked) { busTag.show = false; gapTags.forEach(g => (g.show = false)); }
  if (tracked) busTag.show = tracked.visible;
  for (const t of Object.values(tagEls)) placeTag(t, w, h);

  // clock and panels
  $('clock').textContent = RP.hhmm(state.t, true);
  if (now - lastHud > 300) { lastHud = now; updateFleetList(); updateFacts(); updateLog(); drawScrub(); syncUrl(); }

  if (introStep && introStep(now)) introStep = null;
  if (FX === 'composer') { bloom.enabled = false; composer.render(); }          // diagnostics: ?fx=composer|direct
  else if (FX === 'direct') renderer.render(scene, camera);
  else if (C.bloom && quality.bloom) composer.render(); else renderer.render(scene, camera);
  drawInspect(now, dtMs);
  quality.workMs = quality.workMs * 0.9 + (performance.now() - work0) * 0.1;

  // frame rate and adaptive quality
  frames++;
  if (now - fpsT0 > 1000) {
    quality.fps = frames * 1000 / (now - fpsT0); frames = 0; fpsT0 = now;
    // step quality down only when this page is the bottleneck, not a display or browser capped at 30 Hz
    if (Q.get('adaptive') !== '0' && quality.fps < 45 && quality.workMs > 12 && !document.hidden && !introStep && !glide && now - bootAt > 3000) { if (!quality.lowSince) quality.lowSince = now; else if (now - quality.lowSince > 2000 && quality.level < 3) { degrade(); quality.lowSince = 0; } }
    else quality.lowSince = 0;
    if (quality.level && !quality.logged) { quality.logged = true; console.info(`3D view: quality lowered to step ${quality.level} (${quality.fps.toFixed(0)} fps, ${quality.workMs.toFixed(1)} ms work)`); }
    if (Q.get('stats')) { $('stats').hidden = false; $('stats').textContent = `${quality.fps.toFixed(0)} fps, ${quality.workMs.toFixed(1)} ms of work per frame, ${renderer.info.render.calls} draw calls, ${Math.round(renderer.info.render.lines / 1000)}k line segments, quality step ${quality.level}`; }
  }
}

/* ------------------------------------------------------------------ controls wiring */
buildSpeedChips(); buildCamButtons();
for (const [k, s] of Object.entries(PAL.schemes)) $('scheme').add(new Option(s.label, k));
$('scheme').value = schemeName;
$('scheme').onchange = e => { applyScheme(e.target.value); syncUrl(true); };
$('play').onclick = () => setPlaying(!state.playing);
$('release').onclick = e => release(e.detail === 0);
$('prevBus').onclick = e => stepRoute(-1, e.detail === 0);
$('nextBus').onclick = e => stepRoute(1, e.detail === 0);
$('logMine').onchange = () => updateLog(true);
$('fleetBtn').onclick = () => { const on = document.documentElement.classList.toggle('show-fleet'); $('fleetBtn').setAttribute('aria-expanded', on); };
const showHelp = open => { $('help').hidden = !open; $('helpBtn').setAttribute('aria-expanded', open); };
$('helpBtn').onclick = () => showHelp($('help').hidden);
$('helpClose').onclick = () => { showHelp(false); $('helpBtn').focus(); };
// the full page opens with Settings showing; the copy embedded in the story never shows it
if (!EMBED) showHelp(true);
$('day').onchange = async e => { if (e.target.value === 'finals') await ensureFinals(); loadDay(e.target.value); syncUrl(true); };
$('search').addEventListener('keydown', e => {
  if (e.key === 'Enter') { const b = fleet.find(x => !x.li.hidden && RP.busAt(x.v, state.t)) || fleet.find(x => !x.li.hidden); if (b) track(b, true); }
  if (e.key === 'Escape') { e.target.value = ''; e.target.blur(); }
});
$('search').addEventListener('input', updateFleetList);
addEventListener('keydown', e => {
  if (e.target.matches('input, select, textarea')) return;
  const k = e.key;
  if (k === ' ') { e.preventDefault(); setPlaying(!state.playing); }
  else if (k >= '1' && k <= '4') setCam(CAMS[+k - 1][0], true);
  else if (k === '[') stepRoute(-1, true);
  else if (k === ']') stepRoute(1, true);
  else if (k === ',' || k === '<') { if (!state.playing) seek(state.t - (e.shiftKey ? 60 : 10)); }
  else if (k === '.' || k === '>') { if (!state.playing) seek(state.t + (e.shiftKey ? 60 : 10)); }
  else if (k === '/') { e.preventDefault(); document.documentElement.classList.add('show-fleet'); $('fleetBtn').setAttribute('aria-expanded', true); $('search').focus(); }
  else if (k === 'Escape') { if (!$('help').hidden) showHelp(false); else release(true); }
});
$('exit').addEventListener('click', () => { $('exit').href = `../index.html?t=${RP.hhmm(state.t)}#day`; });
document.addEventListener('visibilitychange', () => { lastFrame = performance.now(); });

/* ------------------------------------------------------------------ story moments */
// the stop where full buses will leave the most people behind in the next 45 minutes
function crowdStop(t, win = 2700) {
  const n = {};
  for (const e of R.events) if (e.t >= t && e.t <= t + win) n[e.stop] = (n[e.stop] || 0) + e.waiting;
  const best = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  return best ? +best[0] : -1;
}
// isometric: 45 degrees round, 35.26 degrees down, far enough out to see buses coming in
function isoPose(pos) {
  const dist = LOOK.camera?.isoDistance ?? 850, el = THREE.MathUtils.degToRad(35.26), az = THREE.MathUtils.degToRad(45), h = dist * Math.cos(el);
  return { pos: pos.clone().add(new THREE.Vector3(h * Math.sin(az), dist * Math.sin(el), h * Math.cos(az))), target: pos.clone() };
}
// the first full departure at or after t (at the given stop if any) whose bus is already on the road at t - lead
function fullBusMoment(t, stop = -1, lead = 240) {
  for (const e of R.events) {
    if (e.t < t || (stop >= 0 && e.stop !== stop)) continue;
    const bus = fleet.find(x => x.v.id === e.v), t0 = Math.max(t, e.t - lead);
    if (bus && RP.busAt(bus.v, t0)) return { t: t0, bus, stop: e.stop };
  }
  return null;
}
function lookAtStop(i) {
  const s = stopObjs[i]; if (!s) return;
  release(true); setCam('overview', true);
  startGlide(isoPose(s.pos));
}

/* ------------------------------------------------------------------ embedded: messages from the story page */
let embedT = null;
if (EMBED) addEventListener('message', ev => {
  const m = ev.data;
  if (ev.origin !== location.origin || !m || !m.ru) return;
  if (m.type === 'time') embedT = m.t;
  else if (m.type === 'replay') { loadDay(m.day || 'custom', m.rep, m.cap); seek(state.t); }
  else if (m.type === 'focus') {
    if (m.t != null) { embedT = null; seek(m.t); }
    const stop = m.stop ? stopObjs.findIndex(o => o.name === m.stop) : -1;
    if (m.kind === 'stop') lookAtStop(stop);
    else if (m.kind === 'crowd') lookAtStop(crowdStop(state.t));
    else if (m.kind === 'fullbus') {
      // the page names a bus that is full now (or at its next stop); otherwise find one
      const named = m.bus != null && fleet.find(x => x.v.id === m.bus);
      const bus = named || (fullBusMoment(state.t, stop) || fullBusMoment(state.t) || {}).bus;
      if (bus) { placeBus(bus, state.t, 1); track(bus); }
    }
    else { release(true); setCam('overview'); }
  }
});

/* ------------------------------------------------------------------ start */
if (dayName === 'finals') { try { await ensureFinals(); } catch { dayName = 'class'; } }
loadDay(dayName);
setSpeed(SPEEDS.some(([, s]) => Math.abs(s - state.speed) < 1e-9) ? state.speed : 20 * REAL);
setPlaying(state.playing);
applyScheme(schemeName);
resize();
const ov = overviewPose(); camera.position.copy(ov.pos); controls.target.copy(ov.target); controls.update();
setCam('overview', true);
const wanted = Q.get('bus') && fleet.find(b => b.v.sign.replace(' ', '-') === Q.get('bus'));
if (wanted) {
  placeBus(wanted, state.t, 1);
  track(wanted, true);
  const c = Q.get('cam'); if (c && CAMS.some(([id]) => id === c)) setCam(c, true);
  if (wanted.visible) { const pose = busPose(wanted, camMode === 'overview' ? 'follow' : camMode); camera.position.copy(pose.pos); controls.target.copy(pose.target); }
}
seek(state.t);
// with no time or bus in the link, open at 1:45 pm looking at the stop about to crowd up
if (!EMBED && !Q.get('t') && !wanted) {
  lookAtStop(crowdStop(state.t));
}
if (EMBED) { setPlaying(false); $('release').textContent = 'Back to overview'; }
introStep = intro();
toParent({ type: 'ready' });
requestAnimationFrame(frame);
