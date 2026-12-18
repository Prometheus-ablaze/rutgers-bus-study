/* Runs the simulator off the main thread for the story page.
 * Message in:  { id, preset, lab: { capacity, allDoor, rule, freq: {ROUTE: multiplier}, passingMin, attendance }, timeline }
 * Message out: { id, ok, result } or { id, ok: false, error } */
// engine and scenarios change often while you experiment, so skip the browser cache for them
importScripts('data/rutgers_data.js', 'engine.js?t=' + Date.now(), 'scenarios.js?t=' + Date.now());

function buildConfig(msg) {
  const base = (SCENARIOS[msg.preset] || SCENARIOS.baseline).config;
  const cfg = JSON.parse(JSON.stringify(base, (k, v) => (typeof v === 'function' ? undefined : v)));
  if (base.demand && base.demand.classTransform) (cfg.demand = cfg.demand || {}).classTransform = base.demand.classTransform;
  const L = msg.lab || {};
  if (L.capacity) cfg.vehicle = Object.assign({}, cfg.vehicle, { capacity: L.capacity });
  if (L.allDoor) cfg.dwell = Object.assign({}, cfg.dwell, { boardAllDoors: true });
  if (L.rule && L.rule !== 'preset') {
    cfg.control = L.rule === 'headway'
      ? { rule: 'headway', headwayRatio: 0.85, maxHoldSec: 240, controlStops: 'tripStarts' }
      : { rule: L.rule };
  }
  const hs = {};
  for (const [r, m] of Object.entries(L.freq || {})) if (m && Math.abs(m - 1) > 1e-6) hs[r] = 1 / m;
  if (Object.keys(hs).length) {
    cfg.network = Object.assign({}, cfg.network);
    cfg.network.headwayScale = Object.assign({}, cfg.network.headwayScale || {}, hs);
  }
  if (L.passingMin) { const x = L.passingMin; (cfg.demand = cfg.demand || {}).classTransform = (s, e) => [s + x, e]; }
  // the sliders start at the model's own values (attendance 80%, bus users 25%); a moved slider overrides the preset
  const DD = RUSim.DEFAULTS.demand;
  if (L.attendance && L.attendance / 100 !== DD.attendance) (cfg.demand = cfg.demand || {}).attendance = L.attendance / 100;
  if (L.busUsers && L.busUsers / 100 !== DD.busUserShare) (cfg.demand = cfg.demand || {}).busUserShare = L.busUsers / 100;
  cfg.seed = 1;
  if (msg.timeline) cfg.record = { timeline: true };
  return cfg;
}

onmessage = e => {
  const msg = e.data;
  try {
    const r = RUSim.run(RUTGERS_DATA, buildConfig(msg));
    delete r.config; delete r.calibration;
    postMessage({ id: msg.id, ok: true, result: r });
  } catch (err) {
    postMessage({ id: msg.id, ok: false, error: String(err && err.message || err) });
  }
};
