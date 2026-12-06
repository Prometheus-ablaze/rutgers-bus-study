"""T5 - Network metrics 1-3, computed the same way for every system.

    .venv/Scripts/python engine/analysis/network_metrics.py rutgers

Needs: the system's GTFS zip (T2) and data/systems/<system>/inputs/stops_campus.csv (T4).

Metric 1  Hub dependency      % of trips that start or end within hub_buffer_m of the hub
                              (also: % that pass through it anywhere)
Metric 2  Direct campus pairs % of campus pairs linked by at least one route with no transfer,
                              plus peak buses/hour and scheduled ride time per pair
Metric 3  Peak headway        scheduled minutes between departures per route, 9:00-17:00

Summary rows go to data/comparison/metric{1,2,3}_*.csv (one row per system, replaced on rerun);
route- and pair-level detail goes to data/systems/<system>/metrics/detail/.
"""
from __future__ import annotations

import datetime as dt
import itertools
import sys

import pandas as pd

import sys as _sys
from pathlib import Path as _Path
_sys.path[:0] = [str(_Path(__file__).resolve().parents[1]), str(_Path(__file__).resolve().parents[1] / "adapters" / "gtfs")]
import paths  # noqa: E402  (engine/paths.py: the only place that knows folders)
from gtfs_io import ROOT, active_services, latest_zip, load_config, load_feed, region_routes

OUT = paths.DATA / "comparison"   # one row per system
PEAK = (9 * 3600, 17 * 3600)
OFF = "Off-campus"


def analysis_date(cfg, feed, routes) -> dt.date:
    if cfg.get("analysis_date"):
        return dt.date.fromisoformat(str(cfg["analysis_date"]))
    from profile_gtfs import daily_trips, pick_date
    return pick_date(daily_trips(feed, routes), dt.date.today())


def day_stop_times(feed, routes, date) -> pd.DataFrame:
    trips = feed["trips"]
    trips = trips[trips.route_id.isin(routes) & trips.service_id.isin(active_services(feed, date))]
    st = feed["stop_times"].merge(trips[["trip_id", "route_id"]], on="trip_id")
    short = feed["routes"].set_index("route_id").route_short_name
    st["route"] = st.route_id.map(short)
    return st


def metric1(st: pd.DataFrame, hub_stops: set[str]):
    g = st.groupby("trip_id")
    t = pd.DataFrame({
        "route": g.route.first(),
        "start_dep": g.dep_s.first(),
        "first_stop": g.stop_id.first(),
        "last_stop": g.stop_id.last(),
        "touches": g.stop_id.agg(lambda s: bool(set(s) & hub_stops)),
    })
    t["terminal"] = t.first_stop.isin(hub_stops) | t.last_stop.isin(hub_stops)
    t["peak"] = t.start_dep.between(PEAK[0], PEAK[1] - 1)
    by_route = t.groupby("route").agg(trips=("terminal", "size"), hub_terminal_share=("terminal", "mean"),
                                      hub_touch_share=("touches", "mean")).round(3).reset_index()
    pk = t[t.peak]
    summary = {
        "trips": len(t),
        "hub_terminal_share": float(round(t.terminal.mean(), 3)),
        "hub_touch_share": float(round(t.touches.mean(), 3)),
        "peak_trips": len(pk),
        "peak_hub_terminal_share": float(round(pk.terminal.mean(), 3)) if len(pk) else None,
        "peak_hub_touch_share": float(round(pk.touches.mean(), 3)) if len(pk) else None,
    }
    return summary, by_route


def metric2(st: pd.DataFrame, campus_of: dict[str, str], campuses: list[str], level: str):
    """For every trip, every ordered stop pair (i before j) on different campuses is a direct ride."""
    rides = []
    for trip_id, grp in st.groupby("trip_id", sort=False):
        c = [campus_of.get(s, OFF) for s in grp.stop_id]
        dep, arr = grp.dep_s.tolist(), grp.arr_s.tolist()
        route, start = grp.route.iat[0], grp.dep_s.iat[0]
        best = {}
        for i, j in itertools.combinations(range(len(c)), 2):
            a, b = c[i], c[j]
            if a == b or OFF in (a, b) or pd.isna(dep[i]) or pd.isna(arr[j]):
                continue
            mins = (arr[j] - dep[i]) / 60
            if (a, b) not in best or mins < best[(a, b)]:
                best[(a, b)] = mins
        for (a, b), m in best.items():
            rides.append({"trip_id": trip_id, "route": route, "from": a, "to": b, "ride_min": m,
                          "peak": PEAK[0] <= start < PEAK[1]})
    r = pd.DataFrame(rides)
    peak_hours = (PEAK[1] - PEAK[0]) / 3600
    rows = []
    for a, b in itertools.combinations(sorted(campuses), 2):
        both = r[((r["from"] == a) & (r.to == b)) | ((r["from"] == b) & (r.to == a))] if len(r) else r
        rows.append({
            "level": level, "campus_a": a, "campus_b": b,
            "direct": len(both) > 0,
            "routes": " ".join(sorted(both.route.unique())) if len(both) else "",
            # trips that link the pair, either direction, per peak hour
            "peak_trips_per_hour": round(both[both.peak].trip_id.nunique() / peak_hours, 1) if len(both) else 0.0,
            "ride_min_a_to_b": round(both[both["from"] == a].ride_min.median(), 1) if (len(both) and (both["from"] == a).any()) else None,
            "ride_min_b_to_a": round(both[both["from"] == b].ride_min.median(), 1) if (len(both) and (both["from"] == b).any()) else None,
        })
    pairs = pd.DataFrame(rows)
    summary = {f"pairs_{level}": len(pairs), f"direct_pairs_{level}": int(pairs.direct.sum()),
               f"direct_share_{level}": float(round(pairs.direct.mean(), 3))}
    return summary, pairs


def metric3(st: pd.DataFrame):
    g = st.groupby("trip_id")
    first = pd.DataFrame({"route": g.route.first(), "stop": g.stop_id.first(), "dep": g.dep_s.first()})
    rows = []
    for route, f in first.groupby("route"):
        origin = f.stop.mode().iat[0]
        deps = f[f.stop == origin].dep.sort_values()
        pk = deps[(deps >= PEAK[0]) & (deps < PEAK[1])]
        gaps = pk.diff().dropna() / 60
        rows.append({"route": route, "trips_day": len(f), "peak_departures": len(pk),
                     "peak_headway_median": round(gaps.median(), 1) if len(gaps) else None,
                     "peak_headway_mean": round(gaps.mean(), 1) if len(gaps) else None,
                     "peak_headway_max": round(gaps.max(), 1) if len(gaps) else None})
    r = pd.DataFrame(rows)
    served = r.dropna(subset=["peak_headway_median"])
    w = served.peak_departures
    summary = {k: (float(v) if hasattr(v, "item") else v) for k, v in {
        "routes_with_peak_service": len(served),
        "median_route_headway": round(served.peak_headway_median.median(), 1),
        "departure_weighted_headway": round((served.peak_headway_median * w).sum() / w.sum(), 1),
        "share_routes_le_10min": round((served.peak_headway_median <= 10).mean(), 3),
        "worst_route_max_gap": round(served.peak_headway_max.max(), 1),
    }.items()}
    return summary, r


def upsert(path, row: dict):
    df = pd.read_csv(path) if path.exists() else pd.DataFrame()
    if len(df):
        df = df[df.system != row["system"]]
    pd.concat([df, pd.DataFrame([row])], ignore_index=True).to_csv(path, index=False)


def main(system: str):
    cfg = load_config(system)
    feed = load_feed(latest_zip(cfg["static_feed"]))
    routes = region_routes(feed, cfg.get("region_bbox"))
    date = analysis_date(cfg, feed, routes)
    st = day_stop_times(feed, routes, date)

    stops = pd.read_csv(paths.inputs(system, "stops_campus.csv"), dtype={"stop_id": str})
    hub_stops = set(stops.loc[stops.dist_to_hub_m <= cfg.get("hub_buffer_m", 400), "stop_id"])

    base = {"system": system, "name": cfg.get("name", system), "date": date.isoformat()}
    m1, m1_routes = metric1(st, hub_stops)

    campus = dict(zip(stops.stop_id, stops.campus))
    group = dict(zip(stops.stop_id, stops.campus_group))
    camp_list = sorted(set(stops.campus) - {OFF})
    group_list = sorted(set(stops.campus_group) - {OFF})
    m2a, pairs_a = metric2(st, campus, camp_list, f"{len(camp_list)}campus")
    m2b, pairs_b = metric2(st, group, group_list, f"{len(group_list)}campus") if group_list != camp_list else ({}, pd.DataFrame())
    m3, m3_routes = metric3(st)

    DETAIL = paths.metrics(system, "detail")
    OUT.mkdir(parents=True, exist_ok=True)
    DETAIL.mkdir(parents=True, exist_ok=True)
    upsert(OUT / "metric1_hub_dependency.csv", {**base, "hub": cfg["hub"]["name"], "buffer_m": cfg.get("hub_buffer_m", 400), **m1})
    upsert(OUT / "metric2_campus_pairs.csv", {**base, **m2a, **m2b})
    upsert(OUT / "metric3_peak_headway.csv", {**base, **m3})
    m1_routes.merge(m3_routes, on="route", how="outer").to_csv(DETAIL / f"{system}_routes_m1_m3.csv", index=False)
    pd.concat([pairs_a, pairs_b]).to_csv(DETAIL / f"{system}_campus_pairs.csv", index=False)

    pd.set_option("display.width", 200)
    print(f"{cfg.get('name', system)} - {date} - {m1['trips']} trips\n")
    print("Metric 1 hub dependency:", {k: v for k, v in m1.items()})
    print(m1_routes.merge(m3_routes, on="route").to_string(index=False), "\n")
    print("Metric 2 direct campus pairs:", m2a, m2b)
    print(pd.concat([pairs_a, pairs_b]).to_string(index=False), "\n")
    print("Metric 3 peak headway:", m3)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "rutgers")
