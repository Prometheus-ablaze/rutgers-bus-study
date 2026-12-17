# Rutgers–New Brunswick bus simulator

A discrete-event, agent-based simulation of one fall teaching weekday (Wednesday 9 Dec 2026) on the
Rutgers–NB campus bus network. Use it to test new scheduling rules (holding, headway control, boarding
rules, frequencies) and network changes (new, removed or rebuilt routes) against demand built from the
real class timetable.

There is no polished UI yet. The engine is the deliverable.

## Running it

```
node engine/analysis/run.js                          # baseline, full printout, writes data/systems/rutgers-nb/runs/scenarios/baseline.json
node engine/analysis/run.js baseline rex_more        # compare named scenarios side by side
node engine/analysis/run.js --all --seeds 3          # every scenario, averaged over 3 random seeds
```

In a browser: assemble the site with `node engine/build/site.js`, then serve `dist/` and open `index.html`, for example
`python -m http.server 8765 --directory dist`. Or use the "site" entry in `.claude/launch.json`.
`index.html` is the story page. It replays the simulated day on a map, walks through why students are late, and has a section where you can change buses, routes and class times and rerun the day. That rerun happens in a background worker (`worker.js`) and takes 20 s to a minute. `runner.html` is the plain runner: tick scenarios or type config overrides, then press Run.

After changing the engine or rerunning scenarios, rebuild the story page's data:

```
node engine/analysis/run.js --all
node engine/build/make_story.js
node engine/build/make_schedule.js
```

To rebuild the input data (network plus synthetic students) from the cached raw sources:

```
.venv\Scripts\python engine\build\build_data.py
```

## Files

Paths are from the repo root. `<R>` is `data/systems/rutgers-nb`.

| File | What it is |
|---|---|
| `engine/build/build_data.py` | Turns GTFS, the Schedule of Classes, the building list and OSM housing into `<R>/bundles/rutgers_data.js` |
| `<R>/bundles/rutgers_data.js` | Generated input: stops, trips, inferred vehicle blocks, link times, buildings, housing, students with Wednesday classes |
| `engine/core/engine.js` | The simulator (`RUSim.run(data, config)`). Works in both Node and the browser. `DEFAULTS` lists every lever |
| `engine/core/scenarios.js` | Named scenarios, each a partial config merged over `DEFAULTS` |
| `engine/analysis/run.js` | Headless runner for Node |
| `assets/web/index.html`, `story.css`, `story.js` | "The day" (one screen: 3D replay, clickable 2D minimap, clock, player) and the charts and "try your own fix" lab of "Why are trips late" |
| `assets/web/analysis.js` | "Why are trips late" sub-tabs (`#why/rush`, `full`, `made`, `headway`, `tsd`, `fixes`); draws headway variation and the time–distance diagram from `analysis_data.js`, loaded on first use |
| `assets/web/tabs.js` | Switches views: `#day`, `#why[/sub]`, `#built` (placeholder), `#more`, and the pages it opens (`#schedule`, `#finals`, `#model`); old links like `#fixes` still work. Each view draws itself when shown |
| `assets/web/schedule.js` | Tab "The schedule": route map and stop strips, trips per hour, class start times against buses on the road, route table |
| `assets/web/model.js` | Tab "How it works": mini simulations of the travel rule, one trip, a full stop, boarding time and bunching. Their numbers match `engine.js` DEFAULTS, but they are teaching models, not the full simulation |
| `engine/core/worker.js` | Runs the engine in the background for the story page |
| `engine/build/make_story.js` | Builds `<R>/bundles/story_data.js` (baseline replay plus every scenario summary) |
| `assets/web/finals.js` | Tab "Finals week" (draft): the simulated exam day against the class day, and real buses against the simulation and the timetable |
| `engine/build/make_finals.js` | Runs the engine on `<R>/bundles/rutgers_data_finals.js` and the class day; writes `<R>/bundles/finals_data.js` and `<R>/runs/sim_stop_events_*.csv` |
| `engine/analysis/compare_rt.py` | Turns logged TripShot positions into stop arrivals and measures real, simulated and timetabled buses the same way; writes `<R>/bundles/compare_data.js` |
| `engine/analysis/sim_seeds.js` | Runs the class day over many seeds (default 20); writes `<R>/runs/seeds/regular_s<k>.csv.gz` (git-ignored) |
| `engine/analysis/validate_sim.py` | Missed trips, real bus assignments vs inferred blocks, each real class day against the simulation's 5–95% range across seeds, and a time-space diagram (default route LX). Writes `<R>/runs/validation.json`, `validation.html`, and the site bundle `<R>/bundles/analysis_data.js` (headway spread and time–distance lines for every route) |
| `engine/analysis/rt_segments.py` | Matches logged positions to each trip's route shape and measures real stop-to-stop running times and time at stops, per route, segment, hour and day kind; fits `runTime.tripCV` and `segmentCV`. Writes `<R>/observed/rt_segments.json`, `segment_times.csv.gz` and `rt_segments_check.html` (trips to check by eye) |
| `engine/build/make_schedule.js` | Builds `<R>/bundles/schedule_data.js` (timetable and class-time summary for "The schedule"). Rerun after `build_data.py` |
| `assets/web/runner.html` | Plain runner with every scenario and table |
| `<R>/runs/scenarios/*.json` | Latest output per scenario (seed 1) |

## What is simulated

**Network (TripShot GTFS, `f-rutgers~nj`)**
- Covers the 10 weekday campus routes: A, B, BL, C, EE, F, H, LX, REXB and REXL.
- Excluded: weekend routes (WKND1/2), summer service, Newark and Camden, HLX and Knightsbridge.
- Every scheduled trip on 9 Dec 2026 is included: 1,441 trips and 23 stops.
- The feed has no `block_id`, so vehicle blocks are inferred by chaining each route's trips first-in-first-out. That gives a peak of 54 vehicles against 51 implied by the GTFS.
- Off-campus stops (SoCam Apartments NB/SB) are served by buses but generate no demand.

**Buses**
- Each bus follows its inferred block.
- Running time between stops is the scheduled time minus the dwell built into the schedule. The engine measures that dwell in a calibration pass, then applies random variation: a lognormal factor for each trip and for each segment.
- Dwell time is door time plus per-passenger boarding and alighting times (TCQSM-style values).
- Capacity is enforced. A rider who doesn't fit is passed up and waits for the next bus. A rider who waits longer than `abandonWaitMin` walks instead.
- Control rules:
  - `schedule`: hold at timepoints until the scheduled time.
  - `headway`: hold until a share of the scheduled headway has passed, up to a maximum hold.
  - `none`: no holding.

**Passengers**
- Students are synthetic, built from real data. Each one gets:
  - **A school**, in proportion to Rutgers' Fall 2023 headcounts by school (2024 Institutional Profile, p.40). The undergraduate share, 78%, comes from the same table.
  - **A major**: a subject of that school, weighted by how many upper-level sections the subject offers (300–400 for undergraduates, 500+ for graduate students).
  - **A class year** (1–4, or graduate).
  - **A full course load** of real Fall 2026 sections, from the Schedule of Classes:
    - Each course slot comes from the student's major, the rest of their school, Core/100–200-level courses, or anything. The mix depends on class year.
    - Sections respect their year restrictions (for example "JUNIORS AND SENIORS") and their major or school restrictions.
    - Sections respect **WebReg's travel rule**: 40 minutes between classes on different campuses, 30 for College Ave–Downtown and Busch–Livingston, no overrides.
  - **A hub campus**: where most of their weekly class time is.
- A student's home is either a residence hall, off-campus housing (OSM), or a commuter lot. Halls are OSM dorm footprints weighted by floor area, three times more likely on the student's hub campus.
- Students attend 80% of their class meetings.
- Another 10% of trips are riders not going to class (dining, library, gym, faculty and staff). They copy students' trips at a random time within ±45 min, take bus space, and never count as late.
- Every class meeting creates a trip: home → first class, class → class, class → home.
  - Residents go home during gaps of 2 hours or more.
  - For each trip the rider picks walking or the bus. The bus option uses a time-dependent shortest path over scheduled departures and includes a transfer penalty. Riders also accept any route with a common line, as people do when they read the app.
- Riders leaving home are timetable-aware: they catch the last scheduled bus that still gets them to class on time.

**Outputs**
- **Riders:** wait times, in-vehicle time, pass-ups, riders left behind, and riders who gave up and walked.
- **Classes:** lateness to class, overall and split by trip type (from home / same campus / other campus × gap between classes).
- **Service:** OTP at timepoints (−1/+5 min), peak headway CV and bunching for each route, load factors, vehicle-hours, holding hours, and boardings by stop and by hour.

## Data sources (all public)

| Source | Used for |
|---|---|
| TripShot GTFS via Transitland (`f-rutgers~nj`) | stops, trips, times, timepoints |
| Rutgers Schedule of Classes API, `classes.rutgers.edu/soc/api/courses.json?year=2026&term=9&campus=NB` | sections, meeting days and times, building codes, campus |
| Rutgers building list (ArcGIS `Completed_Rutgers_Building_List`) | building coordinates |
| OpenStreetMap (Overpass / OSM API) | campus polygons, residence-hall footprints and levels, off-campus housing |
| rutgers.edu "by the numbers" | 46,934 NB students |
| Rutgers 2024 Institutional Profile, p.40 (`oirap.rutgers.edu/reports/Rutgers_University_Institutional_Profile.pdf`) | Fall 2023 headcount by school, undergraduate vs graduate |
| NB Registrar (`nbregistrar.rutgers.edu/undergrad/s26prereg.htm`) and SAS advising FAQ on travel conflicts | WebReg's 40 / 30-minute travel time between campuses |
| Rutgers Residence Life | 16,000+ on-campus residents |
| Pilot presentation (`engine/docs/design/context_reliability_pilot.md`) | validation only: class waves, bunching on B |

## Assumptions

Every number below is an assumption, not data. Each one can be changed in config or in `PARAMS` in `build_data.py`.

| Parameter | Value | Where | Why it is needed |
|---|---|---|---|
| `credits_target` | U 15 / G 9 | build | Typical full-time course load |
| `year_shares` | 25% each for years 1–4 | build | No public split by class year was used |
| `curriculum` | for example, year 1: 40% major (100–200 level), 15% own school, 45% Core/intro; year 4: 65% major (300–400), 15% school, 20% anything | build | How students fill a course load. Degree requirements vary by major |
| Major weights | upper-level sections per subject | build | Stand-in for students per major. Rutgers publishes counts by school, but these were not found by major |
| School rows with one number | SC&I 540, SSW 1,667, GSE 889 counted as graduate | build | Assigned by their FTE ratio (mostly part-time = graduate) |
| SOC building-code → building number | hand-built table, checked by campus | build | No official code list is published. 89% of meetings are placed by code; the rest go to a random academic building on the correct campus |
| Cook vs Douglass stop split, HELIX = off-campus | `data/systems/<system>/system.yaml` | build | The OSM polygon covers both campuses together |
| `vehicle.capacity` | 70 | engine | 40-ft bus with standees |
| `dwell` | door 4 s, board 2.5 s/pax, alight 1.5 s/pax | engine | TCQSM ranges |
| `runTime.tripCV / segmentCV` | 0.09 / 0.24 | engine | Measured by `rt_segments.py` from TripShot logs of the class weekdays 7–10 Dec 2026 (centred per segment, since the engine has no time-of-day speeds; with them, roadmap 1.3, the fit is 0.06 / 0.22). Before 16 Dec: assumed 0.06 / 0.10 |
| `demand.residents` | 16,000 (undergrads only) | engine | Residence Life total |
| `demand.offCampusMix` | housing 70% / Busch lot 15% / Livingston lot 15% | engine | No public commuter split |
| `demand.attendance` | 0.80 | engine | Share of class meetings attended. `attendance_100` tests 1.0 |
| `demand.otherRiders` | 0.10 | engine | Riders not going to class, as a share of student trips. `no_other_riders` tests 0 |
| `demand.hubHousingWeight` | 3 | engine | Residents are 3× likelier to live on their hub campus. `housing_ignores_classes` tests 1 |
| `demand.arriveBufferMin` | 5 | engine | How early students aim to arrive |
| `demand.longGapHomeMin` | 120 | engine | Gap long enough for residents to go home |
| `walk.speed × detour` | 1.3 m/s × 1.3 | engine | Standard pedestrian speed and a typical route detour factor |
| `choice.transferPenaltySec` | 180 | engine | Typical value in the literature |
| `choice.abandonWaitMin` | 25 | engine | After this long, riders walk |

Not modelled: buses breaking down; traffic events; weather; students leaving earlier after being late on earlier days. Trips that aren't to class are only modelled in aggregate, through `otherRiders`.

## Levers for scenarios

A scenario is a partial config. For example:

```js
{
  control: { rule: 'headway', headwayRatio: 0.85, maxHoldSec: 240, controlStops: 'tripStarts' | 'timepoints' },
  dwell: { boardAllDoors: true },
  vehicle: { capacity: 80, capacityByRoute: { LX: 90 } },
  network: {
    removeRoutes: ['C'],
    headwayScale: { LX: 0.8 },               // rebuild a route from its own pattern at a new frequency
    customRoutes: [{ name: 'LBX',             // add a route: stops by GTFS name, frequency bands
      stops: ['Livingston Plaza', 'Livingston Student Center', 'Allison Road Classrooms', 'Hill Center (NB)', 'Livingston Plaza'],
      bands: [{ from: '08:00', to: '18:00', headway: 6 }], recoverySec: 120 }],
  },
  demand: { scale: 1.2, attendance: 0.8, classTransform: (start, end) => [start + 10, end] },
  runTime: { tripCV: 0.08, segmentCV: 0.12 },
}
```

## Results (seed 1)

These use real majors, the WebReg travel rule, 80% attendance, 10% other riders, and run-time variation measured from TripShot logs (tripCV 0.09, segmentCV 0.24; rerun 16 Dec 2026). One seed each, so differences of about a point between scenarios can be noise. Results from the earlier random-section version are in the "Before and after" table below.

| scenario | boardings | mean wait | pass-ups | gave up, walked | class trips late | mean min late | peak veh | veh-h | OTP |
|---|---|---|---|---|---|---|---|---|---|
| baseline | 51,187 | 11.1 | 54,535 | 6,721 | 29.1% | 21.6 | 54 | 701 | 0.50 |
| no_control | 50,418 | 11.5 | 54,209 | 7,404 | 31.7% | 21.4 | 53 | 682 | 0.28 |
| headway_control | 51,177 | 10.8 | 50,934 | 6,686 | 29.8% | 20.5 | 57 | 714 | 0.33 |
| headway_control_timepoints | 51,023 | 11.1 | 52,125 | 6,903 | 29.7% | 22.0 | 56 | 711 | 0.30 |
| all_door_boarding | 51,457 | 10.7 | 53,372 | 6,447 | 26.7% | 21.9 | 53 | 700 | 0.54 |
| lx_b_more | 51,676 | 10.2 | 49,888 | 6,564 | 29.1% | 21.5 | 60 | 787 | 0.60 |
| rex_more | 53,973 | 9.5 | 51,319 | 4,328 | 27.8% | 14.3 | 66 | 868 | 0.57 |
| passing_period_plus10 | 51,978 | 10.3 | 39,805 | 5,772 | 27.5% | 19.2 | 54 | 701 | 0.49 |
| livingston_busch_direct | 51,661 | 10.6 | 50,351 | 6,436 | 27.9% | 21.5 | 58 | 741 | 0.52 |
| attendance_100 | 58,080 | 12.1 | 81,167 | 10,886 | 30.5% | 24.5 | 54 | 701 | 0.49 |
| no_other_riders | 46,314 | 11.3 | 51,117 | 6,281 | 28.8% | 21.1 | 54 | 701 | 0.51 |
| housing_ignores_classes | 52,948 | 11.5 | 63,629 | 8,391 | 32.3% | 23.4 | 54 | 701 | 0.50 |
| demand_plus20 | 58,129 | 12.2 | 80,181 | 10,801 | 32.4% | 23.7 | 54 | 701 | 0.49 |
| diag_unlimited_capacity | 57,286 | 6.9 | 0 | 1,270 | 26.8% | 9.3 | 55 | 704 | 0.48 |
| diag_perfect_service | 58,193 | 2.9 | 0 | 329 | 0.8% | 4.0 | 51 | 686 | 1.00 |

Pass-ups count each time a rider is left at the stop, so one rider can be counted several times.

**Before and after the realism update (baseline)**

| | Random sections (before) | Real majors + WebReg rule + attendance + other riders (5 Dec, before measured run times) |
|---|---|---|
| Undergraduate share | 75% (assumed) | 78% (Institutional Profile) |
| Back-to-back class pairs on different campuses | 63% | 52% |
| Tight pairs (35 min or less) on different campuses | 61% | 16% (only the pairs the rule allows) |
| Class trips late | 35.5% | 28.2% |
| Late even with perfect buses | 2.2% | 0.8% |
| Mean wait | 12.4 min | 11.0 min |

**How to read these numbers:**
- **Almost all lateness now comes from the buses.** Perfect buses would leave only 0.8% of class trips late. Most of the remaining lateness is from students leaving home and being passed up by full buses: 36% of trips from home arrive late.
- **Capacity matters more than reliability.** Unlimited room cuts mean lateness from 21.6 to 9.3 minutes and mean wait from 11.1 to 6.9.
- **Cheap changes:**
  - Boarding through both doors gets 2.4 points more trips on time with no extra buses.
  - Ten minutes more between classes cuts pass-ups by a quarter.
- **More service helps but costs:**
  - REX twice as often cuts mean lateness by 7 minutes for about 167 more bus-hours a day.
  - LX and B 25% more often no longer reduces the share of late trips once run times vary as much as real ones (29.1%, the same as the baseline). It cuts pass-ups by 9% and waits by about a minute, for about 86 more bus-hours.
- **Holding rules don't help much.** Headway control cuts pass-ups by 7% and mean lateness by a minute, but the share of late trips rises slightly and it needs 3 more buses at the peak; timepoint holding does less.
- **Housing near your classes matters.** Housing residents without regard to their classes raises lateness by 3.2 points.

## Validation

| Check | Simulated | Reference |
|---|---|---|
| Peak vehicles | 54 (55 counted from stop events, 54–56 over 20 seeds) | 51 implied by GTFS blocks; 51–52 real (TripShot logs, 7–10 Dec) |
| Trips run | every timetabled trip | about 93% of timetabled visits to each route's busiest stop (7–10 Dec) |
| Daily boardings plus riders who walked | ≈ 58k | ≈ 70k daily riders (Wikipedia, approximate) |
| Hourly ridership peaks | at 11, 13, 15, 17 and 19 h | match the SOC class-end waves (pilot deck: 136 classes end at 11:30, 138 at 17:00) |
| Bunching on B | midday headway CV 0.83 (0.73–0.97 over 20 seeds) | pilot deck reports six B buses lined up; real 0.63–0.85 on 7–10 Dec (TripShot logs) |
| Perfect-service diagnostic | 0.8% late, OTP 1.00 | checks the engine's mechanics: what remains is walking geometry |

## Known limitations

- **Synthetic schedules:** majors are weighted by sections offered, not by the real number of students per major. Real enrollment by major, or per section, would replace that.
- **Section choice:** among a course's eligible sections, students pick at random. Real students also choose by time of day and by friends.
- **No learning from earlier days:** students don't leave home earlier after being late before, so lateness from home (35%) is probably overstated.
- **Check the reports:** `data/systems/rutgers-nb/runs/major_hubs.csv` shows where each major's classes meet; `school_hubs.csv` shows hub campuses by school.
- Run-time variability is measured from the logs but has no time-of-day pattern yet: each segment varies the same way all day. Time-of-day speeds and traffic signals are roadmap steps 1.2–1.3.
- On LX, real buses run in platoons of 3–5 that the simulation does not reproduce (see the time-space diagram in `runs/validation.html`).
- GTFS service after 22 Dec 2026 is a projection by the feed. The simulated date sits inside the reliable window.
- Only Wednesday is simulated. Monday/Wednesday and Tuesday/Thursday class patterns differ. To run Tuesday, change `analysis_date` and the meeting day filter in `build_data.py`.


## Finals week (draft)

Exams run 15–22 December 2026 (each section's `finalExam` in the Schedule of Classes). TripShot publishes the
regular weekday timetable for those days, so the exam day differs only in demand: the same students travel to
their exams instead of their classes.

```
.venv/Scripts/python engine/build/build_data.py --finals 2026-12-15   # data/rutgers_data_finals.js (newest GTFS zip)
node engine/build/make_finals.js                                       # exam day + class day, stop-event CSVs
.venv/Scripts/python engine/adapters/realtime/fetch_rt_logs.py 2026-12-07 2026-12-22
.venv/Scripts/python engine/analysis/compare_rt.py                        # real vs simulated vs timetable
.venv/Scripts/python engine/analysis/rt_segments.py                       # real stop-to-stop running times, tripCV/segmentCV
node engine/analysis/sim_seeds.js --seeds 20                              # class day over 20 seeds
.venv/Scripts/python engine/analysis/validate_sim.py                      # real class days vs the seed range; LX time-space diagram
```

Exam-day assumptions: the exam is in the building of the section's first meeting; 97% attend; students aim to
arrive 10 minutes early; a student's clashing exam (654 cases) is treated as moved to a make-up time; other riders
stay at 10% of trips. The class-day data stays pinned to the 3 Dec GTFS (`PARAMS["gtfs_zip"]`) so its results
do not shift; the 5 Dec feed differs only on route H (137 instead of 140 weekday trips).

## 3D view (`assets/web/ops/`)

Open `ops/index.html` (or "Open 3D view" on the map). A wireframe replay of the same simulated day: follow any bus, see its riders and driver, the queues at stops and the full buses that leave people waiting. Design: `engine/docs/design/graphics_upgrade_plan.md`; how it is iterated: `engine/docs/guides/ops_view_workflow.md`; history: `engine/docs/logs/ops_view_log.md`.

| File | Job |
|---|---|
| `assets/web/ops/index.html`, `ops.js`, `ops.css` | The view: scene, cameras, following, close-up window, HUD |
| `engine/core/replay.js` | Time model shared in rules with `story.js` (where every bus and queue is at a time) |
| `assets/models/models.js` | Procedural wireframe bus, driver, people and shelter, from `bus_spec.json` |
| `assets/theme/palette.js`, `assets/theme/look.json`, `assets/models/bus_spec.json` | Colours, rendering settings, bus measurements: change the look here, not in code |
| `assets/web/ops/bus_lab.html`, `bus_blueprint.html` | One bus and a stop on their own (3D), and a flat drawing of the spec |
| `engine/build/make_geo.py` → `<R>/bundles/geo_data.js` | GTFS route shapes and stop positions in metres |

Three.js 0.187.0 is vendored in `assets/vendor/three/` (MIT; only the 16 files the view imports), so the 3D view works offline. `assets/vendor/three/README.txt` says how to upgrade it.

Checks (run from the repo root; `node engine/checks/run_all.js` runs the first five):

```
node engine/checks/test_parity.mjs  # 3D replay agrees with the 2D map
node engine/checks/test_models.mjs  # models fit the bus and the spec
node engine/checks/check_spec.js  # bus spec is physically possible and matches the engine's capacity
node engine/checks/check_palette.js  # every colour scheme is readable
node engine/checks/check_geo.js  # route shapes pass through the stops (REXL gets a 54 m spur at Livingston, noted)
node engine/checks/shoot.mjs <name>  # fixed screenshot set + frame rate in headless Chrome -> assets/shots/<date>_<name>/
```

