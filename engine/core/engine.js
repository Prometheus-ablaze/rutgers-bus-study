/* Rutgers-New Brunswick bus network simulator (discrete-event, agent-based).
 *
 * Runs in a browser (<script src>) or Node (require). No dependencies.
 *
 *   const result = RUSim.run(RUTGERS_DATA, { control: { rule: 'headway' } });
 *
 * Model in one paragraph: every synthetic student (built from the real Fall 2026 Schedule of Classes)
 * has a home (residence hall, off-campus housing or a commuter lot) and the day's classes at real
 * buildings. For each move between places they compare walking with the best bus path (expected wait
 * + ride + walk, transfers allowed) and pick the faster. Bus riders walk to a stop, queue, and board the
 * first arriving bus of an acceptable route that will reach their alighting stop, if there is room.
 * Buses follow vehicle blocks (inferred from the GTFS, or generated for new routes); run times come
 * from the schedule with random variation, dwell grows with boardings and alightings, and a control
 * rule decides holding (schedule, headway, or none). Everything measurable is recorded.
 *
 * Every parameter is in DEFAULTS with its source or "ASSUMPTION".
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RUSim = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ------------------------------------------------------------------ parameters
  const DEFAULTS = {
    seed: 1,
    day: { start: 5.5 * 3600, end: 27.75 * 3600 },
    network: {
      removeRoutes: [],          // e.g. ['C']
      customRoutes: [],          // generated routes, see makeRouteFromSpec(); same name replaces a GTFS route
      headwayScale: {},          // { LX: 0.8 } rebuilds that route from its pattern with headways x 0.8
      frequencyScale: {},        // { LX: 0.8 } keeps the real GTFS trips: per hour, trips x 1/0.8 (adds copies in the widest gaps, or thins evenly)
    },
    vehicle: {
      capacity: 70,              // ASSUMPTION: crowded 40-ft bus (plan doc); seated ~40
      capacityByRoute: {},       // e.g. { C: 30 } for cutaways
    },
    dwell: {
      doorSec: 4,                // TCQSM 3rd ed. typical door open/close
      boardSec: 2.5,             // TCQSM: fare-free front-door boarding ~2-3 s/passenger
      alightSec: 1.5,            // TCQSM: rear-door alighting ~1.5 s/passenger
      schedDwellSec: 'auto',     // dwell already inside scheduled stop-to-stop times. 'auto' = a first pass measures
                                 // mean dwell per route+stop and the timetable is taken to include exactly that (calibrate with T6 logs)
      boardAllDoors: false,      // true = boarding split over 2 doors (scenario lever)
    },
    runTime: {
      tripCV: 0.09,              // MEASURED (engine/analysis/rt_segments.py, TripShot logs of class days 7-10 Dec 2026): trip-level variation
      segmentCV: 0.24,           // MEASURED (same source): stop-to-stop variation. Both centred per segment, not per hour, since the
                                 // engine has no time-of-day speeds yet; with them (roadmap 1.3) the fit is 0.06 / 0.22
    },
    control: {
      rule: 'schedule',          // 'schedule' | 'terminal' | 'headway' | 'none'
      //   schedule : never leave a timepoint (or trip start) before its scheduled time  (status quo)
      //   terminal : hold only at trip starts
      //   headway  : at control stops wait until ratio x scheduled headway since the previous bus
      //   none     : hold only at the first trip of each vehicle
      headwayRatio: 0.85,
      maxHoldSec: 240,
      controlStops: 'tripStarts', // 'tripStarts' | 'timepoints' | array of stop names
      layoverMinSec: 0,          // extra recovery at trip end beyond the timetable (the GTFS loops have none)
    },
    demand: {
      scale: 1.0,                // multiply number of students (sampled)
      attendance: 0.80,          // ASSUMPTION: share of class meetings attended
      otherRiders: 0.10,         // ASSUMPTION: extra trips, as a share of student class-day trips, for trips not to class
                                 //   (dining, library, gym) and faculty/staff riders. They take bus space but have no class to be late for.
      hubHousingWeight: 3,       // ASSUMPTION: residents are this many times likelier to live on the campus where most of their classes are
      residents: 16000,          // Rutgers Residence Life: "over 16,000 residents" (NB)
      residentsUndergradOnly: true,
      offCampusMix: {            // ASSUMPTION - shares of non-resident students by how they reach campus
        housing: 0.70,           //   live in off-campus housing near campus (OSM footprints), walk/bus from there
        busch_lot: 0.15,         //   drive to Busch commuter lots (Stadium West Lot)
        livingston_lot: 0.15,    //   drive to Livingston commuter lots (Jersey Mike's Arena)
      },
      maxHomeWalkM: 1600,        // off-campus housing cells farther than this from any stop are not used
      busUserShare: 0.25,        // CALIBRATED (17 Dec 2026, engine/analysis/calibrate_bus_share.js): share of students who get
                                 //   around campus on foot and by bus. The rest drive (their own car, parked near their classes)
                                 //   and never touch the buses, so they are left out of every figure. 0.25 makes the share of
                                 //   bus-time spent full, hour by hour, match TripShot's occupancy_status on Mon 7 and Wed 9 Dec
                                 //   (2.7% full at 3 pm vs 3.0% real); 0.20-0.30 fit almost as well. An effective value: it also
                                 //   absorbs demand that is too peaky and TripShot's unpublished FULL rule. 1 = every student rides
                                 //   or walks (the model before Dec 2026)
      arriveBufferMin: 5,        // ASSUMPTION: on average students aim to arrive this early for class
      arriveBufferCV: 0.8,       // ASSUMPTION: students differ: each has a personal margin drawn from a lognormal with the mean
                                 //   above and this coefficient of variation (0.8: median ~3.9 min, 1 in 10 aim 10+ min early).
                                 //   0 = everyone uses exactly arriveBufferMin (the model before Dec 2026)
      arriveBufferMaxMin: 30,    // cap on a personal margin
      egressMaxMin: 3,           // ASSUMPTION: 0-3 min to leave the classroom after class ends
      longGapHomeMin: 120,       // ASSUMPTION: residents with a gap >= this go home between classes
      classShiftMin: 0,          // shift every class start and end (scenario lever)
      classTransform: null,      // function(startMin, endMin) -> [start, end] (scenario lever)
    },
    walk: {
      speed: 1.3,                // m/s, standard pedestrian speed (HCM)
      detour: 1.3,               // network distance / straight line (typical campus value)
      maxAccessM: 1000,          // stops considered for boarding/alighting
    },
    choice: {
      transferPenaltySec: 180,   // ASSUMPTION: extra perceived time per transfer
      commonLineToleranceSec: 240, // board any route whose ride is within this of the fastest
      busBiasSec: 0,             // + makes walking more attractive
      abandonWaitMin: 25,        // ASSUMPTION: after this long at a stop, walk instead
      timetableAware: true,      // trips from home are timed to catch a specific scheduled bus (TripShot app); between
                                 // classes students leave when class ends
      catchMarginSec: 120,       // ASSUMPTION: arrive this long before the scheduled bus
    },
    record: { trips: false, timeline: false },   // timeline: vehicle stop events + class arrivals per 5 min (for replays)    // keep every passenger trip in the result (large)
  };

  // ------------------------------------------------------------------ utilities
  function merge(a, b) {
    if (b === undefined || b === null) return a;
    if (typeof a !== 'object' || a === null || Array.isArray(a) || typeof b !== 'object' || Array.isArray(b) || typeof b === 'function') return b;
    const o = Object.assign({}, a);
    for (const k of Object.keys(b)) o[k] = merge(a[k], b[k]);
    return o;
  }
  function mulberry32(s) {
    return function () {
      s |= 0; s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function keyedRng(seed, ...parts) {
    let h = (seed ^ 0x9e3779b9) >>> 0;
    const str = parts.join('|');
    for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619) >>> 0;
    return mulberry32(h);
  }
  function lognormal(rng, cv) {
    if (!cv) return 1;
    const s2 = Math.log(1 + cv * cv), mu = -s2 / 2;
    let u = 0, v = 0;
    while (u === 0) u = rng();
    while (v === 0) v = rng();
    return Math.exp(mu + Math.sqrt(s2) * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v));
  }
  function dist(lat1, lon1, lat2, lon2) {
    const R = 6371000, p = Math.PI / 180;
    const a = Math.sin((lat2 - lat1) * p / 2) ** 2 + Math.cos(lat1 * p) * Math.cos(lat2 * p) * Math.sin((lon2 - lon1) * p / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }
  function pickWeighted(rng, items, w) {
    let tot = 0; for (const x of items) tot += w(x);
    let r = rng() * tot;
    for (const x of items) { r -= w(x); if (r <= 0) return x; }
    return items[items.length - 1];
  }
  class Heap { // min-heap on .t
    constructor() { this.a = []; }
    push(e) { const a = this.a; a.push(e); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p].t <= e.t) break; a[i] = a[p]; i = p; } a[i] = e; }
    pop() { const a = this.a, top = a[0], last = a.pop(); if (a.length) { let i = 0; const n = a.length; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < n && a[l].t < (m === i ? last.t : a[m].t)) m = l; if (r < n && a[r].t < (m === i ? last.t : a[m].t)) m = r; if (m === i) break; a[i] = a[m]; i = m; } a[i] = last; } return top; }
    get size() { return this.a.length; }
  }
  const pct = (arr, q) => { if (!arr.length) return null; const s = Float64Array.from(arr).sort(); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
  const mean = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
  const r1 = x => x === null || x === undefined ? null : Math.round(x * 10) / 10;
  const r3 = x => x === null || x === undefined ? null : Math.round(x * 1000) / 1000;
  const hhmm = s => `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}`;
  const parseTime = s => typeof s === 'number' ? s : (([h, m]) => h * 3600 + m * 60)(s.split(':').map(Number));

  // ------------------------------------------------------------------ network preparation
  function buildNetwork(data, cfg) {
    const N = data.network;
    const stops = N.stops.map((s, i) => Object.assign({ i }, s));
    const byName = {}; stops.forEach(s => { byName[s.name] = s.i; });
    const linkSec = {}; N.links.forEach(l => { linkSec[l.from + '>' + l.to] = l.sec; });
    // fitted speed for stop pairs with no scheduled link (m/s on straight-line distance)
    const sp = N.links.map(l => dist(stops[l.from].lat, stops[l.from].lon, stops[l.to].lat, stops[l.to].lon) / Math.max(30, l.sec)).sort((a, b) => a - b);
    const fittedSpeed = sp[Math.floor(sp.length / 2)];
    const segSec = (a, b) => linkSec[a + '>' + b] || Math.round(dist(stops[a].lat, stops[a].lon, stops[b].lat, stops[b].lon) / fittedSpeed);

    // GTFS trips and blocks, minus removed / replaced routes
    const fscale = Object.fromEntries(Object.entries(cfg.network.frequencyScale || {}).filter(([, k]) => Math.abs(k - 1) > 1e-9));
    const replaced = new Set([...(cfg.network.removeRoutes || []), ...cfg.network.customRoutes.map(r => r.name), ...Object.keys(cfg.network.headwayScale || {}), ...Object.keys(fscale)]);
    let trips = N.trips.map(t => Object.assign({}, t)), blocks = [];
    N.blocks.forEach(b => { if (!replaced.has(b.route)) blocks.push({ route: b.route, trips: b.trips.slice() }); });

    // Routes rebuilt from their own pattern with scaled headways
    const specs = cfg.network.customRoutes.slice();
    for (const [route, k] of Object.entries(cfg.network.headwayScale || {})) {
      if ((cfg.network.removeRoutes || []).includes(route) || cfg.network.customRoutes.some(r => r.name === route)) continue;
      specs.push(specFromSchedule(N, stops, route, k));
    }
    for (const spec of specs) {
      const g = makeRouteFromSpec(spec, byName, segSec, cfg, trips.length);
      g.trips.forEach(t => trips.push(t));
      g.blocks.forEach(b => blocks.push(b));
    }
    for (const [route, k] of Object.entries(fscale)) {
      if (replaced.has(route) && ((cfg.network.removeRoutes || []).includes(route) || cfg.network.customRoutes.some(r => r.name === route) || (cfg.network.headwayScale || {})[route] !== undefined)) continue;
      const g = scaleTimetable(N.trips.filter(t => t.route === route), k, trips.length);
      g.trips.forEach(t => trips.push(t));
      g.blocks.forEach(b => blocks.push(b));
    }
    const used = new Set(); blocks.forEach(b => b.trips.forEach(i => used.add(i)));
    const routes = [...new Set(blocks.map(b => b.route))].sort();
    return { stops, byName, trips, blocks, routes, segSec, fittedSpeed, usedTrips: used };
  }

  /* Real GTFS trips of one route with frequency scaled by 1/k, hour by hour. Fewer trips: keep an evenly spaced
   * subset. More trips: copy the trip before the widest gap and place the copy in the middle of that gap (stop
   * times shifted as a whole). Blocks are re-chained: each trip takes the bus that most recently finished at its
   * first stop, so spare buses pull out. k = 1 is not routed here (the GTFS blocks are kept as they are). */
  function scaleTimetable(orig, k, offset) {
    const src = orig.slice().sort((a, b) => a.dep[0] - b.dep[0]);
    const byHour = {};
    src.forEach(t => { (byHour[Math.floor(t.dep[0] / 3600)] = byHour[Math.floor(t.dep[0] / 3600)] || []).push(t); });
    const hours = Object.keys(byHour).map(Number).sort((a, b) => a - b);
    let out = [];
    hours.forEach((h, hi) => {
      let list = byHour[h];
      const m = Math.max(1, Math.round(list.length / k));
      if (m < list.length) list = Array.from({ length: m }, (_, i) => list[Math.floor(i * list.length / m)]);
      else if (m > list.length) {
        list = list.slice();
        const nextStart = hi + 1 < hours.length && hours[hi + 1] === h + 1 ? byHour[h + 1][0].dep[0] : (h + 1) * 3600;
        while (list.length < m) {
          let best = -1, gap = -1;
          for (let i = 0; i < list.length; i++) {
            const g = (i + 1 < list.length ? list[i + 1].dep[0] : nextStart) - list[i].dep[0];
            if (g > gap) { gap = g; best = i; }
          }
          const base = list[best], sh = Math.round(gap / 2);
          list.splice(best + 1, 0, Object.assign({}, base, { id: base.id + '+' + sh, arr: base.arr.map(x => x + sh), dep: base.dep.map(x => x + sh), generated: true }));
        }
      }
      out = out.concat(list);
    });
    const trips = out.map(t => Object.assign({}, t, { stops: t.stops.slice(), arr: t.arr.slice(), dep: t.dep.slice() }));
    const blocks = [], free = [];
    trips.forEach((t, j) => {
      const cand = free.filter(f => f.stop === t.stops[0] && f.at <= t.dep[0]);
      let blk;
      if (cand.length) { const f = cand.reduce((a, c) => c.at > a.at ? c : a); free.splice(free.indexOf(f), 1); blk = f.b; }
      else { blk = blocks.length; blocks.push({ route: t.route, trips: [] }); }
      blocks[blk].trips.push(offset + j);
      free.push({ at: t.arr[t.arr.length - 1], stop: t.stops[t.stops.length - 1], b: blk });
    });
    return { trips, blocks };
  }

  // Scheduled headway bands of an existing route, scaled (k < 1 = more frequent).
  function specFromSchedule(N, stops, route, k) {
    const ts = N.trips.filter(t => t.route === route);
    const count = {};
    ts.forEach(t => { const key = t.stops.join(','); count[key] = (count[key] || 0) + 1; });
    const main = Object.entries(count).sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number);
    const deps = ts.filter(t => t.stops[0] === main[0]).map(t => t.dep[0]).sort((a, b) => a - b);
    const bands = [];
    for (let h = Math.floor(deps[0] / 3600); h * 3600 <= deps[deps.length - 1]; h++) {
      const n = deps.filter(d => d >= h * 3600 && d < (h + 1) * 3600).length;
      if (n) bands.push({ from: h * 3600, to: (h + 1) * 3600, headway: Math.max(60, Math.round(3600 / n * k)) });
    }
    // keep the route's own scheduled stop-to-stop times (median over its main-pattern trips), not network link medians
    const mt = ts.filter(t => t.stops.join(',') === main.join(','));
    const relSec = main.map((_, j) => { const v = mt.map(t => t.arr[j] - t.dep[0]).sort((a, b) => a - b); return v[v.length >> 1]; });
    return { name: route, stops: main.map(i => stops[i].name), loop: main[0] === main[main.length - 1], bands, relSec, fromSchedule: true };
  }

  /* Generated route. spec = {
   *   name: 'X', stops: ['Livingston Student Center', ...]   (for a loop, repeat the first stop at the end)
   *   bands: [{ from: '07:00', to: '10:00', headway: 6 (min) or seconds if > 120 }, ...]
   *   timepoints: optional stop names used as timepoints (default: first stop)
   *   recoverySec: layover at end of each trip (default control.layoverMinSec)
   * } Run times between consecutive stops come from scheduled GTFS link times, or straight-line
   * distance / the network's fitted speed when that pair never appears in the schedule. */
  function makeRouteFromSpec(spec, byName, segSec, cfg, offset) {
    const ids = spec.stops.map(n => { if (!(n in byName)) throw new Error(`Unknown stop "${n}" in route ${spec.name}`); return byName[n]; });
    const tpNames = new Set(spec.timepoints || [spec.stops[0]]);
    const rel = [0];
    for (let k = 1; k < ids.length; k++) rel.push(spec.relSec ? spec.relSec[k] : rel[k - 1] + segSec(ids[k - 1], ids[k]));
    const trips = [], blocks = [], free = [];
    const recovery = spec.recoverySec !== undefined ? spec.recoverySec : cfg.control.layoverMinSec;
    for (const b of spec.bands) {
      const from = parseTime(b.from), to = parseTime(b.to);
      const hw = b.headway > 120 ? b.headway : b.headway * 60;
      for (let t = from; t < to; t += hw) {
        const trip = { id: `${spec.name}-${hhmm(t)}`, route: spec.name, stops: ids.slice(), arr: rel.map(x => t + x), dep: rel.map(x => t + x),
          tp: spec.stops.map((n, k) => (k === 0 || tpNames.has(n)) ? 1 : 0), generated: true };
        const idx = offset + trips.length; trips.push(trip);
        const end = trip.arr[trip.arr.length - 1];
        const cand = free.filter(f => f.stop === ids[0] && f.at <= t);
        let blk;
        if (cand.length) { const f = cand.reduce((a, c) => c.at > a.at ? c : a); /* most recently freed bus, so spare buses pull out */ free.splice(free.indexOf(f), 1); blk = f.b; }
        else { blk = blocks.length; blocks.push({ route: spec.name, trips: [] }); }
        blocks[blk].trips.push(idx);
        free.push({ at: end + recovery, stop: ids[ids.length - 1], b: blk });
      }
    }
    return { trips, blocks };
  }

  // Vehicle timeline: consecutive trips that end/start at the same stop are merged into one stop event.
  function vehicleEvents(net, block) {
    const ev = [];
    block.trips.forEach((ti, n) => {
      const t = net.trips[ti];
      for (let k = 0; k < t.stops.length; k++) {
        const isStart = k === 0, isEnd = k === t.stops.length - 1;
        if (isStart && ev.length && ev[ev.length - 1].stop === t.stops[0] && ev[ev.length - 1].tripEnd) {
          const last = ev[ev.length - 1];
          last.schedDep = t.dep[0]; last.tripStart = true; last.tripEnd = false; last.trip = ti; last.tp = 1; last.merged = true;
          continue;
        }
        ev.push({ stop: t.stops[k], schedArr: t.arr[k], schedDep: t.dep[k], tp: t.tp[k] || isStart ? 1 : 0, trip: ti,
          tripStart: isStart, tripEnd: isEnd, blockStart: n === 0 && isStart });
      }
    });
    // a trip end that is not continued means the vehicle deadheads/ends: passengers cannot ride past it
    ev.forEach(e => { e.breakAfter = e.tripEnd; });
    return ev;
  }

  // ------------------------------------------------------------------ service model for route choice
  function buildServiceModel(net) {
    const BIN = 900, NB = Math.ceil(30 * 3600 / BIN);
    const R = {};
    for (const route of net.routes) {
      const ts = [...new Set(net.blocks.filter(b => b.route === route).flatMap(b => b.trips))].map(i => net.trips[i]);
      const count = {};
      ts.forEach(t => { const k = t.stops.join(','); count[k] = (count[k] || 0) + 1; });
      const pattern = Object.entries(count).sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number);
      const loop = pattern[0] === pattern[pattern.length - 1];
      const cyc = loop ? pattern.slice(0, -1) : pattern;
      // median scheduled time between consecutive pattern positions
      const seg = [];
      for (let k = 0; k < pattern.length - 1; k++) {
        const v = ts.filter(t => t.stops.join(',') === pattern.join(',')).map(t => t.arr[k + 1] - t.dep[k]).sort((a, b) => a - b);
        seg.push(v[Math.floor(v.length / 2)]);
      }
      // departures per bin at the pattern origin -> headway
      const perBin = new Float64Array(NB);
      ts.forEach(t => { const b = Math.floor(t.dep[0] / BIN); if (b < NB) perBin[b]++; });
      const hw = new Float64Array(NB);
      for (let b = 0; b < NB; b++) {
        let n = 0; for (let d = -2; d <= 1; d++) n += (perBin[b + d] || 0); // 1-hour window
        hw[b] = n ? 3600 / n : Infinity;
      }
      // ride time i -> j along the cycle (through-running loops)
      const ride = {};
      const L = cyc.length;
      for (let i = 0; i < L; i++) {
        let acc = 0;
        for (let s = 1; s <= (loop ? L : L - 1 - i); s++) {
          const from = (i + s - 1) % (loop ? L : pattern.length), to = loop ? (i + s) % L : i + s;
          acc += seg[from] || 0;
          const key = cyc[i] + '>' + (loop ? cyc[to] : pattern[to]);
          if (cyc[i] !== (loop ? cyc[to] : pattern[to]) && !(key in ride)) ride[key] = acc;
        }
      }
      const depsAt = {};
      ts.forEach(t => t.stops.forEach((st, k) => { if (k < t.stops.length - 1) (depsAt[st] = depsAt[st] || []).push(t.dep[k]); }));
      for (const k of Object.keys(depsAt)) depsAt[k].sort((a, b) => a - b);
      // the same rides as an adjacency list per boarding stop, in ascending stop order (what shortestFrom scans)
      const adj = {};
      for (const [k, r] of Object.entries(ride)) { const [u, v] = k.split('>').map(Number); (adj[u] = adj[u] || []).push([v, r]); }
      for (const u of Object.keys(adj)) adj[u].sort((a, b) => a[0] - b[0]);
      R[route] = { pattern, loop, ride, adj, hw, BIN, depsAt };
    }
    return R;
  }

  // Dijkstra over stops; edges = ride on a route (expected wait = headway/2 + ride) ; transfers penalised.
  function shortestFrom(net, S, origin, t, cfg) {
    const n = net.stops.length, D = new Float64Array(n).fill(Infinity), prev = new Array(n).fill(null), done = new Uint8Array(n);
    D[origin] = 0;
    for (;;) {
      let u = -1, best = Infinity;
      for (let i = 0; i < n; i++) if (!done[i] && D[i] < best) { best = D[i]; u = i; }
      if (u < 0) break;
      done[u] = 1;
      const tt = t + D[u];
      for (const route of net.routes) {
        const m = S[route]; const dl = m.depsAt[u];
        if (!dl) continue;
        // wait = time to the next scheduled departure of this route here (what the TripShot app shows)
        let lo = 0, hi = dl.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (dl[mid] < tt) lo = mid + 1; else hi = mid; }
        if (lo >= dl.length) continue;
        const wait = dl[lo] - tt, adj = m.adj[u];
        if (!adj) continue;
        for (let x = 0; x < adj.length; x++) {
          const v = adj[x][0], r = adj[x][1];
          const c = D[u] + wait + r + (u === origin ? 0 : cfg.choice.transferPenaltySec);
          if (c < D[v]) { D[v] = c; prev[v] = { from: u, route, ride: r }; }
        }
      }
    }
    return { D, prev };
  }

  // ------------------------------------------------------------------ demand: homes and day plans
  /* Every random draw about a student comes from a stream keyed by (seed, student, copy, purpose), not from one shared
   * sequence. So two scenarios with the same seed give each student the same home, the same attended classes and the
   * same personal margin, even when a scenario changes how many draws an earlier student needs (common random numbers). */
  function buildPeople(data, net, cfg) {
    const seed = cfg.seed;
    const P = [];
    const demandStops = net.stops.filter(s => s.demand);
    const nearestStopM = (lat, lon) => Math.min(...demandStops.map(s => dist(lat, lon, s.lat, s.lon)));
    const cells = data.offcampus.filter(c => nearestStopM(c.lat, c.lon) <= cfg.demand.maxHomeWalkM);
    const halls = data.halls;
    const lot = name => { const s = net.stops[net.byName[name]]; return { lat: s.lat, lon: s.lon, kind: 'lot', name }; };
    const lots = { busch_lot: lot('Stadium West Lot'), livingston_lot: lot("Jersey Mike's Arena") };

    const students = data.students;
    const nU = students.filter(s => s[0] === 0).length;
    const pRes = Math.min(1, cfg.demand.residents / (cfg.demand.residentsUndergradOnly ? nU : students.length));
    const mix = cfg.demand.offCampusMix, mixKeys = Object.keys(mix);
    const B = data.buildings;
    const xf = cfg.demand.classTransform;
    const D = cfg.demand;
    const bufMean = D.arriveBufferMin * 60, bufMax = D.arriveBufferMaxMin * 60;
    let drivers = 0;
    for (let i = 0; i < students.length; i++) {
      const pick = keyedRng(seed, 'scale', i);
      if (D.scale < 1 && pick() > D.scale) continue;
      const copies = D.scale > 1 ? Math.floor(D.scale) + (pick() < D.scale % 1 ? 1 : 0) : 1;
      for (let c = 0; c < copies; c++) {
        const [lvl, meets, hub] = students[i];
        if (!meets.length) continue;
        // drivers: their own keyed draw, so changing the share never reshuffles anyone else's home, classes or margin
        if (D.busUserShare < 1 && keyedRng(seed, 'car', i, c)() >= D.busUserShare) { drivers++; continue; }
        const hr = keyedRng(seed, 'home', i, c), ar = keyedRng(seed, 'attend', i, c), br = keyedRng(seed, 'buffer', i, c);
        let home;
        const resident = (!D.residentsUndergradOnly || lvl === 0) && hr() < pRes;
        if (resident) { const hw = D.hubHousingWeight; const h = pickWeighted(hr, halls, x => x.floor_area * (hub && x.campus === hub ? hw : 1)); home = { lat: h.lat, lon: h.lon, kind: 'hall', campus: h.campus }; }
        else {
          const k = pickWeighted(hr, mixKeys, x => mix[x]);
          if (k === 'housing') { const h = pickWeighted(hr, cells, x => x.w); home = { lat: h.lat, lon: h.lon, kind: 'offcampus' }; }
          else home = lots[k];
        }
        // one draw per meeting whatever the attendance, so a higher attendance keeps every class a lower one kept
        const att = meets.filter(() => ar() < D.attendance);
        if (!att.length) continue;
        // personal margin: how early this student aims to arrive (lognormal(mean, CV); the same draw at any mean)
        const bufSec = Math.min(bufMax, Math.max(0, bufMean * lognormal(br, D.arriveBufferCV)));
        const cls = att.map(([s, e, b]) => {
          let st = s + cfg.demand.classShiftMin, en = e + cfg.demand.classShiftMin;
          if (xf) [st, en] = xf(st, en);
          return { start: st * 60, end: en * 60, lat: B[b].lat, lon: B[b].lon, campus: B[b].campus, b };
        });
        P.push({ id: P.length, key: i + '.' + c, level: lvl, resident, home, cls, bufSec });
      }
    }
    P.drivers = drivers;
    return P;
  }

  // ------------------------------------------------------------------ simulation
  function run(data, userCfg) {
    const cfg = merge(DEFAULTS, userCfg || {});
    if (cfg.dwell.schedDwellSec === 'auto') {
      const first = simulate(data, cfg, null, true);
      const res = simulate(data, cfg, first);
      res.calibration = { meanDwellSecByRouteStop: Object.fromEntries(Object.entries(first).map(([k, v]) => [k, Math.round(v)])) };
      return res;
    }
    return simulate(data, cfg, null);
  }

  function simulate(data, cfg, dwellMap, calibrating) {
    const t0 = Date.now();
    const net = buildNetwork(data, cfg);
    const S = buildServiceModel(net);
    const people = buildPeople(data, net, cfg);
    const W = cfg.walk, walkSec = (a, b) => dist(a.lat, a.lon, b.lat, b.lon) * W.detour / W.speed;
    const demandStops = net.stops.filter(s => s.demand);
    const tripsByRoute = {};
    net.blocks.forEach(b => b.trips.forEach(ti => { const t = net.trips[ti]; (tripsByRoute[t.route] = tripsByRoute[t.route] || []).push(t); }));
    // latest scheduled bus (any acceptable route) leaving stop a and reaching stop b by `by`; returns its departure from a
    function latestCatch(routes, a, b, by) {
      let best = -Infinity;
      for (const r of routes) for (const t of tripsByRoute[r] || []) {
        const i = t.stops.indexOf(a); if (i < 0) continue;
        const j = t.stops.indexOf(b, i + 1); if (j < 0) continue;
        if (t.arr[j] <= by && t.dep[i] > best) best = t.dep[i];
      }
      return best;
    }

    // ---------- route choice with cache
    const spCache = new Map();
    const sp = (o, t) => { const key = o * 200000 + Math.floor(t / 60); let v = spCache.get(key); if (!v) { v = shortestFrom(net, S, o, t, cfg); spCache.set(key, v); } return v; };
    const accessCache = new Map();   // by place: the same home or building is looked up many times
    function accessStops(p) {
      const key = p.lat + ',' + p.lon; let v = accessCache.get(key);
      if (v) return v;
      const c = demandStops.map(s => ({ s: s.i, w: walkSec(p, s) })).sort((a, b) => a.w - b.w);
      v = c.filter((x, k) => k === 0 || x.w * W.speed / W.detour <= W.maxAccessM).slice(0, 4);
      accessCache.set(key, v);
      return v;
    }
    function plan(from, to, t) {
      const walkOnly = walkSec(from, to);
      let best = { mode: 'walk', cost: walkOnly + cfg.choice.busBiasSec * -1 };
      best.cost = walkOnly;
      for (const a of accessStops(from)) {
        const { D, prev } = sp(a.s, t + a.w);
        for (const b of accessStops(to)) {
          if (b.s === a.s || !isFinite(D[b.s])) continue;
          const cost = a.w + D[b.s] + b.w + cfg.choice.busBiasSec;
          if (cost < best.cost) best = { mode: 'bus', cost, a: a.s, b: b.s, accessSec: a.w, egressSec: b.w, prev };
        }
      }
      if (best.mode === 'bus') {
        const legs = []; let v = best.b;
        while (v !== best.a) { const e = best.prev[v]; legs.unshift({ from: e.from, to: v, route: e.route }); v = e.from; }
        // common lines: any route that rides from->to within tolerance of the fastest
        for (const L of legs) {
          let fastest = Infinity; const cand = [];
          for (const r of net.routes) { const x = S[r].ride[L.from + '>' + L.to]; if (x !== undefined) { cand.push([r, x]); fastest = Math.min(fastest, x); } }
          L.routes = new Set(cand.filter(([, x]) => x <= fastest + cfg.choice.commonLineToleranceSec).map(([r]) => r));
        }
        best.legs = legs; delete best.prev;
      }
      return best;
    }

    // ---------- state
    const H = new Heap();
    const waiting = net.stops.map(() => []);          // per stop: queue of passenger-trip objects
    const veh = net.blocks.map((b, i) => ({ i, route: b.route, ev: vehicleEvents(net, b), k: 0, load: 0, onboard: [],
      cap: cfg.vehicle.capacityByRoute[b.route] || cfg.vehicle.capacity }));
    const lastDep = {};                                // route|stop -> last actual departure
    const stats = {
      tripsTotal: 0, walkTrips: 0, busTrips: 0, transfers: 0, boardings: 0, passups: 0, abandoned: 0,
      byRoute: {}, waitSec: [], ivtSec: [], journeySec: [], lateMin: [], classTrips: 0, lateTrips: 0,
      peopleLate: new Set(), maxLoadByTrip: {}, stopWait: net.stops.map(() => []), boardByHour: new Float64Array(30),
      headways: {}, otp: { early: 0, ontime: 0, late: 0 }, holdSec: 0, vehSec: 0, vehM: 0, passupByStopHour: {},
      leftBehind: new Set(), recorded: [], tlVeh: [], tlClass: {}, dwell: {}, lateBySeg: {}, devNonTp: { n: 0, early: 0, late: 0 },
      lateByKind: Object.fromEntries(['fromHome', 'betweenClasses'].map(k => [k, { trips: 0, late: 0, busTrips: 0, minutesLate: 0 }])),
      lateByBuffer: Object.fromEntries(['0-2', '2-5', '5-10', '10+'].map(k => [k, { trips: 0, late: 0, busTrips: 0, minutesLate: 0 }])),
    };
    const schedDwell = (route, stop) => dwellMap ? (dwellMap[route + '|' + stop] || 0) : (typeof cfg.dwell.schedDwellSec === 'number' ? cfg.dwell.schedDwellSec : 0);
    const RS = r => (stats.byRoute[r] = stats.byRoute[r] || { boardings: 0, passups: 0, maxLoad: 0, loadSecSum: 0, capSecSum: 0, peakLoadFactor: 0 });

    // ---------- passenger trips (activities)
    const studentDeparts = [];
    function schedulePerson(p) {
      const cls = p.cls;
      const er = keyedRng(cfg.seed, 'egress', p.key);
      const egress = () => er() * cfg.demand.egressMaxMin * 60;
      const buf = p.bufSec;
      const go = (from, to, target, earliest) => {
        // depart so that the expected arrival is target - buffer; never before `earliest`
        let dep = earliest;
        if (target !== null) {
          const pl = plan(from, to, target - buf - 1800);
          dep = Math.max(earliest, target - buf - pl.cost);
          if (cfg.choice.timetableAware && pl.mode === 'bus' && pl.legs.length === 1) {
            const busDep = latestCatch(pl.legs[0].routes, pl.a, pl.b, target - buf - pl.egressSec);
            if (isFinite(busDep)) dep = Math.max(earliest, busDep - pl.accessSec - cfg.choice.catchMarginSec);
          }
        }
        H.push({ t: dep, type: 'depart', p, from, to, target, kind: from === p.home ? 'fromHome' : 'betweenClasses' });
        studentDeparts.push([dep, from, to]);
      };
      go(p.home, cls[0], cls[0].start, cfg.day.start);
      for (let k = 0; k + 1 < cls.length; k++) {
        const a = cls[k], b = cls[k + 1], gap = b.start - a.end;
        if (gap >= cfg.demand.longGapHomeMin * 60 && p.resident) {
          H.push({ t: a.end + egress(), type: 'depart', p, from: a, to: p.home, target: null });
          studentDeparts.push([a.end, a, p.home]);
          go(p.home, b, b.start, a.end + 20 * 60);
        } else if (a.b !== b.b) {
          H.push({ t: a.end + egress(), type: 'depart', p, from: a, to: b, target: b.start, kind: 'betweenClasses', gapMin: gap / 60, cross: a.campus !== b.campus });
          studentDeparts.push([a.end, a, b]);
        }
      }
      const last = cls[cls.length - 1];
      H.push({ t: last.end + egress(), type: 'depart', p, from: last, to: p.home, target: null });
      studentDeparts.push([last.end, last, p.home]);
    }

    function onDepart(e) {
      stats.tripsTotal++;
      const pl = plan(e.from, e.to, e.t);
      const trip = { p: e.p, from: e.from, to: e.to, target: e.target, t0: e.t, plan: pl, wait: 0, ivt: 0, passups: 0, leg: 0, kind: e.kind, gapMin: e.gapMin, cross: e.cross };
      if (pl.mode === 'walk') { stats.walkTrips++; finish(trip, e.t + walkSec(e.from, e.to)); return; }
      stats.busTrips++;
      if (pl.legs.length > 1) stats.transfers += pl.legs.length - 1;
      H.push({ t: e.t + pl.accessSec, type: 'atStop', trip, stop: pl.a });
    }
    function onAtStop(e) {
      const tr = e.trip; tr.waitStart = e.t; tr.stop = e.stop;
      waiting[e.stop].push(tr);
      if (cfg.choice.abandonWaitMin) H.push({ t: e.t + cfg.choice.abandonWaitMin * 60, type: 'abandon', trip: tr, stop: e.stop, since: e.t });
    }
    function onAbandon(e) {
      const tr = e.trip; if (tr.waitStart !== e.since || tr.boarded) return;
      const q = waiting[e.stop], i = q.indexOf(tr); if (i < 0) return;
      q.splice(i, 1); stats.abandoned++;
      tr.wait += e.t - tr.waitStart; stats.stopWait[e.stop].push(e.t - tr.waitStart);
      const s = net.stops[e.stop];
      finish(tr, e.t + walkSec(s, tr.to));
    }
    function finish(tr, tArr) {
      const journey = tArr - tr.t0;
      stats.journeySec.push(journey);
      if (tr.plan.mode === 'bus') { stats.waitSec.push(tr.wait); stats.ivtSec.push(tr.ivt); }
      if (tr.target !== null) {
        stats.classTrips++;
        const late = (tArr - tr.target) / 60;
        const seg = tr.kind === 'fromHome' ? 'from home' : `${tr.cross ? 'other campus' : 'same campus'}, gap ${tr.gapMin <= 35 ? '<=35' : tr.gapMin <= 60 ? '36-60' : '>60'} min`;
        const L = stats.lateBySeg[seg] = stats.lateBySeg[seg] || { trips: 0, late: 0, busTrips: 0, minutesLate: 0 };
        const bm = tr.p.bufSec / 60;
        const K = stats.lateByKind[tr.kind === 'fromHome' ? 'fromHome' : 'betweenClasses'];
        const Bb = stats.lateByBuffer[bm < 2 ? '0-2' : bm < 5 ? '2-5' : bm < 10 ? '5-10' : '10+'];
        L.trips++; K.trips++; Bb.trips++; if (tr.plan.mode === 'bus') { L.busTrips++; K.busTrips++; Bb.busTrips++; }
        if (cfg.record.timeline) { const b = Math.floor(tArr / 300); (stats.tlClass[b] = stats.tlClass[b] || [0, 0])[late > 0 ? 1 : 0]++; }
        if (late > 0) { stats.lateTrips++; stats.lateMin.push(late); stats.peopleLate.add(tr.p.id); for (const x of [L, K, Bb]) { x.late++; x.minutesLate += late; } }
      }
      if (cfg.record.trips) stats.recorded.push({ person: tr.p.id, t0: tr.t0, t1: tArr, mode: tr.plan.mode, wait: tr.wait, ivt: tr.ivt,
        legs: tr.plan.legs ? tr.plan.legs.map(l => [...l.routes].join('/')) : [], target: tr.target, passups: tr.passups });
    }

    // ---------- vehicles
    function reaches(v, fromK, stop) {
      for (let k = fromK + 1; k < v.ev.length; k++) { if (v.ev[k].stop === stop) return k; if (v.ev[k].breakAfter) return -1; }
      return -1;
    }
    function controlStop(e) {
      const c = cfg.control.controlStops;
      if (c === 'tripStarts') return e.tripStart;
      if (c === 'timepoints') return e.tp === 1;
      return e.tripStart || c.includes(net.stops[e.stop].name);
    }
    function onVehArrive(e) {
      const v = veh[e.v], ev = v.ev[v.k], t = e.t;
      // alight
      let na = 0;
      v.onboard = v.onboard.filter(tr => {
        if (tr.alightK !== v.k) return true;
        na++; tr.ivt += t - tr.boardT; v.load--;
        tr.leg++;
        const legs = tr.plan.legs;
        if (tr.leg < legs.length) { tr.boarded = false; H.push({ t, type: 'atStop', trip: tr, stop: legs[tr.leg].from }); }
        else finish(tr, t + tr.plan.egressSec);
        return false;
      });
      // board (FIFO), only riders whose leg accepts this route and that this vehicle will carry to their stop
      let nb = 0; const q = waiting[ev.stop], keep = [];
      for (const tr of q) {
        const leg = tr.plan.legs[tr.leg];
        if (!leg.routes.has(v.route)) { keep.push(tr); continue; }
        const k2 = reaches(v, v.k, leg.to);
        if (k2 < 0) { keep.push(tr); continue; }
        if (v.load >= v.cap) {
          keep.push(tr); tr.passups++; stats.passups++; RS(v.route).passups++; stats.leftBehind.add(tr);
          const key = net.stops[ev.stop].name + '|' + Math.floor(t / 3600); stats.passupByStopHour[key] = (stats.passupByStopHour[key] || 0) + 1;
          continue;
        }
        nb++; v.load++; tr.boarded = true; tr.boardT = t; tr.alightK = k2;
        const w = t - tr.waitStart; tr.wait += w; stats.stopWait[ev.stop].push(w);
        v.onboard.push(tr);
        stats.boardings++; RS(v.route).boardings++; stats.boardByHour[Math.min(29, Math.floor(t / 3600))]++;
      }
      waiting[ev.stop] = keep;
      RS(v.route).maxLoad = Math.max(RS(v.route).maxLoad, v.load);
      const tk = v.ev[v.k].trip; stats.maxLoadByTrip[tk] = Math.max(stats.maxLoadByTrip[tk] || 0, v.load);
      // dwell
      const D = cfg.dwell;
      const boardT = nb * D.boardSec / (D.boardAllDoors ? 2 : 1), alightT = na * D.alightSec;
      const dwellSec = (na + nb) ? D.doorSec + Math.max(boardT, alightT) : 0;
      let ready = t + dwellSec;
      const dk = v.route + '|' + ev.stop; (stats.dwell[dk] = stats.dwell[dk] || [0, 0]); stats.dwell[dk][0] += dwellSec; stats.dwell[dk][1]++;
      // holding / dispatch
      const rule = cfg.control.rule;
      if (ev.tripStart && !ev.blockStart) ready = Math.max(ready, t + (ev.merged ? cfg.control.layoverMinSec : 0));
      let dep = ready;
      if (ev.blockStart) dep = Math.max(ready, ev.schedDep);
      else if (rule === 'schedule' && (ev.tp || ev.tripStart)) dep = Math.max(ready, ev.schedDep);
      else if (rule === 'terminal' && ev.tripStart) dep = Math.max(ready, ev.schedDep);
      else if (rule === 'headway' && controlStop(ev)) {
        const key = v.route + '|' + ev.stop, last = lastDep[key];
        const schedH = S[v.route].hw[Math.min(S[v.route].hw.length - 1, Math.floor(ev.schedDep / 900))];
        if (last !== undefined && isFinite(schedH)) dep = Math.min(Math.max(ready, last + cfg.control.headwayRatio * schedH), ready + cfg.control.maxHoldSec);
        if (ev.tripStart) dep = Math.max(dep, Math.min(ev.schedDep, ready + cfg.control.maxHoldSec)); // do not run far ahead of the timetable at terminals
      }
      stats.holdSec += Math.max(0, dep - ready);
      // late arrivals that board during the hold are ignored (they queue for the next bus)
      H.push({ t: dep, type: 'vehDepart', v: v.i, arrT: t });
    }
    function onVehDepart(e) {
      const v = veh[e.v], ev = v.ev[v.k], t = e.t;
      const key = v.route + '|' + ev.stop;
      // headway / OTP records at timepoints
      if (ev.tp) {
        const hk = key;
        (stats.headways[hk] = stats.headways[hk] || { route: v.route, stop: ev.stop, act: [], sched: [] });
        stats.headways[hk].act.push(t); stats.headways[hk].sched.push(ev.schedDep);
        const dev = t - ev.schedDep;
        if (dev < -60) stats.otp.early++; else if (dev <= 300) stats.otp.ontime++; else stats.otp.late++;
      }
      lastDep[key] = t;
      if (cfg.record.timeline) stats.tlVeh.push([v.i, ev.stop, Math.round(e.arrT), Math.round(t), v.load, waiting[ev.stop].length]);
      if (!ev.tp) { const dv = t - ev.schedDep; stats.devNonTp.n++; if (dv < -60) stats.devNonTp.early++; else if (dv > 300) stats.devNonTp.late++; }
      const rs = RS(v.route);
      if (v.k + 1 >= v.ev.length) { v.done = t; return; }
      const nx = v.ev[v.k + 1];
      if (ev.breakAfter && !nx.blockStart && v.onboard.length) { // deadhead between unmerged trips: everyone off
        for (const tr of v.onboard) { tr.ivt += t - tr.boardT; v.load--; finish(tr, t + walkSec(net.stops[ev.stop], tr.to)); }
        v.onboard = [];
      }
      let run;
      const sched = Math.max(0, nx.schedArr - ev.schedDep);
      if (ev.breakAfter) run = Math.max(sched, net.segSec(ev.stop, nx.stop));           // deadhead / layover gap
      else {
        // keyed draws (common random numbers): the same route, time window and stop pair get the same delay in every
        // scenario, so comparisons between networks are not swamped by reshuffled randomness
        if (ev.tripStart || v.tripFactor === undefined) v.tripFactor = lognormal(keyedRng(cfg.seed, 'trip', v.route, Math.floor(ev.schedDep / 600)), cfg.runTime.tripCV);
        const motion = Math.max(0.5 * sched, sched - schedDwell(v.route, nx.stop));
        run = motion * v.tripFactor * lognormal(keyedRng(cfg.seed, 'seg', v.route, ev.stop, nx.stop, Math.round(ev.schedDep)), cfg.runTime.segmentCV);
      }
      rs.loadSecSum += v.load * run; rs.capSecSum += v.cap * run;
      stats.vehSec += run + (t - e.arrT);
      stats.vehM += dist(net.stops[ev.stop].lat, net.stops[ev.stop].lon, net.stops[nx.stop].lat, net.stops[nx.stop].lon) * 1.3;
      v.k++;
      H.push({ t: t + run, type: 'vehArrive', v: v.i });
    }

    // ---------- seed events and run
    veh.forEach(v => { v.start = v.ev[0].schedDep - 1; H.push({ t: v.ev[0].schedArr, type: 'vehArrive', v: v.i }); });
    people.forEach(schedulePerson);
    // Riders not going to class (dining, library, gym, faculty and staff): copies of student trips at a
    // random time within +-45 min, so they follow where and roughly when students travel but are spread out.
    // Their number is set by the whole student body, not by bus users: staff, dining and library trips do not vanish
    // because some students drive to class (dividing by busUserShare puts back what the drivers' trips would have given).
    const nOther = Math.round(cfg.demand.otherRiders * studentDeparts.length / Math.max(0.01, cfg.demand.busUserShare));
    for (let k = 0; k < nOther; k++) {
      const or = keyedRng(cfg.seed, 'other', k);
      const [t, from, to] = studentDeparts[Math.floor(or() * studentDeparts.length)];
      H.push({ t: Math.max(cfg.day.start, t + (or() - 0.5) * 5400), type: 'depart', p: { id: -1 }, from, to, target: null, kind: 'other' });
    }
    stats.otherTrips = nOther;
    let events = 0;
    while (H.size) {
      const e = H.pop(); events++;
      if (e.t > cfg.day.end + 3 * 3600) break;
      switch (e.type) {
        case 'depart': onDepart(e); break;
        case 'atStop': onAtStop(e); break;
        case 'abandon': onAbandon(e); break;
        case 'vehArrive': onVehArrive(e); break;
        case 'vehDepart': onVehDepart(e); break;
      }
    }
    const stranded = waiting.reduce((a, q) => a + q.length, 0);
    if (calibrating) return Object.fromEntries(Object.entries(stats.dwell).map(([k, [s, n]]) => [k, s / n]));
    return summarize(cfg, net, S, veh, people, stats, { events, stranded, ms: Date.now() - t0 });
  }

  // ------------------------------------------------------------------ results
  function summarize(cfg, net, S, veh, people, st, info) {
    const routes = {};
    for (const r of net.routes) {
      const s = st.byRoute[r] || { boardings: 0, passups: 0, maxLoad: 0, loadSecSum: 0, capSecSum: 1 };
      const vs = veh.filter(v => v.route === r);
      routes[r] = { vehicles: vs.length, boardings: s.boardings, passups: s.passups, maxLoad: s.maxLoad,
        avgLoadFactor: r3(s.loadSecSum / Math.max(1, s.capSecSum)) };
    }
    // headway regularity at timepoints (all-day and 9-17), per route = worst-served timepoint average
    const hwRoute = {};
    for (const h of Object.values(st.headways)) {
      const a = h.act.slice().sort((x, y) => x - y), s = h.sched.slice().sort((x, y) => x - y);
      const ga = [], gs = [];
      for (let i = 1; i < a.length; i++) if (a[i] >= 9 * 3600 && a[i] < 17 * 3600) { ga.push(a[i] - a[i - 1]); gs.push(s[i] - s[i - 1]); }
      if (ga.length < 4) continue;
      const m = mean(ga), sd = Math.sqrt(mean(ga.map(x => (x - m) ** 2)));
      const bunch = ga.filter((g, i) => g < 0.25 * gs[i]).length / ga.length;
      const x = hwRoute[h.route] = hwRoute[h.route] || { cv: [], bunching: [], meanHeadwayMin: [] };
      x.cv.push(sd / m); x.bunching.push(bunch); x.meanHeadwayMin.push(m / 60);
    }
    for (const [r, x] of Object.entries(hwRoute)) {
      routes[r].headwayCV_peak = r3(mean(x.cv)); routes[r].bunchingShare_peak = r3(mean(x.bunching)); routes[r].meanHeadwayMin_peak = r1(mean(x.meanHeadwayMin));
    }
    const otpN = st.otp.early + st.otp.ontime + st.otp.late;
    const topPassups = Object.entries(st.passupByStopHour).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, n]) => { const [s, h] = k.split('|'); return { stop: s, hour: +h, passups: n }; });
    const stopWait = net.stops.map((s, i) => ({ stop: s.name, campus: s.campus, boardings: st.stopWait[i].length, meanWaitMin: r1(mean(st.stopWait[i]) / 60), p90WaitMin: r1(pct(st.stopWait[i], 0.9) / 60) }))
      .filter(x => x.boardings).sort((a, b) => b.boardings - a.boardings);
    const peakVeh = (() => { let m = 0; for (let t = 6 * 3600; t < 26 * 3600; t += 300) { let c = 0; for (const v of veh) { if (v.ev[0].schedDep <= t && (v.done || v.ev[v.ev.length - 1].schedArr) >= t) c++; } m = Math.max(m, c); } return m; })();
    const W = st.waitSec;
    const segSummary = v => ({ trips: v.trips, busShare: r3(v.busTrips / Math.max(1, v.trips)), lateTrips: v.late, lateShare: r3(v.late / Math.max(1, v.trips)), meanLateMin: r1(v.minutesLate / Math.max(1, v.late)) });
    return {
      config: cfg,
      run: { simulatedMs: info.ms, events: info.events, people: people.length, strandedAtEnd: info.stranded },
      demand: {
        studentsWithClasses: people.length, studentsDriving: people.drivers || 0, busUserShare: cfg.demand.busUserShare, residents: people.filter(p => p.resident).length,
        trips: st.tripsTotal, otherRiderTrips: st.otherTrips || 0, walkTrips: st.walkTrips, busTrips: st.busTrips, busShare: r3(st.busTrips / Math.max(1, st.tripsTotal)),
        transfers: st.transfers,
      },
      riders: {
        boardings: st.boardings,
        meanWaitMin: r1(mean(W) / 60), p90WaitMin: r1(pct(W, 0.9) / 60), p99WaitMin: r1(pct(W, 0.99) / 60),
        meanInVehicleMin: r1(mean(st.ivtSec) / 60), meanJourneyMin: r1(mean(st.journeySec) / 60),
        passups: st.passups, ridersLeftBehind: st.leftBehind.size, abandonedToWalk: st.abandoned,
      },
      classes: {
        tripsToClass: st.classTrips, lateTrips: st.lateTrips, lateShare: r3(st.lateTrips / Math.max(1, st.classTrips)),
        meanLatenessMin: r1(mean(st.lateMin)), p90LatenessMin: r1(pct(st.lateMin, 0.9)),
        studentsLateAtLeastOnce: st.peopleLate.size, studentsLateShare: r3(st.peopleLate.size / Math.max(1, people.length)),
        bySegment: Object.fromEntries(Object.entries(st.lateBySeg).sort().map(([k, v]) => [k, segSummary(v)])),
        // the two kinds of trip, reported apart: the first trip of the day (or after going home) and the hop between classes
        byKind: Object.fromEntries(Object.entries(st.lateByKind).map(([k, v]) => [k, segSummary(v)])),
        // by the student's personal margin (minutes they aim to arrive early)
        byBufferMin: Object.fromEntries(Object.entries(st.lateByBuffer).map(([k, v]) => [k, segSummary(v)])),
      },
      service: {
        vehiclesUsed: veh.length, peakVehicles: peakVeh, vehicleHours: r1(st.vehSec / 3600), vehicleKmApprox: Math.round(st.vehM / 1000),
        holdingHours: r1(st.holdSec / 3600),
        otpAtTimepoints: { early: r3(st.otp.early / otpN), onTime: r3(st.otp.ontime / otpN), late: r3(st.otp.late / otpN) },
        otherStops: { early: r3(st.devNonTp.early / Math.max(1, st.devNonTp.n)), late: r3(st.devNonTp.late / Math.max(1, st.devNonTp.n)) },
      },
      routes,
      boardingsByHour: Array.from(st.boardByHour).map((n, h) => ({ hour: h, boardings: n })).filter(x => x.boardings),
      stops: stopWait,
      worstPassups: topPassups,
      trips: cfg.record.trips ? st.recorded : undefined,
      timeline: cfg.record.timeline ? { vehicleRoutes: veh.map(v => v.route), stops: net.stops.map(s => ({ name: s.name, lat: s.lat, lon: s.lon, campus: s.campus })), vehicleEvents: st.tlVeh, classArrivals5min: st.tlClass } : undefined,
    };
  }

  /* Scheduled fleet requirement without simulating: most vehicle blocks in service at once
   * (block = first trip's departure to last trip's arrival), sampled every 5 min. */
  function fleet(data, userCfg) {
    const cfg = merge(DEFAULTS, userCfg || {});
    const net = buildNetwork(data, cfg);
    const spans = net.blocks.map(b => { const f = net.trips[b.trips[0]], l = net.trips[b.trips[b.trips.length - 1]]; return [f.dep[0], l.arr[l.arr.length - 1], b.route]; });
    let peak = 0, sec = 0; const byRoute = {};
    for (let t = 5 * 3600; t < 27 * 3600; t += 300) {
      let c = 0; const rc = {};
      for (const [a, b, r] of spans) if (a <= t && b >= t) { c++; rc[r] = (rc[r] || 0) + 1; }
      if (c > peak) peak = c;
      for (const r in rc) byRoute[r] = Math.max(byRoute[r] || 0, rc[r]);
    }
    spans.forEach(([a, b]) => { sec += b - a; });
    return { peakVehicles: peak, scheduledVehicleHours: Math.round(sec / 360) / 10, peakByRoute: byRoute };
  }

  return { run, fleet, DEFAULTS, makeRouteFromSpec, hhmm };
});
