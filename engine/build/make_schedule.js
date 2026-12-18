// Builds bundles/schedule_data.js (var SCHED) for the "The schedule" tab: a compact summary of the
// TripShot timetable (routes, stops, trips per hour, buses on the road) and of today's class demand.
// Run: node engine/build/make_schedule.js
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = {}; vm.createContext(ctx);
const P = require('../paths.js');   // engine/paths.js: the only place that knows folders
vm.runInContext(fs.readFileSync(P.bundles('rutgers_data.js'), 'utf8'), ctx);
const D = ctx.RUTGERS_DATA, N = D.network;

const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const H0 = 5, H1 = 28;                          // hours shown (5 am to 4 am next day)
const routes = {};
for (const t of N.trips) {
  const r = routes[t.route] = routes[t.route] || { trips: [], patterns: {} };
  r.trips.push(t);
  const key = t.stops.join(',');
  r.patterns[key] = (r.patterns[key] || 0) + 1;
}
const blocksBy = {};
for (const b of N.blocks) blocksBy[b.route] = (blocksBy[b.route] || 0) + 1;

const out = { built: new Date().toISOString(), date: N.date, hours: [H0, H1], routes: [], stops: [], classes: {}, meta: {} };
for (const [name, r] of Object.entries(routes).sort()) {
  const starts = r.trips.map(t => t.dep[0]).sort((a, b) => a - b);
  const perHour = Array(H1 - H0).fill(0);
  for (const s of starts) { const h = Math.floor(s / 3600) - H0; if (h >= 0 && h < perHour.length) perHour[h]++; }
  // headway between consecutive trip starts from the route's main first stop, 10 am to 4 pm
  const main = Object.entries(r.patterns).sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number);
  const first = main[0];
  const fromFirst = r.trips.filter(t => t.stops[0] === first).map(t => t.dep[0]).sort((a, b) => a - b);
  const gaps = [];
  for (let i = 1; i < fromFirst.length; i++) if (fromFirst[i - 1] >= 10 * 3600 && fromFirst[i] <= 16 * 3600) gaps.push((fromFirst[i] - fromFirst[i - 1]) / 60);
  const dur = r.trips.map(t => (t.arr[t.arr.length - 1] - t.dep[0]) / 60);
  out.routes.push({
    route: name, trips: r.trips.length, vehicles: blocksBy[name] || 0,
    first: starts[0], last: Math.max(...r.trips.map(t => t.arr[t.arr.length - 1])),
    peakHeadwayMin: median(gaps), loopMin: median(dur), perHour,
    stops: main, timepoints: r.trips.find(t => t.stops.join(',') === main.join(',')).tp,
    stopMin: (() => { const t = r.trips.find(x => x.stops.join(',') === main.join(',')); return t.arr.map(a => Math.round((a - t.dep[0]) / 60)); })(),
  });
}
// stops: departures per day and the routes that serve them
const dep = N.stops.map(() => 0), serve = N.stops.map(() => new Set());
for (const t of N.trips) t.stops.forEach((s, i) => { if (i < t.stops.length - 1) dep[s]++; serve[s].add(t.route); });
out.stops = N.stops.map((s, i) => ({ name: s.name, lat: s.lat, lon: s.lon, campus: s.campus, departures: dep[i], routes: [...serve[i]].sort() }));

// buses on the road every 10 minutes (a vehicle counts from its first trip's start to its last trip's end)
const BIN = 600, nb = (H1 - H0) * 3600 / BIN, onRoad = Array(nb).fill(0);
for (const b of N.blocks) {
  const t0 = N.trips[b.trips[0]].dep[0], tl = N.trips[b.trips[b.trips.length - 1]], t1 = tl.arr[tl.arr.length - 1];
  for (let k = 0; k < nb; k++) { const t = H0 * 3600 + k * BIN; if (t >= t0 && t < t1) onRoad[k]++; }
}
out.onRoad10 = onRoad;
// per route: the most buses on the road at once. A GTFS block is a piece of a day's work, not a bus (one bus can run
// several blocks), so the block count overstates the fleet; the peak at once matches the real buses route by route.
const onRoadBy = {};
for (const b of N.blocks) {
  const a = onRoadBy[b.route] = onRoadBy[b.route] || Array(nb).fill(0);
  const t0 = N.trips[b.trips[0]].dep[0], tl = N.trips[b.trips[b.trips.length - 1]], t1 = tl.arr[tl.arr.length - 1];
  for (let k = 0; k < nb; k++) { const t = H0 * 3600 + k * BIN; if (t >= t0 && t < t1) a[k]++; }
}
for (const r of out.routes) r.peakBuses = Math.max(0, ...(onRoadBy[r.route] || [0]));

// classes today (synthetic students, real sections): starts per 10 minutes and by campus
const camp = D.buildings.map(b => b.campus);
const starts10 = Array(nb).fill(0), ends10 = Array(nb).fill(0), byCampus = {}, startMin = {};
for (const st of D.students) for (const [a, b, bi] of st[1]) {
  const ka = Math.floor((a * 60 - H0 * 3600) / BIN), kb = Math.floor((b * 60 - H0 * 3600) / BIN);
  if (ka >= 0 && ka < nb) starts10[ka]++;
  if (kb >= 0 && kb < nb) ends10[kb]++;
  byCampus[camp[bi]] = (byCampus[camp[bi]] || 0) + 1;
  startMin[a] = (startMin[a] || 0) + 1;
}
out.classes = {
  starts10, ends10, byCampus,
  topStartTimes: Object.entries(startMin).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([m, n]) => [+m, n]),
};
out.meta = { stats: D.meta.stats, sources: D.meta.sources, params: { travel_rule: D.meta.params.travel_rule, total_students: D.meta.params.total_students } };

const file = P.bundles('schedule_data.js');
fs.writeFileSync(file, '// Generated by engine/build/make_schedule.js - do not edit\nvar SCHED = ' + JSON.stringify(out) + ';\n');
console.log('wrote', file, (fs.statSync(file).size / 1024).toFixed(0) + ' KB');
console.log(out.routes.map(r => `${r.route}: ${r.trips} trips, ${r.peakBuses} buses at peak (${r.vehicles} blocks), headway ${r.peakHeadwayMin} min, loop ${r.loopMin} min, ${r.stops.length} stops`).join('\n'));
console.log('peak on road', Math.max(...onRoad), 'top starts', out.classes.topStartTimes, out.classes.byCampus);
