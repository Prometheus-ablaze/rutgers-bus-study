# AGENTS.md: the map of this project

Read this first. It tells any AI model or new person what is where, which command makes what, and the rules.

The project is a discrete-event simulation of a campus bus system (today: Rutgers–New Brunswick, one teaching Wednesday and one exam day), with a 2D story site and a 3D replay view, live at https://rutgers-bus-study.vercel.app.

## The three places

| Place | Holds | Never holds |
|---|---|---|
| [`engine/`](engine/README.md) | How it **works** and how to **use** it: the simulator, scripts that turn raw data into inputs, analysis, checks, the real-time logger, and all docs | Data files, campus numbers |
| [`data/`](data/README.md) | Everything the simulation **reads or writes**, one folder per transit system under `data/systems/<system>/` | Code |
| [`assets/`](assets/README.md) | Everything you **see**: the 2D site, the 3D view, wireframe models, colour schemes, Three.js, reference images, screenshot sets | Data about any campus (it reads built bundles only) |

`dist/` is generated (git-ignored): the deployable site, assembled by `engine/build/site.js`. Never edit it.

## Where is X?

| Looking for | Path |
|---|---|
| Settings for a system (feeds, analysis date, campuses, hub) | `data/systems/<system>/system.yaml` |
| Downloaded GTFS zips, OSM, class schedule, building list, RT logs | `data/systems/<system>/raw/` (large files git-ignored; how to get them: [engine/docs/guides/download_raw_data.md](engine/docs/guides/download_raw_data.md)) |
| Campus polygons, stop-to-campus table | `data/systems/<system>/inputs/` |
| Real bus positions and real stop arrivals | `data/systems/<system>/observed/` |
| Scenario results, optimizer output, simulated stop events | `data/systems/<system>/runs/` |
| Network-study outputs for one system (GTFS profile, metric detail, hub tables) | `data/systems/<system>/metrics/` |
| Network-study tables across all systems | `data/comparison/` |
| What the site loads (engine bundle, story, schedule, finals, geo, compare) | `data/systems/<system>/bundles/` (generated) |
| The simulator | `engine/core/engine.js`, scenarios in `engine/core/scenarios.js` |
| The 3D view's time model (shared with the 2D map) | `engine/core/replay.js` |
| Raw → inputs (GTFS, places, real-time) | `engine/adapters/` |
| Inputs → bundles, and the site build | `engine/build/` |
| Scenario runner, optimizer, network metrics, real-vs-simulated | `engine/analysis/` |
| Automated checks | `engine/checks/` |
| Real-time logger (Cloudflare Worker) | `engine/collectors/rt-logger/` |
| Folder paths (the only code that knows them) | `engine/paths.py`, `engine/paths.js` |
| Guides, plans, logs, research | `engine/docs/` (guides/, design/, logs/, research/) |
| 2D site and 3D view pages | `assets/web/` (3D view in `assets/web/ops/`) |
| Bus, driver, rider, shelter models; bus spec | `assets/models/` |
| Colour schemes, look settings | `assets/theme/` |
| Screenshot sets of the 3D view | `assets/shots/` |

System ids are folder names: `rutgers-nb` (the main system; older commands also accept `rutgers`), and the comparison systems `michigan`, `minnesota`, `tamu`, `ncsu`, `uga`, `pennstate`, `davis`, `chapelhill`.

## Commands (run from the repo root)

Python uses the project venv: `.venv/Scripts/python` on Windows (`pip install -r requirements.txt`).

| Goal | Command |
|---|---|
| Get the raw data | follow [engine/docs/guides/download_raw_data.md](engine/docs/guides/download_raw_data.md) |
| Build the engine bundle (network + synthetic students) | `.venv/Scripts/python engine/build/build_data.py` (exam day: `--finals 2026-12-15`) |
| Run scenarios | `node engine/analysis/run.js baseline rex_more`, or `--all` |
| Many-seed ranges for the site (every scenario and the arrival-margin sweep; resumable; the exam day only with `--only finals`) | `node engine/analysis/run_batch.js --seeds 20` (~25 min on 7 workers), before `make_story.js` and `make_finals.js` |
| Fit the share of students who ride (`busUserShare`) to real crowding | `.venv/Scripts/python engine/analysis/real_occupancy.py`, then `node engine/analysis/calibrate_bus_share.js` (writes `runs/calibration/bus_share.json`; put the fitted value in `engine/core/engine.js` DEFAULTS) |
| Rebuild the site's data after a run | `node engine/build/make_story.js`, `node engine/build/make_schedule.js`, `node engine/build/make_finals.js`, `.venv/Scripts/python engine/build/make_geo.py` |
| Real vs simulated | `.venv/Scripts/python engine/analysis/compare_rt.py` |
| Real stop-to-stop running times (and measured `runTime` variation) | `.venv/Scripts/python engine/analysis/rt_segments.py` |
| Simulation vs real class days (seed range, missed trips, bus assignments, time-space diagram; also the site's `analysis_data.js` bundle) | `node engine/analysis/sim_seeds.js --seeds 20`, then `.venv/Scripts/python engine/analysis/validate_sim.py` |
| Run every check | `node engine/checks/run_all.js` |
| Check raw downloads against their manifest | `.venv/Scripts/python engine/checks/check_raw.py` |
| Assemble the site into `dist/` | `node engine/build/site.js` (`--watch` keeps copying while you edit) |
| View locally | `python -m http.server 8765 --directory dist` (or the "site" preview), open http://localhost:8765 |
| Deploy | `node engine/build/site.js`, then `vercel deploy --prod` from inside `dist/` (the project link `dist/.vercel` survives rebuilds; needs the user's OK) |
| 3D view screenshot set | `node engine/checks/shoot.mjs <iteration-name>` (server running on 8765) |

## Rules

1. **Never edit generated files** (`data/systems/*/bundles/`, `dist/`, anything whose first line says "Generated by"). Change the input or the script and rebuild.
2. **Never write a folder path in code.** Import `engine/paths.py` or `engine/paths.js`.
3. **Raw stays raw.** Scripts never modify `raw/`; everything in `inputs/` and `bundles/` is rebuilt from `raw/` plus `system.yaml`.
4. **Secrets:** `.env` (Transitland key, logger URL and token) and `engine/collectors/rt-logger/.dev.vars` are never printed, read into chat, or committed.
5. **Run `node engine/checks/run_all.js` before committing.** The parity test must agree on all checks.
6. Commit and deploy only when the user asks.

## What's next

The approved plan, in order, is in [engine/docs/roadmap.md](engine/docs/roadmap.md): traffic signals and delays, finishing the frame, campus-agnostic code, realistic student data. Update its status columns as work moves.

## Status of the reorganization

Phases 1–4 of [engine/docs/design/reorganization_plan.md](engine/docs/design/reorganization_plan.md) are done (three places, paths modules, site build). Still Rutgers-specific inside the code: route names, campus names and demand numbers (phase 7); bundles are still JavaScript globals, not schema-checked JSON (phase 5); there is no single `./bus` command yet (phase 6).
