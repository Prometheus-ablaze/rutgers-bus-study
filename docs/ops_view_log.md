# Ops view build log

One entry per iteration, newest first. The routine is in [ops_view_workflow.md](ops_view_workflow.md); the design in [graphics_upgrade_plan.md](graphics_upgrade_plan.md).

## 2026-12-05, iteration 1: matrix direction and the first full build

Brief (from you): make the design up to date, futuristic "matrix" styled but clean wireframes for buses, bus stops and bus drivers, as a 3D website on top of the simulation; production grade.

Changes:
- Direction: the default scheme is now **Matrix** (green on pure black, `palette.js`); red, amber and day plot stay in the colour menu. All four pass `check_palette.js`.
- `sim/ops/models.js` (built by a Sonnet subagent): procedural wireframe bus at three detail levels (body, windows, doors, spoked wheels, 40 seats, dot-matrix sign), a **driver** at the wheel, people standing and sitting, and a bus shelter with a queue. No three.js inside, so it is unit tested in Node (`test_models.mjs`, 35 checks).
- `sim/make_geo.py` + `sim/data/geo_data.js` (built by a Haiku subagent): GTFS route shapes for all 10 routes, stop positions along them, campus outlines. `sim/check_geo.js` checks it.
- `sim/ops/replay.js`: the time model, shared rules with the 2D map. `test_parity.mjs` reads the 2D map's own functions out of `story.js` and agrees on all 177,156 checks (class and finals days).
- `sim/ops/index.html`, `ops.js`, `ops.css`: the 3D view. Overview, follow, street and plan cameras; click or search to follow a bus; close-up window with labelled callouts (route, driver, seated, standing, riders on or off at the last stop); gaps to the buses ahead and behind (per direction); bunching links; left-behind bursts; event log; timeline with full departures; speeds from real time to 16×; deep links; adaptive quality; reduced motion; keyboard control.
- `sim/index.html`: "Open 3D view" on the map (carries the time across) and "Replay it in 3D" on the finals tab; the Exit button returns to the 2D map at the same time.
- `bus_spec.json` sign widened from 20 to 24 dots so REXB and REXL fit.
- `look.json` bloom strength 0.6 → 0.55 and threshold 0.1 → 0.32: the first renders were hazy.

Checks: palette, spec, models, parity and geo all pass.

Follow-up fixes in the same iteration:
- **REXL at Livingston Student Center.** One GTFS stop (10029) is shared by B, BL, LX and REXL; the B, BL and LX shapes pass through it, but every REXL shape misses it by 53.9 m. `make_geo.py` now adds a spur from the nearest point of the shape to the stop and back (recorded as `spurs` in `geo_data.js`, noted by `check_geo.js` and on the page's "About this view").
- **Frame rate.** Measured with the new `sim/ops/shoot.mjs` (headless Chrome on this laptop's Intel Iris Xe, 1600 × 1000):

  | Change | Overview at 1×, full look |
  |---|---|
  | First build (half-float buffers, bloom silently at full size, a second bloom in the close-up) | 40–44 fps |
  | Bloom kept at its set size; close-up glow from halo lines, not a second bloom | about 44 fps |
  | 8-bit post-processing buffers (no HDR in this look) | 60 fps |
  | Final, with the app's browser pane closed | **63–71 fps in all three views**, quality step 0 |

  With the pane also rendering a copy of the view, the same runs gave 26–55 fps; the numbers in the shot set's `report.json` were taken that way. Adaptive quality now steps down only when the page's own work exceeds 12 ms a frame (not on 30 Hz screens), skips a no-op step, and ignores the opening animation; `?adaptive=0` turns it off for measuring.
- **Close-up haze.** Near the camera, hundreds of bright lines fed the widest bloom levels and washed the frame grey. The glow now fades to 22% as the camera comes in (`look.json` bloom.nearDistance, farDistance, nearFactor), so street and follow views stay crisp.
- `look.json` bloom: strength 0.55, radius 0.25, threshold 0.36, resolution scale 0.35.

Shots: `docs/ops_shots/2026-12-06_iteration-1/` holds the fixed set A–G and six scene shots (overview at 8:00, 15:00 and 20:30, street on A 1, finals follow on LX 5, plan on EE 4 in the day scheme), the spec files used, and `report.json`. `docs/ops_shots/2026-12-06_perf/` holds the clean frame-rate run. Both runs had no console errors.

Not done: Three.js still loads from the jsDelivr CDN (a local copy needs your OK to download), and the project is not a git repository, so nothing is committed.

Decision: pending your review.

## 2026-12-05, iteration 0: setup

Brief: put the fixed inputs and checks in place before drawing anything.

Changes:
- `sim/ops/bus_spec.json`: generic 40-ft low-floor bus, 12.2 × 2.6 × 3.2 m; 6 side panes; front door (boarding) and middle door (alighting) on the curb side, matching the engine's front-door boarding and rear-door alighting; axles at 2.6 m and 8.8 m; 10 rows of 2+2 seats with a gap at the middle door (40 seated); 70 total.
- `sim/ops/look.json`: line core 1 px, halo 2.6 px, bloom strength 0.6, depth fade 40–600 m, motion timings and curves from the plan.
- `sim/ops/palette.js`: red, amber and day-plot schemes.
- `sim/ops/check_palette.js`, `sim/ops/check_spec.js`: the automated checks.
- `docs/ops_view_checklist.md`, `docs/ref/`, `docs/ops_shots/`.

Checks: all pass. Each check was also run against deliberately broken values to confirm it fails.

Notes:
- Engine capacity is 70 for every route; `capacityByRoute` exists for smaller buses (e.g. cutaways on C) but is empty today. If it is ever used, the bus model needs a short variant.
- The amber scheme's stress-vs-service gap (1.7:1) is the narrowest of the three; watch it in shots D and F.

Open before iteration 1:
- Reference image to be saved in `docs/ref/` (by you).
- Three.js download (needs your OK).

Decision: pending.
