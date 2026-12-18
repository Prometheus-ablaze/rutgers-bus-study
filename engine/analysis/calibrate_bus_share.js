#!/usr/bin/env node
/* Fits demand.busUserShare (the share of students who walk and ride; the rest drive) to how full the real buses are.
 *
 *   .venv/Scripts/python engine/analysis/real_occupancy.py      # first: observed/occupancy_by_hour.json
 *   node engine/analysis/calibrate_bus_share.js                  # shares 0.20-0.55, 10 seeds each, 7 workers
 *   node engine/analysis/calibrate_bus_share.js --seeds 20 --shares 0.3,0.35,0.4
 *
 * Measure: the share of bus-time a bus is full (load >= its capacity), hour by hour from 7 am to 10 pm. Simulated:
 * each bus's load after it leaves a stop, held until it reaches the next one (dwell included). Real: the share of
 * position reports (every ~30 s) with occupancy_status FULL. The fit target is the mean of the real days that share
 * the simulated day's bell schedule (Mon and Wed); Tue and Thu are shown alongside as a check, not fitted.
 * Fit: least squares over the hours. Only FULL is used, since TripShot does not publish its other thresholds.
 *
 * Writes runs/calibration/bus_share.json (every share's hourly curve and seed range, the fit, the chosen share).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const P = require('../paths.js');   // engine/paths.js: the only place that knows folders

const HOURS = Array.from({ length: 16 }, (_, i) => 7 + i);   // 7 am .. 10 pm
const FIT_DAYS = ['2026-12-07', '2026-12-09'], CHECK_DAYS = ['2026-12-08', '2026-12-10'];

function fullByHour(r, cap) {
  // time-weighted: load after each stop departure, until the same bus's next arrival
  const byVeh = {};
  for (const e of r.timeline.vehicleEvents) (byVeh[e[0]] = byVeh[e[0]] || []).push(e);
  const full = {}, tot = {};
  for (const evs of Object.values(byVeh)) {
    evs.sort((a, b) => a[2] - b[2]);
    for (let i = 0; i + 1 < evs.length; i++) {
      const [, , arr, , load] = evs[i], end = evs[i + 1][2];
      if (end - arr > 1800) continue;                  // out of service between blocks
      for (let t = arr; t < end;) {                     // split across hour boundaries
        const h = Math.floor(t / 3600), next = Math.min(end, (h + 1) * 3600), hh = h % 24;
        tot[hh] = (tot[hh] || 0) + (next - t);
        if (load >= cap) full[hh] = (full[hh] || 0) + (next - t);
        t = next;
      }
    }
  }
  return Object.fromEntries(HOURS.map(h => [h, tot[h] ? full[h] / tot[h] : 0]));
}

if (process.argv.includes('--worker')) {
  const RUSim = require('../core/engine.js');
  const DATA = require(P.bundles('rutgers_data.js'));
  process.on('message', j => {
    const r = RUSim.run(DATA, { seed: j.seed, demand: { busUserShare: j.share }, record: { timeline: true } });
    process.send({ j, full: fullByHour(r, RUSim.DEFAULTS.vehicle.capacity), boardings: r.riders.boardings, lateShare: r.classes.lateShare,
      passups: r.riders.passups, fromHome: r.classes.byKind.fromHome.lateShare, between: r.classes.byKind.betweenClasses.lateShare });
  });
} else {
  const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const nSeeds = +opt('--seeds', 10), nJobs = +opt('--jobs', 7);
  const shares = opt('--shares', '0.2,0.25,0.3,0.35,0.4,0.45,0.5,0.55').split(',').map(Number);
  const real = JSON.parse(fs.readFileSync(P.observed('occupancy_by_hour.json')));
  const realMean = days => Object.fromEntries(HOURS.map(h => [h, days.map(d => (real.days[d][h] || {}).FULL || 0).reduce((a, b) => a + b, 0) / days.length]));
  const target = realMean(FIT_DAYS), check = realMean(CHECK_DAYS);
  const todo = shares.flatMap(share => Array.from({ length: nSeeds }, (_, i) => ({ share, seed: i + 1 })));
  const res = [];
  let next = 0, done = 0;
  const t0 = Date.now();
  for (let w = 0; w < Math.min(nJobs, todo.length); w++) {
    const c = fork(__filename, ['--worker'], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    const feed = () => { if (next < todo.length) c.send(todo[next++]); else c.kill(); };
    c.on('message', m => {
      res.push(m); done++;
      process.stderr.write(`${done}/${todo.length} share ${m.j.share} seed ${m.j.seed}  ${Math.round((Date.now() - t0) / 1000)} s\n`);
      if (done === todo.length) finish();
      feed();
    });
    feed();
  }
  function finish() {
    const q = (xs, p) => { const s = xs.slice().sort((a, b) => a - b), h = (s.length - 1) * p, lo = Math.floor(h); return s[lo] + (h - lo) * (s[Math.min(lo + 1, s.length - 1)] - s[lo]); };
    const band = xs => ({ mid: q(xs, 0.5), lo: q(xs, 0.05), hi: q(xs, 0.95) });
    const rows = shares.map(share => {
      const rs = res.filter(m => m.j.share === share);
      const hourly = Object.fromEntries(HOURS.map(h => [h, band(rs.map(m => m.full[h]))]));
      const sse = HOURS.reduce((a, h) => a + (hourly[h].mid - target[h]) ** 2, 0);
      return { share, seeds: rs.length, sse, rmse: Math.sqrt(sse / HOURS.length), hourly,
        dayFull: band(rs.map(m => HOURS.reduce((a, h) => a + m.full[h], 0) / HOURS.length)),
        boardings: band(rs.map(m => m.boardings)), lateShare: band(rs.map(m => m.lateShare)), passups: band(rs.map(m => m.passups)),
        fromHome: band(rs.map(m => m.fromHome)), between: band(rs.map(m => m.between)) };
    });
    // best share on the grid, refined by a parabola through it and its neighbours
    const i = rows.reduce((b, r, k) => (r.sse < rows[b].sse ? k : b), 0);
    let best = rows[i].share;
    if (i > 0 && i < rows.length - 1) {
      const [a, b, c] = [rows[i - 1], rows[i], rows[i + 1]], den = (a.sse - 2 * b.sse + c.sse);
      if (den > 0) best = b.share + (b.share - a.share) * (a.sse - c.sse) / (2 * den);
    }
    const out = { built: new Date().toISOString(), measure: 'share of bus-time full, 7 am-10 pm', fitDays: FIT_DAYS, checkDays: CHECK_DAYS,
      target, check, realDays: Object.fromEntries(Object.keys(real.days).map(d => [d, Object.fromEntries(HOURS.map(h => [h, (real.days[d][h] || {}).FULL || 0]))])),
      rows, bestGrid: rows[i].share, best: Math.round(best * 100) / 100 };
    fs.mkdirSync(P.runs('calibration'), { recursive: true });
    fs.writeFileSync(P.runs('calibration', 'bus_share.json'), JSON.stringify(out, null, 1));
    const pc = x => (100 * x).toFixed(1).padStart(5) + '%';
    console.log('\nshare  rmse(pts)  full@15h       full 7-22h      boardings          late          from home  between');
    for (const r of rows) console.log(`${r.share.toFixed(2)}  ${(100 * r.rmse).toFixed(2).padStart(6)}   ${pc(r.hourly[15].mid)} ${pc(r.hourly[15].lo)}-${pc(r.hourly[15].hi)}  ${pc(r.dayFull.mid)}   ${String(Math.round(r.boardings.mid)).padStart(6)}   ${pc(r.lateShare.mid)} (${pc(r.lateShare.lo)}-${pc(r.lateShare.hi)})  ${pc(r.fromHome.mid)}  ${pc(r.between.mid)}`);
    console.log(`real Mon+Wed: full@15h ${pc(target[15])}, full 7-22h ${pc(HOURS.reduce((a, h) => a + target[h], 0) / HOURS.length)};  Tue+Thu: ${pc(check[15])}, ${pc(HOURS.reduce((a, h) => a + check[h], 0) / HOURS.length)}`);
    console.log(`best share on the grid ${out.bestGrid}, refined ${out.best}  -> runs/calibration/bus_share.json`);
  }
}
