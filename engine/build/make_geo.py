#!/usr/bin/env python3
"""Build bundles/geo_data.js for the 3D bus map from GTFS shapes.

Inputs (paths relative to the project root):
  raw/gtfs/<gtfs_zip from system.yaml>                  routes/trips/shapes
  bundles/story_data.js                                 STORY.replay.{stops,vehicleRoutes,ev}
  inputs/campuses.geojson                               campus polygons

Output:
  bundles/geo_data.js  ->  var GEO = {...};

Standard library only (zipfile, csv, json, math, re, io, collections, os).

Run from the project root:
  .venv/Scripts/python engine/build/make_geo.py
"""
import csv
import io
import json
import math
import os
import re
import sys
import zipfile
from collections import Counter, defaultdict

import sys as _sys
from pathlib import Path as _Path
_sys.path[:0] = [str(_Path(__file__).resolve().parents[1]), str(_Path(__file__).resolve().parents[1] / "adapters" / "gtfs")]
import paths  # noqa: E402  (engine/paths.py: the only place that knows folders)
ROOT = str(paths.ROOT)
GTFS_ZIP = str(paths.raw(None, "gtfs", paths.system_config()["gtfs_zip"]))   # pinned in system.yaml
STORY_JS = str(paths.bundles(None, "story_data.js"))
CAMPUS_GEOJSON = str(paths.inputs(None, "campuses.geojson"))
OUT_JS = str(paths.bundles(None, "geo_data.js"))

SHAPE_TOL_M = 2.0       # Douglas-Peucker tolerance
SNAP_WARN_M = 25.0      # snap distances above this are reported
MONO_SLACK_M = 10.0     # loop disambiguation: accept a monotone pick this much worse than nearest
ALONG_TOL_M = 1.0       # tolerance when checking the monotone ordering


def r1(v):
    return round(v, 1)


def read_story(path):
    with open(path, encoding="utf-8") as f:
        text = f.read()
    m = re.match(r"\s*var\s+STORY\s*=\s*", text)
    if not m:
        raise SystemExit("story_data.js: no 'var STORY =' prefix found")
    obj, _ = json.JSONDecoder().raw_decode(text, m.end())
    return obj


def gtfs_rows(zf, name):
    with zf.open(name) as f:
        text = io.TextIOWrapper(f, encoding="utf-8-sig", newline="")
        for row in csv.DictReader(text):
            yield row


def douglas_peucker(pts, tol):
    """Iterative Douglas-Peucker (no recursion limit). Distance is to the clamped segment."""
    n = len(pts)
    if n < 3:
        return list(pts)
    keep = [False] * n
    keep[0] = keep[-1] = True
    stack = [(0, n - 1)]
    while stack:
        a, b = stack.pop()
        if b <= a + 1:
            continue
        ax, ay = pts[a]
        bx, by = pts[b]
        dx, dy = bx - ax, by - ay
        l2 = dx * dx + dy * dy
        best_d, best_i = -1.0, -1
        for i in range(a + 1, b):
            px, py = pts[i]
            if l2 == 0:
                d = math.hypot(px - ax, py - ay)
            else:
                t = ((px - ax) * dx + (py - ay) * dy) / l2
                t = min(1.0, max(0.0, t))
                d = math.hypot(px - (ax + t * dx), py - (ay + t * dy))
            if d > best_d:
                best_d, best_i = d, i
        if best_d > tol:
            keep[best_i] = True
            stack.append((a, best_i))
            stack.append((best_i, b))
    return [p for p, k in zip(pts, keep) if k]


def build_segments(pts):
    segs = []
    cum = 0.0
    for i in range(len(pts) - 1):
        x1, y1 = pts[i]
        x2, y2 = pts[i + 1]
        seg_len = math.hypot(x2 - x1, y2 - y1)
        segs.append((x1, y1, x2 - x1, y2 - y1, seg_len, cum))
        cum += seg_len
    return segs, cum


def segment_hits(segs, px, py):
    """For each segment, (distance from point to segment, distance along polyline of that closest point)."""
    out = []
    for x1, y1, dx, dy, seg_len, c in segs:
        l2 = dx * dx + dy * dy
        if l2 == 0:
            t = 0.0
        else:
            t = ((px - x1) * dx + (py - y1) * dy) / l2
            t = min(1.0, max(0.0, t))
        qx, qy = x1 + t * dx, y1 + t * dy
        out.append((math.hypot(px - qx, py - qy), c + t * seg_len))
    return out


def place_stop(hits, prev_along):
    """Nearest projection; if the route passes the stop twice (loop), prefer the pass that
    keeps the visit order (along >= previous stop) when it is nearly as close."""
    g_d, g_a = min(hits)
    if prev_along is None:
        return g_d, g_a, False
    cands = [(d, a) for d, a in hits if a >= prev_along - ALONG_TOL_M]
    if cands:
        r_d, r_a = min(cands)
        if r_d <= g_d + MONO_SLACK_M and abs(r_a - g_a) > ALONG_TOL_M:
            return r_d, r_a, True
    return g_d, g_a, False


def dedupe_keep_first(seq):
    seen = set()
    out = []
    for s in seq:
        if s not in seen:
            seen.add(s)
            out.append(s)
    return out


def main():
    story = read_story(STORY_JS)
    replay = story["replay"]
    stops = replay["stops"]
    vroutes = replay["vehicleRoutes"]
    ev = replay["ev"]
    print(f"STORY: {len(stops)} stops, {len(vroutes)} vehicles, {len(ev)} events")

    # ---- projection (origin = mean of STORY stops) ----
    lat0 = sum(s["lat"] for s in stops) / len(stops)
    lon0 = sum(s["lon"] for s in stops) / len(stops)
    kx = 111320.0 * math.cos(math.radians(lat0))
    ky = 110540.0

    def proj(lat, lon):
        return (lon - lon0) * kx, (lat - lat0) * ky

    stop_xy = [proj(s["lat"], s["lon"]) for s in stops]
    print(f"origin lat0={lat0:.6f} lon0={lon0:.6f}")

    # ---- per-route stop visit sequences from ev ----
    by_vehicle = defaultdict(list)
    for i, row in enumerate(ev):
        v, si, arr, dep = row[0], row[1], row[2], row[3]
        by_vehicle[v].append((arr, dep, i, si))
    vehicle_seq = {}
    for v, evs in by_vehicle.items():
        evs.sort()
        vehicle_seq[v] = [si for _, _, _, si in evs]
    bad_v = [v for v in by_vehicle if v < 0 or v >= len(vroutes)]
    if bad_v:
        raise SystemExit(f"ev rows reference vehicles not in vehicleRoutes: {bad_v[:10]}")

    route_names = []
    route_vehicles = defaultdict(list)
    for v, name in enumerate(vroutes):
        if name not in route_vehicles:
            route_names.append(name)
        route_vehicles[name].append(v)

    route_seq = {}
    route_stops = {}
    for name in route_names:
        best = []
        stopset = set()
        for v in route_vehicles[name]:
            seq = vehicle_seq.get(v, [])
            stopset.update(seq)
            if len(seq) > len(best):
                best = seq
        route_seq[name] = dedupe_keep_first(best)
        route_stops[name] = stopset
    print(f"vehicleRoutes names: {', '.join(route_names)}")

    # ---- GTFS: resolve routes ----
    with zipfile.ZipFile(GTFS_ZIP) as zf:
        gtfs_routes = list(gtfs_rows(zf, "routes.txt"))
        by_short = defaultdict(list)
        by_long = defaultdict(list)
        by_id = {}
        for r in gtfs_routes:
            by_short[r["route_short_name"]].append(r["route_id"])
            by_long[r["route_long_name"]].append(r["route_id"])
            by_id[r["route_id"]] = r

        resolved = {}
        for name in route_names:
            if by_short.get(name):
                resolved[name] = (by_short[name], "route_short_name")
            elif by_long.get(name):
                resolved[name] = (by_long[name], "route_long_name")
            elif name in by_id:
                resolved[name] = ([name], "route_id")
            else:
                resolved[name] = ([], None)
                print(f"WARNING: route '{name}' not found in GTFS by short name, long name or id")
            if resolved[name][1] not in (None, "route_short_name") and resolved[name][0]:
                print(f"NOTE: route '{name}' matched by {resolved[name][1]} -> {resolved[name][0]}")

        rid_to_name = {}
        for name in route_names:
            for rid in resolved[name][0]:
                rid_to_name.setdefault(rid, name)

        # ---- trips -> main shape per route ----
        shape_counts = {name: Counter() for name in route_names}
        trip_totals = Counter()
        for t in gtfs_rows(zf, "trips.txt"):
            name = rid_to_name.get(t["route_id"])
            if name is None:
                continue
            trip_totals[name] += 1
            sid = t.get("shape_id", "")
            if sid:
                shape_counts[name][sid] += 1

        main_shape = {}
        for name in route_names:
            if not shape_counts[name]:
                continue
            sid, cnt = shape_counts[name].most_common(1)[0]
            main_shape[name] = sid
            ties = [s for s, c in shape_counts[name].items() if c == cnt]
            note = f" (tie with {len(ties) - 1} other)" if len(ties) > 1 else ""
            print(f"route {name:6s}: trips={trip_totals[name]:4d} shape variants={len(shape_counts[name])} "
                  f"main={sid} used by {cnt}{note}")

        needed = set(main_shape.values())
        shape_pts = defaultdict(list)
        for s in gtfs_rows(zf, "shapes.txt"):
            if s["shape_id"] in needed:
                shape_pts[s["shape_id"]].append(
                    (int(s["shape_pt_sequence"]), float(s["shape_pt_lat"]), float(s["shape_pt_lon"])))

    # ---- build route entries ----
    routes_out = {}
    warnings = []
    all_xy_for_bounds = []
    for name in route_names:
        if name not in main_shape:
            warnings.append(f"route '{name}' has no usable shape; omitted from routes")
            continue
        sid = main_shape[name]
        if sid not in shape_pts:
            warnings.append(f"route '{name}' shape {sid} not in shapes.txt; omitted from routes")
            continue
        pts_ll = sorted(shape_pts[sid])
        raw_xy = [proj(lat, lon) for _, lat, lon in pts_ll]
        simp = douglas_peucker(raw_xy, SHAPE_TOL_M)
        segs, total = build_segments(simp)

        stop_at = {}
        snap = {}
        disamb = 0
        prev_along = None
        placed_order = []
        for si in route_seq[name]:
            d, a, flag = place_stop(segment_hits(segs, *stop_xy[si]), prev_along)
            stop_at[si] = a
            snap[si] = d
            prev_along = a
            placed_order.append(si)
            disamb += int(flag)
        for si in sorted(route_stops[name] - set(placed_order)):
            d, a, _ = place_stop(segment_hits(segs, *stop_xy[si]), None)
            stop_at[si] = a
            snap[si] = d

        # Where the GTFS shape misses a stop the route serves by more than SNAP_WARN_M (e.g. REXL passes 54 m
        # from Livingston Student Center, stop 10029, which B, BL and LX reach exactly), add a spur from the
        # nearest point of the shape to the stop and back, so buses are drawn at the stop. Recorded in "spurs".
        spurs = []
        for si in sorted([s for s in snap if snap[s] > SNAP_WARN_M], key=lambda s: -stop_at[s]):
            a, d = stop_at[si], snap[si]
            cum, k, seg_len = 0.0, 1, 0.0
            for k in range(1, len(simp)):
                seg_len = math.dist(simp[k - 1], simp[k])
                if cum + seg_len >= a:
                    break
                cum += seg_len
            f = (a - cum) / seg_len if seg_len > 0 else 0.0
            p = (simp[k - 1][0] + (simp[k][0] - simp[k - 1][0]) * f, simp[k - 1][1] + (simp[k][1] - simp[k - 1][1]) * f)
            sx, sy = stop_xy[si]
            simp = simp[:k] + [p, (sx, sy), p] + simp[k:]
            for sj in stop_at:
                if sj != si and stop_at[sj] > a:
                    stop_at[sj] += 2 * d
            stop_at[si] = a + d
            spurs.append({"stop": si, "name": stops[si]["name"], "metres": r1(d)})
            warnings.append(f"route '{name}' stop {si} ({stops[si]['name']}): GTFS shape misses it by {d:.1f} m; spur added")
            snap[si] = 0.0
        if spurs:
            segs, total = build_segments(simp)

        worst_si = max(snap, key=lambda k: snap[k]) if snap else None
        worst = snap[worst_si] if snap else 0.0
        extra = f", {disamb} loop-disambiguated" if disamb else ""
        print(f"route {name:6s}: raw pts={len(raw_xy)} simplified={len(simp)} length={total:.1f} m "
              f"stops={len(snap)} worst snap={worst:.2f} m (stop {worst_si}){extra}")
        if disamb:
            warnings.append(f"route '{name}': {disamb} stop(s) placed on a later pass of a looping shape")
        for si, d in snap.items():
            if d > SNAP_WARN_M:  # only reachable if a spur could not be added
                warnings.append(f"route '{name}' stop {si} ({stops[si]['name']}) snaps {d:.1f} m > {SNAP_WARN_M} m")

        all_xy_for_bounds.extend(simp)
        routes_out[name] = {
            "shape": [[r1(x), r1(y)] for x, y in simp],
            "length": r1(total),
            "stopAt": {str(k): r1(v) for k, v in stop_at.items()},
            "snap": {str(k): r1(v) for k, v in snap.items()},
            "spurs": spurs,
        }

    # ---- campuses ----
    with open(CAMPUS_GEOJSON, encoding="utf-8") as f:
        gj = json.load(f)
    campuses = []
    for feat in gj.get("features", []):
        props = feat.get("properties") or {}
        geom = feat.get("geometry") or {}
        kind = props.get("kind", "campus")
        name = props.get("name") or props.get("campus") or "(unnamed)"
        if kind != "campus":
            print(f"skipping feature kind={kind!r} name={name!r} (not a campus polygon)")
            continue
        gtype = geom.get("type")
        if gtype == "Polygon":
            polys = [geom["coordinates"]]
        elif gtype == "MultiPolygon":
            polys = geom["coordinates"]
        else:
            print(f"skipping feature name={name!r} geometry={gtype}")
            continue
        rings = []
        for poly in polys:
            for ring in poly:
                rings.append([[r1(x), r1(y)] for x, y in (proj(lat, lon) for lon, lat in ring)])
        campuses.append({"name": name, "rings": rings})
        print(f"campus {name!r}: {gtype}, {len(rings)} ring(s)")
    if not os.path.exists(CAMPUS_GEOJSON):
        campuses = []

    # ---- bounds ----
    xs = [x for x, _ in stop_xy] + [x for x, _ in all_xy_for_bounds]
    ys = [y for _, y in stop_xy] + [y for _, y in all_xy_for_bounds]
    bounds = {"minX": r1(min(xs)), "maxX": r1(max(xs)), "minY": r1(min(ys)), "maxY": r1(max(ys))}

    stops_out = []
    for s, (x, y) in zip(stops, stop_xy):
        stops_out.append({"name": s["name"], "campus": s.get("campus"), "x": r1(x), "y": r1(y)})

    GEO = {
        "origin": {"lat": lat0, "lon": lon0},
        "stops": stops_out,
        "routes": routes_out,
        "campuses": campuses,
        "bounds": bounds,
    }

    js = ("var GEO = " + json.dumps(GEO, separators=(",", ":")) + ";\n"
          + 'if (typeof module !== "undefined") module.exports = GEO;\n')
    with open(OUT_JS, "w", encoding="utf-8", newline="\n") as f:
        f.write(js)
    print(f"wrote {OUT_JS} ({len(js.encode('utf-8'))} bytes)")
    print(f"routes written: {len(routes_out)}, campuses: {len(campuses)}, stops: {len(stops_out)}")
    for w in warnings:
        print("WARN:", w)
    return 0


if __name__ == "__main__":
    sys.exit(main())
