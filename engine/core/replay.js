/* Replay time model for the 3D Ops view. Pure functions, no DOM or Three.js, so it can be tested in Node.
   busAt() and waitingAt() follow assets/web/story.js exactly (the 2D map), so both views agree; test_parity.mjs checks it.
   Timeline rows (from the engine): [vehicle, stopIndex, arrSec, depSec, loadAtDeparture, waitingAfterDeparture]. */

export const GAP_OUT_OF_SERVICE = 1800; // seconds between stops after which a bus is treated as out of service (as story.js)

export function buildReplay(rep, capacity = 70) {
  const byVeh = {};
  for (const e of rep.ev) (byVeh[e[0]] = byVeh[e[0]] || []).push(e);
  // call signs: route + running number in order of first trip, e.g. "LX 7"
  const firstSeen = Object.entries(byVeh).map(([v, evs]) => ({ v: +v, first: Math.min(...evs.map(e => e[2])) }));
  firstSeen.sort((a, b) => a.first - b.first || a.v - b.v);
  const counter = {}, sign = {};
  for (const { v } of firstSeen) {
    const r = rep.vehicleRoutes[v];
    counter[r] = (counter[r] || 0) + 1;
    sign[v] = `${r} ${counter[r]}`;
  }
  const vehicles = Object.entries(byVeh).map(([v, evs]) => {
    evs.sort((a, b) => a[2] - b[2]);
    return { id: +v, route: rep.vehicleRoutes[v], sign: sign[v], ev: evs };
  }).sort((a, b) => a.route.localeCompare(b.route) || parseInt(a.sign.split(' ')[1]) - parseInt(b.sign.split(' ')[1]));

  const stopWait = rep.stops.map(() => []);
  for (const e of rep.ev) stopWait[e[1]].push([e[3], e[5]]);
  stopWait.forEach(a => a.sort((x, y) => x[0] - y[0]));

  // stop arrivals per stop, for gaps between buses: [arr, dep, vehicleId, evIndex, nextStop]
  // nextStop tells the direction: a stop served both ways must not mix the two directions' buses
  const stopVisits = rep.stops.map(() => []);
  for (const v of vehicles) v.ev.forEach((e, i) => {
    const n = v.ev[i + 1], next = n && n[2] - e[3] <= GAP_OUT_OF_SERVICE ? n[1] : -1;
    stopVisits[e[1]].push([e[2], e[3], v.id, i, next]);
  });
  stopVisits.forEach(a => a.sort((x, y) => x[0] - y[0]));

  // events worth logging: full departures that left people waiting
  const events = [];
  for (const v of vehicles) v.ev.forEach((e, i) => {
    const prevLoad = i > 0 && e[2] - v.ev[i - 1][3] <= GAP_OUT_OF_SERVICE ? v.ev[i - 1][4] : 0;
    if (e[4] >= capacity && e[5] > 0) events.push({ t: e[3], v: v.id, stop: e[1], kind: 'full', waiting: e[5], load: e[4] });
    v.ev[i].net = e[4] - prevLoad; // net change in riders at this stop (on minus off)
  });
  events.sort((a, b) => a.t - b.t);

  // typical gap between buses of a route at its stops, per direction, for spotting bunching
  const medianHeadway = {};
  for (const r of new Set(vehicles.map(v => v.route))) {
    const gaps = [];
    for (const vs of stopVisits) {
      const last = {};
      for (const [arr, , id, , next] of vs) {
        if (rep.vehicleRoutes[id] !== r || next < 0) continue;
        if (last[next] !== undefined && arr - last[next] < 3600) gaps.push(arr - last[next]);
        last[next] = arr;
      }
    }
    gaps.sort((a, b) => a - b);
    medianHeadway[r] = gaps.length ? gaps[gaps.length >> 1] : 600;
  }

  const byId = {};
  for (const v of vehicles) byId[v.id] = v;
  const tMin = Math.min(...rep.ev.map(e => e[2])), tMax = Math.max(...rep.ev.map(e => e[3]));
  return { stops: rep.stops, vehicles, byId, stopWait, stopVisits, events, capacity, tMin, tMax, medianHeadway };
}

// index of the last event with arr <= t, or -1
function lastIndex(ev, t) {
  let lo = 0, hi = ev.length - 1;
  if (t < ev[0][2]) return -1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (ev[m][2] <= t) lo = m; else hi = m - 1; }
  return lo;
}

/* Where bus v is at time t. Same rules as story.js busAt:
   null when before its first arrival, after its last departure, or in a gap of more than 30 minutes.
   Otherwise { stop, next?, f (0..1 between stop and next; 0 while dwelling), load, i (event index), dwelling } */
export function busAt(v, t) {
  const ev = v.ev;
  if (t < ev[0][2] || t > ev[ev.length - 1][3]) return null;
  const lo = lastIndex(ev, t);
  const e = ev[lo];
  if (t <= e[3] || lo === ev.length - 1) return { stop: e[1], f: 0, load: e[4], i: lo, dwelling: true };
  const n = ev[lo + 1];
  if (n[2] - e[3] > GAP_OUT_OF_SERVICE) return null;
  return { stop: e[1], next: n[1], f: (t - e[3]) / Math.max(1, n[2] - e[3]), load: e[4], i: lo, dwelling: false };
}

export function waitingAt(R, i, t) {
  const a = R.stopWait[i];
  let lo = -1, hi = a.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[m][0] <= t) lo = m; else hi = m - 1; }
  if (lo < 0) return 0;
  if (t - a[lo][0] > GAP_OUT_OF_SERVICE) return 0;
  return a[lo][1];
}

/* Gaps to the buses before and after this one at its current (or last) stop, from the timeline itself.
   ahead: seconds since the previous bus of the same route left this stop.
   behind: seconds until the next bus of the same route arrives at this stop (it is in the simulated timeline). */
export function gapsAt(R, v, t) {
  const p = busAt(v, t);
  if (!p) return null;
  const e = v.ev[p.i], visits = R.stopVisits[e[1]];
  const n = v.ev[p.i + 1], dir = n && n[2] - e[3] <= GAP_OUT_OF_SERVICE ? n[1] : -1;
  let ahead = null, behind = null, aheadV = null, behindV = null;
  for (const [arr, dep, id, , next] of visits) {
    if (id === v.id || R.byId[id].route !== v.route || next !== dir) continue;
    if (arr < e[2] && (ahead === null || e[2] - dep < ahead)) { ahead = Math.max(0, e[2] - dep); aheadV = id; }
    if (arr > e[2] && (behind === null || arr - e[3] < behind)) { behind = Math.max(0, arr - e[3]); behindV = id; }
  }
  return { ahead, behind, aheadV, behindV, stop: e[1] };
}

export function nextStop(v, t) {
  const p = busAt(v, t);
  if (!p) return null;
  if (p.dwelling) return { stop: p.stop, arr: v.ev[p.i][2], dep: v.ev[p.i][3], here: true };
  const n = v.ev[p.i + 1];
  return { stop: n[1], arr: n[2], dep: n[3], here: false };
}

export function inService(R, t) {
  let n = 0;
  for (const v of R.vehicles) if (busAt(v, t)) n++;
  return n;
}

export function hhmm(sec, withSec = false) {
  const s = Math.max(0, Math.round(sec)), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60, ss = s % 60;
  return `${h}:${String(m).padStart(2, '0')}${withSec ? ':' + String(ss).padStart(2, '0') : ''}`;
}

export function parseTime(str) {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(str || '');
  if (!m) return null;
  let s = +m[1] * 3600 + +m[2] * 60 + (+m[3] || 0);
  if (s < 4 * 3600) s += 24 * 3600; // after midnight belongs to the service day
  return s;
}

/* Position along a route shape. GEO route: { shape:[[x,y]...], length, stopAt:{stopIndex: metres} }.
   Returns metres along the shape for bus position p, or null if the shape lacks either stop. Loops wrap. */
export function distanceAlong(route, p) {
  if (!route) return null;
  const da = route.stopAt[p.stop];
  if (da === undefined) return null;
  if (p.next === undefined || p.f === 0) return da;
  const db = route.stopAt[p.next];
  if (db === undefined) return null;
  const span = db >= da ? db - da : route.length - da + db;
  let d = da + p.f * span;
  if (d >= route.length) d -= route.length;
  return d;
}

// cumulative lengths for a polyline, cached on the route object
export function prepareShape(route) {
  if (route._cum) return route;
  const s = route.shape, cum = [0];
  for (let i = 1; i < s.length; i++) cum.push(cum[i - 1] + Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]));
  route._cum = cum;
  route._len = cum[cum.length - 1];
  return route;
}

// point and heading (radians, from +x toward +y) at distance d along the shape
export function pointAt(route, d) {
  prepareShape(route);
  const s = route.shape, cum = route._cum;
  d = Math.max(0, Math.min(route._len, d * (route._len / (route.length || route._len))));
  let lo = 0, hi = cum.length - 1;
  while (lo < hi - 1) { const m = (lo + hi) >> 1; if (cum[m] <= d) lo = m; else hi = m; }
  const seg = cum[hi] - cum[lo] || 1, f = (d - cum[lo]) / seg;
  const a = s[lo], b = s[hi];
  return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, heading: Math.atan2(b[1] - a[1], b[0] - a[0]) };
}
