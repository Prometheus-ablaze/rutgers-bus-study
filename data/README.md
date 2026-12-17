# data/: everything the simulation reads or writes

No code here. One folder per transit system, all with the same shape:

| Folder | What goes here | Written by | In git? |
|---|---|---|---|
| `systems/<system>/system.yaml` | Settings: name, feeds, analysis date, pinned GTFS zip, campuses (OSM ids), hub, passing period, region box | by hand | yes |
| `systems/<system>/raw/` | Downloads exactly as fetched: `gtfs/`, `osm/`, `soc/`, `buildings/`, `rt/`. `manifest.json` lists each file with size, SHA-256, source and the fetching command | `engine/adapters/*`, `engine/build/build_data.py` | manifest only (large files ignored); see `engine/docs/guides/download_raw_data.md` |
| `systems/<system>/inputs/` | Standard inputs built from raw: `campuses.geojson`, `stops_campus.csv` | `engine/adapters/places/campus_geometry.py` | yes |
| `systems/<system>/observed/` | Reality, for validation: `positions/<date>.csv.gz` (real bus positions), `actual_stop_events.csv.gz`, `segment_times.csv.gz` and `rt_segments.json` (real running times), `rt_segments_check.html`; `runs/validation.json` and `validation.html` (simulation vs real) come from `engine/analysis/validate_sim.py` | `engine/adapters/realtime/fetch_rt_logs.py`, `engine/analysis/compare_rt.py`, `engine/analysis/rt_segments.py` | yes |
| `systems/<system>/runs/` | Simulation results: `scenarios/<name>.json`, `optimize.json`, `sim_stop_events_*.csv` | `engine/analysis/run.js`, `optimize.js`, `engine/build/make_finals.js` | yes |
| `systems/<system>/metrics/` | One system's network-study outputs: `profile/`, `detail/`, hub tables | `engine/analysis/network_metrics.py`, `engine/adapters/gtfs/profile_gtfs.py`, `build_data.py` | yes |
| `systems/<system>/bundles/` | **Generated** files the site loads (JavaScript globals): engine bundle, story, schedule, finals, geo, compare | `engine/build/*` | yes (so the site builds without raw data) |
| `comparison/` | Network-study tables with one row per system | `engine/analysis/network_metrics.py` | yes |

Rules: never edit `raw/` or `bundles/` by hand; never put code here.

Systems: `rutgers-nb` (full: everything above), and the comparison systems `michigan`, `minnesota`, `tamu`, `ncsu`, `uga`, `pennstate`, `davis`, `chapelhill` (only `system.yaml` and `raw/gtfs/` so far).
