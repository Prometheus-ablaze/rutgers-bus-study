# engine/: how it works and how to use it

| Folder | What goes here | Never here |
|---|---|---|
| `core/` | The simulator (`engine.js`), scenarios (`scenarios.js`), the browser worker (`worker.js`), the time model shared by the 2D map and 3D view (`replay.js`). These files are also copied into the site. | Data, paths |
| `adapters/` | Raw downloads → standard inputs, one folder per kind of data: `gtfs/` (download, read, profile timetables), `places/` (campus areas from OSM), `realtime/` (pull logged bus positions), `demand/` (reserved: the class-schedule adapter still lives in `build/build_data.py`) | Campus-specific numbers (they belong in `system.yaml`) |
| `build/` | Inputs → the bundles the site loads (`build_data.py`, `make_story.js`, `make_schedule.js`, `make_finals.js`, `make_geo.py`), and `site.js`, which assembles `dist/` | Hand-edited outputs |
| `analysis/` | Scenario runner (`run.js`), optimizer (`optimize.js`), network metrics across systems, real vs simulated (`compare_rt.py`), real stop-to-stop running times (`rt_segments.py`), many-seed runs (`sim_seeds.js`) and the simulation-vs-real report (`validate_sim.py`) | |
| `checks/` | Every automated check (`run_all.js` runs them), the raw-data check, and the 3D screenshot tool (`shoot.mjs`) | |
| `collectors/rt-logger/` | The Cloudflare Worker that logs live bus positions every 30 s | Secrets (`.dev.vars` is git-ignored) |
| `docs/` | `guides/` (how to), `design/` (plans), `logs/` (build and decision logs), `research/` (reports and notes) | |
| `paths.py`, `paths.js` | The only code that knows folder paths | |

Scripts find data through `paths`, for the system in `BUS_SYSTEM` (default `rutgers-nb`).
