# Roadmap: what comes next

Approved by the user on 2026-12-05. Work top to bottom. Each item names its source plan and the check that shows it is done. Update the status column as work moves; add a dated line to "Done" when an item finishes.

## 1. Traffic signals and delays (about 3–4 weeks)

Source: [research/reports/Traffic signals and delays for buses.md](research/reports/Traffic%20signals%20and%20delays%20for%20buses.md). Model: each signal on a route is a red/green cycle (mean wait r²/2C, stop probability r/C), placed from OpenStreetMap and fitted to logged bus positions. No live signal timing exists for New Brunswick; the logged buses are the only measurement.

| Phase | Work | Done when | Status |
|---|---|---|---|
| 1.0 Real running times | `engine/analysis/rt_segments.py`: logged positions → stop-to-stop and signal-crossing times per segment and hour (JSON). Keep `rt-logger` running through finals week (from 15 Dec): those days are the best data | ≥80% of logged trips matched to a GTFS trip and shape; crossing-time error ≤ one ping; 10 trips checked by eye on the replay | stops done 2026-12-16 (87% matched, 99% of crossings within one ping, 10 trips checked on `observed/rt_segments_check.html`); signal crossings wait for 1.1 |
| 1.1 Signal inventory | `engine/adapters/places/signals.py` → `inputs/signals.json`: OSM `highway=traffic_signals` within ~15 m of each route shape, with distance along the route and road class | Every signal checked against satellite imagery on all 10 routes | can run alongside 1.0 |
| 1.2 Signals in the engine | `signals` block in `engine/core/engine.js` (cycle C, green share g/C, offset per signal); scenario lever `signals: off / default / calibrated` | `signals: off` reproduces today's results byte for byte; `run_all.js` passes | after 1.1 |
| 1.3 Calibration | Fit per-signal stop share and wait, and time-of-day cruise speeds, to the 1.0 data with `optimize.js` | Segment-hour means inside ±1σ in ≥66% of cells and ±2σ in ≥95%; route end-to-end mean within 10% | after 1.0, 1.2 |
| 1.4 Validation and scenarios | Held-out days; headway spread and bunching vs real; transit-signal-priority scenario; show signals and waits in the 2D map and 3D view | Headway CoV within ±0.05 per route; bunching share within ±5 points | after 1.3 |

Optional, outside the core: an OPRA request to NJDOT and Middlesex County for timing sheets (costs a letter); a TomTom live-traffic overlay (decoration only).

## 2. Finishing the frame (about 1 week)

Source: [design/reorganization_plan.md](design/reorganization_plan.md), phases 5–6. Makes the data and workflow self-describing.

| Phase | Work | Done when | Status |
|---|---|---|---|
| 2.1 Data contracts (phase 5) | JSON Schema for every input and bundle in `engine/schemas/` (fields with units and examples), `contracts.md` generated from them; bundles as JSON loaded with `fetch`; `data/catalog.json` (source, licence, producer, consumers per dataset) | Every input and bundle validates in `run_all.js`; site and proof unchanged | waiting |
| 2.2 One command (phase 6) | `engine/pipeline.yaml` (every step: command, reads, writes) and `./bus status / build / run / check / site / deploy / new` | `./bus status rutgers-nb` all green; a full rebuild from `raw/` reproduces the proof | waiting |

## 3. Reorganization phases: make it campus-agnostic (about 1–1.5 weeks)

Source: [design/reorganization_plan.md](design/reorganization_plan.md), phases 7–8.

| Phase | Work | Done when | Status |
|---|---|---|---|
| 3.1 Remove Rutgers from the code (phase 7) | Route names, campus names, the WebReg travel rule, demand numbers and Rutgers-only scenarios move into `system.yaml`, `labels.yaml` and `scenarios.yaml`; a check greps `engine/` and `assets/` for names from every `system.yaml` | The no-hardcoding check passes; proof matches | waiting |
| 3.2 Second campus (phase 8) | `./bus new davis`; an AI fills it using only AGENTS.md, the schemas and `./bus status`, with generated demand | Davis network builds, the simulation runs, the 3D view shows Davis buses; gaps found go into the guide | waiting |

## 4. Realistic student data (about 1 week)

Source: [design/realism_plan.md](design/realism_plan.md).

| Phase | Work | Done when | Status |
|---|---|---|---|
| 4.1 Real student schedules | Build each synthetic student's week from real section patterns instead of random sections | Simulated class arrivals per bell match the Schedule of Classes within the plan's tolerance | waiting |
| 4.2 Attendance and other riders | Attendance by day and time; riders not going to class | Ridership per hour within range of the logged boardings proxy | waiting |
| 4.3 Real enrolment counts | Section enrolment where available, instead of capacity-based guesses | Counts sourced and recorded in `raw/manifest.json` | waiting |

## Also open, not scheduled

- Network study and real-vs-simulated read the newest Rutgers feed (5 Dec) while the simulation is pinned to 3 Dec: pin them too or refresh their numbers on purpose.
- `rutgers_building_list.json` has no download code: record its ArcGIS URL.
- 3D view: freeze the frame before each screenshot; retake `E_lod2` from overview distance; make `C_top` straight down.

## Parked (only on an explicit request)

- Estimating how full each bus is right now ([design/occupancy_plan.md](design/occupancy_plan.md)).
- Checking those estimates by riding the buses ([design/field_check_plan.md](design/field_check_plan.md)).

## Done

- 2026-12-16: site redesign. The day is one screen (no scroll-driven 3D stage: worst frame 141 ms → 26 ms), with a larger clickable minimap that opens the full 2D map. New tab "Why are trips late" with sub-tabs, including headway variation (real days against the 20-seed range) and time–distance diagrams for every route with a follow-one-bus slider; "How I built it" placeholder tab.
- 2026-12-16: measured run-time variation applied to the engine (tripCV 0.06 → 0.09, segmentCV 0.10 → 0.24); every scenario, the story, finals and comparison bundles and the validation report rerun. Baseline class trips late 28.2% → 29.1%, OTP 0.55 → 0.50; LX and B 25% more often no longer cuts the late share. Real midday headway spread is now below the 20-seed range on 3 of 10 routes on each Mon/Wed day (A, BL, EE on 9 Dec).
- 2026-12-16: first validation of the class day (`validate_sim.py`, 20 seeds, real Mon/Wed 7 and 9 Dec): about 7% of timetabled trips are missed; real peak 51–52 buses against the simulation's 55 (53–56); 6–9 real buses a day switch routes, which the simulation never does; headway spread and bunching mostly inside the seed range, loop times mostly above it; on LX real buses run in platoons of 3–5 that the simulation does not reproduce.
- 2026-12-16: 1.0 stop-to-stop part. `rt_segments.py` measures 77,408 segment runs from 11 logged days (6–16 Dec). Measured run-time variation on class weekdays (7–10 Dec; 11 and 14 Dec were reading days): tripCV 0.09, segmentCV 0.24 (engine assumes 0.06 / 0.10). TripShot trip ids often run tens of minutes off their timetable slot, so hours are binned by actual departure.
- 2026-12-05: reorganization phases 0–4 (three places, paths modules, raw-data manifests and download guide, site built into `dist/`); GitHub repository; site redeployed from `dist/`.
