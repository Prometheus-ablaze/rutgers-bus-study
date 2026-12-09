# Ops view build log

One entry per iteration, newest first. The routine is in [ops_view_workflow.md](../guides/ops_view_workflow.md); the design in [graphics_upgrade_plan.md](../design/graphics_upgrade_plan.md).

## 2026-12-05, iteration 2: Blueprint (white sheet, blue grid, black and red wireframes)

Brief (from you): "A little more modern looking. I like the wireframes and the graphics, but now make it a white background with blue lines as grids, and black and red (and any other colour) wireframes for objects."

Changes:
- `palette.js`: new default scheme **Blueprint**: white `#ffffff`; blue grid `#d3e3f8` and blue campus outlines and idle routes `#86ade3`; black wireframes for buses, drivers, riders and shelters (`#14171c`, `#262b33`); red `#d7141e` for stress (full buses, left behind, bunching) and `#c8102e` for red text. Pale blue halo `#b9d2f4` under the close-up lines instead of glow. No bloom. Matrix, red, amber and day remain in the menu. Passes `check_palette.js` (red text 5.9:1, stress 5.2:1).
- `ops.js`: optional scheme roles (halo, panel, light, rain); the opening glyph rain fades to the scheme's background instead of black. Also fixed: changing the scheme never recoloured the close-up window's background.
- `ops.css`: light HUD: rounded cards with a soft shadow and blur, no corner ticks; the selected chip is black, and the Simulated tag is red.
- `bus_lab.html`: uses the scheme's halo colour.
- `shoot.mjs`: A–E and G use the default scheme; F_blueprint added beside the other schemes.

Checks: all pass. Frame rate (pane closed): **70–76 fps** in every view, 4–6 ms of work a frame, because Blueprint has no bloom pass.

Shots: `assets/shots/2026-12-05_iteration-2/` (21 shots, no console errors). Against iteration 1: `D_load70` now reads as a red bus with every rider visible (no white blow-out); the overviews read as a map, with buses as black marks and stress in red. Still open from the sanity check: `E_lod2` is taken too close to mean anything, and `C_top` is slightly oblique.

Decision: **Approved** (your call, 2026-12-05). Iteration 2 is the baseline: `assets/shots/2026-12-05_iteration-2/`. Live at https://rutgers-bus-study.vercel.app (deployed with `vercel deploy --prod` from `sim/`).

## 2026-12-05, iteration 1: matrix direction and the first full build

Brief (from you): make the design up to date, futuristic "matrix" styled but clean wireframes for buses, bus stops and bus drivers, as a 3D website on top of the simulation; production grade.

Changes:
- Direction: the default scheme is now **Matrix** (green on pure black, `palette.js`); red, amber and day plot stay in the colour menu. All four pass `check_palette.js`.
- `assets/models/models.js` (built by a Sonnet subagent): procedural wireframe bus at three detail levels (body, windows, doors, spoked wheels, 40 seats, dot-matrix sign), a **driver** at the wheel, people standing and sitting, and a bus shelter with a queue. No three.js inside, so it is unit tested in Node (`test_models.mjs`, 35 checks).
- `engine/build/make_geo.py` + `data/systems/rutgers-nb/bundles/geo_data.js` (built by a Haiku subagent): GTFS route shapes for all 10 routes, stop positions along them, campus outlines. `engine/checks/check_geo.js` checks it.
- `engine/core/replay.js`: the time model, shared rules with the 2D map. `test_parity.mjs` reads the 2D map's own functions out of `story.js` and agrees on all 177,156 checks (class and finals days).
- `assets/web/ops/index.html`, `ops.js`, `ops.css`: the 3D view. Overview, follow, street and plan cameras; click or search to follow a bus; close-up window with labelled callouts (route, driver, seated, standing, riders on or off at the last stop); gaps to the buses ahead and behind (per direction); bunching links; left-behind bursts; event log; timeline with full departures; speeds from real time to 16×; deep links; adaptive quality; reduced motion; keyboard control.
- `assets/web/index.html`: "Open 3D view" on the map (carries the time across) and "Replay it in 3D" on the finals tab; the Exit button returns to the 2D map at the same time.
- `bus_spec.json` sign widened from 20 to 24 dots so REXB and REXL fit.
- `look.json` bloom strength 0.6 → 0.55 and threshold 0.1 → 0.32: the first renders were hazy.

Checks: palette, spec, models, parity and geo all pass.

Follow-up fixes in the same iteration:
- **REXL at Livingston Student Center.** One GTFS stop (10029) is shared by B, BL, LX and REXL; the B, BL and LX shapes pass through it, but every REXL shape misses it by 53.9 m. `make_geo.py` now adds a spur from the nearest point of the shape to the stop and back (recorded as `spurs` in `geo_data.js`, noted by `check_geo.js` and on the page's "About this view").
- **Frame rate.** Measured with the new `engine/checks/shoot.mjs` (headless Chrome on this laptop's Intel Iris Xe, 1600 × 1000):

  | Change | Overview at 1×, full look |
  |---|---|
  | First build (half-float buffers, bloom silently at full size, a second bloom in the close-up) | 40–44 fps |
  | Bloom kept at its set size; close-up glow from halo lines, not a second bloom | about 44 fps |
  | 8-bit post-processing buffers (no HDR in this look) | 60 fps |
  | Final, with the app's browser pane closed | **63–71 fps in all three views**, quality step 0 |

  With the pane also rendering a copy of the view, the same runs gave 26–55 fps; the numbers in the shot set's `report.json` were taken that way. Adaptive quality now steps down only when the page's own work exceeds 12 ms a frame (not on 30 Hz screens), skips a no-op step, and ignores the opening animation; `?adaptive=0` turns it off for measuring.
- **Close-up haze.** Near the camera, hundreds of bright lines fed the widest bloom levels and washed the frame grey. The glow now fades to 22% as the camera comes in (`look.json` bloom.nearDistance, farDistance, nearFactor), so street and follow views stay crisp.
- `look.json` bloom: strength 0.55, radius 0.25, threshold 0.36, resolution scale 0.35.

Shots: `assets/shots/2026-12-06_iteration-1/` holds the fixed set A–G and six scene shots (overview at 8:00, 15:00 and 20:30, street on A 1, finals follow on LX 5, plan on EE 4 in the day scheme), the spec files used, and `report.json`. `assets/shots/2026-12-06_perf/` holds the clean frame-rate run. Both runs had no console errors.

Since then: Three.js 0.187.0 is vendored in `assets/vendor/three/` (16 files, MIT), so the view works offline, and the project is a git repository (first commit `d4d0700`).

Sanity check of the shot set (2026-12-05, evening):
- All 20 shots present, no console errors, spec files in the folder identical to the current ones; palette, spec, models, parity (177,156) and geo checks still pass.
- Data matches: recomputed from `story_data.js` in Node, 15:00 has 50 of 88 buses in service, and every A and B load in the fleet list and the last five "left full" log lines in `S_1500_overview` agree. 8:00 shows 32 in service and 20:30 shows 41.
- The folder is dated 2026-12-06 though the shots were taken at 7:08 pm on 2026-12-05: `shoot.mjs` used the UTC date. Fixed (local date from now on); the folder name was left as is so the log's links still work.
- `report.json` frame rates in this folder (30–78 fps, one run down to quality step 2) were taken with the browser pane open; the clean numbers are in `2026-12-06_perf/` (63–71 fps).
- `D_load70`: at full load the bloom fills the bus with solid white, so the riders and seats can't be read. The stress colour should come from the line colour, not from bloom piling up.
- `E_lod2`: the lab shows detail level 2 at close range, where it is one short line; the shot says nothing useful. It should be taken from overview distance.
- Overview shots (8:00, 15:00, 20:30): mostly black; buses are short dashes, and busy stops sit in grey bloom haze. Fails the checklist item "at overview distance, buses read as buses".
- `C_top` is slightly oblique, not straight down.
- Shots with the same address (A, D_load35, E_lod0, F_matrix) differ by about 0.5% in file size, because the animation isn't frozen when the frame is taken. A pixel-difference check would need a fixed frame first.

Decision: **Revise** (your call, 2026-12-05). "A little more modern looking. I like the wireframes and the graphics, but now make it a white background with blue lines as grids, and black and red (and any other colour) wireframes for objects." That becomes iteration 2.

## 2026-12-05, iteration 0: setup

Brief: put the fixed inputs and checks in place before drawing anything.

Changes:
- `assets/models/bus_spec.json`: generic 40-ft low-floor bus, 12.2 × 2.6 × 3.2 m; 6 side panes; front door (boarding) and middle door (alighting) on the curb side, matching the engine's front-door boarding and rear-door alighting; axles at 2.6 m and 8.8 m; 10 rows of 2+2 seats with a gap at the middle door (40 seated); 70 total.
- `assets/theme/look.json`: line core 1 px, halo 2.6 px, bloom strength 0.6, depth fade 40–600 m, motion timings and curves from the plan.
- `assets/theme/palette.js`: red, amber and day-plot schemes.
- `engine/checks/check_palette.js`, `engine/checks/check_spec.js`: the automated checks.
- `engine/docs/guides/ops_view_checklist.md`, `assets/reference/`, `assets/shots/`.

Checks: all pass. Each check was also run against deliberately broken values to confirm it fails.

Notes:
- Engine capacity is 70 for every route; `capacityByRoute` exists for smaller buses (e.g. cutaways on C) but is empty today. If it is ever used, the bus model needs a short variant.
- The amber scheme's stress-vs-service gap (1.7:1) is the narrowest of the three; watch it in shots D and F.

Open before iteration 1:
- Reference image to be saved in `assets/reference/` (by you).
- Three.js download (needs your OK).

Decision: pending.

## 2026-12-05: seating from photos of real Rutgers buses

Six photos of Rutgers bus interiors (one is bus 4193 on EE) show sideways seats along both walls facing the aisle, not forward-facing rows. The curb-side front seats sit over the front wheel.

Changed:
- `assets/models/bus_spec.json`: `seats.rowsAt`/`perRow` (40 forward seats) replaced by `seats.groups` (36 seats in six runs; the rear bench is assumed). `capacity.seated` 40 → 36; `total` stays 70, so simulation results are unchanged.
- `assets/models/models.js`: new `seatPlaces(spec)` and `standPlaces(spec)`; seat anchors carry a yaw; standing places are a grid over the free floor.
- `ops.js`, `bus_lab.html`, `bus_blueprint.html` read the shared places and turn seated riders by their yaw; `check_spec.js` and `test_models.mjs` check the groups.
- Workflow for the next change: `engine/docs/guides/bus_interior_workflow.md`.

Checks: all pass (parity 177,156 agree). Blueprint, bus lab (top, driver close-up, 36 and 70 riders) and the 3D view load with no console errors.

Open: whether 70 is the right total for these buses (photo count of the most crowded bus: about 33 seated + 15–25 standing).

## 2026-12-08: the 3D view moves into the story

- "The day" now shows the 3D view in its map box (`ops/index.html?embed=1` in an iframe); the page's player drives its clock by postMessage. A 3D/2D switch keeps the 2D map, which is also the fallback without WebGL 2.
- The opening scene and the chapters' "in 3D" buttons jump to moments taken from the run's results: the busiest hour, the worst stop-hour for students left behind, and a full bus leaving that stop. Lab and exam-day replays play in 3D.
- Under the title, one line states the finding (share of trips late, average minutes late, and whether full buses cause most of it).
- Full-screen page: Slow/Normal/Fast speeds; Overview/Follow/Street camera buttons (plan stays on key 4); bus list behind a Buses button and showing only buses on the road; colours moved into Settings; "Back to the story" in place of Exit. With no time in the link it opens on the rush, following the bus about to leave people behind.
- Readability: routes drawn as 2.2 px lines (`look.json` `lines.routeWidth`), larger campus names, bigger left-behind bursts. Fixed a bug where all campus labels shared one key, so only Cook/Douglass was ever placed.

## 2026-12-09: opening scene and first-page controls

- Opens at 1:45 pm in an isometric view (45 degrees round, 35.26 down, `look.json` `camera.isoDistance` 850 m) of the stop where full buses will leave the most people behind in the next 45 minutes.
- Speeds are Real-time, 4x and 10x of real time on both pages; 10x is the default.
- First page: the 2D map is a minimap in the bottom-right corner (no 3D/2D switch; it fills the box only without WebGL 2), a touch icon bottom-left opens the full-screen view, no legends and no camera buttons. The followed-bus card offers "Back to overview". The full-screen view keeps its camera buttons.
