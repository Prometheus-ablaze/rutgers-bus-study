"""Real stop-to-stop running times from the logged bus positions (roadmap step 1.0).

    .venv/Scripts/python engine/analysis/rt_segments.py                    # every day in observed/positions/
    .venv/Scripts/python engine/analysis/rt_segments.py 2026-12-07 2026-12-10
    .venv/Scripts/python engine/analysis/rt_segments.py --check 20         # draw 20 random trips (default 10)

Inputs
  observed/positions/<date>.csv.gz   from engine/adapters/realtime/fetch_rt_logs.py (one row per bus per ~30 s snapshot)
  raw/gtfs/f-rutgers_nj_*.zip        newest timetable: trips, stop times and route shapes
Outputs
  observed/segment_times.csv.gz      one row per bus per stop-to-stop segment it drove (for checking and fitting)
  observed/rt_segments.json          running times per route, segment, hour and day kind; time spent at each stop;
                                     match quality; and measured run-time variation (tripCV, segmentCV) for engine.js
  observed/rt_segments_check.html    distance-time charts of a few random trips, to check the matching by eye

How it works
  1. Every stop of a trip is placed on the trip's GTFS shape (metres along the route). Most stop_times rows have no
     shape_dist_traveled, so the stops are fitted: the closest points on the shape, in stop order, with the
     timetable as tie-break where a road is driven twice.
  2. Each logged position of a bus on a trip is projected onto that shape. The search only looks a little behind
     the previous position and as far ahead as the bus could have driven, and skips shape pieces pointing the
     other way, so roads used in both directions don't confuse it. Distance never goes backwards.
  3. A bus "arrives" when it crosses STOP_RADIUS_M before a stop and "departs" when it crosses STOP_RADIUS_M after it.
     Each crossing is interpolated between the two positions either side of it, so its error is at most the gap
     between those two positions (usually one 30 s ping). Crossings with a gap over MAX_GAP_S are dropped.
  4. Running time of a segment = arrival at the next stop - departure from this stop (the engine's "run"). Hours are the
     actual hour the bus left the stop: TripShot's trip ids often run far from their timetable slot (tens of minutes).
     Time at a stop = departure - arrival (dwell plus about 2 x STOP_RADIUS_M of slow driving).

Run-time variation, in the engine's terms (engine.js: run = scheduled motion x tripFactor x segmentFactor, both
lognormal with mean 1): x = log(observed run / scheduled run) is centred on each segment-hour cell, then split into
a part shared by all segments of one trip (tripCV) and the rest (segmentCV) with one-way random-effects ANOVA.
"""
from __future__ import annotations

import csv
import datetime as dt
import gzip
import io
import json
import math
import random
import sys
import zipfile
from collections import Counter, defaultdict
from html import escape
from pathlib import Path
from zoneinfo import ZoneInfo

import numpy as np

sys.path[:0] = [str(Path(__file__).resolve().parents[1]), str(Path(__file__).resolve().parent)]
import paths  # noqa: E402  (engine/paths.py: the only place that knows folders)
from compare_rt import EXAM_DAYS, ROUTES, day_kind  # noqa: E402

ROOT = paths.ROOT
RT_DIR = paths.observed(None, "positions")
OUT_CSV = paths.observed(None, "segment_times.csv.gz")
OUT_JSON = paths.observed(None, "rt_segments.json")
OUT_CHECK = paths.observed(None, "rt_segments_check.html")
NY = ZoneInfo("America/New_York")

STOP_RADIUS_M = 30      # arrival/departure line before/after each stop (shrunk where stops are close together)
ON_ROUTE_M = 50         # a position further than this from the shape is off-route and ignored
BACK_TOL_M = 100        # GPS jitter allowed backwards along the route
VMAX_MPS = 25           # fastest plausible bus speed, bounds the forward search
END_ZONE_M = 500        # a bus this close to the end of a loop may start the loop again (trip assigned early)
TERMINAL_M = 400        # positions this close to a trip's first/last stop may be borrowed from the bus's other trips
BORROW_S = 1200         # ... if logged within this long before/after the trip
MAX_GAP_S = 90          # a crossing bracketed by positions further apart than this is not used
ONE_PING_S = 40         # "within one ping": bracket gap up to this (pings are ~30 s apart, with jitter)
MIN_SCHED_S = 90        # segments scheduled shorter than this are left out of the variation fit (timetable is in minutes)
TRIM_LOG = math.log(3)  # runs over 3x or under 1/3 of their cell's median (detours, driver breaks) are left out of the fit
MIN_CELL_N = 5          # segment-hour cells need this many runs to be centred on and reported
LAT0, LON0 = 40.50, -74.45
KX, KY = 111320 * math.cos(math.radians(LAT0)), 110574


def xy(lat, lon):
    return (np.asarray(lon, float) - LON0) * KX, (np.asarray(lat, float) - LAT0) * KY


def hms(s: str) -> int:
    h, m, sec = (int(x) for x in s.split(":"))
    return h * 3600 + m * 60 + sec


# ---------------------------------------------------------------- shapes
class Shape:
    def __init__(self, lat, lon):
        x, y = xy(lat, lon)
        self.ax, self.ay = x[:-1], y[:-1]
        self.dx, self.dy = np.diff(x), np.diff(y)
        self.seglen = np.hypot(self.dx, self.dy)
        self.l2 = np.maximum(self.seglen ** 2, 1e-9)
        self.cum = np.concatenate([[0.0], np.cumsum(self.seglen)])
        self.length = float(self.cum[-1])
        self.bearing = np.degrees(np.arctan2(self.dx, self.dy)) % 360

    def project(self, px, py, lo=None, hi=None, bearing=None, speed=0.0):
        """Closest point of the shape between lo and hi metres. Returns (metres along, metres off)."""
        n = len(self.seglen)
        i0 = 0 if lo is None else max(0, int(np.searchsorted(self.cum, lo, "right")) - 1)
        i1 = n if hi is None else min(n, int(np.searchsorted(self.cum, hi, "left")) + 1)
        if i1 <= i0:
            return 0.0, math.inf
        s = slice(i0, i1)
        t = np.clip(((px - self.ax[s]) * self.dx[s] + (py - self.ay[s]) * self.dy[s]) / self.l2[s], 0, 1)
        e = np.hypot(px - (self.ax[s] + t * self.dx[s]), py - (self.ay[s] + t * self.dy[s]))
        d = self.cum[i0:i1] + t * self.seglen[s]
        if bearing is not None and speed > 2:
            diff = np.abs((self.bearing[s] - bearing + 180) % 360 - 180)
            e = e + np.where(diff > 100, 1e4, 0)          # this piece of road points the other way
        # among near-equally close pieces take the earliest: the next pass, not a later one over the same road
        ok = e <= e.min() + 15
        k = int(np.flatnonzero(ok)[np.argmin(d[ok])])
        return float(d[k]), float(e[k])

    def candidates(self, px, py, limit=80):
        """Local minima of the distance from (px, py) to the shape: every pass of the route near that point."""
        t = np.clip(((px - self.ax) * self.dx + (py - self.ay) * self.dy) / self.l2, 0, 1)
        e = np.hypot(px - (self.ax + t * self.dx), py - (self.ay + t * self.dy))
        d = self.cum[:-1] + t * self.seglen
        out = []
        for i in np.flatnonzero(e <= limit):
            if (i == 0 or e[i] <= e[i - 1]) and (i == len(e) - 1 or e[i] <= e[i + 1]):
                if not out or d[i] - out[-1][0] > 30 or e[i] < out[-1][1]:
                    if out and d[i] - out[-1][0] <= 30:
                        out.pop()
                    out.append((float(d[i]), float(e[i])))
        return out


def place_stops(shape: Shape, stops_xy, sched, hint):
    """Metres along the shape of each stop, increasing in stop order. Dynamic programming over every pass of the
    route near each stop: least total distance from the shape, plus a small penalty for disagreeing with the
    timetable's share of the trip time (which breaks ties where a road is driven in both directions)."""
    L = shape.length
    T = max(1, sched[-1] - sched[0])
    cands = []
    for j, (x, y) in enumerate(stops_xy):
        c = shape.candidates(x, y)
        if hint[j] is not None:
            c.append((min(max(hint[j], 0.0), L), 0.0))     # GTFS gave a distance: trust it
            c = [c[-1]]
        cands.append([(d, e + 0.1 * abs(d / L - (sched[j] - sched[0]) / T) * L) for d, e in c])
    best = [dict() for _ in cands]                          # best[j][k] = (cost, previous k)
    for j, cj in enumerate(cands):
        for k, (d, cost) in enumerate(cj):
            if j == 0 or not best[j - 1]:
                best[j][k] = (cost, None)
                continue
            prev = [(best[j - 1][p][0], p) for p in best[j - 1] if cands[j - 1][p][0] < d - 1]
            if prev:
                c0, p = min(prev)
                best[j][k] = (c0 + cost, p)
        if not best[j]:                                      # this stop can't be placed: give up on the trip
            return None
    k = min(best[-1], key=lambda q: best[-1][q][0])
    out = [0.0] * len(cands)
    for j in range(len(cands) - 1, -1, -1):
        out[j] = cands[j][k][0]
        k = best[j][k][1]
    return out


# ---------------------------------------------------------------- timetable
def load_gtfs():
    zp = sorted(paths.raw(None, "gtfs").glob("f-rutgers_nj_*.zip"))[-1]
    z = zipfile.ZipFile(zp)
    rd = lambda n: csv.DictReader(io.TextIOWrapper(z.open(n), "utf-8-sig"))
    routes = {r["route_id"]: r["route_short_name"] or r["route_long_name"] for r in rd("routes.txt")}
    stops = {r["stop_id"]: (r["stop_name"], float(r["stop_lat"]), float(r["stop_lon"])) for r in rd("stops.txt")}
    trips = {r["trip_id"]: r for r in rd("trips.txt")}
    st = defaultdict(list)
    for r in rd("stop_times.txt"):
        sd = r.get("shape_dist_traveled") or ""
        st[r["trip_id"]].append((int(r["stop_sequence"]), r["stop_id"], hms(r["arrival_time"]), hms(r["departure_time"]),
                                 float(sd) if sd else None))
    for v in st.values():
        v.sort()
    # Where any trip gives a stop's distance along a shape, every trip on that shape can use it:
    # (shape, stop, nth visit of that stop on the trip) -> metres
    known = {}
    for tid, v in st.items():
        seen = Counter()
        for s in v:
            seen[s[1]] += 1
            if s[4] is not None:
                known.setdefault((trips[tid]["shape_id"], s[1], seen[s[1]]), s[4])
    pts = defaultdict(list)
    for r in rd("shapes.txt"):
        pts[r["shape_id"]].append((int(r["shape_pt_sequence"]), float(r["shape_pt_lat"]), float(r["shape_pt_lon"])))
    sx, sy = xy([s[1] for s in stops.values()], [s[2] for s in stops.values()])
    stop_xy = {sid: (float(sx[i]), float(sy[i])) for i, sid in enumerate(stops)}
    return {"zip": zp.name, "routes": routes, "stops": stops, "stopXY": stop_xy, "trips": trips, "st": st, "pts": pts, "known": known,
            "shapes": {}, "plan": {}}


def shape_of(G, shape_id):
    if shape_id not in G["shapes"]:
        p = sorted(G["pts"].get(shape_id, []))
        G["shapes"][shape_id] = Shape([q[1] for q in p], [q[2] for q in p]) if len(p) >= 2 else None
    return G["shapes"][shape_id]


def trip_plan(G, trip_id):
    """Route, shape, and for each stop: id, metres along the shape, arrival/departure radius, scheduled times."""
    if trip_id in G["plan"]:
        return G["plan"][trip_id]
    t = G["trips"][trip_id]
    shape = shape_of(G, t.get("shape_id"))
    st = G["st"].get(trip_id, [])
    plan = None
    if shape and len(st) >= 2:
        key = (t["shape_id"], tuple(s[1] for s in st), tuple(s[2] - st[0][2] for s in st))
        if key not in G["plan"]:
            sx, sy = xy([G["stops"][s[1]][1] for s in st], [G["stops"][s[1]][2] for s in st])
            seen = Counter()
            hint = []
            for s in st:
                seen[s[1]] += 1
                hint.append(s[4] if s[4] is not None else G["known"].get((t["shape_id"], s[1], seen[s[1]])))
            if hint[0] is not None and hint[-1] is None and st[0][1] == st[-1][1]:
                hint[-1] = shape.length                     # loops: GTFS leaves the closing stop blank
            G["plan"][key] = place_stops(shape, list(zip(sx, sy)), [s[2] for s in st], hint)
        D = G["plan"][key]
        if D:
            R = []
            for j, d in enumerate(D):
                gaps = [d - D[j - 1]] if j else []
                gaps += [D[j + 1] - d] if j + 1 < len(D) else []
                R.append(min([STOP_RADIUS_M] + [0.4 * g for g in gaps]))
            plan = {"route": G["routes"].get(t["route_id"], t["route_id"]), "shape": shape,
                    "stops": [(s[1], D[j], R[j], s[2], s[3]) for j, s in enumerate(st)]}
    G["plan"][trip_id] = plan
    return plan


# ---------------------------------------------------------------- positions -> distance along the route
def trace(shape: Shape, pings, n_lead=0, n_tail=0, loop=False):
    """pings: sorted [(t, x, y, bearing, speed)]. The first n_lead and last n_tail are the same bus near the first
    and last stop just before and after this trip, logged under its other trips. Returns the best pass
    [(t, metres along)] and the share of this trip's own positions that were on the route."""
    L = shape.length
    passes, cur, dprev, tprev, on = [], [], None, None, 0
    for i, (t, x, y, b, s) in enumerate(pings):
        own = n_lead <= i < len(pings) - n_tail
        if i < n_lead:                                           # waiting at / driving up to the first stop
            d, e = shape.project(x, y, bearing=b, speed=s)
            if e > ON_ROUTE_M:
                continue
            if loop and d > L / 2:
                d -= L                                           # still finishing the previous loop: before the start
            if abs(d) > TERMINAL_M:
                continue                                         # near the stop but not on this route's start (layover spot)
            d = d if dprev is None else max(d, dprev)
            cur.append((t, d))
            dprev, tprev = d, t
            continue
        if not own:                                              # after the trip: only the drive into the last stop
            if dprev is None:
                continue
            d, e = shape.project(x, y, dprev - BACK_TOL_M, dprev + VMAX_MPS * (t - tprev) + 200, b, s)
            if e > ON_ROUTE_M or d < L - TERMINAL_M:
                continue
        elif dprev is None:
            d, e = shape.project(x, y, bearing=b, speed=s)
        else:
            d, e = shape.project(x, y, dprev - BACK_TOL_M, dprev + VMAX_MPS * (t - tprev) + 200, b, s)
            if e > ON_ROUTE_M:                                   # lost it: look along the whole route
                d2, e2 = shape.project(x, y, bearing=b, speed=s)
                if e2 <= ON_ROUTE_M:
                    if dprev - BACK_TOL_M <= d2 <= dprev + VMAX_MPS * (t - tprev) + 200:
                        d, e = d2, e2                            # it skipped ahead between pings, at a possible speed
                    elif dprev >= L - END_ZONE_M:
                        passes.append(cur)                       # finished the loop and started it again
                        cur, dprev, d, e = [], None, d2, e2
        if e > ON_ROUTE_M:
            continue
        on += own
        if dprev is not None:
            d = max(d, dprev)
        cur.append((t, d))
        dprev, tprev = d, t
    passes.append(cur)
    best = max(passes, key=lambda p: (p[-1][1] - p[0][1]) if p else -1)
    return best, on / max(1, len(pings) - n_lead - n_tail)


def cross(ts, ds, target):
    """Time the bus crossed `target` metres, interpolated, and the gap between the two positions either side."""
    k = int(np.searchsorted(ds, target, "left"))
    if k == 0 or k >= len(ds):
        return None
    t0, t1, d0, d1 = ts[k - 1], ts[k], ds[k - 1], ds[k]
    if t1 - t0 > MAX_GAP_S:
        return None
    return t0 + (target - d0) / (d1 - d0) * (t1 - t0), t1 - t0


def measure_trip(plan, tr):
    ts = np.array([p[0] for p in tr], float)
    ds = np.array([p[1] for p in tr], float)
    arr, dep = [], []
    for sid, D, R, sa, sd in plan["stops"]:
        arr.append(cross(ts, ds, D - R) if len(ts) >= 2 else None)
        dep.append(cross(ts, ds, D + R) if len(ts) >= 2 else None)
    return arr, dep


# ---------------------------------------------------------------- one day
def read_day(G, day: str, routes, keep_trace):
    d = dt.date.fromisoformat(day)
    midnight = dt.datetime(d.year, d.month, d.day, tzinfo=NY).timestamp()
    unknown, seen = set(), set()
    stream = defaultdict(list)                                   # vehicle -> every position, whatever its trip
    with gzip.open(RT_DIR / f"{day}.csv.gz", "rt", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            tid = r["trip_id"]
            if tid and tid not in G["trips"]:
                unknown.add(tid)
            pts = int(r["position_ts"] or 0) or int(r["fetched_at_ms"]) // 1000
            key = (r["vehicle_id"], pts)
            if key in seen:
                continue                                         # the feed repeated an old position
            seen.add(key)
            stream[r["vehicle_id"]].append((pts - midnight, float(r["lat"]), float(r["lon"]),
                                            float(r["bearing"]) if r["bearing"] else None, float(r["speed_mps"] or 0), tid))
    by_trip = {}                                                 # trip -> best vehicle's result
    for veh, ps in stream.items():
        ps.sort()
        px, py = xy([p[1] for p in ps], [p[2] for p in ps])
        idx = defaultdict(list)
        for i, p in enumerate(ps):
            if p[5] in G["trips"] and G["routes"].get(G["trips"][p[5]]["route_id"]) in routes:
                idx[p[5]].append(i)
        for tid, ii in idx.items():
            plan = trip_plan(G, tid)
            if not plan:
                by_trip.setdefault(tid, {"plan": None, "pings": len(ii)})
                continue
            st = plan["stops"]
            # The feed switches a bus to its next trip as it leaves the terminal (or just before it arrives), so the
            # departure from the first stop and the arrival at the last are logged under the neighbouring trips.
            # Borrow this bus's positions next to those stops, just before and after the trip, whatever their trip.
            near = lambda k, sid: math.hypot(px[k] - G["stopXY"][sid][0], py[k] - G["stopXY"][sid][1]) <= TERMINAL_M
            a = ii[0]
            while a > 0 and ps[a - 1][5] != tid and ps[ii[0]][0] - ps[a - 1][0] <= BORROW_S and near(a - 1, st[0][0]):
                a -= 1
            b = ii[-1]
            while b + 1 < len(ps) and ps[b + 1][5] != tid and ps[b + 1][0] - ps[ii[-1]][0] <= BORROW_S and near(b + 1, st[-1][0]):
                b += 1
            use = list(range(a, ii[0])) + ii + list(range(ii[-1] + 1, b + 1))
            loop = st[0][0] == st[-1][0]
            tr, on_share = trace(plan["shape"], [(ps[k][0], px[k], py[k], ps[k][3], ps[k][4]) for k in use],
                                 ii[0] - a, b - ii[-1], loop)
            arr, dep = measure_trip(plan, tr)
            segs = sum(1 for j in range(len(arr) - 1) if dep[j] and arr[j + 1])
            res = {"plan": plan, "veh": veh, "pings": len(ii), "on": on_share, "arr": arr, "dep": dep, "segs": segs,
                   "trace": tr if keep_trace else None}
            old = by_trip.get(tid)
            if not old or old.get("segs", -1) < segs:
                by_trip[tid] = res
    return by_trip, unknown


# ---------------------------------------------------------------- statistics
def pct(a, q):
    return round(float(np.percentile(a, q)), 1)


def decompose(rows, cell_of):
    """One-way random-effects split of x = log(run / scheduled) into trip-level and segment-level variance."""
    cells = defaultdict(list)
    for r in rows:
        cells[cell_of(r)].append(r)
    resid, trimmed = defaultdict(list), 0
    for c, rs in cells.items():
        if len(rs) < MIN_CELL_N:
            continue
        med = float(np.median([r["x"] for r in rs]))
        keep = [r for r in rs if abs(r["x"] - med) <= TRIM_LOG]
        trimmed += len(rs) - len(keep)
        m = float(np.mean([r["x"] for r in keep]))
        for r in keep:
            resid[r["trip"]].append(r["x"] - m)
    groups = [np.array(v) for v in resid.values() if len(v) >= 3]
    if len(groups) < 10:
        return None
    n = np.array([len(g) for g in groups])
    means = np.array([g.mean() for g in groups])
    s_b2 = float(sum(((g - g.mean()) ** 2).sum() for g in groups) / (n - 1).sum())
    s_a2 = max(0.0, float(means.var(ddof=1)) - s_b2 * float(np.mean(1 / n)))
    cv = lambda s2: round(math.sqrt(math.exp(s2) - 1), 3)
    return {"tripCV": cv(s_a2), "segmentCV": cv(s_b2), "trips": len(groups), "runs": int(n.sum()),
            "trimmedShare": round(trimmed / max(1, trimmed + int(n.sum())), 3)}


def summarise(rows):
    runs = np.array([r["run"] for r in rows])
    return {"n": len(rows), "median": pct(runs, 50), "mean": round(float(runs.mean()), 1), "p10": pct(runs, 10),
            "p90": pct(runs, 90), "cv": round(float(runs.std() / runs.mean()), 3) if runs.mean() > 0 else None}


# ---------------------------------------------------------------- check page
def check_page(samples):
    out = ["<!-- Generated by engine/analysis/rt_segments.py - do not edit -->",
           "<!doctype html><meta charset='utf-8'><title>rt_segments check</title>",
           "<style>body{font:13px system-ui;margin:24px;color:#222}svg{background:#fafafa;border:1px solid #ddd;margin:6px 0 22px}"
           ".s{stroke:#bbb;stroke-dasharray:3 3}.p{fill:#333}.a{fill:#d33}.d{fill:#27c}text{font-size:11px;fill:#555}</style>",
           "<h2>Stop matching check</h2><p>Distance along the route (up) against time (right). Grey dots: logged positions after "
           "matching. Dashed lines: stops. Red: arrival, blue: departure (interpolated). A good match climbs steadily, pauses "
           "on each stop line, and has a red and a blue mark at every stop it passed.</p>"]
    W, H, P = 900, 300, 40
    for day, tid, res in samples:
        plan, tr = res["plan"], res["trace"]
        if not tr:
            continue
        t0 = min(tr[0][0], min([a[0] for a in res["arr"] if a] or [tr[0][0]]))
        t1 = max(tr[-1][0], max([a[0] for a in res["dep"] if a] or [tr[-1][0]]))
        L = plan["shape"].length
        X = lambda t: P + (t - t0) / max(1, t1 - t0) * (W - 2 * P)
        Y = lambda d: H - P - d / L * (H - 2 * P)
        g = [f"<h3>{escape(day)} · route {escape(plan['route'])} · vehicle {escape(res['veh'][:8])} · trip {escape(tid[:13])} · "
             f"{res['pings']} positions, {res['on']:.0%} on route, {res['segs']} of {len(plan['stops']) - 1} segments measured</h3>",
             f"<svg width='{W}' height='{H}'>"]
        for j, (sid, D, R, sa, sd) in enumerate(plan["stops"]):
            g.append(f"<line class='s' x1='{P}' x2='{W - P}' y1='{Y(D):.1f}' y2='{Y(D):.1f}'/>"
                     f"<text x='{W - P + 3}' y='{Y(D) + 4:.1f}'>{j + 1}</text>")
            if X(sd) >= P and X(sd) <= W - P:
                g.append(f"<text x='{X(sd) - 3:.1f}' y='{Y(D) - 4:.1f}'>s</text>")
        g += [f"<circle class='p' r='2' cx='{X(t):.1f}' cy='{Y(d):.1f}'/>" for t, d in tr]
        for j, (sid, D, R, sa, sd) in enumerate(plan["stops"]):
            if res["arr"][j]:
                g.append(f"<circle class='a' r='3.5' cx='{X(res['arr'][j][0]):.1f}' cy='{Y(D - R):.1f}'/>")
            if res["dep"][j]:
                g.append(f"<circle class='d' r='3.5' cx='{X(res['dep'][j][0]):.1f}' cy='{Y(D + R):.1f}'/>")
        for m in range(0, int((t1 - t0) / 60) + 1, 5):
            g.append(f"<text x='{X(t0 + m * 60) - 6:.1f}' y='{H - P + 16}'>{m}′</text>")
        g.append("</svg>")
        out += g
    OUT_CHECK.write_text("\n".join(out), encoding="utf-8")


# ---------------------------------------------------------------- main
def main(argv):
    n_check = 10
    if "--check" in argv:
        i = argv.index("--check")
        n_check = int(argv[i + 1])
        argv = argv[:i] + argv[i + 2:]
    routes_arg = "--sim-routes" in argv
    argv = [a for a in argv if a != "--sim-routes"]
    days = sorted(p.name[:10] for p in RT_DIR.glob("*.csv.gz"))
    if argv:
        d0, d1 = argv[0], argv[1] if len(argv) > 1 else argv[0]
        days = [d for d in days if d0 <= d <= d1]
    G = load_gtfs()
    routes = set(ROUTES) if routes_arg else set(G["routes"].values())
    rng = random.Random(1)
    rows, zone, day_stats, samples, seen_matched = [], [], [], [], 0
    gaps, too_fast = [], 0
    for day in days:
        kind = day_kind(day, EXAM_DAYS)
        by_trip, unknown = read_day(G, day, routes, keep_trace=n_check > 0)
        matched = 0
        for tid, res in by_trip.items():
            plan = res["plan"]
            if not plan:
                continue
            nseg = len(plan["stops"]) - 1
            ok = res["on"] >= 0.8 and res["segs"] >= 0.5 * nseg
            matched += ok
            if ok and n_check:                                   # reservoir sample of matched trips to draw
                seen_matched += 1
                if len(samples) < n_check:
                    samples.append((day, tid, res))
                elif rng.random() < n_check / seen_matched:
                    samples[rng.randrange(n_check)] = (day, tid, res)
            st, arr, dep = plan["stops"], res["arr"], res["dep"]
            for j in range(len(st)):
                for c in (arr[j], dep[j]):
                    if c:
                        gaps.append(c[1])
                if arr[j] and dep[j] and 0 < j < len(st) - 1:
                    zone.append({"kind": kind, "route": plan["route"], "stop": st[j][0], "sec": dep[j][0] - arr[j][0]})
                if j + 1 < len(st) and dep[j] and arr[j + 1]:
                    run = arr[j + 1][0] - dep[j][0]
                    if run <= 0 or (st[j + 1][1] - st[j + 1][2] - st[j][1] - st[j][2]) / run > VMAX_MPS:
                        too_fast += 1                            # faster than a bus can go: a matching error
                        continue
                    sched = st[j + 1][3] - st[j][4]
                    rows.append({"date": day, "kind": kind, "route": plan["route"], "trip": (day, tid), "trip_id": tid,
                                 "vehicle": res["veh"], "seq": j + 1, "from": st[j][0], "to": st[j + 1][0],
                                 "schedDep": st[j][4], "hour": int(dep[j][0] // 3600), "sched": sched, "dep": dep[j][0], "arr": arr[j + 1][0], "run": run,
                                 "atStop": (dep[j][0] - arr[j][0]) if arr[j] else None, "delay": dep[j][0] - st[j][4],
                                 "gapDep": dep[j][1], "gapArr": arr[j + 1][1],
                                 "x": math.log(run / sched) if sched > 0 else None})
        logged = len(by_trip) + len(unknown)
        day_stats.append({"date": day, "kind": kind, "tripsLogged": logged, "unknownTripIds": len(unknown),
                          "noShapeOrStops": sum(1 for r in by_trip.values() if not r["plan"]), "tripsMatched": matched,
                          "matchedShare": round(matched / max(1, logged), 3)})
        print(f"{day} {kind:8s} trips logged {logged:4d}  unknown id {len(unknown):3d}  matched {matched:4d} "
              f"({matched / max(1, logged):.0%})")

    name = lambda s: G["stops"].get(s, (s,))[0]
    with gzip.open(OUT_CSV, "wt", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        cols = ["date", "kind", "route", "trip_id", "vehicle", "seq", "from", "to", "schedDep", "hour", "sched", "dep", "arr", "run",
                "atStop", "delay", "gapDep", "gapArr"]
        w.writerow(cols[:7] + ["from_name", "to_name"] + cols[7:])
        for r in rows:
            v = [r[c] for c in cols]
            v = [round(x, 1) if isinstance(x, float) else x for x in v]
            w.writerow(v[:7] + [name(r["from"]), name(r["to"])] + v[7:])

    # running time per route, segment, hour, day kind
    cells = defaultdict(list)
    for r in rows:
        cells[(r["kind"], r["route"], r["from"], r["to"], r["hour"])].append(r)
    segments = []
    for (kind, route, a, b, h), rs in sorted(cells.items()):
        if len(rs) < MIN_CELL_N:
            continue
        sched = float(np.median([r["sched"] for r in rs]))
        segments.append({"kind": kind, "route": route, "from": a, "to": b, "fromName": name(a), "toName": name(b), "hour": h,
                         "sched": round(sched), **summarise(rs), "ratio": round(float(np.median([r["run"] for r in rs])) / sched, 2)
                         if sched > 0 else None})
    zc = defaultdict(list)
    for z in zone:
        zc[(z["kind"], z["route"], z["stop"])].append(z["sec"])
    at_stop = [{"kind": k, "route": r, "stop": s, "stopName": name(s), "n": len(v), "median": pct(v, 50), "p90": pct(v, 90)}
               for (k, r, s), v in sorted(zc.items()) if len(v) >= MIN_CELL_N]

    fit = [r for r in rows if r["x"] is not None and r["sched"] >= MIN_SCHED_S]
    calibration = {}
    for kind in sorted({r["kind"] for r in fit}):
        for scope, rs in (("simRoutes", [r for r in fit if r["kind"] == kind and r["route"] in ROUTES]),
                          ("allRoutes", [r for r in fit if r["kind"] == kind])):
            calibration.setdefault(kind, {})[scope] = {
                # centred on segment x hour: the variation left once time-of-day speeds are modelled (roadmap 1.3)
                "segmentHour": decompose(rs, lambda r: (r["route"], r["from"], r["to"], r["hour"])),
                # centred on segment only: what today's engine (no time-of-day speeds) should use
                "segment": decompose(rs, lambda r: (r["route"], r["from"], r["to"])),
                "medianRatio": round(float(np.exp(np.median([r["x"] for r in rs]))), 3) if rs else None,
            }
    g = np.array(gaps) if gaps else np.zeros(1)
    total_logged = sum(d["tripsLogged"] for d in day_stats)
    total_matched = sum(d["tripsMatched"] for d in day_stats)
    quality = {"tripsLogged": total_logged, "tripsMatched": total_matched, "matchedShare": round(total_matched / max(1, total_logged), 3),
               "crossings": len(gaps), "crossingWithinOnePing": round(float((g <= ONE_PING_S).mean()), 3),
               "crossingGapMedian": pct(g, 50), "crossingGapP95": pct(g, 95), "segmentRuns": len(rows),
               "droppedTooFast": too_fast}
    out = {"built": dt.datetime.now().isoformat(timespec="seconds"), "gtfs": G["zip"], "examDays": sorted(EXAM_DAYS),
           "params": {"stopRadiusM": STOP_RADIUS_M, "onRouteM": ON_ROUTE_M, "maxGapS": MAX_GAP_S, "minSchedS": MIN_SCHED_S,
                      "minCellN": MIN_CELL_N, "trimFactor": 3},
           "quality": quality, "days": day_stats, "calibration": calibration, "segments": segments, "atStop": at_stop}
    OUT_JSON.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
    if n_check:
        check_page(sorted(samples, key=lambda s: (s[0], s[2]["plan"]["route"])))
    print(f"matched {total_matched}/{total_logged} trips ({quality['matchedShare']:.0%}); {len(rows)} segment runs; "
          f"crossings within one ping {quality['crossingWithinOnePing']:.0%}")
    for kind, c in calibration.items():
        s = c["simRoutes"]
        print(f"  {kind:8s} sim routes: run/scheduled median {s['medianRatio']}; "
              f"segment-hour {s['segmentHour']}; segment {s['segment']}")
    for p in (OUT_CSV, OUT_JSON) + ((OUT_CHECK,) if n_check else ()):
        print(f"wrote {p.relative_to(ROOT).as_posix()} ({p.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main(sys.argv[1:])
