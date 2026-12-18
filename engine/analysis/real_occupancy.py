"""How full the real buses are, hour by hour, from TripShot's occupancy_status in the logged positions.

    .venv/Scripts/python engine/analysis/real_occupancy.py                      # class weekdays 7-10 Dec 2026
    .venv/Scripts/python engine/analysis/real_occupancy.py 2026-12-07 2026-12-08

Writes observed/occupancy_by_hour.json: for each day and each hour (local time), the share of position reports of
buses in service (with a trip) in each occupancy_status, and how many reports there were. Every report is one bus at
one moment, about every 30 s, so a share is the share of bus-time in that state.

Used by engine/analysis/calibrate_bus_share.js. TripShot does not publish how it sets occupancy_status (passenger
counters or a driver's button) or its thresholds, so only FULL is read as a number: a bus that cannot take more riders.
"""
import gzip, csv, json, sys, collections, datetime as dt
from pathlib import Path as _Path
import sys as _sys
_sys.path[:0] = [str(_Path(__file__).resolve().parents[1])]
import paths  # noqa: E402  (engine/paths.py: the only place that knows folders)

DAYS = sys.argv[1:] or ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10"]
EST = dt.timezone(dt.timedelta(hours=-5))   # all logged days are in December: Eastern Standard Time
STATES = ["EMPTY", "MANY_SEATS_AVAILABLE", "FEW_SEATS_AVAILABLE", "STANDING_ROOM_ONLY", "CRUSHED_STANDING_ROOM_ONLY", "FULL", "NOT_ACCEPTING_PASSENGERS", "NONE"]

out = {"built": dt.datetime.now().isoformat(timespec="seconds"), "states": STATES, "days": {}}
for day in DAYS:
    f = paths.observed(None, "positions", f"{day}.csv.gz")
    if not f.exists():
        print("no log for", day); continue
    by_hour = collections.defaultdict(collections.Counter)
    with gzip.open(f, "rt", newline="") as fh:
        for r in csv.DictReader(fh):
            if not r["trip_id"]: continue                      # not in service
            t = dt.datetime.fromtimestamp(int(r["feed_ts"]), EST)
            if t.date().isoformat() != day: continue          # the log runs past midnight; keep the service day's own hours
            by_hour[t.hour][r["occupancy_status"] or "NONE"] += 1
    out["days"][day] = {str(h): {"reports": sum(c.values()), **{s: round(c[s] / sum(c.values()), 4) for s in STATES}} for h, c in sorted(by_hour.items())}
    full = sum(c["FULL"] for c in by_hour.values()) / max(1, sum(sum(c.values()) for c in by_hour.values()))
    print(f"{day}: {sum(sum(c.values()) for c in by_hour.values())} reports, FULL {100 * full:.2f}% of bus-time; at 3 pm {100 * by_hour[15]['FULL'] / max(1, sum(by_hour[15].values())):.1f}%")

p = paths.observed(None, "occupancy_by_hour.json")
p.write_text(json.dumps(out, indent=1))
print("wrote", p)
