"""Shared GTFS helpers used by T3, T5, T9, T12 and T13.

Everything is read as text, then times are converted to seconds after midnight
(GTFS times can pass 24:00:00 for late-night service).
"""
from __future__ import annotations

import datetime as dt
import math
import zipfile
from pathlib import Path

import pandas as pd
import yaml

import sys as _sys
from pathlib import Path as _Path
_sys.path[:0] = [str(_Path(__file__).resolve().parents[2]), str(_Path(__file__).resolve().parents[2] / "adapters" / "gtfs")]
import paths  # noqa: E402  (engine/paths.py: the only place that knows folders)
ROOT = paths.ROOT
FILES = ["agency", "routes", "stops", "trips", "stop_times", "calendar", "calendar_dates", "frequencies", "shapes", "feed_info"]
DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]


def load_config(system: str) -> dict:
    """data/systems/<system>/system.yaml (the short key "rutgers" also works)."""
    return paths.system_config(system)


def latest_zip(feed_id: str) -> Path:
    safe = "".join(c if c.isalnum() or c in "_-" else "_" for c in feed_id)
    zips = sorted(paths.find_gtfs_zips(safe), key=lambda p: p.stat().st_mtime)
    if not zips:
        raise FileNotFoundError(f"No GTFS zip for {feed_id}; run engine/adapters/gtfs/fetch_gtfs.py download {feed_id}")
    return zips[-1]


def to_seconds(s: pd.Series) -> pd.Series:
    parts = s.fillna("").str.strip().str.split(":", expand=True)
    if parts.shape[1] < 3:
        return pd.Series(pd.NA, index=s.index, dtype="Int64")
    num = parts.apply(pd.to_numeric, errors="coerce")
    return (num[0] * 3600 + num[1] * 60 + num[2]).astype("Int64")


def hhmm(sec) -> str:
    if sec is None or pd.isna(sec):
        return ""
    sec = int(sec)
    return f"{sec // 3600:02d}:{sec % 3600 // 60:02d}"


def load_feed(path: Path, with_shapes: bool = False) -> dict[str, pd.DataFrame]:
    feed: dict[str, pd.DataFrame] = {}
    with zipfile.ZipFile(path) as z:
        names = set(z.namelist())
        for f in FILES:
            if f == "shapes" and not with_shapes:
                continue
            if f"{f}.txt" in names:
                feed[f] = pd.read_csv(z.open(f"{f}.txt"), dtype=str, keep_default_na=False, encoding="utf-8-sig")
    st = feed["stop_times"]
    st["arr_s"] = to_seconds(st["arrival_time"])
    st["dep_s"] = to_seconds(st["departure_time"])
    st["stop_sequence"] = pd.to_numeric(st["stop_sequence"])
    feed["stop_times"] = st.sort_values(["trip_id", "stop_sequence"]).reset_index(drop=True)
    for c in ("stop_lat", "stop_lon"):
        feed["stops"][c] = pd.to_numeric(feed["stops"][c])
    return feed


def active_services(feed: dict, date: dt.date) -> set[str]:
    """Service ids running on a date: calendar.txt weekday pattern, then calendar_dates add/remove."""
    ds = date.strftime("%Y%m%d")
    active: set[str] = set()
    cal = feed.get("calendar")
    if cal is not None and len(cal):
        day = DAYS[date.weekday()]
        m = (cal[day] == "1") & (cal["start_date"] <= ds) & (cal["end_date"] >= ds)
        active |= set(cal.loc[m, "service_id"])
    cd = feed.get("calendar_dates")
    if cd is not None and len(cd):
        today = cd[cd["date"] == ds]
        active |= set(today.loc[today["exception_type"] == "1", "service_id"])
        active -= set(today.loc[today["exception_type"] == "2", "service_id"])
    return active


def service_range(feed: dict) -> tuple[dt.date, dt.date]:
    dates = []
    if "calendar" in feed and len(feed["calendar"]):
        dates += list(feed["calendar"]["start_date"]) + list(feed["calendar"]["end_date"])
    if "calendar_dates" in feed and len(feed["calendar_dates"]):
        dates += list(feed["calendar_dates"]["date"])
    d = sorted(dates)
    p = lambda s: dt.datetime.strptime(s, "%Y%m%d").date()
    return p(d[0]), p(d[-1])


def haversine_m(lat1, lon1, lat2, lon2):
    r = 6_371_000
    p1, p2 = map(math.radians, (lat1, lat2))
    dphi, dl = math.radians(lat2 - lat1), math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def region_routes(feed: dict, bbox: list[float] | None) -> set[str]:
    """Routes whose every stop lies inside bbox = [min_lat, min_lon, max_lat, max_lon]."""
    if not bbox:
        return set(feed["routes"]["route_id"])
    s = feed["stops"]
    inside = set(s.loc[s.stop_lat.between(bbox[0], bbox[2]) & s.stop_lon.between(bbox[1], bbox[3]), "stop_id"])
    rs = feed["stop_times"][["trip_id", "stop_id"]].merge(feed["trips"][["trip_id", "route_id"]], on="trip_id")
    outside = set(rs.loc[~rs.stop_id.isin(inside), "route_id"])
    return set(feed["routes"]["route_id"]) - outside
