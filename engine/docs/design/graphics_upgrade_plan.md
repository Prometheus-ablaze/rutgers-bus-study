# Ops view: 3D graphics plan (red wireframe)

A 3D view of the simulation drawn the way the reference image is drawn: every object is a red wireframe of light on pure black. Buses are see-through, so you can see the seats, windows and wheels inside, and the seats fill with rider dots as the bus fills. You can pick any bus while the day plays, follow it, and open a close-up of it. Slower playback comes with it.

Status (2026-12-05): a first full version is built at `assets/web/ops/index.html` (phases 1–4 of section 12, plus parts of 5 and 6). See `engine/docs/logs/ops_view_log.md`, iteration 1.

**Direction update, 2026-12-05 (later, approved).** The default look is now **Blueprint**: a white sheet, blue grid, black wireframes for buses, drivers, riders and shelters, and red for stress, with no bloom. It is iteration 2 in `engine/docs/logs/ops_view_log.md`, approved and live at https://rutgers-bus-study.vercel.app. Matrix, red, amber and day remain in the colour menu. The earlier update follows.

**Direction update, 2026-12-05.** At your request the default look is now **Matrix**: the same clean wireframe language, drawn in phosphor green on pure black (`#00d43a` for service, `#b8ffc9` for text, near-white `#f2fff5` for stress). The red scheme from the reference stays one click away in the colour menu, with amber and the day plot. Bus drivers are drawn at the wheel of every bus. Everything below that says "red" applies to whichever scheme is chosen; the rules (one hue, heat means stress) are unchanged.

The earlier cyan "console" version of this plan is kept at `C:\Users\LENOVO\AppData\Local\Temp\claude\s\132757535262\scratchpad\graphics_upgrade_plan.cyan.md` for comparison. The technical parts (sections 8–14) are carried over from it with small changes; the look (sections 1–7) is new.

---

## 1. The idea

**A night plot.** Think of an engineering drawing plotted in red light instead of ink. Nothing has a solid surface. Buses, stop shelters, buildings and streets are all edges, and edges are what glow. Depth comes from how bright a line is (near lines are bright, far lines fade into the black), not from shading.

Why this fits the subject: a bus study is about capacity, and a wireframe bus shows capacity directly. You can see through the body to the 40 seats, and you can watch them fill. That is the thing a solid model or a glowing capsule (the cyan version) could not show.

What changes from the cyan plan:

| Cyan plan | Red wireframe plan | Why |
|---|---|---|
| Buses as glowing capsules with a load bar | Buses as see-through wireframe buses; riders are dots in the seats | Load becomes something you see, not a bar you read |
| Cyan for service, orange for trouble | One red; trouble is shown by heat (red → white-hot) and shape | Matches the reference, and works without telling two hues apart |
| Dark blue-black "console" with monospace caps | Pure black, sentence-case HUD in a condensed sans, drawing-sheet frames | Drops the generic sci-fi console look |
| Purple tracking reticle | A close-up inspection window of the tracked bus with labelled callouts | One memorable thing instead of many effects |
| Light columns over stops | Wireframe shelters with rider dots queued beside them | People waiting look like people, and can be counted |

## 2. Principles

1. **Everything drawn comes from data.** Positions, loads, crowds and timings come from the simulation timeline, the GTFS timetable or OpenStreetMap. Cosmetic choices are listed in section 13.
2. **Heat means stress.** A line's colour runs from dim red (structure) to red (in service) to white-hot (full, leaving people behind, bunched). The hotter something is, the more it needs your attention. Nothing is white-hot for decoration.
3. **Edges, not surfaces.** No filled meshes in the scene except a black occluder inside buildings (so the city doesn't turn into a tangle of lines). Even the ground is a few faint lines.
4. **One bold thing.** The inspection window (section 5) is where the effort goes. Everything else stays quiet: thin lines, low brightness, no motion unless the data moves.
5. **Readable first.** HUD text is at least 4.5:1 on black (the light pink HUD colour is 14.4:1). Every number shown in 3D is also in the HUD as text. Bloom never covers a label.
6. **The editorial tabs stay as they are.** The black and red theme belongs to the Ops view only.
7. **No build step.** Three.js is vendored as ES modules and loaded through an import map.

## 3. Colour

Pure black background, `#000000`. One hue, used at different strengths. Contrast ratios are against black.

| Token | Hex | Contrast | Use |
|---|---|---|---|
| ember | `#3a0d0a` | 1.2 | Ground grid, far geometry. Never text |
| rust | `#5c1712` | 1.6 | Buildings, curbs, idle routes. Never text |
| brick | `#8c2a22` | 2.5 | Stop shelters, dimmed buses while another is tracked. Never text |
| signal | `#ff3b3b` | 5.9 | Buses in service, the selected route, large numbers |
| signal-text | `#ff5a4a` | 6.8 | Red text in the HUD (warnings, "late") |
| paper | `#ffc9c2` | 14.4 | HUD body text and labels |
| white-hot | `#ffe9e4` | 18.0 | Full buses, left-behind bursts, bunched pairs, the tracked bus's core line |

**How "trouble" reads without a second hue.**
- Full bus: its outline goes white-hot and its seat dots turn solid.
- People left behind: a white-hot burst of dots at the stop that fades over 2 s, and a count beside it.
- Bunched pair: a white-hot dashed line between the two buses.
- Late: the bus file shows "+4.2 min late" in `signal-text`; the bus itself doesn't change colour for lateness alone (too many buses are a little late; it would be noise).

Shape always backs up brightness: bursts are rings of dots, bunching is a dashed link, logged real buses (later) are drawn as outline-only buses with no seats.

**Colour-blind and red-fatigue settings** (in the view's settings menu):
- **Amber** swaps `signal` for `#ffb000` (11.5:1) and shifts the dim tones to match. For people with protanopia, red on black looks dark; amber stays bright.
- **Day plot** turns the scheme over: off-white paper (`#f7f3ee`), lines in dark red (`#9b1c14`), no bloom. For long sessions and for printing screenshots.

Before building, run all three schemes through the dataviz palette validator, as was done for the light charts.

## 4. Objects

### The bus (procedural, no model file)

A generic 40-foot transit bus, built in code from about 60 parameters (length 12.2 m, width 2.6 m, height 3.2 m, window grid, door positions, wheelbase). No brand, livery or real bus model is copied. It is drawn at 2.5 times life size in the overview so it reads from above, and at true size in the close-up.

What the wireframe shows:
- **Body:** the outer edges, the roof line, rounded corners, front and rear windscreens.
- **Windows:** the side window grid, about 6 panes a side.
- **Doors:** front and middle doors. Their outline brightens while the bus dwells at a stop.
- **Wheels:** two axles, each wheel a circle with 6 spokes. The spokes turn with distance travelled, so a stopped bus has still wheels.
- **Seats:** 40 seat outlines, in rows of 2+2, visible through the body.
- **Destination sign:** a dot-matrix strip above the windscreen showing the route letter (for example "LX"). Made of real dots, drawn from a 5×7 font.
- **Riders:** one dot per rider. Dots fill the seats from front to back (the first 40), then stand in the aisle (up to 70, the capacity used in the simulation). At 70 the bus is full and goes white-hot.

**Detail levels**, switched by distance from the camera:

| Level | When | Drawn |
|---|---|---|
| 0, full | Close-up window, Street camera, under about 80 m | Everything above |
| 1, box | Normal overview | Body box, window grid, wheels as plain circles, rider count as a fill line along the floor |
| 2, mark | Far away, or more than 60 buses on screen | A short bright dash pointing along the street |

### The rest of the world

| Object | Drawn as | Data |
|---|---|---|
| Ground | A 250 m grid in `ember`, fading out with distance | Local metres from the campus centre |
| Streets | Curb lines in `rust` on both sides of the route streets, from the GTFS shapes offset by 5 m | GTFS `shapes.txt` |
| Routes | The route's path as one thin line between the curbs. Idle routes in `rust`; the selected route in `signal` with a slow travelling dash | GTFS shapes |
| Buildings | Wireframe blocks: outline, roof edge, and a horizontal line at each floor. A black fill inside hides lines behind them | OSM `building=*`; height from tags, else 3 floors |
| Academic buildings | The same, but at bell times their floor lines light up for 2 minutes, brighter the more students arrive | Class or exam arrivals per building (engine change, section 9) |
| River | The Raritan as diagonal hatching in `ember`, like water on a technical drawing | OSM water |
| Stop shelters | Small wireframe shelter (roof, back panel, bench) in `brick`. Waiting riders are dots queued beside it, in rows of 10 | Timeline `waitingAfter` |
| Left behind | A burst of white-hot dots leaving the queue as the bus pulls away, then a "23 left" tag for 10 s | New engine field `leftBehind` |
| Campuses | Faint dashed boundaries with names in `paper` | `data/systems/rutgers-nb/inputs/campuses.geojson` |

## 5. The inspection window (the memorable part)

When a bus is tracked, a window opens in the right side of the view: a close-up of that bus, at full detail, turning slowly on a black field. Lines run from parts of the bus to labels around it, like callouts on an engineering drawing:

```
                    ┌───────────────────────────────────────────┐
  Route LX ─────────┼──  [ dot-matrix sign: LX ]                │
                    │     ╱‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾‾╲          │
  52 seated ────────┼──  │ ▫▪ ▪▪ ▪▪ ▪▪ ▪▪ ▪▪ ▪▪ ▪▪ ▪▫ │          │
  18 standing ──────┼──  │  · · · · · · · · · · ·      │          │
  On 12, off 3 ─────┼──  ╞═╡door      ╞═╡door           │          │
  at Scott Hall     │     ╲_(✳)________________(✳)_____╱          │
                    │                                            │
                    │  Bus LX 7, next stop College Hall, 15:04  │
                    └───────────────────────────────────────────┘
```

(The drawing above is a sketch of the layout; the real window is a live 3D render.)

- **Callouts** are tied to the parts they describe: the sign gives the route, the seats give seated riders, the aisle gives standing riders, the doors give who got on and off at the last stop. As the bus fills, you see it and read it at once.
- **Motion:** the bus turns at one revolution per 40 s. Drag to turn it yourself; it resumes after 3 s. With reduced motion it does not turn, and it sits at a three-quarter view.
- **Behaviour at stops:** the doors light up during the dwell, rider dots move in through the door and take the next empty seats, and leaving riders move out. These are animated in the order the timeline gives (alight first, then board). The individual paths of dots are cosmetic; the counts are not.
- **On narrow screens** the window becomes a bottom sheet at half height, with the callouts as a list under a smaller render.

## 6. Layout and HUD

Full viewport. Black. The HUD sits in thin rectangular frames with small corner ticks, like the title block and border of a drawing sheet. Text is sentence case. No all-caps labels, no monospace.

```
┌─────────────────────────────────────────────────────────────────────────────────────┐
│ Simulated    Wednesday 9 December, 15:02:31    ‖  0.05× 0.1× ¼× ½× 1× 4× 16×   Exit │
├──────────────────┬───────────────────────────────────────────────┬──────────────────┤
│ Buses on the road│                                               │ Bus LX 7         │
│ 53 of 88         │                                               │ [inspection      │
│                  │              3D campus (wireframe)            │  window,         │
│ LX  7  ████░ 70  │                                               │  section 5]      │
│ LX 11  ██░░░ 31  │                                               │                  │
│ B   3  ███░░ 44  │                                               │ Next College Hall│
│ …                │                                               │ 15:04, 3.2 late  │
│ Find a bus  /    │                                               │ Ahead 1.1 min    │
│                  │                                               │ Behind 9.4 min   │
├──────────────────┴───────────────────────────────────────────────┴──────────────────┤
│ 15:02  LX 7 left Scott Hall full, 23 people left behind                              │
│ ▁▂▅█▃▁▁▂▆█▂▁ timeline with left-behind marks                                         │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

- **Type:** IBM Plex Sans Condensed for the HUD, with tabular figures so numbers don't jitter as they change. Weights 400 and 600 only. Numbers that matter (load, minutes late, gaps) are set larger in `signal`; labels are smaller in `paper`.
- **Frames:** 1 px lines in `brick`, with 8 px corner ticks in `signal`. The tracked bus's frame gets ticks in white-hot.
- **Fleet list:** grouped by route, each row a small load bar drawn as an outline that fills. Full buses are white-hot.
- **Event log:** plain sentences ("LX 7 left Scott Hall full, 23 people left behind"), newest first. One toggle filters it to the tracked bus.
- **Call signs:** route plus a number in order of first trip ("LX 7"). The same bus keeps its number all day.

## 7. Motion

Following the design-engineering rules: only motion that tells you something, custom easing, nothing on keyboard actions.

| Moment | Motion | Timing |
|---|---|---|
| Opening the view (once per visit) | **The one orchestrated moment.** The ground grid, then streets, then buildings, then buses draw themselves in as strokes, as if plotted | 1.2 s total, ease-out `cubic-bezier(0.23, 1, 0.32, 1)`. Skipped on later opens in the same visit and with reduced motion |
| Picking a bus with the mouse | Camera glides to it | 650 ms, ease-in-out `cubic-bezier(0.77, 0, 0.175, 1)` |
| Picking a bus with the keyboard (`[`, `]`, Tab, search) | Camera cuts instantly | 0 ms. Keyboard actions repeat often; animating them would feel slow |
| Inspection window opening | Fades in and scales from 0.97 | 200 ms ease-out |
| HUD numbers changing | No animation; they just change | — |
| Left-behind burst | Dots drift out and fade | 2 s, it is an event, not UI |
| Wheels and travelling dash | Tied to distance travelled and sim time, so they stop when the simulation is paused | — |
| Buttons | Press feedback, scale 0.97 | 120 ms ease-out |

**Reduced motion:** no draw-in, no camera glides (cuts instead), no turning in the window, no travelling dashes, bursts shown as a static ring with the count.

## 8. Tracking and time control

Carried over from the cyan plan; only the look has changed.

**Picking a bus**
- Click or tap a bus (24 px hit area; the nearest bus to the pointer wins).
- Pick it from the fleet list.
- `/` opens a search by call sign or route.
- `[` and `]` step to the previous or next bus on the same route; Tab steps through every bus in service.

**Camera modes** (keys 1–4)
1. **Overview:** orbit, about 55° tilt, the whole network in frame.
2. **Follow:** a damped chase camera 60 m back and 35 m up, looking 150 m ahead along the street.
3. **Street:** low, 12 m up, beside the bus, at full wireframe detail.
4. **Plan:** straight down, north up, following the bus. This is the closest to a printed drawing and the best mode for screenshots.

**While a bus is tracked**
- Other buses drop to `brick`; its route goes to `signal`.
- The buses ahead and behind on its route get tags with the gap in minutes.
- The bus file (under the inspection window) shows: next stop and ETA, load with a sparkline for the day so far, on and off at the last stop, people it has left behind today, minutes early or late, holding time at timepoints.
- Release with Esc, clicking empty ground, or "Stop following". The camera returns to Overview (glide with the mouse, cut with the keyboard).
- If the bus finishes service, the file says "Out of service at 22:41" and offers the next bus on that route.

**Speeds:** 0.05×, 0.1×, ¼×, ½×, 1×, 4×, 16×. At 1× (the current pace) a real second is about 11 simulated minutes, so 0.1× is about 1 simulated minute per second. A **Real time** option (1:1) is for watching one stop. Space plays or pauses. When paused, `,` and `.` step 10 s, and with Shift 1 minute.

**Slow near events** (off by default): while following, playback drops to ¼× during a dwell where people are left behind, then returns to the chosen speed.

**Smooth movement:** buses travel along the street shape by distance, easing over the last 40 m before a stop. Arrival and departure times are the simulation's.

## 9. Where it lives

- **Entry points:** "Open 3D view" on the hero map of "The day"; "Replay in 3D" on the finals tab and on lab results.
- **Address:** `#ops`, with optional `?day=class|finals|lab&bus=LX-7&t=15:00&speed=0.25&scheme=red|amber|day`, so a view can be linked and reopened exactly.
- **Leaving:** Esc or Exit returns to the tab you came from at the same time of day.
- **No WebGL2:** the view says so and offers the 2D map.

## 10. Technical design

### Libraries
- Three.js, one pinned version, vendored in `assets/vendor/three/`, loaded with an import map.
- Add-ons: `OrbitControls`; `Line2`, `LineSegments2`, `LineMaterial`, `LineSegmentsGeometry` (lines thicker than 1 px, which WebGL's own lines can't do); `EffectComposer`, `RenderPass`, `UnrealBloomPass`, `OutputPass`; `CSS2DRenderer` for tags and callouts.
- About 750 KB minified before compression. No other dependencies.

### How the glow is made
Each line is drawn twice: a thin pale core (`paper` or white-hot, about 1 px) and a wider `signal` line underneath (about 2.5 px). Bloom runs on top of that at half resolution, only on the line layer, so the HUD and labels stay sharp. Lines fade with distance (a depth fade in the line shader) to give depth without shading. This is what makes the reference image look the way it does: hot cores, red halos.

### Building the wireframe bus
- `busModel.js` builds the bus from its parameters into three line sets: body (windows, doors, roof), wheels (with spokes, so they can turn), seats.
- One shared geometry per detail level. All buses are drawn as instances of it, so 88 buses cost a handful of draw calls.
- Rider dots are one instanced point set per detail level, with per-instance seat positions. Filling a bus is changing a count, not rebuilding geometry.
- The destination sign is a small dot grid lit from a 5×7 font table.

### Modules (`assets/web/ops/`)

| File | Job |
|---|---|
| `replay.js` | The time model shared with the 2D map (`busAt`, `waitingAt`, call signs, events by time). `story.js` is refactored to use it so both views always agree |
| `geo.js` | Lat/lon to local metres; projects stops onto shapes; stop-to-stop sections with distances |
| `scene.js` | Renderer, cameras, line layers, bloom, depth fade, adaptive quality |
| `palette.js` | The three schemes (red, amber, day plot) and their tokens |
| `busModel.js` | The procedural wireframe bus at three detail levels, seats, sign |
| `world.js` | Ground grid, curbs, river hatching, buildings (one merged line set and one black occluder) |
| `routes.js` | Route lines, travelling dash, highlighting |
| `fleet.js` | Bus instances, rider dots, wheel turning, door lights, bunching links |
| `stops.js` | Shelters, waiting queues, left-behind bursts (pooled) |
| `inspect.js` | The inspection window: its own small renderer, slow turn, callouts |
| `track.js` | Picking, camera modes, ahead and behind gaps |
| `hud.js` | Top bar, fleet list, bus file, event log, timeline |
| `time.js` | Clock, speeds, stepping, slow-near-events, deep links |
| `ops.js` | Loads data, wires modules, enters and leaves the view, the draw-in |

### Coordinates
East and north in metres from the mean stop position; y is up. The campus is about 6 × 5 km, so single-precision floats are fine.

### Performance
- **Target:** 60 fps at 1080p on an integrated laptop GPU, under 150 draw calls.
- **Line count is the main cost.** Budget: buildings about 40,000 segments merged; buses at level 1 about 120 segments each; level 0 (about 900 segments) only for the tracked bus and the inspection window.
- **Adaptive quality,** if frames stay under 45 for 2 s, step down in this order: pixel ratio 1; bloom off (the pale core still reads on black); building floor lines off; all buses at level 2 except the tracked one.
- Rendering stops when the tab is hidden or the view is closed. The inspection window renders at 30 fps.

### Accessibility
- Every control works from the keyboard, with visible focus (a white-hot 2 px ring).
- The HUD and bus file are real HTML, so screen readers can read them; updates are announced politely, at most once every 5 s.
- `prefers-reduced-motion`: see section 7.
- `prefers-contrast: more`: bloom off, lines thicker, dim tones raised one step.
- Amber and day-plot schemes, section 3.

## 11. Data work

| Need | Source | New output |
|---|---|---|
| Route shapes | GTFS `shapes.txt`, each route's main pattern, simplified to 2 m | `geo.routes[r] = {shape, stopAt}` |
| Curbs | The same shapes offset 5 m each side, merged where routes share a street | `geo.curbs` |
| Buildings | OSM `building=*` inside the campus polygons plus 300 m, cached in `data/systems/rutgers-nb/raw/osm/buildings_geom.json`. Height from `height`, else `building:levels` × 3.5 m, else 3 floors | `geo.buildings` (footprint, floors) |
| River | OSM `natural=water` / `waterway=riverbank` | `geo.water` |
| Campus zones | `data/systems/rutgers-nb/inputs/campuses.geojson` | `geo.campuses` |
| On, off, left behind, schedule deviation per stop event | Engine change: with `record.timeline` on, add `boarded, alighted, leftBehind, schedArr` to each vehicle event (all already computed inside the engine) | Longer `vehicleEvents` rows; older files still load |
| Arrivals per building | Engine change: `classArrivalsByBuilding5min` | Floor lines lighting at bell times |
| Real bus positions (later) | `data/systems/rutgers-nb/observed/positions/<date>.csv.gz` from the logger | `ops_real_<date>.js` |

- **New script:** `engine/build/make_geo.py` writes `data/systems/rutgers-nb/bundles/geo_data.js` (target under 1.5 MB).
- **After the engine change:** rerun `make_story.js` and `make_finals.js`. A check script confirms every summary number is identical before and after, since recording must not change results.

## 12. Phases

| Phase | Builds | Done when | Size |
|---|---|---|---|
| **0** ✅ | 0.1× and ¼× on the 2D map | Built | done |
| **1 The bus, alone** | `busModel.js`, line rendering with core and halo, bloom, the three colour schemes, a test page with one bus turning and a load slider filling its seats | You approve the look on one bus before anything else is built. Screenshots in red, amber and day plot | S |
| **2 Static world** | `make_geo.py`; ground, curbs, buildings with occluder, river, shelters, routes; enter and exit; Overview camera; the draw-in | 60 fps on the target laptop; stops within 5 m of the 2D map positions | M |
| **3 Moving fleet** | `replay.js` shared with `story.js`; buses on shapes at three detail levels; rider dots; wheels; waiting queues; full speed bar and stepping; deep links | At 10 sample times the 3D view and the 2D map show the same buses and the same waiting counts (automated test) | M |
| **4 Tracking and inspection** | Picking, call signs, fleet list and search, camera modes, the inspection window with callouts, bus file, ahead and behind gaps, event log | Any bus can be followed through a day at 0.1× with no camera jumps; the window's numbers match the timeline | L |
| **5 Data extensions** | Engine fields; left-behind bursts; bunching links; building floor lines at bell times; finals and lab replays; real-bus overlay | Summary numbers unchanged after the engine change | M |
| **6 Hardening** | Adaptive quality, reduced motion, high contrast, touch and mobile layout, browser checks | Chrome, Edge, Firefox; one low-end laptop; a keyboard-only run-through | S–M |

Phase 1 is new and deliberately small: it settles the look on a single bus, so a second redesign costs a day, not a week. Phases 1–4 make a usable feature; 5 and 6 can follow in either order.

## 13. Honesty rules

- A fixed "Simulated" tag sits in the top bar. Real logged buses, once added, are labelled "Logged" and drawn as outline-only buses with no seats.
- These are not simulation results, and the "About this view" panel says so:
  - the bus model (a generic 40-foot bus, not the actual Rutgers fleet);
  - the 2.5× bus size in the overview;
  - riders taking seats front to back, and the paths of dots through the doors;
  - easing near stops;
  - glow and depth fade;
  - building heights where OSM has none.
- The simulation's capacity (40 seated, 70 total) is the one used in every result, so the seat picture and the numbers agree.

## 14. Testing

- **Agreement test** (`assets/web/ops/test_parity.js`, Node): at sample times, `replay.js` gives the same buses, positions and waiting counts as the 2D code did before the refactor.
- **Engine check:** every scenario summary identical before and after the new timeline fields.
- **Seat check:** for 20 random stop events, rider dots drawn = load in the timeline, seated = min(load, 40).
- **Visual checks:** screenshots at fixed times (`#ops?t=08:00`, `15:00`, `20:30`) in each colour scheme, at each phase.
- **Frame rate:** `?stats=1` overlay logs fps, draw calls and line segments; recorded each phase.
- **Interaction:** follow LX 7 from 7 am to 10 am at 0.1×: no jumps, the window and the event log agree, release returns to Overview.

## 15. Decisions for you

1. **Red or amber as the default?** Recommended: red, as in your reference, with amber one click away in settings. About 1 in 12 men has some red-green colour blindness, and protanopes see this red as dark; the amber scheme covers them.
2. **Bus model detail:** the full model as in section 4 (recommended), or a simpler body without seats. Seats are what make load visible, so they are worth the extra lines.
3. **Inspection window position:** right-side panel (recommended on desktop) or a corner picture-in-picture that floats over the scene.
4. **Buildings:** footprints with floor lines (recommended), or plain boxes from the Rutgers building list (quicker, plainer).
5. **Separate view or replace the hero map?** Recommended: separate. The story page stays light and fast, and the 3D view loads its 1–2 MB only when opened.
6. **Sound:** off by default.

## 16. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| Red glow on black is tiring to look at for long | People close the view sooner | Day-plot scheme; bloom kept low (strength about 0.6); HUD text in pale pink, not red |
| Too many lines (buildings plus 88 detailed buses) | Low frame rate, visual mess | Detail levels, black building occluders, merged geometry, adaptive quality |
| Protanopes can't see the red well | Buses fade into the black | Amber scheme; pale cores keep every line visible whatever the hue |
| OSM missing some academic building footprints | Gaps in the skyline | Fallback box at the Rutgers building point; list the gaps |
| A GTFS shape misses a stop | Bus jumps at the stop | Snap stops to shapes within 25 m; report the rest |
| Wrong times after the `story.js` refactor | Map and story disagree | Agreement test before any 3D work |
| The look outshines the findings | Pretty, says less | Principle 2: nothing is white-hot unless the data says stress |
