#!/usr/bin/env node
/* Headless runner.
 *   node engine/analysis/run.js                       # baseline
 *   node engine/analysis/run.js headway_control lx_more   # named scenarios from engine/core/scenarios.js
 *   node engine/analysis/run.js --all --seeds 3       # every scenario, averaged over 3 random seeds
 * Results: printed summary + data/systems/<system>/runs/scenarios/<scenario>.json
 */
const fs = require('fs');
const path = require('path');
const P = require('../paths.js');   // engine/paths.js: the only place that knows folders
const RUSim = require('../core/engine.js');
const DATA = require(P.bundles('rutgers_data.js'));
const SCENARIOS = require('../core/scenarios.js');

const args = process.argv.slice(2);
const seedsIdx = args.indexOf('--seeds');
const nSeeds = seedsIdx >= 0 ? +args[seedsIdx + 1] : 1;
let names = args.filter((a, i) => !a.startsWith('--') && i !== seedsIdx + 1);
if (args.includes('--all')) names = Object.keys(SCENARIOS);
if (!names.length) names = ['baseline'];

const KEYS = [
  ['demand.busShare', 'bus share of trips'], ['riders.boardings', 'boardings'],
  ['riders.meanWaitMin', 'mean wait (min)'], ['riders.p90WaitMin', 'p90 wait (min)'],
  ['riders.meanInVehicleMin', 'mean in-vehicle (min)'], ['riders.passups', 'pass-ups'],
  ['riders.ridersLeftBehind', 'riders left behind'], ['riders.abandonedToWalk', 'gave up, walked'],
  ['classes.lateShare', 'class trips late'], ['classes.studentsLateShare', 'students late >=1'],
  ['classes.meanLatenessMin', 'mean lateness (min)'], ['service.peakVehicles', 'peak vehicles'],
  ['service.vehicleHours', 'vehicle-hours'], ['service.holdingHours', 'holding hours'],
  ['service.otpAtTimepoints.onTime', 'OTP (-1/+5 min)'],
];
const get = (o, k) => k.split('.').reduce((a, x) => (a == null ? a : a[x]), o);
const avg = xs => xs.reduce((a, b) => a + b, 0) / xs.length;

fs.mkdirSync(P.runs('scenarios'), { recursive: true });
const table = {};
for (const name of names) {
  const sc = SCENARIOS[name];
  if (!sc) { console.error(`Unknown scenario ${name}. Known: ${Object.keys(SCENARIOS).join(', ')}`); process.exit(1); }
  const runs = [];
  for (let s = 1; s <= nSeeds; s++) {
    const r = RUSim.run(DATA, Object.assign({}, sc.config, { seed: s }));
    runs.push(r);
    process.stderr.write(`${name} seed ${s}: ${r.run.simulatedMs} ms, ${r.run.events} events\n`);
  }
  table[name] = Object.fromEntries(KEYS.map(([k]) => [k, avg(runs.map(r => get(r, k) ?? NaN))]));
  const out = Object.assign({}, runs[0], { config: undefined, scenario: { name, description: sc.description }, seeds: nSeeds });
  fs.writeFileSync(P.runs('scenarios', `${name}.json`), JSON.stringify(out, null, 1));
  if (names.length === 1) {
    const r = runs[0];
    console.log(`\n== ${name}: ${sc.description}`);
    console.log('demand', r.demand); console.log('riders', r.riders); console.log('classes', r.classes); console.log('service', r.service);
    console.table(r.routes);
    console.table(r.stops.slice(0, 12));
    console.table(r.worstPassups);
    console.log('boardings by hour', r.boardingsByHour.map(x => `${x.hour}:${x.boardings}`).join(' '));
  }
}
if (names.length > 1) {
  const rows = {};
  for (const [k, label] of KEYS) rows[label] = Object.fromEntries(names.map(n => [n, Math.round(table[n][k] * 1000) / 1000]));
  console.table(rows);
}
