"""Build the simulator's input data from public sources.

    .venv/Scripts/python engine/build/build_data.py            # writes data/systems/rutgers-nb/bundles/rutgers_data.js
    .venv/Scripts/python engine/build/build_data.py --finals 2026-12-15   # writes bundles/rutgers_data_finals.js:
        # the same students, but each one's trips that day go to their sections' final exams (SOC "finalExam")

Sources (all public, cached under data/systems/rutgers-nb/raw/):
  - TripShot GTFS (Transitland f-rutgers~nj): stops, trips, scheduled times      -> network
  - Rutgers Schedule of Classes API, Fall 2026 NB: sections and meeting times    -> class demand
  - Rutgers building list (ArcGIS "Completed_Rutgers_Building_List"): coordinates -> class locations
  - OpenStreetMap (Overpass): residence halls (floor area) and nearby housing      -> trip origins
  - inputs/campuses.geojson (T4): campus polygons

What it writes:
  network  : stops (campus), weekday trips for the included routes, inferred vehicle blocks,
             stop-to-stop scheduled link times (for building new routes in scenarios)
  places   : academic buildings, residence halls (weight = floor area), off-campus housing cells
  students : synthetic weekly timetables built from real sections; only the analysis weekday's
             meetings are exported (start, end, building)
Every number that is not read from a source is in PARAMS below and repeated in the output.
"""
from __future__ import annotations

import datetime as dt
import gzip
import hashlib
import json
import math
import random
import sys
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

import pandas as pd
from shapely.geometry import Point, Polygon, shape

import sys as _sys
from pathlib import Path as _Path
_sys.path[:0] = [str(_Path(__file__).resolve().parents[1]), str(_Path(__file__).resolve().parents[1] / "adapters" / "gtfs")]
import paths  # noqa: E402  (engine/paths.py: the only place that knows folders)
ROOT = paths.ROOT
from gtfs_io import active_services, latest_zip, load_config, load_feed  # noqa: E402

RAW = paths.raw()
OUT = paths.bundles()

PARAMS = {
    "analysis_date": "2026-12-09",           # fall teaching Wednesday; GTFS past Dec 22 is a projection
    "mode": "classes",                       # "classes" (a teaching day) or "finals" (--finals DATE: exams from SOC)
    "gtfs_zip": paths.system_config().get("gtfs_zip"),   # pinned in system.yaml so rebuilds match; --finals uses the newest zip
    "soc_year": 2026, "soc_term": 9,         # Schedule of Classes: term 9 = fall
    "routes": ["A", "B", "BL", "C", "EE", "F", "H", "LX", "REXB", "REXL"],  # weekday campus routes
    "excluded_stops": ["SoCam Apts (NB)", "SoCam Apts (SB)"],  # off-campus: buses pass, no demand
    "total_students": 46934,                 # rutgers.edu/about/by-the-numbers (NB, Fall 2025)
    # Headcount by school, Fall 2023: Rutgers 2024 Institutional Profile p.40 ("Headcount and FTE Enrollment by
    # Chancellor Reporting Area/Unit and School"). Keys are Schedule-of-Classes school codes of the units that teach
    # each group. Rows with one number are put in the group their FTE ratio implies (part-time heavy = graduate).
    # Only the shares are used; the total stays total_students.
    "school_headcount": {
        "U": {"01": 20817, "33": 5209, "14": 3901, "11": 3325, "77": 998, "30": 879, "07": 861, "37": 219, "10": 137},
        "G": {"16": 5226, "19": 1667, "15": 889, "17": 540, "31": 361, "34": 343, "18": 339, "38": 307, "08": 214},
    },
    # WebReg rule: 40 min between classes on different campuses, 30 min for College Ave-Downtown and Busch-Livingston,
    # no overrides. Sources: nbregistrar.rutgers.edu/undergrad/s26prereg.htm (updated 23 Mar 2026) and
    # sasundergrad.rutgers.edu/resources/faq/faq-detail/travel-conflict. Cook/Douglass is one SOC campus code (D/C).
    "travel_rule": {"default_min": 40, "pairs": {frozenset(("College Ave", "Downtown")): 30, frozenset(("Busch", "Livingston")): 30}},
    "credits_target": {"U": 15, "G": 9},     # ASSUMPTION - typical full-time load
    "year_shares": [0.25, 0.25, 0.25, 0.25], # ASSUMPTION - undergraduates split evenly over class years 1-4
    # ASSUMPTION - curriculum mix: chance a course slot is filled from [own major subject, rest of own school,
    # Core / 100-200-level course, any course], and the course-number band of major courses, per class year.
    "curriculum": {
        1: {"mix": [0.40, 0.15, 0.45, 0.00], "major_levels": (1, 2)},
        2: {"mix": [0.45, 0.15, 0.30, 0.10], "major_levels": (1, 3)},
        3: {"mix": [0.60, 0.15, 0.05, 0.20], "major_levels": (3, 4)},
        4: {"mix": [0.65, 0.15, 0.00, 0.20], "major_levels": (3, 4)},
        "G": {"mix": [0.80, 0.15, 0.00, 0.05], "major_levels": (5, 7)},
    },
    "seed": 20261209,
}


# ---------------------------------------------------------------- helpers
def fetch_json(url: str, cache: Path, post: dict | None = None, gz: bool = False):
    if cache.exists():
        op = gzip.open if gz else open
        with op(cache, "rt", encoding="utf-8") as f:
            return json.load(f)
    data = urllib.parse.urlencode(post).encode() if post else None
    req = urllib.request.Request(url, data=data, headers={"User-Agent": "rutgers-bus-study/0.1 (research)"})
    raw = urllib.request.urlopen(req, timeout=300).read()
    cache.parent.mkdir(parents=True, exist_ok=True)
    if gz:
        with gzip.open(cache, "wb") as f:
            f.write(raw)
    else:
        cache.write_bytes(raw)
    return json.loads(raw)


EXAM_RE = __import__("re").compile(r"(\d\d)/(\d\d)/(\d{4}) - (\d\d)(\d\d)\s*-\s*(\d\d)(\d\d) (AM|PM)")


def parse_exam(text):
    """SOC finalExam, e.g. '12/15/2026 - 0400 - 0700 PM' -> ('2026-12-15', 960, 1140). The AM/PM applies to the end
    time; the start is the latest reading that is before the end. None for 'No final exam', 'By Arrangement', etc."""
    m = EXAM_RE.match(text or "")
    if not m:
        return None
    mo, dd, yy, sh, sm, eh, em, ap = m.groups()
    end = int(eh) % 12 * 60 + int(em) + (720 if ap == "PM" else 0)
    start = int(sh) % 12 * 60 + int(sm)
    if start + 720 < end:
        start += 720
    return (f"{yy}-{mo}-{dd}", start, end)


def hhmm_to_min(s: str) -> int:
    return int(s[:2]) * 60 + int(s[2:])


def stable_rng(key: str) -> random.Random:
    return random.Random(int(hashlib.md5(key.encode()).hexdigest()[:12], 16))


def polygon_area_m2(coords) -> float:
    if len(coords) < 3:
        return 0.0
    lat0 = sum(c[1] for c in coords) / len(coords)
    kx, ky = 111_320 * math.cos(math.radians(lat0)), 110_540
    pts = [(x * kx, y * ky) for x, y in coords]
    return abs(sum(pts[i][0] * pts[i - 1][1] - pts[i - 1][0] * pts[i][1] for i in range(len(pts)))) / 2


# ---------------------------------------------------------------- campuses
def load_campuses():
    gj = json.loads(paths.inputs(None, "campuses.geojson").read_text())
    polys = {f["properties"]["name"]: shape(f["geometry"]) for f in gj["features"] if f["properties"]["kind"] == "campus"}
    return polys


YEAR_ELIGIBILITY = {
    "1ST YEAR ONLY": {1}, "SOPHOMORES ONLY": {2}, "JUNIORS ONLY": {3}, "SENIORS ONLY": {4},
    "JUNIORS AND SENIORS": {3, 4}, "ALL EXCEPT 1ST YEAR": {2, 3, 4}, "ALL EXCEPT SENIORS": {1, 2, 3},
}
SOC_CAMPUS = {"CAC": "College Ave", "BUS": "Busch", "LIV": "Livingston", "D/C": "Cook/Douglass", "DNB": "Downtown"}


def campus_of(lon, lat, polys) -> str:
    p = Point(lon, lat)
    for n, poly in polys.items():
        if poly.buffer(0.0015).contains(p):  # ~150 m tolerance for buildings on the edge
            return n
    return "Off-campus"


# ---------------------------------------------------------------- network
def build_network(cfg):
    pinned = RAW / "gtfs" / PARAMS["gtfs_zip"] if PARAMS.get("gtfs_zip") else None
    zpath = pinned if pinned and pinned.exists() else latest_zip(cfg["static_feed"])
    PARAMS["gtfs_zip"] = zpath.name
    feed = load_feed(zpath)
    date = dt.date.fromisoformat(PARAMS["analysis_date"])
    routes = feed["routes"][feed["routes"].route_short_name.isin(PARAMS["routes"])]
    trips = feed["trips"][feed["trips"].route_id.isin(routes.route_id) & feed["trips"].service_id.isin(active_services(feed, date))]
    st = feed["stop_times"][feed["stop_times"].trip_id.isin(trips.trip_id)]
    rshort = routes.set_index("route_id").route_short_name

    stops_csv = pd.read_csv(paths.inputs(None, "stops_campus.csv"), dtype={"stop_id": str})
    used = set(st.stop_id)
    stops = stops_csv[stops_csv.stop_id.isin(used)].reset_index(drop=True)
    sidx = {s: i for i, s in enumerate(stops.stop_id)}
    stop_list = [{"id": r.stop_id, "name": r.stop_name, "lat": round(r.lat, 6), "lon": round(r.lon, 6),
                  "campus": "Cook/Douglass" if r.campus_group == "Cook/Douglass" else r.campus,
                  "demand": r.stop_name not in PARAMS["excluded_stops"] and r.campus != "Off-campus"}
                 for r in stops.itertuples()]

    trip_list = []
    for tid, g in st.groupby("trip_id"):
        g = g.sort_values("stop_sequence")
        route = rshort[trips.set_index("trip_id").loc[tid, "route_id"]]
        trip_list.append({"id": tid, "route": route,
                          "stops": [sidx[s] for s in g.stop_id],
                          "arr": [int(x) for x in g.arr_s], "dep": [int(x) for x in g.dep_s],
                          "tp": [1 if x == "1" else 0 for x in g.timepoint]})
    trip_list.sort(key=lambda t: (t["route"], t["dep"][0]))

    # Infer vehicle blocks: the feed has no block_id. Chain each route's trips: a trip is run by the
    # vehicle that arrived earliest at its first stop and is free by its start (first-in, first-out).
    blocks = []
    for route in PARAMS["routes"]:
        free = []  # (free_at, stop, block_index)
        for t in [t for t in trip_list if t["route"] == route]:
            cand = [f for f in free if f[1] == t["stops"][0] and f[0] <= t["dep"][0]]
            if cand:
                f = min(cand)
                free.remove(f)
                b = f[2]
            else:
                b = len(blocks)
                blocks.append({"route": route, "trips": []})
            blocks[b]["trips"].append(trip_list.index(t))
            free.append((t["arr"][-1], t["stops"][-1], b))

    # Scheduled link times between consecutive stops (median over all trips): building blocks for new routes.
    links = defaultdict(list)
    for t in trip_list:
        for k in range(len(t["stops"]) - 1):
            links[(t["stops"][k], t["stops"][k + 1])].append(t["arr"][k + 1] - t["dep"][k])
    link_list = [{"from": a, "to": b, "sec": int(pd.Series(v).median()), "n": len(v)} for (a, b), v in links.items()]
    return {"date": PARAMS["analysis_date"], "stops": stop_list, "trips": trip_list, "blocks": blocks, "links": link_list}


# ---------------------------------------------------------------- places
# SOC building code -> Rutgers building number (official building list). Only codes whose name is
# unambiguous are mapped; each mapping is accepted only if the building lies on the SOC campus.
CODE_TO_BLDGNUM = {
    "TIL": "4146", "SEC": "3854", "SC": "3038", "HCK": "8311", "ARC": "3878", "BRR": "4181", "BE": "4145",
    "LSH": "4153", "MU": "3011", "ABW": "3198", "ABE": "3198", "HLL": "3752", "HH": "3119", "CSB": "3158",
    "RWH": "3913", "PHY": "3562", "FH": "3117", "EN": "3558", "RAB": "8303", "LOR": "8432", "PH": "3750",
    "CI": "3134", "CDL": "8840", "PAB": "3865", "FOR": "6347", "CA": "3121", "BME": "3893", "CCB": "3594",
    "COR": "3883", "BIO": "8304", "WL": "3556", "HC": "3197", "EE": "3859", "ARH": "8428", "VH": "3013",
    "MI": "3010", "WLT": "8419", "ED": "3037", "BL": "6005", "PSY": "3757", "JLB": "4163", "VD": "3016",
    "DAV": "8322", "TH": "6004", "WAK": "3573", "NUR": "3166", "ZAM": "3013", "BT": "6024", "MUS": "8310",
    "LSM": "3749", "SMH": "3570", "NJH": "3014", "GH": "3002", "AB": "3198", "SSW": "3009",
    "KLG": "8444", "LGM": "8321", "CRW": "8309", "VJM": "8439", "DL": "8313",
}
DOWNTOWN_DEFAULT = "3158"  # Civic Square Building


def build_places(campuses):
    blist = fetch_json("", RAW / "buildings" / "rutgers_building_list.json")
    nb = [b for b in blist if b["Region_ID"] == "NB" and b["City"] in ("New Brunswick", "Piscataway")
          and b["Lat"] and b["Long"] and b["Long"] < 0]
    by_num = {b["BldgNum"]: b for b in nb}
    academic = [b for b in nb if "Academic" in ((b["Category"] or "") + (b["Category_2"] or ""))]
    for b in academic:
        b["campus"] = campus_of(b["Long"], b["Lat"], campuses)

    # Residence halls: OSM dormitories inside campus polygons; weight = footprint x levels.
    q = ('[out:json][timeout:180];(way["building"~"dormitory|residential|apartments|house"](40.470,-74.485,40.535,-74.415););'
         'out tags geom;')
    osm = fetch_json("https://overpass-api.de/api/interpreter", RAW / "osm" / "housing_geom.json", post={"data": q})
    halls, offcampus = [], []
    for e in osm["elements"]:
        if e["type"] != "way" or "geometry" not in e:
            continue
        coords = [(g["lon"], g["lat"]) for g in e["geometry"]]
        area = polygon_area_m2(coords)
        lon = sum(c[0] for c in coords) / len(coords)
        lat = sum(c[1] for c in coords) / len(coords)
        tags = e.get("tags", {})
        campus = campus_of(lon, lat, campuses)
        lv = tags.get("building:levels")
        try:
            levels = float(lv) if lv else None
        except ValueError:
            levels = None
        rec = {"lat": round(lat, 6), "lon": round(lon, 6), "area": round(area), "levels": levels,
               "name": tags.get("name", ""), "campus": campus, "kind": tags.get("building")}
        if campus != "Off-campus" and tags.get("building") in ("dormitory", "apartments", "residential"):
            halls.append(rec)
        elif campus == "Off-campus":
            offcampus.append(rec)
    # Missing floor counts: use the median of tagged halls (documented in output).
    known = [h["levels"] for h in halls if h["levels"]]
    med_levels = float(pd.Series(known).median()) if known else 3.0
    for h in halls:
        h["floor_area"] = round(h["area"] * (h["levels"] or med_levels))
    # Off-campus housing: houses/apartments within 1.6 km of a campus stop at College Ave or Cook/Douglass,
    # aggregated to ~150 m grid cells weighted by footprint area.
    return academic, by_num, halls, offcampus, med_levels


# ---------------------------------------------------------------- students
def build_students(academic, by_num, campuses):
    soc = fetch_json(f"https://classes.rutgers.edu/soc/api/courses.json?year={PARAMS['soc_year']}&term={PARAMS['soc_term']}&campus=NB",
                     RAW / "soc" / f"courses_{PARAMS['soc_year']}_{PARAMS['soc_term']}_NB.json.gz", gz=True)
    day_letter = "MTWHFSU"[dt.date.fromisoformat(PARAMS["analysis_date"]).weekday()]

    # Building index: one entry per SOC building code (campus-checked) plus campus fallbacks.
    pools = defaultdict(list)
    for b in academic:
        pools[b["campus"]].append(b)
    buildings, bidx, mapping_report = [], {}, []

    def add_building(key, b, campus, how):
        bidx[key] = len(buildings)
        buildings.append({"key": key, "name": b["BldgName"], "lat": round(b["Lat"], 6), "lon": round(b["Long"], 6),
                          "campus": campus, "how": how})

    def building_for(code, soc_campus):
        key = f"{soc_campus}:{code}"
        if key in bidx:
            return bidx[key]
        campus = SOC_CAMPUS.get(soc_campus, "Off-campus")
        num = CODE_TO_BLDGNUM.get(code)
        if campus == "Downtown":
            b = by_num.get(num) or by_num[DOWNTOWN_DEFAULT]
            add_building(key, b, "Downtown", "code" if num in by_num else "downtown default")
        elif num and num in by_num and campus_of(by_num[num]["Long"], by_num[num]["Lat"], campuses) == campus:
            add_building(key, by_num[num], campus, "code")
        else:
            pool = pools.get(campus) or academic
            b = stable_rng(key).choice(pool)  # unknown code: a fixed academic building on the right campus
            add_building(key, b, campus, "campus fallback" + (" (code on wrong campus)" if num else ""))
        return bidx[key]

    # Sections with their weekly meetings
    courses = []
    for c in soc:
        level = c.get("level") or "U"
        credits = c.get("credits") or 3
        try:
            credits = float(credits)
        except (TypeError, ValueError):
            credits = 3.0
        secs = []
        for s in c["sections"]:
            mts = []
            online = True
            for m in s["meetingTimes"]:
                if m.get("startTimeMilitary") and m.get("meetingDay") and m.get("campusAbbrev") in SOC_CAMPUS:
                    online = False
                    mts.append((m["meetingDay"], hhmm_to_min(m["startTimeMilitary"]), hhmm_to_min(m["endTimeMilitary"]),
                                m.get("buildingCode") or "", m["campusAbbrev"]))
            elig = YEAR_ELIGIBILITY.get((s.get("sectionEligibility") or "").strip())
            maj = {m["code"] for m in s.get("majors") or [] if m.get("isMajorCode")}
            units = {m["code"] for m in s.get("majors") or [] if m.get("isUnitCode")}
            secs.append({"meet": mts, "online": online, "years": elig, "majors": maj, "units": units,
                         "exam": parse_exam(s.get("finalExam"))})
        try:
            num_level = int(str(c.get("courseNumber") or "0")[0])
        except ValueError:
            num_level = 0
        if secs:
            courses.append({"subject": c["subject"], "school": (c.get("school") or {}).get("code", ""),
                            "level": "G" if level == "G" else "U", "num": num_level, "core": bool(c.get("coreCodes")),
                            "credits": max(credits, 1.0), "sections": secs, "w": len(secs)})

    rng = random.Random(PARAMS["seed"])
    subj_name = {c["subject"]: c.get("subjectDescription", "") for c in soc}
    school_name = {(c.get("school") or {}).get("code", ""): (c.get("school") or {}).get("description", "") for c in soc}
    by_subj, by_school = defaultdict(list), defaultdict(list)
    for c in courses:
        by_subj[(c["level"], c["subject"])].append(c)
        by_school[(c["level"], c["school"])].append(c)
    all_pool = {L: [c for c in courses if c["level"] == L] for L in ("U", "G")}
    lower_pool = [c for c in all_pool["U"] if c["core"] or c["num"] in (1, 2)]   # Core and 100-200 level courses
    # Majors: within each school, subjects weighted by their upper-division sections (300-400 for undergraduates,
    # 500+ for graduate students), which is where a subject's own majors take classes.
    major_w = {L: defaultdict(Counter) for L in ("U", "G")}
    for c in courses:
        if (c["level"] == "U" and c["num"] in (3, 4)) or (c["level"] == "G" and c["num"] >= 5):
            major_w[c["level"]][c["school"]][c["subject"]] += c["w"]
    for L in ("U", "G"):
        for sch in PARAMS["school_headcount"][L]:
            if not major_w[L][sch]:
                for c in by_school[(L, sch)]:
                    major_w[L][sch][c["subject"]] += c["w"]

    def weighted(lst):
        return rng.choices(lst, weights=[c["w"] for c in lst])[0]

    def travel_min(c1, c2):
        if c1 == c2:
            return 0
        return PARAMS["travel_rule"]["pairs"].get(frozenset((c1, c2)), PARAMS["travel_rule"]["default_min"])

    def conflicts(sched, sec):
        # overlap, or too little travel time between campuses (WebReg will not register such a schedule)
        for d, a, b, _, c in sec["meet"]:
            for d2, a2, b2, _, c2 in sched:
                if d != d2:
                    continue
                gap = travel_min(SOC_CAMPUS.get(c, c), SOC_CAMPUS.get(c2, c2))
                if a < b2 + gap and a2 < b + gap:
                    return True
        return False

    def eligible(sec, st):
        if sec["years"] and st["year"] not in sec["years"]:
            return False
        if sec["majors"] or sec["units"]:
            return st["major"] in sec["majors"] or st["school"] in sec["units"]
        return True

    hc = PARAMS["school_headcount"]
    tot = {L: sum(hc[L].values()) for L in hc}
    n_u = round(PARAMS["total_students"] * tot["U"] / (tot["U"] + tot["G"]))
    students, enroll, exam_counts = [], Counter(), Counter()
    pairs = Counter()
    for i in range(PARAMS["total_students"]):
        L = "U" if i < n_u else "G"
        schools = list(hc[L])
        school = rng.choices(schools, weights=[hc[L][x] for x in schools])[0]
        subjects = list(major_w[L][school])
        major = rng.choices(subjects, weights=[major_w[L][school][x] for x in subjects])[0]
        year = rng.choices([1, 2, 3, 4], weights=PARAMS["year_shares"])[0] if L == "U" else "G"
        st = {"school": school, "major": major, "year": year}
        cur = PARAMS["curriculum"][year]
        lo, hi = cur["major_levels"]
        mp = by_subj[(L, major)]
        cpools = [
            [c for c in mp if lo <= c["num"] <= hi] or mp,
            [c for c in by_school[(L, school)] if c["subject"] != major],
            lower_pool if L == "U" else [],
            [c for c in all_pool[L] if L == "G" or c["num"] <= (2 if year == 1 else 4)],
        ]
        credits, sched, taken, tries, chosen = 0.0, [], set(), 0, []
        while credits < PARAMS["credits_target"][L] and tries < 80:
            tries += 1
            k = rng.choices(range(4), weights=cur["mix"])[0]
            if not cpools[k]:
                continue
            c = weighted(cpools[k])
            if id(c) in taken:
                continue
            secs = [x for x in c["sections"] if eligible(x, st)]
            if not secs:
                continue
            sec = rng.choice(secs)
            if conflicts(sched, sec):
                continue
            taken.add(id(c))
            sched += sec["meet"]
            chosen.append(sec)
            credits += c["credits"]
            enroll[id(sec)] += 1
        # hub = the campus where this student spends the most scheduled class time over the week
        mins = Counter()
        for d, a, b, code, camp in sched:
            mins[SOC_CAMPUS.get(camp, "Off-campus")] += b - a
        hub = mins.most_common(1)[0][0] if mins else ""
        if PARAMS["mode"] == "finals":
            # ASSUMPTION: the exam is in the building of the section's first listed meeting (rooms for exams are
            # not published in SOC). Sections with no in-person meeting have no building and are skipped.
            today = sorted((sec["exam"][1], sec["exam"][2], building_for(sec["meet"][0][3], sec["meet"][0][4]))
                           for sec in chosen if sec["exam"] and sec["exam"][0] == PARAMS["analysis_date"] and sec["meet"])
            # Two exams at overlapping times are a conflict; Rutgers moves one to a make-up time, so keep the earlier
            kept = []
            for x in today:
                if kept and x[0] < kept[-1][1]:
                    exam_counts["conflict_moved"] += 1
                    continue
                kept.append(x)
            today = kept
            exam_counts["today"] += len(today)
            exam_counts["students_with_exam"] += bool(today)
            for sec in chosen:
                exam_counts["kind:" + ("dated" if sec["exam"] else "none/arranged")] += 1
        else:
            today = sorted((a, b, building_for(code, camp)) for d, a, b, code, camp in sched if d == day_letter)
        for x, y in zip(today, today[1:]):
            cross = buildings[x[2]]["campus"] != buildings[y[2]]["campus"]
            pairs["all"] += 1; pairs["cross"] += cross
            if y[0] - x[1] <= 35:
                pairs["tight"] += 1; pairs["tight_cross"] += cross
        students.append({"L": L, "m": [list(x) for x in today], "hub": hub, "school": school, "major": major, "year": year})

    # Report: where each major's classes meet (all sections, all days), for the README and checks.
    camp_min = defaultdict(Counter)
    for c in courses:
        for sec in c["sections"]:
            for d, a, b, code, camp in sec["meet"]:
                camp_min[c["subject"]][SOC_CAMPUS.get(camp, "Off-campus")] += b - a
    rows = []
    maj_count = Counter(s["major"] for s in students)
    for subj, n in maj_count.most_common():
        tot_m = sum(camp_min[subj].values()) or 1
        top = camp_min[subj].most_common(1)[0] if camp_min[subj] else ("", 0)
        rows.append({"subject": subj, "name": subj_name.get(subj, ""), "simulated_students": n,
                     "hub_campus": top[0], "hub_share": round(top[1] / tot_m, 3),
                     **{f"share_{k}": round(v / tot_m, 3) for k, v in camp_min[subj].items()}})
    rep = paths.metrics()
    rep.mkdir(parents=True, exist_ok=True)
    pd.DataFrame(rows).to_csv(rep / "major_hubs.csv", index=False)
    school_hub = defaultdict(Counter)
    for s in students:
        school_hub[school_name.get(s["school"], s["school"])][s["hub"]] += 1
    pd.DataFrame(school_hub).T.fillna(0).astype(int).to_csv(rep / "school_hubs.csv")

    sizes = [n for n in enroll.values()]
    for b in buildings:
        mapping_report.append(b["how"])
    stats = {"mode": PARAMS["mode"], "date": PARAMS["analysis_date"], "exams": dict(exam_counts),
             "students": len(students), "undergraduates": n_u, "students_with_class_today": sum(1 for s in students if s["m"]),
             "meetings_today": sum(len(s["m"]) for s in students),
             "back_to_back_pairs_today": pairs["all"],
             "cross_campus_share": round(pairs["cross"] / max(1, pairs["all"]), 3),
             "tight_pairs_35min": pairs["tight"], "tight_cross_campus_share": round(pairs["tight_cross"] / max(1, pairs["tight"]), 3),
             "hub_campus_counts": dict(Counter(s["hub"] for s in students)),
             "section_size_median": float(pd.Series(sizes).median()), "section_size_p90": float(pd.Series(sizes).quantile(0.9)),
             "building_mapping": dict(Counter(mapping_report))}
    return buildings, students, stats


# ---------------------------------------------------------------- main
def main():
    args = sys.argv[1:]
    out_name = "rutgers_data.js"
    if args[:1] == ["--finals"]:
        PARAMS.update(mode="finals", analysis_date=args[1], gtfs_zip=None)
        out_name = "rutgers_data_finals.js"
    cfg = load_config("rutgers")
    campuses = load_campuses()
    print("network ...")
    network = build_network(cfg)
    print(f"  {len(network['stops'])} stops, {len(network['trips'])} trips, {len(network['blocks'])} inferred vehicles")
    print("places ...")
    academic, by_num, halls, offcampus, med_levels = build_places(campuses)
    print(f"  {len(academic)} academic buildings, {len(halls)} residence buildings (median levels {med_levels}), "
          f"{len(offcampus)} off-campus housing footprints")
    print("students ...")
    buildings, students, stats = build_students(academic, by_num, campuses)
    print("  ", stats)

    # Compact off-campus housing into grid cells (~150 m) to keep the file small.
    cells = defaultdict(float)
    for h in offcampus:
        cells[(round(h["lat"] / 0.00135), round(h["lon"] / 0.0018))] += h["area"]
    off_cells = [{"lat": round(k[0] * 0.00135, 5), "lon": round(k[1] * 0.0018, 5), "w": round(v)} for k, v in cells.items()]

    data = {
        "meta": {"built": dt.datetime.now().isoformat(timespec="seconds"), "params": json.loads(json.dumps({k: ({"default_min": v["default_min"], "pairs": {" / ".join(sorted(x)): m for x, m in v["pairs"].items()}} if k == "travel_rule" else v) for k, v in PARAMS.items()}, default=str)), "stats": stats,
                 "residence_median_levels": med_levels,
                 "sources": ["TripShot GTFS via Transitland f-rutgers~nj", "Rutgers Schedule of Classes API (Fall 2026, NB)",
                             "Rutgers building list (ArcGIS Completed_Rutgers_Building_List)", "OpenStreetMap via Overpass",
                             "rutgers.edu by-the-numbers (46,934 NB students)", "Rutgers 2024 Institutional Profile p.40 (Fall 2023 headcount by school)", "Rutgers Residence Life (16,000+ residents)"]},
        "network": network,
        "buildings": buildings,
        "halls": [{k: h[k] for k in ("name", "lat", "lon", "campus", "floor_area")} for h in halls],
        "offcampus": off_cells,
        "students": [[0 if s["L"] == "U" else 1, s["m"], s["hub"]] for s in students],
    }
    OUT.mkdir(parents=True, exist_ok=True)
    js = "// Generated by engine/build/build_data.py - do not edit\nvar RUTGERS_DATA = " + json.dumps(data, separators=(",", ":"), default=str) + ";\n" \
         "if (typeof module !== 'undefined') module.exports = RUTGERS_DATA;\n"
    (OUT / out_name).write_text(js, encoding="utf-8")
    print(f"wrote {(OUT / out_name).relative_to(ROOT).as_posix()} ({len(js)/1e6:.1f} MB)")


if __name__ == "__main__":
    main()
