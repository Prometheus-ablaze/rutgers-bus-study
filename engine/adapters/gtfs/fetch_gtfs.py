"""T2 - Transitland feed downloader (standard library only).

Usage (run from the repo root):
    python engine/adapters/gtfs/fetch_gtfs.py check                 # verify the API key works
    python engine/adapters/gtfs/fetch_gtfs.py download f-rutgers~nj # latest static GTFS zip -> data/systems/<system>/raw/gtfs/
    python engine/adapters/gtfs/fetch_gtfs.py rt-urls f-rutgers~nj~rt   # print live GTFS-RT endpoints
    python engine/adapters/gtfs/fetch_gtfs.py search "Chapel Hill"  # find a comparator's feed id
    python engine/adapters/gtfs/fetch_gtfs.py all                   # download every feed in data/systems/*/system.yaml

The key comes from the TRANSITLAND_API_KEY environment variable, or from a
.env file in the repo root. It is sent only in a request header, never in a URL.
"""
from __future__ import annotations

import datetime as dt
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

API = "https://transit.land/api/v2/rest"
import sys as _sys
from pathlib import Path as _Path
_sys.path[:0] = [str(_Path(__file__).resolve().parents[2]), str(_Path(__file__).resolve().parents[2] / "adapters" / "gtfs")]
import paths  # noqa: E402  (engine/paths.py: the only place that knows folders)
ROOT = paths.ROOT


def gtfs_dir(feed_id: str) -> Path:
    """raw/gtfs/ of the system whose system.yaml names this feed."""
    system = paths.system_for_feed(feed_id)
    if not system:
        sys.exit(f"{feed_id} is not the static_feed of any data/systems/*/system.yaml. Create the system folder and its system.yaml first.")
    d = paths.raw(system, "gtfs")
    d.mkdir(parents=True, exist_ok=True)
    return d


def api_key() -> str:
    key = os.environ.get("TRANSITLAND_API_KEY")
    env = paths.ENV_FILE
    if not key and env.exists():
        for line in env.read_text(encoding="utf-8").splitlines():
            if line.strip().startswith("TRANSITLAND_API_KEY="):
                key = line.split("=", 1)[1].strip().strip('"').strip("'")
    if not key or key == "your-key-here":
        sys.exit("No API key. Put TRANSITLAND_API_KEY=... in .env (see .env.example).")
    return key


def request(path: str, params: dict | None = None, retries: int = 4, exit_on_error: bool = True) -> bytes:
    url = f"{API}/{path}"
    if params:
        url += "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"apikey": api_key(), "User-Agent": "rutgers-bus-study/0.1"})
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503, 504) and attempt < retries - 1:
                time.sleep(2 ** attempt * 2)
                continue
            if not exit_on_error:
                raise
            body = e.read()[:300].decode("utf-8", "replace")
            sys.exit(f"HTTP {e.code} for {path}: {body}")
        except urllib.error.URLError as e:
            if attempt < retries - 1:
                time.sleep(2 ** attempt * 2)
                continue
            sys.exit(f"Network error for {path}: {e.reason}")
    raise RuntimeError("unreachable")


def get_json(path: str, params: dict | None = None) -> dict:
    return json.loads(request(path, params))


def feed_info(feed_id: str) -> dict:
    feeds = get_json(f"feeds/{urllib.parse.quote(feed_id, safe='')}").get("feeds", [])
    if not feeds:
        sys.exit(f"Feed {feed_id} not found")
    return feeds[0]


def latest_version(feed_id: str) -> dict:
    fvs = get_json(f"feeds/{urllib.parse.quote(feed_id, safe='')}/feed_versions", {"limit": 1}).get("feed_versions", [])
    return fvs[0] if fvs else {}


def content_hash(zip_bytes: bytes) -> str:
    """SHA-1 of the files inside the zip, in name order. Stable even when the
    operator rebuilds the zip (new timestamps) with unchanged contents."""
    h = hashlib.sha1()
    with zipfile.ZipFile(io.BytesIO(zip_bytes)) as z:
        for name in sorted(z.namelist()):
            h.update(name.encode())
            h.update(z.read(name))
    return h.hexdigest()


def download(feed_id: str) -> Path:
    fv = latest_version(feed_id)
    sha = fv.get("sha1", "unknown")
    safe = re.sub(r"[^A-Za-z0-9_-]+", "_", feed_id)
    GTFS_DIR.mkdir(parents=True, exist_ok=True)
    source = "transitland"
    try:
        data = request(f"feeds/{urllib.parse.quote(feed_id, safe='')}/download_latest_feed_version", exit_on_error=False)
    except urllib.error.HTTPError as e:
        # Free keys cannot re-download some feeds; fall back to the operator's own published URL.
        src = feed_info(feed_id).get("urls", {}).get("static_current")
        if not src:
            sys.exit(f"{feed_id}: Transitland refused (HTTP {e.code}) and no operator URL is listed.")
        print(f"Transitland refused (HTTP {e.code}); fetching from operator URL {src}")
        try:
            with urllib.request.urlopen(urllib.request.Request(src, headers={"User-Agent": "rutgers-bus-study/0.1"}), timeout=120) as r:
                data = r.read()
        except urllib.error.URLError as ue:
            if "CERTIFICATE" not in str(ue.reason).upper():
                raise
            # Some servers omit an intermediate certificate. curl on Windows uses the OS store, which
            # fetches it; certificate checking stays on.
            print("Python could not verify the certificate chain; retrying with curl (verification on)")
            data = subprocess.run(["curl", "-sS", "-L", "--fail", "--max-time", "300", src],
                                  check=True, capture_output=True).stdout
        source = src
    if data[:2] != b"PK":
        sys.exit(f"{feed_id}: response is not a zip. Download it manually from https://www.transit.land/feeds/{feed_id}")
    file_sha = content_hash(data)
    GTFS_DIR = gtfs_dir(feed_id)
    existing = sorted(GTFS_DIR.glob(f"{safe}_*_{file_sha[:8]}.zip"))
    if existing:
        print(f"Already have this feed version: {existing[-1].name}")
        return existing[-1]
    out = GTFS_DIR / f"{safe}_{dt.date.today().isoformat()}_{file_sha[:8]}.zip"
    out.write_bytes(data)
    entry = {
        "feed_id": feed_id, "file": out.name, "source": source, "content_sha1": file_sha, "transitland_sha1": sha, "fetched_at": fv.get("fetched_at"),
        "earliest_service": fv.get("earliest_calendar_date"), "latest_service": fv.get("latest_calendar_date"),
        "downloaded_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "bytes": len(data),
    }
    with (GTFS_DIR / "download_log.jsonl").open("a", encoding="utf-8") as f:
        f.write(json.dumps(entry) + "\n")
    print(f"Saved {out.name} ({len(data)/1e6:.1f} MB), service {entry['earliest_service']} to {entry['latest_service']}")
    return out


def rt_urls(feed_id: str) -> dict:
    urls = feed_info(feed_id).get("urls", {})
    rt = {k: v for k, v in urls.items() if k.startswith("realtime") and v}
    for k, v in rt.items():
        print(f"{k}: {v}")
    if not rt:
        print("No realtime URLs listed:", json.dumps(urls, indent=2))
    return rt


def search(term: str) -> None:
    res = get_json("operators", {"search": term, "limit": 20}).get("operators", [])
    if not res:
        print("No operators found")
    for op in res:
        feeds = ", ".join(f["onestop_id"] for f in op.get("feeds", []) if f.get("onestop_id"))
        print(f"{op.get('onestop_id'):45} {op.get('name', '')[:40]:40} feeds: {feeds}")


def config_feeds() -> list[str]:
    feeds = []
    for y in sorted(paths.SYSTEMS.glob("*/system.yaml")):   # read as text, so PyYAML is not needed here
        feeds += re.findall(r"^static_feed:\s*(\S+)", y.read_text(encoding="utf-8"), re.M)
    return feeds


def main(argv: list[str]) -> None:
    if not argv:
        sys.exit(__doc__)
    cmd, args = argv[0], argv[1:]
    if cmd == "check":
        info = feed_info("f-rutgers~nj")
        print("Key works. Rutgers feed:", info.get("onestop_id"), "| URL:", info.get("urls", {}).get("static_current"))
        fv = latest_version("f-rutgers~nj")
        print("Latest version fetched", fv.get("fetched_at"), "service", fv.get("earliest_calendar_date"), "to", fv.get("latest_calendar_date"))
    elif cmd == "download":
        for f in args or ["f-rutgers~nj"]:
            download(f)
    elif cmd == "rt-urls":
        rt_urls(args[0] if args else "f-rutgers~nj~rt")
    elif cmd == "search":
        search(" ".join(args))
    elif cmd == "all":
        for f in config_feeds():
            download(f)
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
