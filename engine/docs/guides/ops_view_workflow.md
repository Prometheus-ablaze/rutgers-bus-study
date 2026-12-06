# Ops view: how we build it

A repeatable routine for building the 3D Ops view described in [graphics_upgrade_plan.md](../design/graphics_upgrade_plan.md). For now each step is run by hand, one iteration at a time. The routine is written so it can later run as a single command or a Claude skill without changing what it does.

Status: outline. Nothing here is built yet.

---

## 1. The idea in one line

Every change to the look goes through the same loop. Write a short brief, change one thing, take the same fixed set of screenshots, check them against the same checklist, then record the decision. Because the inputs (reference, palette, bus spec) and the outputs (screenshot set, log) are always the same, results stay consistent between sessions and between people.

## 2. The fixed inputs

These files are the single source of truth. The look changes only by editing them, never by one-off tweaks hidden in the code.

| File | Holds | Changed when |
|---|---|---|
| `assets/reference/` | The reference image(s), named by date, e.g. `2026-12-05_red_wireframe_bus.png` | You add a new reference |
| `assets/theme/palette.js` | The colour tokens for the red, amber and day-plot schemes (section 3 of the plan) | A colour decision is made |
| `assets/models/bus_spec.json` | The bus's measurements: length, width, height, window grid, doors, wheelbase, seat rows, capacity, sign size | A shape decision is made |
| `assets/theme/look.json` | Rendering settings: line widths for core and halo, bloom strength and radius, depth fade, rotation speed | A glow decision is made |
| `engine/docs/guides/ops_view_checklist.md` | The review checklist (section 5) | We learn a new way it can go wrong |

The code (`busModel.js`, `scene.js` and the rest) reads these files and holds no magic numbers of its own. That way, "make the windows taller" means editing one value in `bus_spec.json` and re-taking screenshots.

## 3. The loop (one iteration)

| Step | Who | What | Output |
|---|---|---|---|
| 1. Brief | You, or me from your feedback | One or two sentences on what changes and why, e.g. "Seats too busy at overview distance; show them only at detail level 0" | A new entry in `engine/docs/logs/ops_view_log.md` |
| 2. Change | Me | Edit the spec or settings files first; edit code only if the files can't express it. One change per iteration | A small diff |
| 3. Checks | Me | Run the automated checks (section 6). If one fails, fix it before taking screenshots | Pass or fail |
| 4. Screenshots | Me, in the browser pane | Take the fixed shot set (section 4) | `assets/shots/<date>_<n>/` |
| 5. Review | Me first, then you | Go through the checklist (section 5); put this iteration's shots beside the last approved set and the reference | Notes in the log entry |
| 6. Decide | You | Approve, change, or roll back | "Approved", "Revise: …" or "Revert" in the log |
| 7. Record | Me | If approved, the shot set becomes the new baseline; update the plan if a decision in its section 15 was settled | Updated baseline, updated plan |

Rules for the loop:
- **One change per iteration.** If two things change at once and it looks worse, we can't tell which one did it.
- **Spec before code.** If a change can't be expressed in the spec files, first add a field to them, then use it.
- **Nothing is approved without screenshots.** Not "it should look fine".
- **Rolling back is cheap.** Each iteration's spec files are copied into its shot folder, so going back means copying them over.

## 4. The fixed shot set

The same cameras, the same time of day and the same data every time, so two sets can be compared side by side. The test page reads them from the address, so each shot is just a link:

| Shot | Address (bus test page) | Checks |
|---|---|---|
| A. Three-quarter front | `bus_lab.html?cam=34front&load=35` | Proportions and silhouette; closest to the reference |
| B. Side | `?cam=side&load=35` | Window grid, doors, wheel positions |
| C. Top | `?cam=top&load=35` | Seat layout, rider dots |
| D. Empty, half, full | `?cam=34front&load=0`, `35`, `70` | Seats filling front to back; white-hot at full |
| E. Detail levels | `?cam=34front&lod=0`, `1`, `2` | Each level reads at its distance |
| F. Schemes | shot A with `&scheme=red`, `amber`, `day` | All three work |
| G. Reduced motion | shot A with `&motion=reduce` | Static, still readable |

Once the campus exists (phase 2 and later), add scene shots at fixed times: `#ops?t=08:00`, `15:00` and `20:30`, in Overview and in Plan.

All shots are 1600 × 1000 and named `A_34front.png`, `D_load70.png` and so on, so folders line up file for file.

## 5. Review checklist (first version)

**Matches the reference**
- [ ] The background is pure black, and nothing has a filled surface except the building occluders.
- [ ] Lines have a pale core and a red halo, and near lines are brighter than far ones.
- [ ] The interior (seats, wheels, windows) can be seen through the body without turning into a tangle.

**Says something true**
- [ ] The number of rider dots equals the load; seated riders = min(load, 40).
- [ ] Only full, left-behind or bunched states are white-hot.
- [ ] Every number in 3D is also in the screen text (HUD).

**Readable and calm**
- [ ] Text contrast is at least 4.5:1 (palette tokens only; no new colours).
- [ ] The bloom never covers a label.
- [ ] At overview distance, buses read as buses, not noise.

**Craft**
- [ ] No all-caps labels, no monospace font, no middle-dot separators.
- [ ] Keyboard actions don't animate; mouse camera moves use the ease-in-out curve.
- [ ] Reduced motion is respected.

**Performance**
- [ ] The `?stats=1` overlay shows 60 fps; draw calls and line segments are within budget (plan section 10).

The checklist grows: each time you reject something for a reason it doesn't cover, that reason becomes a new line.

## 6. Automated checks (run before every shot set)

| Check | Command (planned) | Catches |
|---|---|---|
| Palette contrast | `node engine/checks/check_palette.js` | A token edited below 4.5:1 for text, or a text token used for geometry |
| Bus spec sanity | `node engine/checks/check_spec.js` | Seats that don't fit inside the body, doors overlapping wheels, capacity different from the engine's |
| Seat filling | `node assets/web/ops/check_seats.js` | Rider-dot count differing from the load at every load from 0 to 70 |
| Replay agreement (phase 3 on) | `node assets/web/ops/test_parity.js` | The 3D view and the 2D map disagreeing about buses or queues |
| Summary unchanged (phase 5) | `node engine/checks/check_summaries.js` | The engine change altering any result |

## 7. The log

`engine/docs/logs/ops_view_log.md` holds one entry per iteration, newest first:

```
## 2026-12-08, iteration 3: taller windows
Brief: windows read as slits in shot B; reference has them about 45% of body height.
Change: bus_spec.json window.height 0.9 → 1.3 m
Checks: all pass
Shots: assets/shots/2026-12-08_3/
Review: B and A closer to the reference; seats now partly hidden by window frames at lod 1.
Decision: approved. Follow-up: thin the window frame at lod 1.
```

This keeps every decision and the reason for it, so a new session (or a new person) can pick up where we stopped without re-arguing settled choices.

## 8. How often

- **Now (manual):** one or two iterations per working session. Each session starts by reading the last log entry and ends with a decision recorded.
- **Weekly:** look at the approved shots from the week side by side, to catch slow drift away from the reference that single steps hide.
- **At each phase end:** a full review against the plan's "done when" column, with every shot in all three schemes.

## 9. Making it automatic later

Once the loop has run by hand a few times and the steps stop changing:
1. **One command for shots (built 2026-12-05):** `node engine/checks/shoot.mjs <iteration name>` drives the installed Chrome or Edge headless (no packages), takes the whole shot set A–G plus scene shots, copies the spec files beside them, and measures frame rate into `report.json`. `--perf` measures only; `OPS_ONLY=<regex>` retakes some shots. Close the app's browser pane first, or it competes for the GPU. Still to add: a side-by-side page against the last approved set.
2. **A Claude skill, `ops-iterate`:** takes a brief, then runs steps 2–5 of the loop and stops for your decision at step 6. It follows this document, so the manual and automatic versions behave the same.
3. **Optional pixel-difference check:** flags shots that changed when the brief said they shouldn't (for example, a palette change that moved geometry).

---

## 10. How we start the model (phase 1)

The first goal is one wireframe bus on a test page that you approve before anything else is built. It's built from coarse to fine, and each step below is one iteration of the loop, with its own shots and your decision.

**Setup (one time)**
1. **Reference:** save the reference image into `assets/reference/`. It came in through chat, so I can't save it myself; you drop the file there.
2. **Three.js:** download one pinned version into `assets/vendor/three/`. This is a download, so I'll name the version and size and ask before doing it.
3. **First spec files:** `bus_spec.json`, `palette.js` and `look.json`, filled from the plan. The bus starts at 12.2 × 2.6 × 3.2 m, with 6 window panes a side, 2 doors, 2 axles, 10 rows of 2+2 seats (40 seats) and a capacity of 70. I'll check the 40-seat and 70-rider figures against the engine's parameters, so the drawing and the results agree.
4. **Test page `assets/web/ops/bus_lab.html`:** one bus on black, with orbit controls and small controls for load (0–70), detail level, colour scheme and camera preset. It reads the address so the shot set can be linked.

**Build order (one iteration each)**

| # | Iteration | What you judge |
|---|---|---|
| 1 | Body box only, in plain 1 px red lines, no glow | Proportions and silhouette against the reference |
| 2 | Glow: pale core, red halo, bloom, depth fade | Whether it now "feels like" the reference. The most important checkpoint |
| 3 | Windows, windscreens, doors | Whether it reads as a bus, not a box |
| 4 | Wheels with spokes, and wheel arches | Detail versus clutter |
| 5 | Seats, seen through the body | Whether the interior shows without tangling |
| 6 | Rider dots filling the seats with the load slider; white-hot at 70 | Whether load is obvious at a glance |
| 7 | Dot-matrix sign showing the route | Legible at three-quarter and side views |
| 8 | Detail levels 1 and 2 | Whether it still reads as a bus when small |
| 9 | Amber and day-plot schemes | Both work as well as red |

Phase 1 ends when you approve shot set A–G from iteration 9. Then phase 2 (the campus) begins with the same loop.

**What I need from you to start:** the reference image in `assets/reference/`, and an OK to download Three.js.
