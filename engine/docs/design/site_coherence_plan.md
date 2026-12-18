# Making the site one coherent argument

Status: **option A chosen and built locally, 17 Dec 2026** (not deployed). The fit landed on **25%**, not 35%: over 10 seeds and the full 7 am–10 pm curve of share of bus time full (Mon 7 + Wed 9 Dec), 25% fits best and 20–30% almost as well. Under it: 15% late (13–16%), 19% from home, 2% between classes; about 550 left behind a day; unlimited bus room changes nothing clear, perfect running times give +1,400 on time. Only both-door boarding is a clear gain (+180, 60–260); drivers never waiting is clearly worse. So the storyline in §3 changes: **the buses have room; lateness comes from buses running off the timetable that students plan their first trip around.** Open: real loops run slower than the model on 5–6 of 10 routes (so lateness is likely understated); real buses fill in the evening (8–10 pm) when the model's are empty; the exam day is not rerun.

Audience: people who already know the Rutgers–New Brunswick buses: DOTS staff, transit planners, faculty, students who ride every day. They know that LX is packed at 3 pm and that most commuters drive. They don't need the system explained. What they need is to trust the numbers, so every figure has to say where it comes from and how sure it is.

## 1. What we now know

| Finding | Evidence | What it does to the story |
|---|---|---|
| Fleet matches reality | Peak buses at once per route: simulated = real on Mon–Thu 7–10 Dec (LX 11, B 8, EE 7, A 5, H 4, REX L 5, REX B 4, F 4, BL 2, C 1; 51 in all) | The supply side can be trusted. The "19 buses on LX" on the Schedule and Time–distance pages counts GTFS blocks over the whole day, not buses: relabel it. |
| How evenly buses are spaced mostly matches | 7 of 10 routes fall inside the 20-seed simulated range on Wed 9 Dec | Keep this as the main validation. Say which 3 routes don't match and why. |
| With everyone on foot or bus, crowding is about 7 times too high | Real `occupancy_status`, Wed 9 Dec: 2.7% FULL at 3 pm, 0.6% all day, 26% EMPTY at 3 pm. Simulated with 100% bus users: 20% full at 3 pm, 6.7% all day, 10% empty | The headline "29% late" and "49,000 left behind" come from a city where nobody drives. That is not Rutgers. |
| About 35% bus users matches the real crowding | Sweep, seed 1: at 30–40% bus users the simulation is 1.7–4.0% full at 3 pm, 0.5–1.2% all day, 23–27% empty at 3 pm | This gives a calibrated central case. The default should come from data, not from "everyone rides". |
| But ridership then looks too low | At 35% the simulation has about 20,000 boardings a day. Rutgers has published 50,000–65,000 riders a day (older figures, all riders, not only trips to class) | Two data sources disagree. The likely gap: trips that aren't to class (return trips home, dining, library, gym, staff), which the model adds only as 10% of student trips. That share also wrongly shrinks as the slider lowers bus use. State this tension openly; don't hide it. |
| Lateness comes from trips from home, not from crowding between classes | Between-class trips: 2–5% late at every bus-user share. Trips from home: 19–36% | The real finding is about how students time their first trip of the day, not about bus capacity. The "racing between classes" framing on the landing page is wrong. |
| Lateness itself cannot be checked against real data | No real data on arrival at class exists | Every lateness figure is a model output. Present it as "if students behave like this", with the margin and bus-share sensitivities beside it. |
| One run is not enough | 20 paired seeds: LX and B 25% more often gives +490 (330 to 920) on-time trips, not the single-run +14; the spacing rules can't be told apart from no change | Every result comes from many runs on the same random draws (common random numbers), with 90% ranges (already built). |

## 2. The decision this plan needs from you

**What is the central case: the numbers in headlines, the landing counters and the 3D replay?**

- **A. Calibrated (recommended).** Set the bus-user share to the value that best matches the real occupancy pattern (about 35%, fitted on several seeds and several days, not by eye). The headline becomes "under today's conditions". The slider stays, showing other shares, and 100% becomes "if every student took the bus or walked", a stress test. This is the version an informed reader will believe.
- **B. 100% default (what the slider does now).** The headline stays at about 29% late and needs a heavy caveat on every page. Readers who know Rutgers will reject it at a glance.
- **C. No single central case.** Show every headline as a curve over bus-user share. This is the most honest, but the replay needs one day, so A is needed for the graphics anyway.

The rest of this plan assumes **A**. With B, every section below changes only its defaults.

## 3. The storyline

One sentence, and every page serves it:

> The buses have enough vehicles and run close to their timetable, but demand arrives in 10-minute waves at every bell. When students leave home timed to catch one particular bus, a full bus or a bunched gap makes them late; between classes the 30–40 minute registration rule absorbs most delays. What helps most is moving more people per minute at the busiest stops (both-door boarding, more LX and B), not spacing buses out.

The order of the argument, which the tabs follow:

1. **The day:** see it happen (calibrated central case).
2. **Why late:** the rush → where it breaks → what lateness is made of (from home vs between classes) → **who rides** (bus-user share, new) → **leaving home** (margin) → is the model right (spacing between buses, time–distance, occupancy, fleet) → **fixes** (ranked by ranges and cost).
3. **Try it yourself:** the mechanics, for people who want them.
4. **More detail:** timetable, exam day (only rerun when asked), how it was built.

## 4. Page by page

### The day (landing; stays minimal)
- Replay the calibrated central case. Change the counter label to "trips to class so far", since students who drive aren't counted.
- Keep the "Simulated" badge; its tooltip gives the bus-user share and the 20-day range.
- Change the title from "Racing the clock to class" to something that doesn't promise between-class drama the data doesn't show. Options: "The 3 o'clock wave", "Ten-minute waves".
- Fix the speed button: it shows "2×" but runs at 20×.
- Mobile: the tab bar overflows and hides "More detail".

### Why are trips late (the core)

| Stop | Now | Change |
|---|---|---|
| The rush | Boardings by hour, one run | Central case with a band; mark the 7 bell times; add real occupancy by hour as a second line (share not empty), so the wave is shown in real data, not only in the model |
| Full buses | Left behind at the worst stop-hours | Central case with ranges. Add: where real buses report FULL (stop and hour, from the logs). If they agree (The Yard and College Hall at 3 pm), that's the second validation. Give left-behinds per 1,000 boardings as well as the total |
| Where the minutes go | The home/between split is built | Lead with the split. Keep the diagnostic bars (unlimited room, perfect buses) |
| **Who rides** (new) | The slider exists only in the lab | Curve of share late and left-behinds against bus-user share (20 seeds), with the real-occupancy match marked: "the calibrated point". State the ridership tension in one paragraph |
| Leaving home | Built (margin sweep) | Redo under the central case. Pair it with "Who rides": these are the two assumptions that move the headline most |
| Headway variation | Real vs simulated, 20 seeds | Name the 3 routes outside the range and give a likely reason. Add the TCQSM grades (A–F) for the spread of gaps between buses |
| Time–distance | Real vs simulated | Relabel "19 buses for 288 trips" as "11 buses at the peak" (GTFS blocks ≠ buses) |
| **Is the model right** (new) | Spread over several tabs | One table: fleet ✓, spacing between buses 7/10 ✓, crowding (calibrated, so not an independent check), ridership ✗ (gap explained), lateness: no real data. Readers who know the system will look for this first |
| Fixes | Ranges and "no clear change" built | Rerun under the central case. Add on-time trips gained per extra bus-hour. Note that the ranking may change, and say so if it does |
| Your own fix (lab) | Bus-user slider built | Default to the central case. Fix the "Classes attended 100%" control, which actually means the model's 80% |

### Try It Yourself
- Widget 3 ("one trip"): add a "students who drive" note. Its 20% full-bus chance should come from the central case.
- Widget 4 ("full bus"): set its default arrival rate from the central case's 3 pm rate at The Yard.
- Assumptions table: add the bus-user share as **calibrated** (to real occupancy, with the date), a third label beside sourced and assumed. Add the margin spread.
- Move the "Before the simulation used this rule, 61%…" note from the page copy to How I built it.

### More detail
- **Timetable:** label the per-route simulated columns as the central case, one simulated day; replace "buses" with the peak number at once.
- **Exam day:** keep the page, but its figures are stale until you ask for a rerun. Add a line saying it uses the 100% assumption and is rerun only on request. Remove the developer commands and the "DRAFT" tag.
- **How I built it:** either finish it or reduce it to the pipeline graphic plus links (README, methods). Add a data-sources section.

### Across the site
- One glossary of terms used the same way everywhere: *trip to class*, *late* (arriving after the class starts), *left behind* (a full bus passed you), *bus user*, *simulated day*, *middle 90%*.
- Rounding: counts to 2 significant figures in text, shares to whole percents, ranges always "across N simulated days".
- Footer on every page: model version, data dates (GTFS 5 Dec, logs 5–16 Dec, sections Fall 2026), author and contact, link to the code.
- Description and link-preview tags for sharing.

## 5. Engine and data work, in order

1. **Fix other riders.** Base the extra non-class trips on all students, not on bus users, so they don't shrink with the slider. Then decide whether to raise the 10%. This is the likely way to close the ridership gap, so it comes before calibration.
2. **Students who drive between campuses.** Decide: either drivers vanish (now), or commuters drive to their class campus and some still ride the bus for cross-campus hops. The second is more realistic but adds a parking model. Recommend: vanish for now, and say so.
3. **Calibrate the bus-user share.** Fit it on 20 seeds against real occupancy on all four class weekdays (7–10 Dec): share FULL by hour, share EMPTY by hour, and FULL by stop where possible. Report the fitted share with a range. Check that total boardings land in a defensible range after step 1.
4. **Make the fitted share the default** (`busUserShare` in the engine), with a dated comment saying where it comes from.
5. **Rerun the batch** for the central case: every scenario, the margin sweep, and a new bus-user share sweep (100, 80, 60, 50, 40, 35, 30, 20%), 20 seeds each, no exam day. About 600 runs, about 45 minutes.
6. Rebuild the bundles, the class-day validation seeds (`sim_seeds.js` + `validate_sim.py`), the timetable page and the site; run the checks.
7. Rewrite the text page by page against §3 and §4, read it through once as a DOTS planner would, then deploy (only with your OK).

## 6. Already done (local, not deployed)
- Margin spread per student; random draws keyed per student (common random numbers); a 3× faster route finder with identical results.
- Batch runner (`engine/analysis/run_batch.js`): resumable, exam day only with `--only finals`. The class-day batch is paused at about 45% and will be redone at step 5.
- 90% ranges, the home/between split, the Leaving home stop, ranged Fixes with "no clear change", the lab noise note, the Simulated badge.
- The bus-user share slider in the lab (default 100%).

## 7. Left out on purpose
- Exam-day reruns (only when you ask).
- The eight-university comparison (data exists; separate project).
- The ride-along occupancy field check (parked idea; it would make the calibration in step 3 much stronger, so it's the natural next project).
