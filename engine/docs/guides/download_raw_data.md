# Guide: download the large raw files

For an AI agent or a person setting up a fresh copy of this repository. The raw downloads (about 24 MB) are git-ignored, so a fresh clone has none of them. Follow the steps in order, run every command from the repo root, and finish with the check in step 8.

What you get back is exactly what the project was built from, except where a source has changed since (noted per step).

## 0. Rules for whoever runs this

- **Ask the user before each download.** State the file name, the source and the expected size (they are listed below). Downloads need the user's explicit OK.
- **Never print, paste or read aloud** the contents of `.env`. Scripts read keys from it themselves. If a key is missing, tell the user which variable name is missing and let them add it.
- Downloads go only into `data/systems/<system>/raw/`. Never edit a file in `raw/` after it is downloaded.
- Do not commit anything in `raw/` (it is git-ignored on purpose).
- Each system's `raw/manifest.json` lists every file with its size, SHA-256, source and the command that fetches it. It is the checklist: step 8 compares the disk against it.

## 1. Set up

```
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt      (Windows; on macOS/Linux use .venv/bin/python)
```

Create `.env` at the repo root if it does not exist (the user fills in the values; never ask them to paste the values into chat):

| Variable | Needed for | Where the user gets it |
|---|---|---|
| `TRANSITLAND_API_KEY` | step 2 (GTFS zips) | free key from https://www.transit.land/ (account → API keys) |
| `RT_LOGGER_URL` | step 7 (real bus positions) | the address of the user's own Cloudflare Worker in `engine/collectors/rt-logger/` |
| `RT_EXPORT_TOKEN` | step 7 | the export token the user set with `wrangler secret put EXPORT_TOKEN` |

Steps 3–6 need no keys.

## 2. GTFS timetables (all systems), 20 MB

Command (one feed, or all feeds named in every `system.yaml`):

```
.venv/Scripts/python engine/adapters/gtfs/fetch_gtfs.py download f-rutgers~nj
.venv/Scripts/python engine/adapters/gtfs/fetch_gtfs.py all
```

How it works: asks Transitland for the latest feed version; if Transitland refuses (it did for every feed in Dec 2026), falls back to the operator's own URL from Transitland's feed record. Each zip is saved as `<feed id with ~ → _>_<download date>_<hash>.zip` in the system's `raw/gtfs/`, and a line is added to `raw/gtfs/download_log.jsonl`. A zip whose content is already on disk is not saved twice.

| System | Feed id | Operator URL used | File the project was built from | Bytes |
|---|---|---|---|---:|
| rutgers-nb | `f-rutgers~nj` | https://rutgers.tripshot.com/v1/gtfs.zip | `f-rutgers_nj_2026-12-03_d8ac8756.zip` (pinned; the simulation uses this one) | 7,788,384 |
| rutgers-nb | `f-rutgers~nj` | same | `f-rutgers_nj_2026-12-05_32d23c35.zip` (newer; used by `compare_rt.py`) | 7,788,146 |
| michigan | `f-dps2w-universityofmichigantransitservices` | https://webapps.fo.umich.edu/transit_uploads/google_transit.zip | `f-dps2w-universityofmichigantransitservices_2026-12-03_ee556a64.zip` | 1,120,764 |
| minnesota | `f-9zvxy-universityofminnesota` | https://data.peaktransit.com/staticgtfs/88/gtfs.zip | `f-9zvxy-universityofminnesota_2026-12-03_a39fcb4b.zip` | 112,438 |
| uga | `f-uga~ga~us` | https://passio3.com/uga/passioTransit/gtfs/google_transit.zip | `f-uga_ga_us_2026-12-03_931e282b.zip` | 203,123 |
| ncsu | `f-dq259-ncsu~wolfline~nc~us` | https://passio3.com/ncstateuni/passioTransit/gtfs/google_transit.zip | `f-dq259-ncsu_wolfline_nc_us_2026-12-03_56fac797.zip` | 237,457 |
| davis | `f-9qc7-unitransdavis` | https://unitrans.ucdavis.edu/media/gtfs/Unitrans_GTFS.zip | `f-9qc7-unitransdavis_2026-12-03_f3ddbf26.zip` | 411,707 |
| chapelhill | `f-dnru-chapel~hill~transit~nc~us` | http://mychtransit.org/gtfs | `f-dnru-chapel_hill_transit_nc_us_2026-12-03_0ce5fbb1.zip` | 602,972 |
| pennstate | `f-dr28-wwwcatabuscom` | https://catabus.com/wp-content/uploads/google_transit.zip | `f-dr28-wwwcatabuscom_2026-12-03_01e43868.zip` | 1,045,607 |
| tamu | `f-tamu~tx~us` | https://transport.tamu.edu/webFS/gtfs/google_transit.zip | `f-tamu_tx_us_2026-12-03_b97a8df9.zip` | 1,086,421 |

**Important: the pinned Rutgers zip.** The simulation, the 3D map geometry and every published number come from the 3 Dec 2026 Rutgers feed. A download today gets a newer feed with a new date and hash. To reproduce the published results exactly you need the original file; a newer feed works, but results will differ wherever the timetable changed. If you only have a newer feed, set `gtfs_zip` in `data/systems/rutgers-nb/system.yaml` to its file name and tell the user the results will be rebuilt from a different timetable.

If the operator URL fails: look the feed up with `.venv/Scripts/python engine/adapters/gtfs/fetch_gtfs.py search "<agency name>"` and ask the user before trying any other source.

Which systems need it: `rutgers-nb` for everything; the eight comparison systems only for the network study (`engine/analysis/network_metrics.py`, `engine/adapters/gtfs/profile_gtfs.py`).

## 3. Class schedule (Rutgers Schedule of Classes), 0.9 MB

Fetched automatically by the bundle build if missing:

```
.venv/Scripts/python engine/build/build_data.py
```

| File | Source | Bytes |
|---|---|---:|
| `raw/soc/courses_2026_9_NB.json.gz` | GET https://classes.rutgers.edu/soc/api/courses.json?year=2026&term=9&campus=NB (public, no key), stored gzipped | 935,765 |

Year 2026, term 9 = fall 2026. The live API returns the current state of the schedule, so a later download can differ slightly (sections added, rooms changed).

## 4. Building list (Rutgers), 0.4 MB

| File | Source | Bytes |
|---|---|---:|
| `raw/buildings/rutgers_building_list.json` | Rutgers ArcGIS layer **Completed_Rutgers_Building_List** (building names, codes, coordinates, campus) | 423,688 |

There is **no download code** for this file: `build_data.py` only reads it, and fails if it is missing. To get it again:
1. Search ArcGIS Online / ArcGIS Hub for the layer name `Completed_Rutgers_Building_List` (owner: Rutgers University).
2. From the layer's REST endpoint, query all features as JSON: `<layer url>/query?where=1%3D1&outFields=*&outSR=4326&f=json`.
3. Show the URL to the user and get their OK, then save the response unchanged as `data/systems/rutgers-nb/raw/buildings/rutgers_building_list.json`.
4. Check that it has a `features` list with about the same number of buildings; the SHA-256 will differ if the layer has been edited.

Also in that folder, not used by any script (kept for reference only, no need to re-download): `dcs_building_codes.html` (7,893 B), `math_tbl1_buildings.html` (9,950 B), the Rutgers building-code tables they were saved from.

## 5. Campus areas from OpenStreetMap, 0.1 MB

```
.venv/Scripts/python engine/adapters/places/campus_geometry.py rutgers-nb
```

Downloads each campus outline listed under `osm_campuses` in `system.yaml` from `https://api.openstreetmap.org/api/0.6/<type>/<id>/full.json` (one second apart, skipped if the file exists), then writes `inputs/campuses.geojson` and `inputs/stops_campus.csv`.

| File | Bytes |
|---|---:|
| `raw/osm/way_182590138.json` (College Ave) | 7,733 |
| `raw/osm/way_186352183.json` (Busch) | 16,473 |
| `raw/osm/way_262284508.json` (Livingston) | 26,926 |
| `raw/osm/relation_10996236.json` (Cook/Douglass) | 23,318 |
| `raw/osm/relation_3573901.json`, `relation_6964587.json` (member relations pulled in by the one above) | 31,947; 32,024 |

OSM changes over time; a fresh download can differ slightly. The committed `inputs/campuses.geojson` is what the published results used, so only rerun this step if the inputs are missing or you mean to update them.

## 6. Housing footprints from OpenStreetMap (Overpass), 3 MB

Fetched automatically by `engine/build/build_data.py` if missing:

| File | Source | Bytes |
|---|---|---:|
| `raw/osm/housing_geom.json` | POST https://overpass-api.de/api/interpreter, form field `data` = the query below | 2,950,694 |

```
[out:json][timeout:180];(way["building"~"dormitory|residential|apartments|house"](40.470,-74.485,40.535,-74.415););out tags geom;
```

Overpass can be slow or busy; if it returns 429 or 504, wait a minute and retry once, then ask the user. Not used by any script, kept for reference: `raw/osm/residential_buildings.json` (150,595 B).

## 7. Real bus positions (Rutgers), small

Logged every 30 s by the user's own Cloudflare Worker (`engine/collectors/rt-logger/`) from the TripShot GTFS-Realtime feed. Pull one or more New York dates:

```
.venv/Scripts/python engine/adapters/realtime/fetch_rt_logs.py 2026-12-05
.venv/Scripts/python engine/adapters/realtime/fetch_rt_logs.py 2026-12-07 2026-12-11
```

Needs `RT_LOGGER_URL` and `RT_EXPORT_TOKEN` in `.env`. Writes `raw/rt/<date>.bin` (the raw export) and `observed/positions/<date>.csv.gz` (decoded; this one is committed). Only days the logger was running exist; the first is 2026-12-05 (123,261 B raw).

## 8. Check

```
.venv/Scripts/python engine/checks/check_raw.py              (every system)
.venv/Scripts/python engine/checks/check_raw.py rutgers-nb   (one system)
```

For each file in the manifest it prints `ok`, `MISSING`, or `DIFFERENT` (size or SHA-256 differs from the copy the project was built from), and whether that file is required to rebuild the Rutgers site. Report the result to the user. A `DIFFERENT` file is usable but means rebuilt numbers can differ from the published ones; say which.

Then rebuild and verify as in [AGENTS.md](../../../AGENTS.md): build the bundle, run the scenarios, run the checks.

## What each part of the project needs

| To do this | You need |
|---|---|
| View the site, run scenarios, run checks | nothing: the bundles are committed |
| Rebuild the engine bundle (`build_data.py`) | Rutgers GTFS (pinned zip), SOC, building list, housing footprints, `inputs/campuses.geojson` |
| Rebuild the 3D map geometry (`make_geo.py`) | Rutgers GTFS (pinned zip), `inputs/campuses.geojson` |
| Real vs simulated (`compare_rt.py`) | `observed/positions/*.csv.gz` (committed), newest Rutgers GTFS |
| Real running times (`rt_segments.py`) | `observed/positions/*.csv.gz` (committed), newest Rutgers GTFS (with `shapes.txt`) |
| Network study across systems | every system's GTFS, plus `inputs/stops_campus.csv` for each system studied |
