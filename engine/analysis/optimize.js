#!/usr/bin/env node
/* Find route frequencies that get the most students to class on time, without needing more buses.
 *
 *   node engine/analysis/optimize.js                      # defaults: budget = buses today's timetable needs (51 scheduled)
 *   node engine/analysis/optimize.js --budget 54 --iters 6 --step 0.2 --seeds-final 6 --search-seeds 4 --workers 7
 *
 * Objective: on-time class arrivals = class trips - late class trips (walkers included).
 * Lever: network.frequencyScale per route (k < 1 = more frequent). It keeps the real GTFS trips and only adds
 * copies into the widest gaps or thins them, hour by hour, so k = 1 everywhere is exactly today's timetable.
 * Constraint: scheduled peak vehicles (RUSim.fleet) <= budget, checked without simulating.
 * Search: greedy reallocation. Every config is scored on the same --search-seeds seeds (paired comparison;
 * bus delays are keyed draws, so they match across configs), and a change is kept only if its gain beats
 * --z standard errors and --min-gain students. The winner is re-checked on held-out seeds 101.. .
 * Each iteration tries every route one
 * step more and one step less frequent (in parallel), then tries the best swaps (one route up, another down)
 * that stay inside the budget (one route up paid for by up to three routes down), and keeps the best clear gain.
 * Output: data/systems/<system>/runs/optimize.json, progress on stderr.
 */
const path = require('path');
const fs = require('fs');
const os = require('os');
const { Worker, isMainThread, parentPort } = require('worker_threads');

const ROUTES = ['A', 'B', 'BL', 'C', 'EE', 'F', 'H', 'LX', 'REXB', 'REXL'];

if (!isMainThread) {
  const P = require('../paths.js');
  const RUSim = require('../core/engine.js');
  const DATA = require(P.bundles('rutgers_data.js'));
  parentPort.on('message', ({ id, cfg }) => {
    try {
      const r = RUSim.run(DATA, cfg);
      parentPort.postMessage({ id, res: {
        onTime: r.classes.tripsToClass - r.classes.lateTrips, classTrips: r.classes.tripsToClass,
        lateShare: r.classes.lateShare, meanLatenessMin: r.classes.meanLatenessMin, studentsLateShare: r.classes.studentsLateShare,
        meanWaitMin: r.riders.meanWaitMin, passups: r.riders.passups, abandonedToWalk: r.riders.abandonedToWalk, boardings: r.riders.boardings,
        peakVehicles: r.service.peakVehicles, vehicleHours: r.service.vehicleHours, otp: r.service.otpAtTimepoints.onTime,
        bySegment: r.classes.bySegment,
      } });
    } catch (e) { parentPort.postMessage({ id, err: String(e && e.stack || e) }); }
  });
  return;
}

// ------------------------------------------------------------------ main thread
const P = require('../paths.js');   // engine/paths.js: the only place that knows folders
const RUSim = require('../core/engine.js');
const DATA = require(P.bundles('rutgers_data.js'));
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf('--' + name); return i >= 0 ? +args[i + 1] : def; };
const STEP = opt('step', 0.2), ITERS = opt('iters', 6), SEEDS_FINAL = opt('seeds-final', 6), SEARCH_SEEDS = opt('search-seeds', 4);
const Z = opt('z', 2), MIN_GAIN = opt('min-gain', 30); // accept a change only if its paired gain beats Z standard errors and MIN_GAIN students
const KMIN = 0.3, KMAX = 3;
const NW = opt('workers', Math.max(1, Math.min(7, os.cpus().length - 1)));
const log = (...a) => process.stderr.write(`[${new Date().toTimeString().slice(0, 8)}] ${a.join(' ')}\n`);

const cfgOf = (k, seed = 1) => ({ seed, network: { frequencyScale: Object.assign({}, k) } });
const fleetOf = k => RUSim.fleet(DATA, cfgOf(k));
const key = k => ROUTES.map(r => (k[r] || 1).toFixed(3)).join(',');
const round = x => Math.round(x * 1000) / 1000;

// worker pool
const workers = [], idle = [], queue = [], pending = new Map();
let nextId = 0;
for (let i = 0; i < NW; i++) {
  const w = new Worker(__filename);
  w.on('message', ({ id, res, err }) => {
    const p = pending.get(id); pending.delete(id);
    err ? p.reject(new Error(err)) : p.resolve(res);
    idle.push(w); pump();
  });
  w.on('error', e => { log('worker error', e.message); });
  workers.push(w); idle.push(w);
}
function pump() { while (idle.length && queue.length) { const w = idle.pop(), job = queue.shift(); w.postMessage(job.msg); } }
function evaluate(cfg) {
  return new Promise((resolve, reject) => { const id = nextId++; pending.set(id, { resolve, reject }); queue.push({ msg: { id, cfg } }); pump(); });
}
const cache = new Map();
// a config is scored on the same SEARCH_SEEDS seeds every time (paired comparison)
function evalK(k) {
  const kk = key(k);
  if (!cache.has(kk)) cache.set(kk, Promise.all(Array.from({ length: SEARCH_SEEDS }, (_, i) => evaluate(cfgOf(k, i + 1)))).then(runs => ({
    onTime: runs.reduce((a, r) => a + r.onTime, 0) / runs.length, bySeed: runs.map(r => r.onTime), classTrips: runs[0].classTrips,
  })));
  return cache.get(kk);
}
function paired(a, b) { // gain of a over b: mean and standard error of the per-seed differences
  const d = a.bySeed.map((x, i) => x - b.bySeed[i]);
  const m = d.reduce((x, y) => x + y, 0) / d.length;
  const sd = Math.sqrt(d.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, d.length - 1));
  return { gain: Math.round(m), se: Math.round(sd / Math.sqrt(d.length)) };
}
const clear = p => p.gain > MIN_GAIN && p.gain > Z * p.se;

(async () => {
  const t0 = Date.now();
  const ref = Object.fromEntries(ROUTES.map(r => [r, 1]));
  const refFleet = fleetOf(ref);
  const BUDGET = opt('budget', refFleet.peakVehicles);
  log(`workers ${NW}; today's timetable needs ${refFleet.peakVehicles} buses (${refFleet.scheduledVehicleHours} veh-h); budget ${BUDGET}`);
  const refRes = await evalK(ref);
  log(`today's timetable: on time ${refRes.onTime}/${refRes.classTrips}`);

  let cur = Object.assign({}, ref), curRes = refRes, curFleet = refFleet;
  const history = [{ iter: 0, k: Object.assign({}, cur), onTime: curRes.onTime, peakVehicles: curFleet.peakVehicles, move: 'today' }];

  for (let it = 1; it <= ITERS; it++) {
    // one-step probes for every route, both directions
    const probes = [];
    for (const r of ROUTES) {
      for (const dir of ['up', 'down']) {
        const k = Object.assign({}, cur);
        k[r] = round(dir === 'up' ? cur[r] * (1 - STEP) : cur[r] / (1 - STEP));
        if (k[r] < KMIN || k[r] > KMAX) continue;
        const f = fleetOf(k);
        probes.push({ r, dir, k, dVeh: f.peakVehicles - curFleet.peakVehicles, fleet: f });
      }
    }
    log(`iter ${it}: ${probes.length} probes x ${SEARCH_SEEDS} seeds`);
    const res = await Promise.all(probes.map(p => evalK(p.k)));
    probes.forEach((p, i) => { p.res = res[i]; Object.assign(p, paired(res[i], curRes)); });
    probes.forEach(p => log(`  ${p.r.padEnd(4)} ${p.dir.padEnd(4)} k=${p.k[p.r].toFixed(2)} veh ${p.fleet.peakVehicles} (${p.dVeh >= 0 ? '+' : ''}${p.dVeh}) on-time ${p.gain >= 0 ? '+' : ''}${p.gain} ±${p.se}`));

    const candidates = [];
    // lone moves that fit the budget
    probes.filter(p => p.fleet.peakVehicles <= BUDGET && clear(p)).forEach(p => candidates.push({ k: p.k, res: p.res, fleet: p.fleet, move: `${p.r} ${p.dir}` }));
    // swaps: a route that gains when it runs more often, paid for by the routes that lose least per bus freed
    const ups = probes.filter(p => p.dir === 'up' && p.gain > 0 && p.fleet.peakVehicles > BUDGET)
      .sort((a, b) => (b.gain / Math.max(1, b.dVeh)) - (a.gain / Math.max(1, a.dVeh))).slice(0, 4);
    const downs = probes.filter(p => p.dir === 'down' && p.dVeh < 0)
      .sort((a, b) => (Math.max(0, -a.gain) / -a.dVeh) - (Math.max(0, -b.gain) / -b.dVeh));
    const swaps = [], seen = new Set();
    for (const u of ups) {
      // every single down that pays for it, plus a greedy combination of up to three downs
      const combos = downs.filter(d => d.r !== u.r).slice(0, 5).map(d => [d]);
      const greedy = []; for (const d of downs) { if (d.r === u.r) continue; greedy.push(d); const k = Object.assign({}, cur, { [u.r]: u.k[u.r] }); greedy.forEach(g => { k[g.r] = g.k[g.r]; }); if (fleetOf(k).peakVehicles <= BUDGET || greedy.length >= 3) break; }
      combos.push(greedy);
      for (const ds of combos) {
        const k = Object.assign({}, cur, { [u.r]: u.k[u.r] }); ds.forEach(d => { k[d.r] = d.k[d.r]; });
        const f = fleetOf(k);
        if (f.peakVehicles > BUDGET || seen.has(key(k))) continue;
        seen.add(key(k));
        swaps.push({ k, fleet: f, move: `${u.r} up / ${ds.map(d => d.r).join('+')} down`, est: u.gain + ds.reduce((a, d) => a + d.gain, 0) });
      }
    }
    swaps.sort((a, b) => b.est - a.est);
    const tried = swaps.slice(0, 7);
    log(`  trying ${tried.length} swaps: ${tried.map(s => s.move).join('; ')}`);
    const sres = await Promise.all(tried.map(s => evalK(s.k)));
    tried.forEach((s, i) => { s.res = sres[i]; Object.assign(s, paired(sres[i], curRes)); if (clear(s)) candidates.push(s); log(`  swap ${s.move}: on-time ${s.gain >= 0 ? '+' : ''}${s.gain} ±${s.se}, veh ${s.fleet.peakVehicles}`); });

    const best = candidates.sort((a, b) => b.res.onTime - a.res.onTime)[0];
    if (!best) { log(`iter ${it}: no change clearly beats noise within budget, stopping`); history.push({ iter: it, move: 'none', onTime: curRes.onTime }); break; }
    cur = best.k; curRes = best.res; curFleet = best.fleet;
    history.push({ iter: it, k: Object.assign({}, cur), onTime: curRes.onTime, peakVehicles: curFleet.peakVehicles, move: best.move });
    log(`iter ${it}: accepted ${best.move} -> on time ${curRes.onTime} (+${Math.round(curRes.onTime - refRes.onTime)} vs today), veh ${curFleet.peakVehicles}`);
  }

  // final check over several seeds
  log(`final: ${SEEDS_FINAL} held-out seeds (not used in the search) for today's timetable and the best one`);
  const finals = { today: { seed: s => cfgOf(ref, s), fleet: refFleet, k: ref }, optimized: { seed: s => cfgOf(cur, s), fleet: curFleet, k: cur } };
  const out = {};
  for (const [name, f] of Object.entries(finals)) {
    const runs = await Promise.all(Array.from({ length: SEEDS_FINAL }, (_, i) => evaluate(f.seed(101 + i))));
    const avg = key2 => round(runs.reduce((a, r) => a + r[key2], 0) / runs.length);
    out[name] = {
      k: f.k, scheduledPeakVehicles: f.fleet.peakVehicles, scheduledVehicleHours: f.fleet.scheduledVehicleHours, peakByRoute: f.fleet.peakByRoute,
      onTime: avg('onTime'), classTrips: avg('classTrips'), lateShare: avg('lateShare'), meanLatenessMin: avg('meanLatenessMin'),
      studentsLateShare: avg('studentsLateShare'), meanWaitMin: avg('meanWaitMin'), passups: avg('passups'), abandonedToWalk: avg('abandonedToWalk'),
      boardings: avg('boardings'), simulatedPeakVehicles: avg('peakVehicles'), vehicleHours: avg('vehicleHours'), otp: avg('otp'),
      onTimeBySeed: runs.map(r => r.onTime),
    };
    log(`  ${name}: on time ${out[name].onTime} of ${out[name].classTrips} (late ${out[name].lateShare}), peak veh ${f.fleet.peakVehicles}, veh-h ${out[name].vehicleHours}`);
  }
  { const d = out.optimized.onTimeBySeed.map((x, i) => x - out.today.onTimeBySeed[i]); const m = d.reduce((a, b) => a + b, 0) / d.length;
    const se = Math.sqrt(d.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, d.length - 1) / d.length);
    out.gainHeldOut = { mean: Math.round(m), se: Math.round(se), bySeed: d };
    log(`held-out gain: ${Math.round(m)} ± ${Math.round(se)} students on time per day`); }
  const result = {
    objective: 'on-time class arrivals (class trips minus late class trips)', budgetPeakVehicles: BUDGET, step: STEP, searchSeeds: SEARCH_SEEDS, z: Z, minGain: MIN_GAIN, finalSeeds: 'held out: 101..',
    seedsFinal: SEEDS_FINAL, results: out, history, evaluations: cache.size + 1, minutes: round((Date.now() - t0) / 60000),
  };
  fs.mkdirSync(P.runs(), { recursive: true });
  fs.writeFileSync(P.runs('optimize.json'), JSON.stringify(result, null, 1));
  log(`done in ${result.minutes} min, ${result.evaluations} evaluations -> data/systems/<system>/runs/optimize.json`);
  console.log(JSON.stringify({ budget: BUDGET, best: cur, gain_held_out: out.gainHeldOut }));
  workers.forEach(w => w.terminate());
})().catch(e => { log('FAILED', e.stack); process.exit(1); });
