"""T4 - Campus and hub geometry.

    .venv/Scripts/python engine/adapters/places/campus_geometry.py rutgers-nb

Inputs (data/systems/<system>/system.yaml):
    osm_campuses          campus name -> OSM element ("way/123" or "relation/456")
    campus_split          a combined OSM area -> the campuses it is split into (by stop overrides)
    stop_campus_overrides stop name -> campus, for split areas and stops just off campus
    hub, hub_buffer_m     hub point and radius
Outputs:
    data/systems/<system>/inputs/campuses.geojson  campus polygons + hub buffer (WGS84)
    data/systems/<system>/inputs/stops_campus.csv  every study-area stop with its campus and how it was assigned
OSM downloads are cached in data/systems/<system>/raw/osm/.
"""
from __future__ import annotations

import json
import math
import sys
import time
import urllib.request

import pandas as pd
from shapely.geometry import LineString, Point, Polygon, mapping, shape
from shapely.ops import polygonize, unary_union
from shapely.ops import transform  # noqa: deprecated in shapely 2.1 but still correct for callables

import sys as _sys
from pathlib import Path as _Path
_sys.path[:0] = [str(_Path(__file__).resolve().parents[2]), str(_Path(__file__).resolve().parents[2] / "adapters" / "gtfs")]
import paths  # noqa: E402  (engine/paths.py: the only place that knows folders)
_SYSTEM = None   # set by main()
from gtfs_io import ROOT, latest_zip, load_config, load_feed, region_routes

NEAR_M = 300  # a stop this close to a campus polygon counts as on that campus


def osm_full(element: str) -> dict:
    """element like 'way/186352183'. Cached copy of the OSM API /full response."""
    OSM_DIR = paths.raw(_SYSTEM, "osm")
    OSM_DIR.mkdir(parents=True, exist_ok=True)
    cache = OSM_DIR / f"{element.replace('/', '_')}.json"
    if cache.exists():
        return json.loads(cache.read_text(encoding="utf-8"))
    url = f"https://api.openstreetmap.org/api/0.6/{element}/full.json"
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "rutgers-bus-study/0.1 (research)"})
            data = json.load(urllib.request.urlopen(req, timeout=120))
            cache.write_text(json.dumps(data), encoding="utf-8")
            time.sleep(1)  # be polite to the OSM API
            return data
        except Exception:
            if attempt == 3:
                raise
            time.sleep(5 * (attempt + 1))
    raise RuntimeError("unreachable")


def osm_polygon(element: str):
    kind, oid = element.split("/")
    oid = int(oid)
    elements = list(osm_full(element)["elements"])
    # /full does not expand child relations: fetch each one until every member is present.
    fetched = {oid} if kind == "relation" else set()
    while True:
        have = {(e["type"], e["id"]) for e in elements}
        missing = {m["ref"] for e in elements if e["type"] == "relation" for m in e["members"]
                   if m["type"] == "relation" and m["ref"] not in fetched
                   and not any(("way", mm["ref"]) in have for r in elements if r["type"] == "relation" and r["id"] == m["ref"] for mm in r["members"])}
        if not missing:
            break
        for rid in missing:
            elements += osm_full(f"relation/{rid}")["elements"]
            fetched.add(rid)
    nodes = {e["id"]: (e["lon"], e["lat"]) for e in elements if e["type"] == "node"}
    ways = {e["id"]: e for e in elements if e["type"] == "way"}
    rels = {e["id"]: e for e in elements if e["type"] == "relation"}

    def way_line(wid):
        return LineString([nodes[n] for n in ways[wid]["nodes"] if n in nodes])

    if kind == "way":
        return Polygon([nodes[n] for n in ways[oid]["nodes"]])

    lines, seen = [], set()

    def collect(rid):
        if rid in seen:
            return
        seen.add(rid)
        for m in rels[rid]["members"]:
            if m.get("role") not in ("outer", ""):
                continue
            if m["type"] == "way" and m["ref"] in ways:
                lines.append(way_line(m["ref"]))
            elif m["type"] == "relation" and m["ref"] in rels:
                collect(m["ref"])

    collect(oid)
    polys = list(polygonize(unary_union(lines)))
    if not polys:
        raise ValueError(f"Could not build a polygon for {element}")
    return unary_union(polys)


# Local metric projection (equirectangular around the study area): good to <1% over a few km.
def projector(lat0: float):
    kx, ky = 111_320 * math.cos(math.radians(lat0)), 110_540
    fwd = lambda x, y, z=None: (x * kx, y * ky)
    inv = lambda x, y, z=None: (x / kx, y / ky)
    return fwd, inv


def main(system: str):
    global _SYSTEM
    _SYSTEM = system
    cfg = load_config(system)
    feed = load_feed(latest_zip(cfg["static_feed"]))
    routes = region_routes(feed, cfg.get("region_bbox"))
    st = feed["stop_times"].merge(feed["trips"][["trip_id", "route_id"]], on="trip_id")
    stops = feed["stops"][feed["stops"].stop_id.isin(st[st.route_id.isin(routes)].stop_id)].copy()

    hub = cfg["hub"]
    if hub.get("stop_name"):
        hs = stops[stops.stop_name == hub["stop_name"]].iloc[0]
        hub["lat"], hub["lon"] = float(hs.stop_lat), float(hs.stop_lon)
    fwd, inv = projector(hub["lat"])

    campuses = {name: osm_polygon(el) for name, el in cfg["osm_campuses"].items()}
    campuses_m = {n: transform(fwd, p) for n, p in campuses.items()}
    overrides = cfg.get("stop_campus_overrides", {}) or {}
    split = cfg.get("campus_split", {}) or {}

    rows = []
    for _, s in stops.iterrows():
        pt = transform(fwd, Point(s.stop_lon, s.stop_lat))
        dists = {n: poly.distance(pt) for n, poly in campuses_m.items()}
        near, d = min(dists.items(), key=lambda kv: kv[1])
        osm_area = near if d <= NEAR_M else None
        if s.stop_name in overrides:
            campus, how = overrides[s.stop_name], "override"
        elif osm_area in split:
            sys.exit(f"Stop '{s.stop_name}' is in {osm_area}, which is split {split[osm_area]}: add it to stop_campus_overrides")
        elif osm_area:
            campus, how = osm_area, ("inside polygon" if d == 0 else f"within {NEAR_M} m")
        else:
            campus, how = "Off-campus", f"nearest campus {near} is {d:.0f} m away"
        group = next((k for k, v in split.items() if campus in v), campus)
        rows.append({"stop_id": s.stop_id, "stop_name": s.stop_name, "lat": s.stop_lat, "lon": s.stop_lon,
                     "campus": campus, "campus_group": group, "osm_area": osm_area or "", "assigned_by": how,
                     "dist_to_hub_m": round(Point(fwd(s.stop_lon, s.stop_lat)).distance(Point(fwd(hub["lon"], hub["lat"])))),
                     })
    table = pd.DataFrame(rows).sort_values(["campus", "stop_name"])

    out_dir = paths.inputs(system)
    out_dir.mkdir(parents=True, exist_ok=True)
    table.to_csv(out_dir / "stops_campus.csv", index=False)

    hub_buf = transform(inv, Point(fwd(hub["lon"], hub["lat"])).buffer(cfg.get("hub_buffer_m", 400), 64))
    feats = [{"type": "Feature", "properties": {"kind": "campus", "name": n, "osm": cfg["osm_campuses"][n],
                                                "area_km2": round(campuses_m[n].area / 1e6, 2)}, "geometry": mapping(p)}
             for n, p in campuses.items()]
    feats.append({"type": "Feature", "properties": {"kind": "hub_buffer", "name": hub["name"], "radius_m": cfg.get("hub_buffer_m", 400)},
                  "geometry": mapping(hub_buf)})
    feats.append({"type": "Feature", "properties": {"kind": "hub", "name": hub["name"]},
                  "geometry": mapping(Point(hub["lon"], hub["lat"]))})
    (out_dir / "campuses.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": feats}), encoding="utf-8")

    print(f"Campuses: " + ", ".join(f"{f['properties']['name']} ({f['properties']['area_km2']} km²)" for f in feats if f["properties"]["kind"] == "campus"))
    print(f"Hub: {hub['name']} at {hub['lat']:.5f}, {hub['lon']:.5f}, buffer {cfg.get('hub_buffer_m', 400)} m")
    print(table.drop(columns=["lat", "lon", "stop_id"]).to_string(index=False))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "rutgers")
