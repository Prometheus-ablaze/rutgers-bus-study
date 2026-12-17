"""Is the class-day simulation inside what real buses do? Mechanics checks, a many-seed range, and time-space diagrams.

    node engine/analysis/sim_seeds.js --seeds 20                 # first: the class day over 20 seeds
    .venv/Scripts/python engine/analysis/validate_sim.py
    .venv/Scripts/python engine/analysis/validate_sim.py --route B   # time-space diagram of another route (default LX)

Inputs
  runs/seeds/regular_s<k>.csv.gz       simulated stop arrivals per seed (engine/analysis/sim_seeds.js)
  observed/positions/<date>.csv.gz     logged TripShot positions (engine/adapters/realtime/fetch_rt_logs.py)
  raw/gtfs/f-rutgers_nj_*.zip          newest timetable
Outputs
  runs/validation.json                 every number below
  runs/validation.html                 the report: tables, range charts, time-space diagrams

1. Missed trips: how many timetabled trips never appear in the feed, and how many buses actually reached each route's
   busiest stop against the timetable. Real bunching includes gaps from missed trips that the simulation (which runs
   every trip) cannot have.
2. Bus assignments: which trips each real bus ran in a day, whether buses switch routes, and how many buses are on the
   road at once, against the simulation's inferred blocks (one route per bus, first-in-first-out).
3. Randomness: every measure of compare_rt.py is taken on each seed; the 5th-95th percentile range across seeds is the
   simulation's range. Each real class day is one draw: the question is whether it falls inside the range. The
   simulation is a Wednesday, so Mon/Wed class days (7 and 9 Dec) are the like-for-like days; Tue/Thu (8, 10 Dec)
   are shown for contrast.
4. Time-space diagram of one route: every bus as a line of position along the route against time, real (9 Dec, the
   simulated date) above, simulated (seed 1) below, on the same time axis.
"""
from __future__ import annotations

import csv
import datetime as dt
import gzip
import io
import json
import sys
from collections import Counter, defaultdict
from html import escape
from pathlib import Path

import numpy as np

sys.path[:0] = [str(Path(__file__).resolve().parents[1]), str(Path(__file__).resolve().parent)]
import paths  # noqa: E402
import compare_rt as C  # noqa: E402
import rt_segments as RS  # noqa: E402

ROOT = paths.ROOT
SEED_DIR = paths.runs(None, "seeds")
OUT_JSON = paths.runs(None, "validation.json")
OUT_HTML = paths.runs(None, "validation.html")
OUT_BUNDLE = paths.bundles(None, "analysis_data.js")   # the site's "Why are trips late" tab
MW_DAYS = ["2026-12-07", "2026-12-09"]      # Mon/Wed class days logged (classes end Thu 10 Dec)
TT_DAYS = ["2026-12-08", "2026-12-10"]      # Tue/Thu class days, for contrast
SIM_DATE = "2026-12-09"
GAP_S = 1200                                # a bus silent this long is out of service (layover off route, garage)
MEASURES = [("headwayMedian", "Median headway (min)"), ("headwayCV", "Headway spread (CV)"),
            ("bunchShare", "Bunched share"), ("loopMedian", "Loop time (min)"), ("arrivals", "Buses at busiest stop / day")]


# ---------------------------------------------------------------- loading
def sim_seed_events():
    out = {}
    for p in sorted(SEED_DIR.glob("regular_s*.csv.gz"), key=lambda p: int(p.name[9:-7])):
        with gzip.open(p, "rt", encoding="utf-8") as f:
            out[int(p.name[9:-7])] = [(r["route"], r["vehicle"], r["stop"], float(r["arr_sec"]), float(r["dep_sec"]))
                                      for r in csv.DictReader(f) if r["route"] in C.ROUTES]
    return out


def real_stream(G, day):
    """vehicle -> sorted [(sec since midnight, trip_id)] for positions logged on a trip of the 10 routes."""
    d = dt.date.fromisoformat(day)
    midnight = dt.datetime(d.year, d.month, d.day, tzinfo=C.NY).timestamp()
    out, ids = defaultdict(set), Counter()
    with gzip.open(C.RT_DIR / f"{day}.csv.gz", "rt", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            t = G["trips"].get(r["trip_id"])
            if t and G["routes"].get(t["route_id"]) in C.ROUTES:
                ts = float(r["position_ts"] or 0) or float(r["fetched_at_ms"]) / 1000
                out[r["vehicle_id"]].add((ts - midnight, r["trip_id"]))
                ids[r["trip_id"]] += 1
    return {v: sorted(s) for v, s in out.items()}, ids


# ---------------------------------------------------------------- 1. missed trips
def missed_trips(G, day, ids, ref_stops):
    act = C.active_services(G, dt.date.fromisoformat(day))
    sched = defaultdict(set)
    for tid, t in G["trips"].items():
        r = G["routes"].get(t["route_id"])
        if t["service_id"] in act and r in C.ROUTES:
            sched[r].add(tid)
    ev, _, _, _ = C.actual_events(G, day, set(C.ROUTES))
    tt = C.timetable_events(G, dt.date.fromisoformat(day), set(C.ROUTES))
    out = {}
    for r in sorted(sched):
        ref = ref_stops.get(r)
        out[r] = {"scheduledTrips": len(sched[r]), "tripIdsNeverSeen": sum(1 for t in sched[r] if ids[t] < 3),
                  "refStop": ref, "scheduledAtRef": sum(1 for e in tt if e[0] == r and e[2] == ref),
                  "realAtRef": sum(1 for e in ev if e[0] == r and e[2] == ref)}
        out[r]["deliveredShare"] = round(out[r]["realAtRef"] / max(1, out[r]["scheduledAtRef"]), 3)
    tot = {k: sum(x[k] for x in out.values()) for k in ("scheduledTrips", "tripIdsNeverSeen", "scheduledAtRef", "realAtRef")}
    tot["deliveredShare"] = round(tot["realAtRef"] / max(1, tot["scheduledAtRef"]), 3)
    return {"routes": out, "total": tot}


# ---------------------------------------------------------------- 2. assignments and buses on the road
def in_service(times_by_vehicle):
    """Buses on the road per 10 minutes from 5 am: a bus is in service between its first and last position/event,
    except across silences longer than GAP_S."""
    on = np.zeros(23 * 6, int)
    for ts in times_by_vehicle.values():
        ts = sorted(ts)
        start = prev = ts[0]
        for t in ts[1:] + [None]:
            if t is None or t - prev > GAP_S:
                k0, k1 = int((start - 5 * 3600) // 600), int((prev - 5 * 3600) // 600)
                on[max(0, k0):max(0, min(len(on), k1 + 1))] += 1
                if t is not None:
                    start = t
            if t is not None:
                prev = t
    return on


def peak(on):
    k = int(np.argmax(on))
    return {"peak": int(on[k]), "at": f"{(5 * 3600 + k * 600) // 3600:02d}:{(k * 600) // 60 % 60:02d}"}


def real_assignments(G, stream):
    route_of = lambda tid: G["routes"].get(G["trips"][tid]["route_id"])
    routes_per_bus, switches, trips_per_bus = Counter(), 0, []
    by_route = defaultdict(lambda: defaultdict(list))
    for v, pts in stream.items():
        seq = [route_of(tid) for i, (t, tid) in enumerate(pts) if i == 0 or tid != pts[i - 1][1]]
        switches += sum(1 for a, b in zip(seq, seq[1:]) if a != b)
        routes_per_bus[len(set(seq))] += 1
        trips_per_bus.append(len(seq))
        for t, tid in pts:
            by_route[route_of(tid)][v].append(t)
    on = in_service({v: [t for t, _ in pts] for v, pts in stream.items()})
    return {"buses": len(stream), **peak(on), "onRoad10": on.tolist(), "routeSwitches": switches,
            "busesByRoutesServed": dict(sorted(routes_per_bus.items())), "tripsPerBusMedian": float(np.median(trips_per_bus)),
            "peakByRoute": {r: peak(in_service(vs))["peak"] for r, vs in sorted(by_route.items())},
            "busesByRoute": {r: len(vs) for r, vs in sorted(by_route.items())}}


def sim_assignments(events):
    times, by_route = defaultdict(list), defaultdict(lambda: defaultdict(list))
    for r, v, s, a, d in events:
        times[v] += [a, d]
        by_route[r][v] += [a, d]
    on = in_service(times)
    return {"buses": len(times), **peak(on), "onRoad10": on.tolist(),
            "peakByRoute": {r: peak(in_service(vs))["peak"] for r, vs in sorted(by_route.items())},
            "busesByRoute": {r: len(vs) for r, vs in sorted(by_route.items())}}


# ---------------------------------------------------------------- 3. seed range vs real days
def ranges(per_seed):
    """per_seed: [measure() output]. -> route -> measure -> [p5, p50, p95]."""
    out = defaultdict(dict)
    for r in C.ROUTES:
        for m, _ in MEASURES:
            v = [s["routes"][r][m] for s in per_seed if r in s["routes"] and s["routes"][r].get(m) is not None]
            if len(v) >= 3:
                out[r][m] = [round(float(np.percentile(v, q)), 2) for q in (5, 50, 95)]
    return out


# ---------------------------------------------------------------- 4. time-space diagram
def ref_pattern(G, route):
    """Stop names of the route's most common loop, in order, with the closing stop."""
    act = C.active_services(G, dt.date.fromisoformat(SIM_DATE))
    pat = Counter(tuple(G["stops"][s[1]] for s in G["st"][tid]) for tid, t in G["trips"].items()
                  if t["service_id"] in act and G["routes"][t["route_id"]] == route)
    return list(max(pat, key=lambda p: (len(p), pat[p])))


def real_lines(route, pattern, G2=None, by_trip=None):
    """[(vehicle, [(t, y)])], y in stop units (stop j of the pattern at y = j). Pass G2 and by_trip to reuse one read."""
    if G2 is None:
        G2 = RS.load_gtfs()
    if by_trip is None:
        by_trip, _ = RS.read_day(G2, SIM_DATE, {route}, keep_trace=True)
    lines = []
    for tid, res in by_trip.items():
        if not res.get("trace"):
            continue
        st = res["plan"]["stops"]
        names = [G2["stops"][s[0]][0] for s in st]
        if names != pattern[:len(names)]:
            continue
        D = [s[1] for s in st]
        pts = []
        for t, d in res["trace"]:
            if 0 <= d <= D[-1]:
                j = min(int(np.searchsorted(D, d, "right")) - 1, len(D) - 2)
                pts.append((t, j + (d - D[j]) / max(1e-6, D[j + 1] - D[j])))
        if len(pts) >= 2:
            lines.append((res["veh"], pts))
    return lines


def sim_lines(events, route, pattern):
    idx = {n: j for j, n in enumerate(pattern[:-1])}
    closing = len(pattern) - 1
    per_v = defaultdict(list)
    for r, v, s, a, d in events:
        if r == route and s in idx:
            per_v[v].append((a, d, idx[s]))
    lines = []
    for v, evs in per_v.items():
        evs.sort()
        cur, prev = [], None
        for a, d, j in evs:
            if prev is not None and j <= prev:               # back at the start: close this loop, begin the next
                if j == 0 and prev == closing - 1:
                    cur.append((a, closing))
                if len(cur) >= 2:
                    lines.append((v, cur))
                cur = []
            cur += [(a, j), (d, j)]
            prev = j
        if len(cur) >= 2:
            lines.append((v, cur))
    return lines


# ---------------------------------------------------------------- site bundle
def _pct3(vals):
    vals = [v for v in vals if v is not None]
    return [round(float(np.percentile(vals, q)), 2) for q in (5, 50, 95)] if len(vals) >= 3 else None


def write_site_bundle(G, seeds, sim_meas, rng, days):
    """bundles/analysis_data.js: headway spread (real days against the seed range) and time-distance lines for every
    route, real (SIM_DATE) and simulated (first seed). Lines are flat [vehicle, t, y, t, y, ...]: t in tenths of a
    minute after midnight, y in hundredths of a stop (stop j of the route's main loop at y = j)."""
    keys = ("headwayCV", "bunchShare", "headwayMedian", "loopMedian")
    headway = {}
    for r in C.ROUTES:
        sim_h = [s["routes"].get(r, {}).get("hourlyCV") or [None] * 16 for s in sim_meas]
        headway[r] = {
            "sim": {k: rng.get(r, {}).get(k) for k in keys},
            "simHourly": [_pct3([h[i] for h in sim_h]) for i in range(16)],
            "real": {d: {k: x["measures"]["routes"].get(r, {}).get(k) for k in keys + ("hourlyCV",)} for d, x in days.items()},
        }
    on = [s["onRoad10"] for s in sim_meas]
    on_road = {"sim": [_pct3([o[i] for o in on]) for i in range(len(on[0]))],
               "real": {d: x["measures"]["onRoad10"] for d, x in days.items()}}
    G2 = RS.load_gtfs()
    by_trip, _ = RS.read_day(G2, SIM_DATE, set(C.ROUTES), keep_trace=True)
    sim_ev = seeds[min(seeds)]

    def pack(lines):
        vid, out = {}, []
        for v, pts in sorted(lines, key=lambda l: l[1][0][0]):
            flat, last = [vid.setdefault(v, len(vid))], -1e9
            for t, y in pts:
                if t - last >= 45 or (t, y) == pts[-1]:   # thin real 30-s pings; keeps every simulated stop event
                    flat += [round(t / 6), round(y * 100)]
                    last = t
            if len(flat) >= 5:
                out.append(flat)
        return out, len(vid)

    tsd = {}
    for r in C.ROUTES:
        pattern = ref_pattern(G, r)
        real, nr = pack(real_lines(r, pattern, G2, by_trip))
        sim, ns = pack(sim_lines(sim_ev, r, pattern))
        tsd[r] = {"stops": pattern, "real": real, "sim": sim, "realBuses": nr, "simBuses": ns}
    data = {"built": dt.datetime.now().isoformat(timespec="seconds"), "simDate": SIM_DATE, "seeds": len(seeds),
            "days": {d: x["pattern"] for d, x in days.items()}, "midday": [10, 16], "hourly": [7, 23],
            "onRoadStart": 5 * 3600, "headway": headway, "onRoad": on_road, "tsd": tsd}
    OUT_BUNDLE.write_text("// Generated by engine/analysis/validate_sim.py - do not edit\nwindow.ANALYSIS = "
                          + json.dumps(data, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(f"wrote {OUT_BUNDLE.relative_to(ROOT).as_posix()} ({OUT_BUNDLE.stat().st_size / 1024:.0f} KB)")


# ---------------------------------------------------------------- report
PALETTE = ["#1f77b4", "#d62728", "#2ca02c", "#9467bd", "#ff7f0e", "#17becf", "#8c564b", "#e377c2", "#7f7f7f", "#bcbd22",
           "#393b79", "#ad494a", "#637939", "#7b4173", "#e6550d", "#3182bd"]


def tsd_svg(lines, pattern, title, t0=6 * 3600, t1=24 * 3600, ppm=3.0):
    H, P, LEFT = 300, 24, 170
    W = LEFT + (t1 - t0) / 60 * ppm + 20
    X = lambda t: LEFT + (t - t0) / 60 * ppm
    Y = lambda y: H - P - y / (len(pattern) - 1) * (H - 2 * P)
    colors, g = {}, [f"<svg width='{W:.0f}' height='{H}' class='tsd'><text x='4' y='14' class='h'>{escape(title)}</text>"]
    for j, n in enumerate(pattern):
        g.append(f"<line x1='{LEFT}' x2='{W - 20:.0f}' y1='{Y(j):.1f}' y2='{Y(j):.1f}' class='g'/><text x='4' y='{Y(j) + 4:.1f}'>{escape(n[:24])}</text>")
    for h in range(t0 // 3600, t1 // 3600 + 1):
        g.append(f"<line x1='{X(h * 3600):.1f}' x2='{X(h * 3600):.1f}' y1='{P}' y2='{H - P}' class='g'/>"
                 f"<text x='{X(h * 3600) - 10:.1f}' y='{H - 6}'>{h:02d}:00</text>")
    for v, pts in sorted(lines, key=lambda l: l[1][0][0]):
        c = colors.setdefault(v, PALETTE[len(colors) % len(PALETTE)])
        path = " ".join(f"{X(t):.1f},{Y(y):.1f}" for t, y in pts if t0 <= t <= t1)
        if path.count(",") >= 2:
            g.append(f"<polyline points='{path}' stroke='{c}'/>")
    g.append("</svg>")
    return "".join(g), len(colors)


def range_chart(rng, real, title, fmt=lambda v: f"{v:g}"):
    """One row per route: grey bar = simulation p5-p95, tick = median; filled dots = Mon/Wed days, rings = Tue/Thu."""
    rows = [r for r in C.ROUTES if r in rng]
    vals = [x for r in rows for x in rng[r]] + [d.get(r) for dd in real.values() for d in [dd] for r in rows if d.get(r) is not None]
    if not vals:
        return ""
    lo, hi = min(vals), max(vals)
    pad = (hi - lo) * 0.08 or 1
    lo, hi = max(0, lo - pad), hi + pad
    W, RH, LEFT = 620, 22, 60
    X = lambda v: LEFT + (v - lo) / (hi - lo) * (W - LEFT - 20)
    g = [f"<svg width='{W}' height='{RH * len(rows) + 40}' class='rc'><text x='0' y='14' class='h'>{escape(title)}</text>"]
    for i, r in enumerate(rows):
        y = 34 + i * RH
        p5, p50, p95 = rng[r]
        g.append(f"<text x='0' y='{y + 4}'>{r}</text><rect x='{X(p5):.1f}' y='{y - 5}' width='{max(2, X(p95) - X(p5)):.1f}' height='10' class='band'/>"
                 f"<line x1='{X(p50):.1f}' x2='{X(p50):.1f}' y1='{y - 7}' y2='{y + 7}' class='med'/>")
        for day, d in real.items():
            v = d.get(r)
            if v is not None:
                cls = "mw" if day in MW_DAYS else "tt"
                g.append(f"<circle cx='{X(v):.1f}' cy='{y}' r='4' class='{cls}'><title>{day}: {fmt(v)}</title></circle>")
    for k in range(5):
        v = lo + (hi - lo) * k / 4
        g.append(f"<text x='{X(v) - 8:.1f}' y='{34 + len(rows) * RH}' class='ax'>{fmt(round(v, 2))}</text>")
    g.append("</svg>")
    return "".join(g)


def onroad_svg(sim_on, real_on):
    W, H, P = 900, 240, 30
    arr = np.array(sim_on)
    p5, p50, p95 = (np.percentile(arr, q, axis=0) for q in (5, 50, 95))
    ymax = max(arr.max(), max(max(v) for v in real_on.values())) + 3
    X = lambda k: P + k / (arr.shape[1] - 1) * (W - 2 * P)
    Y = lambda v: H - P - v / ymax * (H - 2 * P)
    band = " ".join(f"{X(k):.1f},{Y(v):.1f}" for k, v in enumerate(p95)) + " " + " ".join(f"{X(k):.1f},{Y(v):.1f}" for k, v in reversed(list(enumerate(p5))))
    g = [f"<svg width='{W}' height='{H}' class='rc'><polygon points='{band}' class='band'/>",
         f"<polyline points='{' '.join(f'{X(k):.1f},{Y(v):.1f}' for k, v in enumerate(p50))}' class='medl'/>"]
    for day, on in real_on.items():
        g.append(f"<polyline points='{' '.join(f'{X(k):.1f},{Y(v):.1f}' for k, v in enumerate(on))}' class='{'mwl' if day in MW_DAYS else 'ttl'}'><title>{day}</title></polyline>")
    for h in range(5, 28, 2):
        k = (h - 5) * 6
        if k < arr.shape[1]:
            g.append(f"<text x='{X(k) - 10:.1f}' y='{H - 8}' class='ax'>{h % 24:02d}:00</text>")
    for v in range(0, int(ymax), 10):
        g.append(f"<text x='2' y='{Y(v) + 4:.1f}' class='ax'>{v}</text>")
    g.append("</svg>")
    return "".join(g)


def main(argv):
    route = argv[argv.index("--route") + 1] if "--route" in argv else "LX"
    seeds = sim_seed_events()
    if len(seeds) < 3:
        sys.exit("Run `node engine/analysis/sim_seeds.js --seeds 20` first.")
    G = C.load_gtfs()
    ref_stops = {r: x["refStop"] for r, x in C.measure([e[:4] for e in seeds[min(seeds)]])["routes"].items()}
    sim_meas = [C.measure([e[:4] for e in ev], ref_stops) for ev in seeds.values()]
    rng = ranges(sim_meas)
    sim_asg = [sim_assignments(ev) for ev in seeds.values()]

    days = {}
    for day in MW_DAYS + TT_DAYS:
        if not (C.RT_DIR / f"{day}.csv.gz").exists():
            continue
        stream, ids = real_stream(G, day)
        ev, dev, _, _ = C.actual_events(G, day, set(C.ROUTES))
        days[day] = {"pattern": "Mon/Wed" if day in MW_DAYS else "Tue/Thu", "measures": C.measure(ev, ref_stops),
                     "missed": missed_trips(G, day, ids, ref_stops), "assignments": real_assignments(G, stream)}
        print(f"{day}: {len(stream)} buses, peak {days[day]['assignments']['peak']} at {days[day]['assignments']['at']}, "
              f"trip ids never seen {days[day]['missed']['total']['tripIdsNeverSeen']}/{days[day]['missed']['total']['scheduledTrips']}, "
              f"busiest-stop arrivals {days[day]['missed']['total']['deliveredShare']:.0%} of timetable")

    # inside / outside the simulation's range, per route and measure
    verdict = defaultdict(dict)
    for r, ms in rng.items():
        for m, (p5, p50, p95) in ms.items():
            for day, d in days.items():
                v = d["measures"]["routes"].get(r, {}).get(m)
                if v is not None:
                    verdict[(m, day)][r] = "in" if p5 <= v <= p95 else ("above" if v > p95 else "below")
    summary = {f"{m}|{day}": Counter(v.values()) for (m, day), v in verdict.items()}

    simpk = [a["peak"] for a in sim_asg]
    out = {"built": dt.datetime.now().isoformat(timespec="seconds"), "seeds": len(seeds), "simDate": SIM_DATE,
           "refStops": ref_stops, "simRange": rng,
           "simAssignments": {"peak": [int(np.percentile(simpk, q)) for q in (5, 50, 95)], "buses": sim_asg[0]["buses"],
                              "peakByRoute": sim_asg[0]["peakByRoute"], "busesByRoute": sim_asg[0]["busesByRoute"]},
           "days": {d: {k: v for k, v in x.items()} for d, x in days.items()},
           "verdict": {f"{m}|{day}": v for (m, day), v in verdict.items()}}
    OUT_JSON.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
    write_site_bundle(G, seeds, sim_meas, rng, days)

    # ---------------- HTML
    pattern = ref_pattern(G, route)
    real_l = real_lines(route, pattern)
    sim_l = sim_lines(seeds[min(seeds)], route, pattern)
    svg_real, nreal = tsd_svg(real_l, pattern, f"Real, Wed {SIM_DATE}: route {route}, one colour per bus")
    svg_sim, nsim = tsd_svg(sim_l, pattern, f"Simulated, seed {min(seeds)}: route {route}, one colour per bus")

    h = ["<!-- Generated by engine/analysis/validate_sim.py - do not edit -->", "<!doctype html><meta charset='utf-8'>",
         "<title>Simulation vs real buses</title><style>",
         "body{font:14px/1.45 system-ui;margin:28px;color:#222;max-width:1200px}h2{margin-top:36px}table{border-collapse:collapse;font-size:13px}"
         "td,th{padding:3px 9px;border-bottom:1px solid #e5e5e5;text-align:right}th:first-child,td:first-child{text-align:left}"
         "svg text{font-size:11px;fill:#555}svg .h{font-size:13px;fill:#222;font-weight:600}.band{fill:#d8dde6}.med{stroke:#555;stroke-width:2}"
         ".medl{fill:none;stroke:#777;stroke-width:1.5;stroke-dasharray:4 3}.mw{fill:#d62728}.tt{fill:#fff;stroke:#1f77b4;stroke-width:1.5}"
         ".mwl{fill:none;stroke:#d62728;stroke-width:1.6}.ttl{fill:none;stroke:#1f77b4;stroke-width:1.2;opacity:.7}"
         ".g{stroke:#e3e3e3}.tsd polyline{fill:none;stroke-width:1.4}.scroll{overflow-x:auto;border:1px solid #ddd;background:#fcfcfc}"
         ".grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(620px,1fr));gap:18px}.note{color:#666;font-size:13px}.out{color:#b00;font-weight:600}</style>",
         "<h1>Class-day simulation against real buses</h1>",
         f"<p class='note'>Simulation: Wednesday {SIM_DATE}, {len(seeds)} random seeds. Real: Mon/Wed class days "
         f"{', '.join(d for d in MW_DAYS if d in days)} (red) and Tue/Thu {', '.join(d for d in TT_DAYS if d in days)} (blue rings). "
         "Grey bars are the simulation's 5th–95th percentile across seeds, the tick its median. Classes ended Thu 10 Dec; 11 and 14 Dec were reading days.</p>"]

    # 1. missed trips
    h.append("<h2>1. Missed trips</h2><p class='note'>Trip ids never seen: timetabled trips whose id never appears in the feed (fewer than 3 positions). "
             "TripShot assigns ids loosely, so this is an upper bound. Busiest stop: real buses that reached each route's busiest stop, against the timetable.</p>")
    h.append("<table><tr><th>Route</th>" + "".join(f"<th colspan=2>{d[5:]} ({days[d]['pattern']})</th>" for d in days) + "</tr><tr><th></th>"
             + "<th>ids never seen</th><th>busiest stop</th>" * len(days) + "</tr>")
    for r in C.ROUTES + ["total"]:
        cells = []
        for d in days:
            x = days[d]["missed"]["total"] if r == "total" else days[d]["missed"]["routes"].get(r)
            cells += [f"{x['tripIdsNeverSeen']}/{x['scheduledTrips']}", f"{x['realAtRef']}/{x['scheduledAtRef']} ({x['deliveredShare']:.0%})"] if x else ["", ""]
        h.append(f"<tr><td>{'<b>All</b>' if r == 'total' else r}</td>" + "".join(f"<td>{c}</td>" for c in cells) + "</tr>")
    h.append("</table>")

    # 2. assignments
    sa = out["simAssignments"]
    h.append("<h2>2. Bus assignments</h2><p class='note'>Peak: most buses on the road at once (a bus counts from its first to its last position, "
             f"except across silences over {GAP_S // 60} min). The simulation chains each route's trips first-in-first-out, one route per bus; the GTFS implies 51 buses at the peak.</p>")
    h.append("<table><tr><th></th><th>Buses used</th><th>Peak on the road</th><th>Buses that ran more than one route</th><th>Route switches</th><th>Trips per bus (median)</th></tr>")
    h.append(f"<tr><td>Simulation</td><td>{sa['buses']}</td><td>{sa['peak'][1]} (5–95%: {sa['peak'][0]}–{sa['peak'][2]})</td><td>0 (by design)</td><td>0</td><td></td></tr>")
    for d, x in days.items():
        a = x["assignments"]
        multi = sum(n for k, n in a["busesByRoutesServed"].items() if k > 1)
        h.append(f"<tr><td>Real {d} ({x['pattern']})</td><td>{a['buses']}</td><td>{a['peak']} at {a['at']}</td><td>{multi} of {a['buses']}</td>"
                 f"<td>{a['routeSwitches']}</td><td>{a['tripsPerBusMedian']:g}</td></tr>")
    h.append("</table><h3>Peak buses per route</h3><table><tr><th>Route</th><th>Simulation</th>" + "".join(f"<th>{d[5:]}</th>" for d in days) + "</tr>")
    for r in C.ROUTES:
        h.append(f"<tr><td>{r}</td><td>{sa['peakByRoute'].get(r, '')}</td>" + "".join(f"<td>{days[d]['assignments']['peakByRoute'].get(r, '')}</td>" for d in days) + "</tr>")
    h.append("</table><h3>Buses on the road, every 10 minutes</h3>"
             "<p class='note'>Grey band: simulation 5–95% across seeds, dashed: its median. Red: Mon/Wed, blue: Tue/Thu.</p>")
    h.append(onroad_svg([a["onRoad10"] for a in sim_asg], {d: x["assignments"]["onRoad10"] for d, x in days.items()}))

    # 3. ranges
    h.append("<h2>3. Each real day against the simulation's range</h2><table><tr><th>Measure</th>"
             + "".join(f"<th>{d[5:]} ({days[d]['pattern']})</th>" for d in days) + "</tr>")
    for m, label in MEASURES:
        cells = []
        for d in days:
            c = summary.get(f"{m}|{d}", Counter())
            n = sum(c.values())
            cells.append(f"{c.get('in', 0)}/{n} routes inside" + (f" · <span class='out'>{c.get('above', 0)} above, {c.get('below', 0)} below</span>" if n - c.get("in", 0) else ""))
        h.append(f"<tr><td>{label}</td>" + "".join(f"<td>{c}</td>" for c in cells) + "</tr>")
    h.append("</table><div class='grid'>")
    for m, label in MEASURES:
        real = {d: {r: x["measures"]["routes"].get(r, {}).get(m) for r in C.ROUTES} for d, x in days.items()}
        h.append(range_chart({r: v[m] for r, v in rng.items() if m in v}, real, label))
    h.append("</div><p class='note'>Headways and bunching are measured midday (10:00–16:00) at each route's busiest stop "
             "(the same stop for every source); loop time is the same bus back at that stop.</p>")

    # 4. time-space diagrams
    h.append(f"<h2>4. Time–space diagram, route {escape(route)}</h2><p class='note'>Each line is one bus driving one loop: position along the route "
             f"(stops on the left) against time. Lines close together are bunched buses; flat stretches are time at a stop; a missing line where "
             f"others are evenly spaced is a missed trip. Scroll sideways; both panels share the time axis. Real: {nreal} buses, simulated: {nsim}.</p>")
    h.append(f"<div class='scroll'>{svg_real}<br>{svg_sim}</div>")
    OUT_HTML.write_text("\n".join(h), encoding="utf-8")
    for p in (OUT_JSON, OUT_HTML):
        print(f"wrote {p.relative_to(ROOT).as_posix()} ({p.stat().st_size / 1024:.0f} KB)")
    for m, _ in MEASURES:
        print(f"  {m:14s} " + "  ".join(f"{d[5:]}: {dict(summary.get(f'{m}|{d}', {}))}" for d in days))


if __name__ == "__main__":
    main(sys.argv[1:])
