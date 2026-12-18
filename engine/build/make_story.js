#!/usr/bin/env node
/* Builds bundles/story_data.js for the story page (index.html):
 *   - one baseline run with the replay timeline (bus stop events, crowds, class arrivals per 5 min)
 *   - the summary of every scenario in runs/scenarios/*.json (seed 1)
 *   - batch: ranges over many seeds from runs/batch/ (run `node engine/analysis/run_batch.js` first):
 *       the middle 90% (5th-95th percentile) of each headline figure across simulated days, the per-seed paired
 *       difference of every scenario against the baseline, and the arrival-margin sensitivity sweep
 * Usage: node engine/build/make_story.js
 */
const fs = require('fs');
const path = require('path');
const P = require('../paths.js');   // engine/paths.js: the only place that knows folders
const RUSim = require('../core/engine.js');
const DATA = require(P.bundles('rutgers_data.js'));
const SCENARIOS = require('../core/scenarios.js');

const r = RUSim.run(DATA, { seed: 1, record: { timeline: true } });
const tl = r.timeline;
const pick = x => ({
  demand: x.demand, riders: x.riders, classes: x.classes, service: x.service, routes: x.routes,
  stops: x.stops, worstPassups: x.worstPassups, boardingsByHour: x.boardingsByHour,
});
const scen = {};
const dir = P.runs('scenarios');
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json') && f !== 'optimize.json')) {
  const name = f.replace('.json', '');
  if (!SCENARIOS[name]) continue;
  scen[name] = Object.assign({ description: SCENARIOS[name].description }, pick(JSON.parse(fs.readFileSync(path.join(dir, f)))));
}

// ---------------------------------------------------------------- many-seed ranges
// quantile with linear interpolation (type 7, as numpy's default)
function q(xs, p) {
  const s = xs.slice().sort((a, b) => a - b), h = (s.length - 1) * p, lo = Math.floor(h);
  return s[lo] + (h - lo) * ((s[Math.min(lo + 1, s.length - 1)]) - s[lo]);
}
const band = xs => ({ mid: q(xs, 0.5), lo: q(xs, 0.05), hi: q(xs, 0.95), mean: xs.reduce((a, b) => a + b, 0) / xs.length });
const get = (o, k) => k.split('.').reduce((a, x) => (a == null ? a : a[x]), o);
const onTime = x => x.classes.tripsToClass - x.classes.lateTrips;

function readGroup(group, name) {
  const d = P.runs('batch', group, name);
  if (!fs.existsSync(d)) return null;
  const runs = {};
  for (const f of fs.readdirSync(d)) { const m = /^s(\d+)\.json$/.exec(f); if (m) runs[+m[1]] = JSON.parse(fs.readFileSync(path.join(d, f))); }
  return Object.keys(runs).length ? runs : null;
}
// headline figures for one set of runs
const FIGS = ['classes.lateShare', 'classes.lateTrips', 'classes.tripsToClass', 'classes.meanLatenessMin', 'riders.boardings',
  'riders.passups', 'riders.ridersLeftBehind', 'riders.abandonedToWalk', 'riders.meanWaitMin', 'service.vehicleHours', 'service.otpOnTime'];
function figures(runs) {
  const xs = Object.values(runs), out = {};
  for (const k of FIGS) out[k] = band(xs.map(x => get(x, k)));
  out.onTime = band(xs.map(onTime));
  for (const grp of ['byKind', 'byBufferMin', 'bySegment']) {
    out[grp] = {};
    const keys = new Set(xs.flatMap(x => Object.keys(x.classes[grp] || {})));
    for (const k of keys) {
      const v = xs.map(x => x.classes[grp][k]).filter(Boolean);
      out[grp][k] = { trips: band(v.map(y => y.trips)), lateShare: band(v.map(y => y.lateShare)), lateTrips: band(v.map(y => y.lateTrips)), meanLateMin: band(v.map(y => y.meanLateMin)) };
    }
  }
  return out;
}
// scenario against baseline, seed by seed (common random numbers): only seeds both have
function paired(runs, base) {
  const seeds = Object.keys(runs).filter(s => base[s]);
  const d = k => band(seeds.map(s => k(runs[s]) - k(base[s])));
  const onT = d(onTime);
  return {
    seeds: seeds.length,
    onTime: Object.assign(onT, { clear: onT.lo > 0 || onT.hi < 0 }),   // clear: the middle 90% of paired differences is all on one side of zero
    lateShare: d(x => x.classes.lateShare),
    vehicleHours: d(x => x.service.vehicleHours),
  };
}

let batch = null;
const base = readGroup('scenarios', 'baseline');
if (base) {
  batch = { seeds: Object.keys(base).length, baseline: figures(base), scenarios: {}, buffer: [] };
  for (const name of Object.keys(SCENARIOS)) {
    if (name === 'baseline') continue;
    const runs = readGroup('scenarios', name);
    if (runs) batch.scenarios[name] = Object.assign(paired(runs, base), { lateShareBand: band(Object.values(runs).map(x => x.classes.lateShare)), meanLatenessMin: band(Object.values(runs).map(x => x.classes.meanLatenessMin)) });
  }
  // arrival-margin sweep: mean margin -> share late (all, from home, between classes). Mean 5 with spread = baseline.
  const sweep = [{ name: 'baseline', meanMin: 5, spread: true, runs: base }];
  const bdir = P.runs('batch', 'buffer');
  if (fs.existsSync(bdir)) for (const name of fs.readdirSync(bdir)) {
    const runs = readGroup('buffer', name); if (!runs) continue;
    const m = /^mean([\d.]+)$/.exec(name);
    sweep.push(m ? { name, meanMin: +m[1], spread: true, runs } : name === 'fixed5' ? { name, meanMin: 5, spread: false, runs } : null);
  }
  batch.buffer = sweep.filter(Boolean).sort((a, b) => a.meanMin - b.meanMin || (a.spread ? -1 : 1)).map(x => {
    const xs = Object.values(x.runs);
    const share = k => band(xs.map(y => y.classes.byKind[k].lateShare));
    return { name: x.name, meanMin: x.meanMin, spread: x.spread, seeds: xs.length,
      lateShare: band(xs.map(y => y.classes.lateShare)), fromHome: share('fromHome'), betweenClasses: share('betweenClasses') };
  });
  // bus-user sweep: share of students on foot or bus (the rest drive) -> late, left behind, boardings, trips counted.
  // The calibrated default (engine DEFAULTS.demand.busUserShare) is the baseline itself.
  const shareSweep = [{ share: RUSim.DEFAULTS.demand.busUserShare, runs: base, model: true }];
  const sdir = P.runs('batch', 'share');
  if (fs.existsSync(sdir)) for (const name of fs.readdirSync(sdir)) {
    const m = /^share([\d.]+)$/.exec(name), runs = m && readGroup('share', name);
    if (runs && Math.abs(+m[1] - shareSweep[0].share) > 1e-9) shareSweep.push({ share: +m[1], runs });
  }
  batch.share = shareSweep.sort((a, b) => a.share - b.share).map(x => {
    const xs = Object.values(x.runs), f = g => band(xs.map(g));
    return { share: x.share, model: !!x.model, seeds: xs.length, lateShare: f(y => y.classes.lateShare),
      fromHome: f(y => y.classes.byKind.fromHome.lateShare), betweenClasses: f(y => y.classes.byKind.betweenClasses.lateShare),
      passups: f(y => y.riders.passups), boardings: f(y => y.riders.boardings), tripsToClass: f(y => y.classes.tripsToClass),
      lateTrips: f(y => y.classes.lateTrips), meanWaitMin: f(y => y.riders.meanWaitMin) };
  });
  // run-to-run noise in on-time trips between two scenarios: the median half-width of the paired ranges of changes that
  // leave demand alone (used by the lab to say when a single run's difference is too small to read)
  const halves = Object.entries(batch.scenarios).filter(([k]) => !/^(diag_|attendance|no_other|housing|demand)/.test(k)).map(([, v]) => (v.onTime.hi - v.onTime.lo) / 2);
  batch.pairedNoiseOnTime = halves.length ? q(halves, 0.5) : null;
}

const out = {
  built: new Date().toISOString(),
  baseline: pick(r),
  replay: { vehicleRoutes: tl.vehicleRoutes, stops: tl.stops, ev: tl.vehicleEvents, classArrivals5min: tl.classArrivals5min },
  scenarios: scen,
  batch,
  // how full the real buses are vs the model, hour by hour (engine/analysis/calibrate_bus_share.js)
  calibration: (() => {
    const f = P.runs('calibration', 'bus_share.json');
    if (!fs.existsSync(f)) return null;
    const c = JSON.parse(fs.readFileSync(f));
    const near = x => c.rows.reduce((b, r) => Math.abs(r.share - x) < Math.abs(b.share - x) ? r : b);
    const pickRow = r => ({ share: r.share, seeds: r.seeds, hourly: r.hourly, rmse: r.rmse });
    return { built: c.built, fitDays: c.fitDays, checkDays: c.checkDays, target: c.target, check: c.check, best: c.best,
      model: pickRow(near(RUSim.DEFAULTS.demand.busUserShare)), high: pickRow(c.rows[c.rows.length - 1]), shares: c.rows.map(r => ({ share: r.share, rmse: r.rmse })) };
  })(),
};
const js = 'var STORY = ' + JSON.stringify(out) + ';\nif (typeof module !== "undefined") module.exports = STORY;\n';
fs.writeFileSync(P.bundles('story_data.js'), js);
console.log(`story_data.js: ${(js.length / 1024).toFixed(0)} KB, ${tl.vehicleEvents.length} bus stop events, ${Object.keys(scen).length} scenarios` +
  (batch ? `, ranges over ${batch.seeds} seeds, ${Object.keys(batch.scenarios).length} paired scenarios, ${batch.buffer.length} margin settings, ${batch.share.length} bus-user shares` : ', no batch runs (run engine/analysis/run_batch.js)'));
