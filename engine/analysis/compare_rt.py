"""Compare how the buses actually ran (logged TripShot positions) with the simulation and the timetable.

    .venv/Scripts/python engine/analysis/compare_rt.py                 # every day in observed/positions/
    .venv/Scripts/python engine/analysis/compare_rt.py --all-routes    # also weekend/other routes (pipeline test)

Inputs
  observed/positions/<date>.csv.gz   from engine/adapters/realtime/fetch_rt_logs.py (one row per bus per ~30 s snapshot)
  runs/sim_stop_events_*.csv         from engine/build/make_finals.js (every simulated bus arrival at a stop)
  raw/gtfs/f-rutgers_nj_*.zip        newest timetable (trip -> route, scheduled stop times)
Output
  bundles/compare_data.js            var COMPARE, read by the "Finals week" tab
  observed/actual_stop_events.csv.gz the real stop arrivals derived here (for checking)

All three sources are reduced to the same thing, a list of (route, vehicle, stop, arrival second) events, and the
same functions measure them:
  buses on the road per 10 min . time between buses at each route's busiest stop (median, spread = CV, bunching)
  . round-trip time (same bus back at that stop) . for real buses only: minutes early/late against the timetable.

How a real arrival is found: positions come every ~30 s with the bus's next or current stop. The first snapshot that
shows the bus STOPPED_AT a stop is its arrival. If a bus passes a stop between snapshots (its next stop changes
without a STOPPED_AT), the arrival is put halfway between the two snapshots. So real times are good to about +-15 s.
"""
from __future__ import annotations

import csv
import datetime as dt
import gzip
import io
import json
import sys
import zipfile
from collections import Counter, defaultdict
from pathlib import Path
from statistics import median, pstdev
from zoneinfo import ZoneInfo

import sys as _sys
from pathlib import Path as _Path
_sys.path[:0] = [str(_Path(__file__).resolve().parents[1]), str(_Path(__file__).resolve().parents[1] / "adapters" / "gtfs")]
import paths  # noqa: E402  (engine/paths.py: the only place that knows folders)
ROOT = paths.ROOT
RT_DIR = paths.observed(None, "positions")
SIM_DIR = paths.runs()
ACTUAL = paths.observed(None, "actual_stop_events.csv.gz")
OUT_JS = paths.bundles(None, "compare_data.js")
NY = ZoneInfo("America/New_York")
ROUTES = ["A", "B", "BL", "C", "EE", "F", "H", "LX", "REXB", "REXL"]
MIDDAY = (10 * 3600, 16 * 3600)
EXAM_DAYS = {f"2026-12-{d}" for d in (15, 16, 17, 18, 21, 22)}   # weekdays with dated finals in SOC Fall 2026
READING_DAYS = {"2026-12-11", "2026-12-14"}   # no classes, no exams (scheduling.rutgers.edu academic calendar; classes end Thu 10 Dec)


# ---------------------------------------------------------------- timetable
def load_gtfs():
    zp = sorted(paths.raw(None, "gtfs").glob("f-rutgers_nj_*.zip"))[-1]
    z = zipfile.ZipFile(zp)
    rd = lambda n: list(csv.DictReader(io.TextIOWrapper(z.open(n), "utf-8-sig")))
    routes = {r["route_id"]: r["route_short_name"] or r["route_long_name"] for r in rd("routes.txt")}
    stops = {r["stop_id"]: r["stop_name"] for r in rd("stops.txt")}
    trips = {r["trip_id"]: r for r in rd("trips.txt")}
    cal = {r["service_id"]: r for r in rd("calendar.txt")}
    cd = defaultdict(dict)
    for r in rd("calendar_dates.txt"):
        cd[r["date"]][r["service_id"]] = r["exception_type"]
    st = defaultdict(list)
    for r in rd("stop_times.txt"):
        h, m, s = (int(x) for x in r["arrival_time"].split(":"))
        st[r["trip_id"]].append((int(r["stop_sequence"]), r["stop_id"], h * 3600 + m * 60 + s, r.get("timepoint") == "1"))
    for v in st.values():
        v.sort()
    return {"zip": zp.name, "routes": routes, "stops": stops, "trips": trips, "cal": cal, "cd": cd, "st": st}


def active_services(G, d: dt.date):
    days = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
    ds = d.strftime("%Y%m%d")
    s = {sid for sid, r in G["cal"].items() if r["start_date"] <= ds <= r["end_date"] and r[days[d.weekday()]] == "1"}
    for sid, e in G["cd"].get(ds, {}).items():
        (s.add if e == "1" else s.discard)(sid)
    return s


def timetable_events(G, d: dt.date, routes):
    """Scheduled arrivals as events. A timetable has no vehicles, so each trip is its own 'vehicle'."""
    act = active_services(G, d)
    ev = []
    for tid, t in G["trips"].items():
        r = G["routes"].get(t["route_id"])
        if t["service_id"] in act and r in routes:
            st = G["st"][tid]
            if len(st) > 1 and st[0][1] == st[-1][1]:
                st = st[:-1]        # a loop's closing stop is the same visit as the next trip's first stop: count it once
            for _, sid, sec, _ in st:
                ev.append((r, "trip:" + tid, G["stops"].get(sid, sid), sec))
    return ev


# ---------------------------------------------------------------- real positions -> stop arrivals
def actual_events(G, day: str, routes):
    path = RT_DIR / f"{day}.csv.gz"
    rows = list(csv.DictReader(io.TextIOWrapper(gzip.open(path), "utf-8")))
    d = dt.date.fromisoformat(day)
    midnight = dt.datetime(d.year, d.month, d.day, tzinfo=NY).timestamp()
    by_v = defaultdict(list)
    snaps = set()
    for r in rows:
        snaps.add(r["fetched_at_ms"])
        t = G["trips"].get(r["trip_id"])
        route = G["routes"].get(t["route_id"]) if t else None
        if route not in routes or not r["stop_id"]:
            continue
        ts = float(r["position_ts"] or 0) or float(r["fetched_at_ms"]) / 1000
        by_v[r["vehicle_id"]].append((ts - midnight, r["stop_id"], r["current_status"], r["trip_id"], route))
    ev, dev = [], []
    for v, obs in by_v.items():
        obs.sort()
        last = None                                     # (stop, time) of this bus's previous recorded arrival
        for i, (t, sid, status, trip, route) in enumerate(obs):
            arr = None
            if status == "STOPPED_AT":
                arr = t
            elif i + 1 < len(obs) and obs[i + 1][1] != sid and obs[i + 1][0] - t < 600:
                arr = (t + obs[i + 1][0]) / 2          # next stop changed: it passed `sid` between these snapshots
            if arr is None:
                continue
            if last and last[0] == sid and arr - last[1] < 600:
                continue                                # same stop, still the same visit
            last = (sid, arr)
            ev.append((route, v, G["stops"].get(sid, sid), arr))
            sched = [x for x in G["st"].get(trip, []) if x[1] == sid]
            if sched:
                s = min(sched, key=lambda x: abs(x[2] - arr))
                dev.append((route, (arr - s[2]) / 60, s[3]))
    return ev, dev, len(snaps), len(by_v)


def sim_events(kind: str, routes):
    p = SIM_DIR / f"sim_stop_events_{kind}.csv"
    if not p.exists():
        return [], None
    ev, date = [], None
    with p.open(encoding="utf-8") as f:
        for r in csv.DictReader(f):
            date = r["date"]
            if r["route"] in routes:
                ev.append((r["route"], r["vehicle"], r["stop"], float(r["arr_sec"])))
    return ev, date


# ---------------------------------------------------------------- measures (same for all three sources)
def measure(ev, ref_stops=None, timetable=False):
    out = {"routes": {}, "onRoad10": [0] * (23 * 6)}
    by_route = defaultdict(list)
    for e in ev:
        by_route[e[0]].append(e)
    # buses on the road: distinct vehicles with an event in each 10 minutes (timetable: trips; skipped)
    if not timetable:
        bins = defaultdict(set)
        for r, v, s, t in ev:
            k = int((t - 5 * 3600) // 600)
            if 0 <= k < len(out["onRoad10"]):
                bins[k].add(v)
        out["onRoad10"] = [len(bins[k]) for k in range(len(out["onRoad10"]))]
    for r, es in by_route.items():
        cnt = Counter(e[2] for e in es)
        ref = (ref_stops or {}).get(r) or cnt.most_common(1)[0][0]
        arr = sorted(e[3] for e in es if e[2] == ref)
        hw = [(b - a) / 60 for a, b in zip(arr, arr[1:]) if MIDDAY[0] <= a < MIDDAY[1] and b - a > 20]
        res = {"refStop": ref, "arrivals": len(arr)}
        if len(hw) >= 3:
            m = sum(hw) / len(hw)
            res.update(headwayMedian=round(median(hw), 1), headwayMean=round(m, 1), headwayCV=round(pstdev(hw) / m, 2),
                       bunchShare=round(sum(h < 0.5 * median(hw) for h in hw) / len(hw), 2), headways=len(hw))
        if not timetable:
            per_v = defaultdict(list)
            for e in es:
                if e[2] == ref:
                    per_v[e[1]].append(e[3])
            loops = []
            for ts in per_v.values():
                ts.sort()
                loops += [(b - a) / 60 for a, b in zip(ts, ts[1:]) if MIDDAY[0] <= a < MIDDAY[1] and b - a > 300]
            if loops:
                res.update(loopMedian=round(median(loops), 1), loops=len(loops))
            # hourly headway spread, 7 am to 11 pm
            hourly = []
            for h in range(7, 23):
                hh = [(b - a) / 60 for a, b in zip(arr, arr[1:]) if h * 3600 <= a < (h + 1) * 3600 and b - a > 20]
                hourly.append(round(pstdev(hh) / (sum(hh) / len(hh)), 2) if len(hh) >= 3 else None)
            res["hourlyCV"] = hourly
        out["routes"][r] = res
    return out


def adherence(dev):
    out = {}
    for scope, rows in (("all", dev), ("timepoints", [x for x in dev if x[2]])):
        if not rows:
            continue
        m = [x[1] for x in rows]
        out[scope] = {"n": len(m), "early": round(sum(x < -1 for x in m) / len(m), 3), "onTime": round(sum(-1 <= x <= 5 for x in m) / len(m), 3),
                      "late": round(sum(x > 5 for x in m) / len(m), 3), "medianMin": round(median(m), 1)}
    per = defaultdict(list)
    for r, x, _ in dev:
        per[r].append(x)
    out["byRoute"] = {r: {"n": len(v), "medianMin": round(median(v), 1), "late": round(sum(x > 5 for x in v) / len(v), 3)} for r, v in per.items()}
    # deviation histogram, -5..+20 min in 1-min bins
    h = Counter(max(-5, min(20, round(x[1]))) for x in dev)
    out["hist"] = [[k, h.get(k, 0)] for k in range(-5, 21)]
    return out


def day_kind(day: str, exam_days: set[str]):
    d = dt.date.fromisoformat(day)
    if d.weekday() >= 5:
        return "weekend"
    if day in READING_DAYS:
        return "reading"
    return "finals" if day in exam_days else "weekday"


def main(argv):
    G = load_gtfs()
    routes = set(ROUTES)
    if "--all-routes" in argv:
        routes = set(G["routes"].values())
    exam_days = EXAM_DAYS
    sims = {}
    ref_stops = {}
    for kind in ("regular", "finals"):
        ev, date = sim_events(kind, routes)
        if ev:
            m = measure(ev)
            sims[kind] = {"date": date, **m}
            for r, x in m["routes"].items():
                ref_stops.setdefault(r, x["refStop"])
    for kind, x in sims.items():   # the timetable of the simulated day, measured at the same stops
        x["timetable"] = measure(timetable_events(G, dt.date.fromisoformat(x["date"]), routes), ref_stops, timetable=True)
    days, all_actual = [], []
    for p in sorted(RT_DIR.glob("*.csv.gz")):
        day = p.name[:10]
        ev, dev, nsnap, nveh = actual_events(G, day, routes)
        all_actual += [(day, *e) for e in ev]
        kind = day_kind(day, exam_days)
        tt = measure(timetable_events(G, dt.date.fromisoformat(day), routes), ref_stops, timetable=True)
        days.append({"date": day, "kind": kind, "snapshots": nsnap, "vehicles": nveh, "events": len(ev),
                     "actual": measure(ev, ref_stops) if ev else None, "adherence": adherence(dev) if dev else None,
                     "timetable": tt, "compareTo": {"weekday": "regular", "finals": "finals"}.get(kind)})
        print(f"{day} {kind:8s} snapshots {nsnap:5d} buses {nveh:3d} stop arrivals {len(ev):6d} vs timetable {len(dev):6d}")
    with gzip.open(ACTUAL, "wt", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["date", "route", "vehicle", "stop", "arr_sec"])
        w.writerows([(d, r, v, s, round(t)) for d, r, v, s, t in all_actual])
    out = {"built": dt.datetime.now().isoformat(timespec="seconds"), "gtfs": G["zip"], "routes": sorted(routes),
           "sim": sims, "days": days, "examDays": sorted(exam_days)}
    OUT_JS.write_text("// Generated by engine/analysis/compare_rt.py - do not edit\nvar COMPARE = " + json.dumps(out, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(f"wrote {OUT_JS.relative_to(ROOT)} ({OUT_JS.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main(sys.argv[1:])
