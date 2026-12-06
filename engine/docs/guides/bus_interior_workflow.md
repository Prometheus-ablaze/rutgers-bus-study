# Bus interior workflow: from photos to the 3D bus

How to make the inside of the 3D bus match a real bus. One file holds the layout, `assets/models/bus_spec.json`; every page and check reads it through `assets/models/models.js`, so nothing else needs editing.

## 1. Photos

Take or collect photos of the real interior. Useful angles: from each door looking forward and back, across at each wall, and the rear. Put them in `assets/reference/bus_interior/` named `<date>_<bus number>_<what it shows>.jpg` (e.g. `2026-12-05_4193_front_looking_fwd.jpg`). Note what no photo shows: that part of the layout is assumed.

## 2. Count

For each photo, write down:

| Field | Example |
|---|---|
| Where the seats are | street wall, front door to middle door |
| Which way they face | aisle (sideways) or front |
| How many seats in the run | 7 (count seat cushions or grab-handle spacing) |
| Riders seated, riders standing | 7 seated, 1 standing |

Counting from many photos is a data task: give it to a Haiku subagent (one per batch of photos) and check its totals by eye against one or two photos yourself. Low-confidence counts go in the notes, not the spec.

## 3. Write the seat groups

Edit `seats.groups` in `bus_spec.json`. One group is one run of seats:

```json
{ "name": "street front", "side": "street", "facing": "aisle", "from": 1.9, "count": 7 }
```

- `side`: `street` (left, the driver's side), `curb` (right, where the doors are) or `rear` (a bench across the back wall).
- `facing`: `aisle` for sideways seats with their backs to the wall; `front` for forward-facing seats.
- `from`: x of the run's front edge, metres from the front bumper. Doors: front 0.35–1.6, middle 5.6–6.85. Axles: 2.6 and 8.8.
- `count`: seats in the run; each takes `seatWidth` (0.45 m) along the wall.

Then set `capacity.seated` to the sum of the counts. Leave `capacity.total` alone: it must equal the engine's vehicle capacity (70), and changing it changes simulation results (see step 6).

## 4. Check

```
node engine/checks/run_all.js
```

`check_spec.js` fails if the seat count does not match `capacity.seated`, a run sits in a door or behind the rear wall, two runs on one side overlap, the aisle between knees is under 0.7 m, or there are too few standing places for `total − seated` riders.

## 5. Look

```
node engine/build/site.js
python -m http.server 8765 --directory dist     (or the "site" preview)
```

- http://localhost:8765/ops/bus_blueprint.html: side, top and front views; the top view shows every seat and rider. It reloads `bus_spec.json` every 2 seconds, so you can edit and watch.
- http://localhost:8765/ops/bus_lab.html?load=70&cam=top&scheme=blueprint: the 3D bus full, from above. Try `cam=driver` and `load=36` (seats only).
- Compare with the photos side by side. Optional screenshot set: `node engine/checks/shoot.mjs <name>`.

## 6. Record

Add an entry to `engine/docs/logs/ops_view_log.md`: the photos used, the counts, what is assumed, and the check output. If the counts suggest the real capacity differs from 70, raise it as a separate decision: changing `RUSim.DEFAULTS.vehicle.capacity` reruns every scenario and changes the published results.

## Current layout (2026-12-05)

From six photos of Rutgers buses (no photo shows the rear):

| Group | Side | Facing | Seats | x (m) |
|---|---|---|---|---|
| street front | street | aisle | 7 | 1.9–5.05 |
| street middle | street | aisle | 6 | 5.3–8.0 |
| street rear | street | aisle | 5 | 8.3–10.55 |
| curb front (over the front wheel) | curb | aisle | 7 | 1.75–4.9 |
| curb rear (behind the middle door) | curb | aisle | 6 | 7.05–9.75 |
| rear bench (assumed) | rear | front | 5 | 11.15–11.6 |

36 seated, 34 standing places used of 53 available, 70 in all.
