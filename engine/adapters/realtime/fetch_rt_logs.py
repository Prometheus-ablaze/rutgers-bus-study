"""Download logged bus positions from the Cloudflare logger (rt-logger/) and decode them.

    python engine/adapters/realtime/fetch_rt_logs.py 2026-12-07                 # one day (New York time)
    python engine/adapters/realtime/fetch_rt_logs.py 2026-12-07 2026-12-11      # a range, inclusive
    python engine/adapters/realtime/fetch_rt_logs.py --decode-file some.bin     # decode a saved export without downloading

Needs in .env (git-ignored):  RT_LOGGER_URL=https://rutgers-rt-logger.<you>.workers.dev
                              RT_EXPORT_TOKEN=<the token you gave `wrangler secret put EXPORT_TOKEN`>
Writes data/systems/<system>/raw/rt/<date>.bin (raw export) and observed/positions/<date>.csv.gz, one row per vehicle per snapshot.
"""
from __future__ import annotations

import csv
import datetime as dt
import gzip
import os
import struct
import sys
import urllib.request
from pathlib import Path
from zoneinfo import ZoneInfo

from google.transit import gtfs_realtime_pb2

import sys as _sys
from pathlib import Path as _Path
_sys.path[:0] = [str(_Path(__file__).resolve().parents[2]), str(_Path(__file__).resolve().parents[2] / "adapters" / "gtfs")]
import paths  # noqa: E402  (engine/paths.py: the only place that knows folders)
ROOT = paths.ROOT
RAW = paths.raw(None, "rt")
OUT = paths.observed(None, "positions")
NY = ZoneInfo("America/New_York")
FIELDS = ["fetched_at_ms", "feed_ts", "vehicle_id", "vehicle_label", "trip_id", "route_id", "start_time",
          "lat", "lon", "bearing", "speed_mps", "position_ts", "stop_id", "current_status", "occupancy_status"]


def env(name: str) -> str:
    if os.environ.get(name):
        return os.environ[name]
    p = paths.ENV_FILE
    if p.exists():
        for line in p.read_text(encoding="utf-8").splitlines():
            if line.startswith(name + "="):
                return line.split("=", 1)[1].strip()
    sys.exit(f"Set {name} in .env (see the docstring at the top of this file).")


def frames(buf: bytes):
    o = 0
    while o + 16 <= len(buf):
        at, status, n = struct.unpack(">QiI", buf[o:o + 16])
        yield at, status, buf[o + 16:o + 16 + n]
        o += 16 + n


def decode(buf: bytes):
    for at, status, raw in frames(buf):
        if status != 200 or not raw:
            continue
        feed = gtfs_realtime_pb2.FeedMessage()
        try:
            feed.ParseFromString(raw)
        except Exception:
            continue
        for ent in feed.entity:
            if not ent.HasField("vehicle"):
                continue
            v = ent.vehicle
            yield [at, feed.header.timestamp, v.vehicle.id, v.vehicle.label, v.trip.trip_id, v.trip.route_id,
                   v.trip.start_time, v.position.latitude, v.position.longitude, v.position.bearing,
                   v.position.speed, v.timestamp, v.stop_id,
                   gtfs_realtime_pb2.VehiclePosition.VehicleStopStatus.Name(v.current_status) if v.HasField("current_status") else "",
                   # TripShot sends a coarse load category (EMPTY ... FULL) for every bus; see docs/occupancy_plan.md
                   gtfs_realtime_pb2.VehiclePosition.OccupancyStatus.Name(v.occupancy_status) if v.HasField("occupancy_status") else ""]


def write_csv(rows, path: Path) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    n = 0
    with gzip.open(path, "wt", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(FIELDS)
        for r in rows:
            w.writerow(r); n += 1
    return n


def download_day(day: dt.date, url: str, token: str) -> bytes:
    start = dt.datetime.combine(day, dt.time(0), NY)
    chunks = []
    for h in range(24):
        a = int((start + dt.timedelta(hours=h)).timestamp() * 1000)
        b = a + 3600 * 1000
        req = urllib.request.Request(f"{url.rstrip('/')}/export?from={a}&to={b}",
                                     headers={"Authorization": f"Bearer {token}", "User-Agent": "rutgers-bus-study"})
        with urllib.request.urlopen(req, timeout=60) as r:
            chunks.append(r.read())
    return b"".join(chunks)


def main(argv):
    if argv[:1] == ["--decode-file"]:
        buf = Path(argv[1]).read_bytes()
        rows = list(decode(buf))
        print(f"{sum(1 for _ in frames(buf))} snapshots, {len(rows)} vehicle positions")
        for r in rows[:5]:
            print(dict(zip(FIELDS, r)))
        return
    if not argv:
        sys.exit(__doc__)
    d0 = dt.date.fromisoformat(argv[0])
    d1 = dt.date.fromisoformat(argv[1]) if len(argv) > 1 else d0
    url, token = env("RT_LOGGER_URL"), env("RT_EXPORT_TOKEN")
    day = d0
    while day <= d1:
        buf = download_day(day, url, token)
        RAW.mkdir(parents=True, exist_ok=True)
        (RAW / f"{day}.bin").write_bytes(buf)
        snaps = sum(1 for _ in frames(buf))
        n = write_csv(decode(buf), OUT / f"{day}.csv.gz")
        print(f"{day}: {snaps} snapshots, {n} vehicle positions -> {(OUT / f"{day}.csv.gz").relative_to(ROOT).as_posix()}")
        day += dt.timedelta(days=1)


if __name__ == "__main__":
    main(sys.argv[1:])
