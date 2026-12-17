#!/usr/bin/env node
/* Runs the class-day simulation over many random seeds and writes every simulated bus arrival at a stop, one file
 * per seed, in the same columns as runs/sim_stop_events_regular.csv (from engine/build/make_finals.js). Used by
 * engine/analysis/validate_sim.py to build the 5th-95th percentile range of each measure.
 *
 *   node engine/analysis/sim_seeds.js              # seeds 1-20
 *   node engine/analysis/sim_seeds.js --seeds 40
 *
 * Writes runs/seeds/regular_s<seed>.csv.gz (git-ignored: rebuild with this command).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const P = require('../paths.js');   // engine/paths.js: the only place that knows folders
const RUSim = require('../core/engine.js');
const REG = require(P.bundles('rutgers_data.js'));

const args = process.argv.slice(2);
const i = args.indexOf('--seeds');
const nSeeds = i >= 0 ? +args[i + 1] : 20;
const outDir = path.join(P.runs(), 'seeds');
fs.mkdirSync(outDir, { recursive: true });

for (let seed = 1; seed <= nSeeds; seed++) {
  const t0 = Date.now();
  const r = RUSim.run(REG, { seed, record: { timeline: true } });
  const tl = r.timeline, rows = ['date,route,vehicle,stop,arr_sec,dep_sec,load'];
  for (const [v, s, a, d, load] of tl.vehicleEvents) rows.push([REG.network.date, tl.vehicleRoutes[v], 'sim' + v, JSON.stringify(tl.stops[s].name), Math.round(a), Math.round(d), load].join(','));
  fs.writeFileSync(path.join(outDir, `regular_s${seed}.csv.gz`), zlib.gzipSync(rows.join('\n') + '\n'));
  process.stderr.write(`seed ${seed}: ${rows.length - 1} stop events, ${Date.now() - t0} ms\n`);
}
