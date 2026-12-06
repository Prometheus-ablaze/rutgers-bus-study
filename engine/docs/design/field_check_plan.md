# DRAFT: Check the load estimates live, by riding the buses

Status: **PARKED** (5 Dec 2026). Draft only; nothing in here is built. Resume only on an explicit request. Follows on from `engine/docs/design/occupancy_plan.md`.

## The idea

For every bus you ride, at every stop, we keep three readings of the same moment:

| Reading | Source | Recorded how |
|---|---|---|
| **A. TripShot** | `occupancy_status` in the live feed | automatically, every 30 s, by the logger that is already running |
| **B. Estimator** | our estimate: riders, low–high range, level | automatically, every 30 s, written **before** anyone looks at it |
| **C. You** | your head count on the bus or at the stop | entered by you during the ride |

Then we compare them. B against C tests our estimates and assumptions. A against C tells us what TripShot's levels really mean. Once we know that, TripShot can stand in for a person on every bus, all day.

**Rule: the estimate is frozen before the ride.** The estimator logs its output on its own schedule, and its settings are fixed for a whole set of rides. If we change the estimator after seeing your counts, we can no longer test it on those counts. Changes happen only between rounds (see "Calibration rounds").

## What each ride tests

Each assumption gets a test that can pass or fail it.

| Assumption (where it lives) | What we look at | Fails if |
|---|---|---|
| `occupancy_status` measures real load | TripShot level against your count | the levels don't rise with your counts |
| Arrival rate at each stop, from the class schedule (layer 1) | people waiting when the bus arrives, against the estimate | off by more than about 30% at most peak stops |
| A long gap means a fuller bus (layer 2) | load on buses after long gaps against short gaps | there is no clear difference |
| Students attend 80% of classes; +10% other riders (`DEFAULTS`) | total load across the whole ride, off-peak and peak | always too high or always too low, on every route |
| Alighting shares by stop | how many get off at each stop | wrong at the big stops (student centers) |
| Capacity 70 crowded, about 40 seated | when you call the bus full, and how many people that is | buses fill up well below or above 70 |
| Riders arrive evenly within each 15-minute window | the waves right after class changes | the estimator misses the peak minutes |

## Your job on a ride

**At each stop, after the doors close, record:**

1. Time (automatic if you use the field page)
2. Bus number (the number on the bus, which matches `vehicle_label` in the feed) and route
3. Stop
4. **Riders on board**: an exact count if you can, otherwise to the nearest 5
5. Standing: none / some / aisle full
6. Riders left behind at the stop, if any
7. Anything unusual, as a note (event, rain, bus broke down, a second bus right behind)

**At a stop without riding:** time, stop, people waiting when the bus arrives, boarded, left behind, bus number.

Count people only. No photos of riders and no names. You don't need to talk to the driver.

## How you log it: two options (choose one)

| Option | How it works | Good | Bad |
|---|---|---|---|
| **1. Field page on your phone** | a small page shows the bus you're on with TripShot's level and our estimate next to it, plus big buttons to enter your count | fast; exact timestamps; the three readings show up together | has to be built; needs a way to get the live data to the phone (the Cloudflare Worker could serve it) |
| **2. Tell Claude in chat** | you message as you ride ("B 2756, Busch SC, 11:41, 48 on, aisle full") and Claude logs it against A and B | nothing to build except the logging | slower to type; times are when you send, not when you saw |

Either way, every observation goes into `data/systems/rutgers-nb/raw/counts/field_log.csv`, one row per observation.

**Problem with showing A and B during the ride:** if you see the estimate before you count, you may count toward it. Option 1 shows them only **after** you save your count.

## What to ride: the sample

The aim is to cover the situations where the estimates are most likely to be wrong, not just to ride a lot.

| Factor | Cover |
|---|---|
| Routes | B, LX, EE (busiest); REXL or BL (the pilot routes); one quiet route as a control |
| Time of day | class-change waves (about 11:30 and 5:00 on Mon/Wed, as a start); mid-morning off-peak; evening |
| Day type | Mon/Wed, Tue/Thu, Fri |
| Bus situation | a bus after a long gap; a bus right behind another (bunched); an on-time bus |
| Direction | both directions on each route |

**How much:** one ride is about 8–15 stop observations. Aim for **150–200 observations in a round**, about 15 rides, with at least 30 at peak times on each of B, LX and EE. That's enough to see a consistent bias and to fill out the TripShot comparison.

## How we score it

| Measure | What it says | Target to pass |
|---|---|---|
| **Bias**: mean of (estimate − count) / count | always too high or too low | within ±15% |
| **Typical error**: median absolute error | how far off a single reading is | within about 10 riders, or within 25% |
| **Range coverage**: share of counts inside the low–high range | whether the ranges are honest | about 80% (much lower means overconfident; near 100% means the range is too wide to be useful) |
| **Level match**: our level against the level your count falls in | whether we'd show the right label | 75% exact, 95% within one level |
| **TripShot table**: your counts grouped by TripShot level | what head count each level means | each level's count range is mostly separate from the next level's |

Scored separately by route, by peak or off-peak, and by bus situation, so a good average can't hide a bad route.

## Calibration rounds

1. **Round 1, check only:** ride with the frozen estimator and score it. Don't change anything yet.
2. **Fit:** for each route and time period, a scale factor = total counted ÷ total estimated. Change the assumption that explains the miss (for example attendance, or one stop's arrival rate). Don't just bolt a correction factor onto everything.
3. **Round 2, test:** new rides, with the estimator frozen again. The fit counts only if round 2 scores better than round 1 on rides it hasn't seen.
4. **TripShot as a sensor:** once A against C is consistent, use TripShot's levels on every bus to recheck the estimator every day, with no rider on board.

## What needs to be built (after this plan is approved)

1. The estimator, version 0: layer 1 (`expected_load.csv` from the simulator) and layer 2 (`engine/analysis/nowcast_load.py`)
2. A way to run it every 30 s and keep its output (in the Cloudflare Worker, or on the PC during ride days)
3. Logging: the field page (option 1) or the chat log (option 2)
4. `engine/analysis/score_field_check.py`: joins A, B and C by bus number and time, and writes the scores above
5. A skill, `.claude/skills/field-check/`, so every ride session is set up and scored the same way

## Timing

- **Fall 2026:** the last weekday class days are next week. Probably too soon to build everything, but one or two rides with option 2 would still capture A against C at peak times. That needs only the logger, which is already running.
- **Finals week:** demand is different (exams, not classes). Useful as a separate test, not for calibration.
- **Spring 2027:** the full rounds, from the first weeks of classes (late January).

## Open questions for you

1. Option 1 (field page) or option 2 (chat)?
2. Which routes can you ride regularly?
3. One or two option-2 rides before the fall term ends, or wait for spring?
4. Is anyone riding with you? A second person at a stop, counting waiting riders, doubles what one ride can check.
