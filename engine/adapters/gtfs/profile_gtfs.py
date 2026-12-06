"""T3 - GTFS profiler and validator.

    .venv/Scripts/python engine/adapters/gtfs/profile_gtfs.py rutgers                 # auto-picks a typical weekday
    .venv/Scripts/python engine/adapters/gtfs/profile_gtfs.py rutgers --date 2027-02-03

Writes to data/systems/<system>/metrics/profile/:
    <system>_profile.md        human-readable report to check against the DOTS route PDFs
    <system>_routes.csv        one row per route on the analysis date
    <system>_daily_trips.csv   scheduled trips per calendar date (shows terms, breaks, holidays)
"""
from __future__ import annotations

import argparse
import datetime as dt
import math
from collections import Counter

import pandas as pd

import sys as _sys
from pathlib import Path as _Path
_sys.path[:0] = [str(_Path(__file__).resolve().parents[2]), str(_Path(__file__).resolve().parents[2] / "adapters" / "gtfs")]
import paths  # noqa: E402  (engine/paths.py: the only place that knows folders)
from gtfs_io import ROOT, DAYS, active_services, haversine_m, hhmm, latest_zip, load_config, load_feed, region_routes, service_range

PEAK = (9 * 3600, 17 * 3600)


def daily_trips(feed, routes: set[str]) -> pd.DataFrame:
    trips = feed["trips"][feed["trips"].route_id.isin(routes)]
    per_service = trips.groupby("service_id").size()
    start, end = service_range(feed)
    rows = []
    d = start
    while d <= end:
        act = active_services(feed, d)
        rows.append({"date": d, "weekday": DAYS[d.weekday()][:3], "trips": int(per_service.reindex(list(act)).fillna(0).sum()),
                     "day_type": hash(frozenset(act) & frozenset(per_service.index))})
        d += dt.timedelta(days=1)
    df = pd.DataFrame(rows)
    # Readable day-type labels: A, B, C... in order of first appearance
    labels = {h: chr(65 + i) if i < 26 else f"T{i}" for i, h in enumerate(dict.fromkeys(df.day_type))}
    df["day_type"] = df.day_type.map(labels)
    return df


def pick_date(daily: pd.DataFrame, today: dt.date, horizon_days: int = 28) -> dt.date:
    """Typical full-service weekday close to today. Some publishers (TripShot) roll the
    current schedule a year forward, so far-future dates are projections, not plans:
    look only at the next few weeks, keep Tue-Thu days near the peak trip count, and
    take the most common day type among them."""
    near = daily[(daily.date >= today) & (daily.date <= today + dt.timedelta(days=horizon_days))]
    pool = near if near.trips.gt(0).any() else daily
    mid = pool[pool.weekday.isin(["tue", "wed", "thu"]) & (pool.trips > 0)]
    top = mid[mid.trips >= 0.9 * mid.trips.max()]
    dtype = top.day_type.mode().iloc[0]
    return top[top.day_type == dtype].date.iloc[0]


def rolling_calendar_flag(feed) -> str | None:
    cal = feed.get("calendar")
    if cal is None or cal.empty:
        return None
    p = lambda s: pd.to_datetime(s, format="%Y%m%d")
    length = (p(cal.end_date) - p(cal.start_date)).dt.days
    share = length.between(360, 370).mean()
    if share > 0.5:
        newest = p(cal.start_date).max().date()
        return (f"{share:.0%} of calendars run exactly one year from their start date: the publisher rolls the "
                f"current schedule forward, so dates well past the current term are projections. Treat only the current "
                f"term as real, and re-download each term to archive it (newest calendar start: {newest})")
    return None


def route_table(feed, routes: set[str], date: dt.date, hub: dict | None, hub_m: float) -> tuple[pd.DataFrame, dict]:
    act = active_services(feed, date)
    trips = feed["trips"][feed["trips"].route_id.isin(routes) & feed["trips"].service_id.isin(act)]
    st = feed["stop_times"].merge(trips[["trip_id", "route_id"]], on="trip_id")
    stops = feed["stops"].set_index("stop_id")
    name = stops.stop_name.to_dict()
    hub_stops = set()
    if hub:
        hub_stops = {sid for sid, r in stops.iterrows() if haversine_m(hub["lat"], hub["lon"], r.stop_lat, r.stop_lon) <= hub_m}

    rows, patterns = [], {}
    rmeta = feed["routes"].set_index("route_id")
    for rid in sorted(routes, key=lambda r: rmeta.loc[r, "route_short_name"]):
        rs = st[st.route_id == rid]
        short = rmeta.loc[rid, "route_short_name"]
        if rs.empty:
            rows.append({"route": short, "route_long_name": rmeta.loc[rid, "route_long_name"], "trips": 0})
            continue
        g = rs.groupby("trip_id")
        first = g.first()
        last = g.last()
        dur_min = (last.arr_s - first.dep_s) / 60
        origin = first.stop_id.mode().iloc[0]
        deps = first.loc[first.stop_id == origin, "dep_s"].dropna().sort_values()
        peak = deps[(deps >= PEAK[0]) & (deps < PEAK[1])]
        gaps = peak.diff().dropna() / 60
        h_med = float(gaps.median()) if len(gaps) else float("nan")
        c_med = float(dur_min.median())
        seq = Counter(tuple(grp.stop_id) for _, grp in rs.groupby("trip_id", sort=False))
        top_seq = seq.most_common(1)[0][0]
        patterns[short] = {"n_patterns": len(seq), "stops": [name.get(s, s) for s in top_seq]}
        rows.append({
            "route": short,
            "route_long_name": rmeta.loc[rid, "route_long_name"],
            "trips": len(first),
            "first_dep": hhmm(first.dep_s.min()),
            "last_arr": hhmm(last.arr_s.max()),
            "span_h": round((last.arr_s.max() - first.dep_s.min()) / 3600, 1),
            "stops_on_route": rs.stop_id.nunique(),
            "stop_patterns": len(seq),
            "origin_stop": name.get(origin, origin),
            "trip_min_median": round(c_med, 1),
            "peak_trips_9_17": len(peak),
            "peak_headway_min_median": round(h_med, 1) if not math.isnan(h_med) else None,
            "peak_headway_min_max": round(float(gaps.max()), 1) if len(gaps) else None,
            "implied_buses_C_over_h": math.ceil(c_med / h_med) if h_med and not math.isnan(h_med) and h_med > 0 else None,
            "touches_hub": bool(set(rs.stop_id) & hub_stops),
        })
    return pd.DataFrame(rows), {"patterns": patterns, "hub_stops": [name[s] for s in hub_stops], "active_trips": len(trips)}


def quality_flags(feed, routes: set[str], date: dt.date, region_stop_ids: set[str]) -> list[str]:
    f = []
    t, st = feed["trips"], feed["stop_times"]
    share = lambda col, df: (df[col] == "").mean() if col in df else 1.0
    f.append(f"Feed type: {'frequency-based (frequencies.txt)' if 'frequencies' in feed and len(feed['frequencies']) else 'trip-based (every trip listed)'}")
    for col in ("direction_id", "block_id", "trip_headsign", "shape_id"):
        s = share(col, t)
        if s > 0:
            f.append(f"`{col}` empty on {s:.0%} of trips" + {
                "direction_id": " - direction must be inferred from stop order",
                "block_id": " - vehicle assignments unknown; fleet size must be estimated as N = C/h",
                "trip_headsign": "", "shape_id": " - no route geometry for maps"}[col])
    if "timepoint" in st:
        f.append(f"{(st.timepoint == '1').mean():.0%} of stop_times are marked as timepoints")
    missing = st.arr_s.isna() | st.dep_s.isna()
    if missing.any():
        f.append(f"{missing.sum()} stop_times rows have no arrival/departure time (interpolation needed)")
    back = st.groupby("trip_id").dep_s.apply(lambda s: (s.diff().dropna() < 0).any())
    if back.any():
        f.append(f"{int(back.sum())} trips have times that go backwards")
    no_st = set(t.trip_id) - set(st.trip_id)
    if no_st:
        f.append(f"{len(no_st)} trips have no stop_times")
    served = set(st.merge(t[t.service_id.isin(active_services(feed, date))], on="trip_id").stop_id)
    unused = region_stop_ids - served
    if unused:
        names = feed["stops"].set_index("stop_id").stop_name
        f.append(f"{len(unused)} stops in the study area are not served on {date}: " + ", ".join(sorted(names[list(unused)])))
    f.append(f"Only {len(region_stop_ids)} stops in the study area. If DOTS maps show more, the feed lists timing points only, "
             "which understates walk coverage (metric 5) - get the full stop list before T9")
    return f


def weekly_table(daily: pd.DataFrame, around: dt.date, weeks_before: int = 2, weeks_after: int = 8) -> pd.DataFrame:
    """Trips per day, one row per week (Mon-Sun), around the analysis date."""
    d = daily.copy()
    d["week"] = d.date.map(lambda x: x - dt.timedelta(days=x.weekday()))
    start = around - dt.timedelta(days=around.weekday() + 7 * weeks_before)
    end = start + dt.timedelta(weeks=weeks_before + weeks_after + 1)
    d = d[(d.week >= start) & (d.week < end)]
    t = d.pivot_table(index="week", columns="weekday", values="trips", aggfunc="sum")
    return t.reindex(columns=[x[:3] for x in DAYS]).reset_index().rename(columns={"week": "week of"})


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("system")
    ap.add_argument("--date", type=dt.date.fromisoformat)
    ap.add_argument("--zip")
    a = ap.parse_args()

    cfg = load_config(a.system)
    zpath = latest_zip(cfg["static_feed"]) if not a.zip else a.zip
    feed = load_feed(zpath)
    bbox = cfg.get("region_bbox")
    routes = region_routes(feed, bbox)
    excluded = sorted(set(feed["routes"].route_id) - routes)
    rshort = feed["routes"].set_index("route_id").route_short_name
    s = feed["stops"]
    region_stop_ids = set(s.loc[s.stop_lat.between(bbox[0], bbox[2]) & s.stop_lon.between(bbox[1], bbox[3]), "stop_id"]) if bbox else set(s.stop_id)

    daily = daily_trips(feed, routes)
    date = a.date or (dt.date.fromisoformat(str(cfg["analysis_date"])) if cfg.get("analysis_date") else pick_date(daily, dt.date.today()))
    table, meta = route_table(feed, routes, date, cfg.get("hub"), cfg.get("hub_buffer_m", 400))
    flags = quality_flags(feed, routes, date, region_stop_ids)
    roll = rolling_calendar_flag(feed)
    if roll:
        flags.insert(0, roll)
    weeks = weekly_table(daily, date)

    OUT = paths.metrics(a.system, "profile")
    OUT.mkdir(parents=True, exist_ok=True)
    table.to_csv(OUT / f"{a.system}_routes.csv", index=False)
    daily.to_csv(OUT / f"{a.system}_daily_trips.csv", index=False)

    lo, hi = service_range(feed)
    L = [f"# GTFS profile: {cfg.get('name', a.system)}", "",
         f"- Feed file: `{zpath.name if hasattr(zpath, 'name') else zpath}`",
         f"- Service range: {lo} to {hi}",
         f"- Whole feed: {len(feed['routes'])} routes, {len(feed['stops'])} stops, {len(feed['trips'])} trips, {feed['calendar'].shape[0] if 'calendar' in feed else 0} service calendars",
         f"- Study area: {len(routes)} routes, {len(region_stop_ids)} stops (bounding box {bbox})",
         f"- Excluded (stops outside study area): {', '.join(sorted(rshort[r] for r in excluded)) or 'none'}",
         f"- **Analysis date: {date} ({DAYS[date.weekday()].title()})**, {meta['active_trips']} trips in the study area",
         f"- Hub stops within {cfg.get('hub_buffer_m', 400)} m of {cfg.get('hub', {}).get('name', 'hub')}: {', '.join(meta['hub_stops']) or 'none'}",
         "", "## Data quality flags", ""] + [f"- {x}" for x in flags]
    L += ["", "## Scheduled trips per day around the analysis date", "",
          "Study-area trips. A drop marks a schedule change (end of term, holiday); a flat line far into the "
          "future is a rolled-forward projection, not a real plan.", "",
          weeks.to_markdown(index=False), ""]
    L += [f"## Routes on {date}", "", "Peak = departures from each route's usual first stop, 9:00-17:00. "
          "Implied buses = median trip time / median peak headway, rounded up (an estimate: the feed has no vehicle blocks).", "",
          table.drop(columns=["route_long_name"]).to_markdown(index=False), ""]
    L += ["## Stop sequence per route (most common pattern), to check against DOTS maps", ""]
    for r, p in meta["patterns"].items():
        extra = f" ({p['n_patterns']} patterns)" if p["n_patterns"] > 1 else ""
        L.append(f"- **{r}**{extra}: " + " → ".join(p["stops"]))
    (OUT / f"{a.system}_profile.md").write_text("\n".join(L) + "\n", encoding="utf-8")
    print("\n".join(L))


if __name__ == "__main__":
    main()
