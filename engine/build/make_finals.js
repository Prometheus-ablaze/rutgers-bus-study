#!/usr/bin/env node
/* Finals-week day: runs the engine on data/rutgers_data_finals.js (build it with
 *   .venv/Scripts/python engine/build/build_data.py --finals 2026-12-15)
 * and writes
 *   bundles/finals_data.js         var FINALS: summary, replay timeline, exam starts, regular-day summary for contrast
 *   runs/sim_stop_events_finals.csv, ..._regular.csv
 *                                   every simulated bus arrival at a stop, in the same columns that engine/analysis/compare_rt.py
 *                                   extracts from the real TripShot positions, so both are measured the same way
 * Usage: node engine/build/make_finals.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const P = require('../paths.js');   // engine/paths.js: the only place that knows folders
const RUSim = require('../core/engine.js');
const FIN = require(P.bundles('rutgers_data_finals.js'));
const REG = require(P.bundles('rutgers_data.js'));

// Finals-day behaviour (all ASSUMPTIONS, listed on the Finals tab) lives in engine/core/finals_config.js
const FINALS_CFG = Object.assign({ seed: 1, record: { timeline: true } }, require('../core/finals_config.js'));
const pick = x => ({
  demand: x.demand, riders: x.riders, classes: x.classes, service: x.service, routes: x.routes,
  stops: x.stops, worstPassups: x.worstPassups, boardingsByHour: x.boardingsByHour,
});

function stopEventsCsv(r, file, date) {
  const tl = r.timeline, rows = ['date,route,vehicle,stop,arr_sec,dep_sec,load'];
  for (const [v, s, a, d, load] of tl.vehicleEvents) rows.push([date, tl.vehicleRoutes[v], 'sim' + v, JSON.stringify(tl.stops[s].name), Math.round(a), Math.round(d), load].join(','));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, rows.join('\n') + '\n');
  return rows.length - 1;
}

console.log('finals day', FIN.network.date, '...');
const f = RUSim.run(FIN, FINALS_CFG);
console.log('regular day', REG.network.date, '...');
const g = RUSim.run(REG, { seed: 1, record: { timeline: true } });

const outDir = P.runs();
const nf = stopEventsCsv(f, path.join(outDir, 'sim_stop_events_finals.csv'), FIN.network.date);
const ng = stopEventsCsv(g, path.join(outDir, 'sim_stop_events_regular.csv'), REG.network.date);

// many-seed ranges of the exam day's headline figures (runs/batch/finals/finals/, from engine/analysis/run_batch.js),
// with the class day's for contrast (runs/batch/scenarios/baseline/)
function batchRanges() {
  const read = (...parts) => { const d = P.runs('batch', ...parts); if (!fs.existsSync(d)) return null;
    const xs = fs.readdirSync(d).filter(f => /^s\d+\.json$/.test(f)).map(f => JSON.parse(fs.readFileSync(path.join(d, f)))); return xs.length ? xs : null; };
  const q = (xs, p) => { const s = xs.slice().sort((a, b) => a - b), h = (s.length - 1) * p, lo = Math.floor(h); return s[lo] + (h - lo) * (s[Math.min(lo + 1, s.length - 1)] - s[lo]); };
  const band = xs => ({ mid: q(xs, 0.5), lo: q(xs, 0.05), hi: q(xs, 0.95) });
  const get = (o, k) => k.split('.').reduce((a, x) => (a == null ? a : a[x]), o);
  const KEYS = ['classes.tripsToClass', 'classes.lateShare', 'classes.meanLatenessMin', 'riders.boardings', 'riders.meanWaitMin', 'riders.passups',
    'riders.abandonedToWalk', 'service.otpOnTime', 'service.vehicleHours', 'classes.byKind.fromHome.lateShare', 'classes.byKind.betweenClasses.lateShare'];
  const fig = xs => xs && Object.assign({ seeds: xs.length }, Object.fromEntries(KEYS.map(k => [k, band(xs.map(x => get(x, k)))])));
  const fr = fig(read('finals', 'finals')), rg = fig(read('scenarios', 'baseline'));
  return fr && rg ? { finals: fr, regular: rg } : null;
}

// exam (or class) starts per 10 minutes, 5 am to 4 am, for both days
const starts10 = D => {
  const a = Array(23 * 6).fill(0);
  for (const st of D.students) for (const [s] of st[1]) { const k = Math.floor((s - 300) / 10); if (k >= 0 && k < a.length) a[k]++; }
  return a;
};
const tl = f.timeline;
const out = {
  built: new Date().toISOString(),
  date: FIN.network.date, regularDate: REG.network.date,
  config: FINALS_CFG.demand,
  batch: batchRanges(),
  buildStats: FIN.meta.stats, gtfs: FIN.meta.params.gtfs_zip,
  finals: pick(f), regular: pick(g),
  starts10: { finals: starts10(FIN), regular: starts10(REG) },
  replay: { vehicleRoutes: tl.vehicleRoutes, stops: tl.stops, ev: tl.vehicleEvents, classArrivals5min: tl.classArrivals5min },
};
const js = 'var FINALS = ' + JSON.stringify(out) + ';\nif (typeof module !== "undefined") module.exports = FINALS;\n';
fs.writeFileSync(P.bundles('finals_data.js'), js);
const c = f.classes, cr = g.classes;
console.log(`finals_data.js ${(js.length / 1024).toFixed(0)} KB; stop events: finals ${nf}, regular ${ng}`);
console.log(`finals: ${c.tripsToClass} trips to exams, late ${(100 * c.lateShare).toFixed(1)}%, mean late ${c.meanLatenessMin} min, boardings ${f.riders.boardings}, passups ${f.riders.passups}, wait ${f.riders.meanWaitMin}`);
console.log(`regular: ${cr.tripsToClass} trips to class, late ${(100 * cr.lateShare).toFixed(1)}%, boardings ${g.riders.boardings}, passups ${g.riders.passups}, wait ${g.riders.meanWaitMin}`);
