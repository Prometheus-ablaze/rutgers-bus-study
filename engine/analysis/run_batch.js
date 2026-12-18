#!/usr/bin/env node
/* Many-seed runs for the story site's ranges: every scenario, and the arrival-margin sensitivity sweep, each over the
 * same seeds. Because the engine keys its random draws by (seed, student, purpose) and (seed, route, time, stop pair),
 * scenario X with seed k meets the same students and the same traffic as the baseline with seed k (common random
 * numbers), so the per-seed difference X(k) - baseline(k) measures the change, not reshuffled luck.
 *
 *   node engine/analysis/run_batch.js                    # 20 seeds, every job, 7 worker processes
 *   node engine/analysis/run_batch.js --seeds 10 --jobs 4
 *   node engine/analysis/run_batch.js --only scenarios   # or --only buffer, --only share
 *   node engine/analysis/run_batch.js --only finals      # the exam day: never part of the default run
 *   node engine/analysis/run_batch.js --force            # rerun runs that already have a file
 *
 * Writes runs/batch/<group>/<name>/s<seed>.json (small summaries) and, for seed 1 of each scenario, the full result to
 * runs/scenarios/<name>.json (what engine/analysis/run.js writes). Then: node engine/build/make_story.js and make_finals.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const os = require('os');
const P = require('../paths.js');   // engine/paths.js: the only place that knows folders

// The arrival-margin sweep: mean minutes early students aim to arrive. Mean 5 with spread is the baseline itself.
// (engine/build/make_story.js reads whatever folders exist under runs/batch/buffer/, so it needs no copy of this list.)
const BUFFER_MEANS = [0, 2.5, 7.5, 10, 15];
// The bus-user sweep: share of students who walk and ride (the rest drive). The calibrated default (engine.js) is the
// baseline itself; 1 = every student rides or walks.
const SHARES = [0.1, 0.15, 0.2, 0.3, 0.35, 0.4, 0.5, 0.75, 1];

function jobs(SCENARIOS, nSeeds, only) {
  const list = [];
  const add = (group, name, cfg, extra) => { for (let s = 1; s <= nSeeds; s++) list.push(Object.assign({ group, name, cfg, seed: s }, extra)); };
  if (!only || only === 'scenarios') for (const [name, sc] of Object.entries(SCENARIOS)) add('scenarios', name, sc.config, { full: true });
  if (!only || only === 'buffer') {
    for (const m of BUFFER_MEANS) add('buffer', 'mean' + m, { demand: { arriveBufferMin: m } });
    add('buffer', 'fixed5', { demand: { arriveBufferCV: 0 } });   // everyone exactly 5 min early: the model before the spread
  }
  if (!only || only === 'share') for (const x of SHARES) add('share', 'share' + x, { demand: { busUserShare: x } });
  // the exam day (engine/core/finals_config.js) runs only when asked for by name: --only finals
  if (only === 'finals') add('finals', 'finals', null, { finals: true });
  return list;
}

// what the site needs from one run (the full result is ~1 MB)
function compact(r) {
  const c = r.classes;
  return {
    demand: { studentsWithClasses: r.demand.studentsWithClasses, busUserShare: r.demand.busUserShare, busTrips: r.demand.busTrips, otherRiderTrips: r.demand.otherRiderTrips },
    classes: { tripsToClass: c.tripsToClass, lateTrips: c.lateTrips, lateShare: c.lateShare, meanLatenessMin: c.meanLatenessMin,
      byKind: c.byKind, byBufferMin: c.byBufferMin, bySegment: c.bySegment },
    riders: { boardings: r.riders.boardings, passups: r.riders.passups, ridersLeftBehind: r.riders.ridersLeftBehind,
      abandonedToWalk: r.riders.abandonedToWalk, meanWaitMin: r.riders.meanWaitMin },
    service: { vehicleHours: r.service.vehicleHours, peakVehicles: r.service.peakVehicles, otpOnTime: r.service.otpAtTimepoints.onTime },
  };
}

const outFile = j => P.runs('batch', j.group, j.name, `s${j.seed}.json`);

if (process.argv.includes('--worker')) {
  // child: run whatever the parent sends, one job at a time
  const RUSim = require('../core/engine.js');
  const SCENARIOS = require('../core/scenarios.js');
  const FINALS_CFG = require('../core/finals_config.js');
  let DATA = null, FIN = null;   // loaded on first use (each bundle is 1.5-2 MB)
  process.on('message', j => {
    if (j.finals) FIN = FIN || require(P.bundles('rutgers_data_finals.js')); else DATA = DATA || require(P.bundles('rutgers_data.js'));
    const t0 = Date.now();
    // scenario configs may hold functions (classTransform), so the child takes them from scenarios.js by name
    const cfg = j.group === 'scenarios' ? SCENARIOS[j.name].config : j.finals ? FINALS_CFG : j.cfg;
    const r = RUSim.run(j.finals ? FIN : DATA, Object.assign({}, cfg, { seed: j.seed }));
    fs.mkdirSync(path.dirname(outFile(j)), { recursive: true });
    fs.writeFileSync(outFile(j), JSON.stringify(compact(r)));
    if (j.full && j.seed === 1) {
      const out = Object.assign({}, r, { config: undefined, scenario: { name: j.name, description: SCENARIOS[j.name].description }, seeds: 1 });
      fs.mkdirSync(P.runs('scenarios'), { recursive: true });
      fs.writeFileSync(P.runs('scenarios', `${j.name}.json`), JSON.stringify(out, null, 1));
    }
    process.send({ done: true, ms: Date.now() - t0 });
  });
} else {
  const args = process.argv.slice(2);
  const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const nSeeds = +opt('--seeds', 20), nJobs = +opt('--jobs', Math.max(1, Math.min(7, os.cpus().length - 1)));
  const SCENARIOS = require('../core/scenarios.js');
  const todo = jobs(SCENARIOS, nSeeds, opt('--only', null)).filter(j => args.includes('--force') || !fs.existsSync(outFile(j)));
  // functions cannot cross the process boundary: scenario jobs are looked up by name in the child
  todo.forEach(j => { if (j.group === 'scenarios') delete j.cfg; });
  const total = todo.length, t0 = Date.now();
  let next = 0, finished = 0;
  console.log(`${total} runs to do on ${nJobs} workers`);
  if (!total) process.exit(0);
  for (let w = 0; w < Math.min(nJobs, total); w++) {
    const child = fork(__filename, ['--worker'], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    let cur = null;
    const feed = () => { if (next < total) { cur = todo[next++]; child.send(cur); } else child.kill(); };
    child.on('message', m => {
      finished++;
      const el = (Date.now() - t0) / 1000, eta = el / finished * (total - finished);
      process.stderr.write(`${String(finished).padStart(4)}/${total}  ${cur.group}/${cur.name} seed ${cur.seed}  ${(m.ms / 1000).toFixed(1)} s   ~${Math.ceil(eta / 60)} min left\n`);
      feed();
    });
    child.on('exit', code => { if (code && code !== null) { console.error(`worker exited with ${code} on ${cur && cur.name} seed ${cur && cur.seed}`); process.exitCode = 1; } });
    feed();
  }
}

