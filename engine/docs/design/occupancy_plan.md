# Plan: estimate how full each bus is right now

Status: **PARKED** (5 Dec 2026). Resume only on an explicit request.

Written 5 Dec 2026. Goal: for every bus on the road, give a best estimate of how many people are on it, with a range, for example "B bus 2756: about 45 riders (30–60), crowded".

## What we found first

**TripShot already reports a load level for every bus.** Every vehicle in the live feed (`vehiclePosition`) has the GTFS-realtime field `occupancy_status`. It changes between buses and over time, so it is not a fixed default:

| Sample | Values seen |
|---|---|
| Logged Sat 5 Dec, 12:48–13:46, 6 buses, 702 positions | `MANY_SEATS_AVAILABLE` 668, `EMPTY` 34 (buses 2756 and 2751 switched back and forth) |
| Live check, Sat 5 Dec afternoon | the same two values |

The possible values are `EMPTY`, `MANY_SEATS_AVAILABLE`, `FEW_SEATS_AVAILABLE`, `STANDING_ROOM_ONLY`, `CRUSHED_STANDING_ROOM_ONLY`, `FULL` and `NOT_ACCEPTING_PASSENGERS`. A Saturday is too quiet to see the upper levels.

**Unknown, to ask Transportation Services (DOTS):** where this value comes from, whether automatic passenger counters, a driver button or a guess, and what head count each level means on each bus type. Until they answer, treat it as a real but coarse signal.

**Done already:** `engine/adapters/realtime/fetch_rt_logs.py` now keeps `occupancy_status` as a column in `data/systems/rutgers-nb/observed/positions/<date>.csv.gz`. The raw logs always held it, so days logged earlier only need to be decoded again.

## The approach: three layers

### 1. Expected load from the class schedule (prior)

The simulator (`engine/core/engine.js`) already builds riders from the real Fall 2026 Schedule of Classes and loads them onto buses. It knows, for each route, stop and minute, how many people are typically waiting and riding.

- **Action:** add an export to the simulator, `data/systems/rutgers-nb/runs/expected_load.csv`, one row per route × stop × 15-minute window with: mean load, spread across seeds, and arrival rate of new riders at each stop (riders per minute).
- **Run it for each day type:** Mon/Wed, Tue/Thu, Fri, and finals week. These have different class patterns.
- **This alone answers:** "a B bus leaving Busch at 11:40 on a Wednesday usually carries about N people."

### 2. Live adjustment from where the buses are (nowcast)

The schedule says what is typical. The live feed says what is different right now. The biggest effect is the gap in front of a bus: riders build up while no bus comes, so a bus that follows a long gap fills up and the bus right behind it runs nearly empty.

For each bus, at each stop ahead:

```
expected boardings at stop  ≈  arrival rate (layer 1)  ×  minutes since the previous bus served that stop (live)
estimated load              ≈  load on board  +  boardings  −  alightings (alighting shares from layer 1)
```

- **Inputs from the live feed:** bus position, trip, next stop (already logged), and the headway to the bus in front, which `engine/analysis/compare_rt.py` already derives as stop arrivals.
- **Cap:** load never exceeds the bus capacity (`vehicle.capacity`, 70 by assumption). Riders above that are counted as left behind.
- **Output:** `engine/analysis/nowcast_load.py`, which takes one snapshot and returns per bus: estimated riders, low–high range, and a level in TripShot's categories so the two can be compared.

### 3. Check against real observations (calibration)

Three sources of truth, from cheapest to most work:

| Source | What it gives | How to use it |
|---|---|---|
| TripShot `occupancy_status` (logged) | a load level per bus every 30 s | compare with the layer-2 level for the same bus and time; fit one scale factor per route and hour so the estimate matches |
| Manual counts | exact head counts | ride or stand at a stop, note bus number, time, stop and riders on board (sheet: `data/systems/rutgers-nb/raw/counts/counts.csv`). 50–100 counts at peak times on B, LX and EE are enough to check the scale |
| DOTS data, if shared | boardings per stop or APC counts | the best check; ask together with the question above |

**Done when:** the estimated level matches TripShot's level, or the manual counts fall inside the estimated range, for at least about 3 out of 4 buses at peak times.

## Order of work

1. **Now (term is ending):** make sure the Cloudflare logger captures the last weekday class days. It stores `occupancy_status` without any change. Decode them with `python engine/adapters/realtime/fetch_rt_logs.py <from> <to>`.
2. Look at weekday occupancy levels by route and hour: do `STANDING_ROOM_ONLY` and `FULL` show up at the 11:30 and 5:00 class waves?
3. Add the `expected_load.csv` export to the simulator (layer 1).
4. Write `engine/analysis/nowcast_load.py` (layer 2) and run it over the logged days.
5. Compare with TripShot's levels and with manual counts in spring; fit the scale factors (layer 3).
6. Ask DOTS what `occupancy_status` measures and whether boarding counts can be shared.

## Assumptions

| Item | Value | Why |
|---|---|---|
| Bus capacity | 70 crowded, about 40 seated (from `engine.js`) | no fleet data yet; confirm per bus type |
| Riders arrive evenly within each 15-minute window | — | class waves are sharper than this; shorten windows if the check fails |
| `occupancy_status` measures real load | — | it varies by bus, but its source is unconfirmed |
