# GTFS profile: Rutgers-New Brunswick

- Feed file: `f-rutgers_nj_2026-12-03_d8ac8756.zip`
- Service range: 2026-05-28 to 2027-11-28
- Whole feed: 19 routes, 50 stops, 3004 trips, 235 service calendars
- Study area: 14 routes, 27 stops (bounding box [40.46, -74.5, 40.56, -74.4])
- Excluded (stops outside study area): CCExp, Cam, Connect, PSL, PSX
- **Analysis date: 2026-12-09 (Wednesday)**, 1482 trips in the study area
- Hub stops within 400 m of College Ave Student Center: Student Activities Center (SB), Student Activities Center (NB), College Avenue Student Center

## Data quality flags

- 95% of calendars run exactly one year from their start date: the publisher rolls the current schedule forward, so dates well past the current term are projections. Treat only the current term as real, and re-download each term to archive it (newest calendar start: 2026-11-28)
- Feed type: trip-based (every trip listed)
- `direction_id` empty on 100% of trips - direction must be inferred from stop order
- `block_id` empty on 100% of trips - vehicle assignments unknown; fleet size must be estimated as N = C/h
- `trip_headsign` empty on 100% of trips
- 18% of stop_times are marked as timepoints
- 1 stops in the study area are not served on 2026-12-09: Student Activities Center (SB)
- Only 27 stops in the study area. If DOTS maps show more, the feed lists timing points only, which understates walk coverage (metric 5) - get the full stop list before T9

## Scheduled trips per day around the analysis date

Study-area trips. A drop marks a schedule change (end of term, holiday); a flat line far into the future is a rolled-forward projection, not a real plan.

| week of    |   mon |   tue |   wed |   thu |   fri |   sat |   sun |
|:-----------|------:|------:|------:|------:|------:|------:|------:|
| 2026-11-23 |  1482 |  1482 |   764 |     0 |    19 |   106 |   116 |
| 2026-11-30 |  1482 |  1482 |  1482 |  1493 |  1209 |   114 |   116 |
| 2026-12-07 |  1482 |  1482 |  1482 |  1493 |  1209 |   114 |   116 |
| 2026-12-14 |  1482 |  1482 |  1482 |  1493 |  1209 |   114 |   116 |
| 2026-12-21 |  1482 |  1482 |  1299 |  1310 |  1065 |   114 |   116 |
| 2026-12-28 |  1299 |  1299 |  1299 |  1310 |  1065 |   114 |   116 |
| 2027-01-04 |  1299 |  1299 |  1299 |  1310 |  1065 |   114 |   116 |
| 2027-01-11 |  1299 |  1299 |  1299 |  1310 |  1065 |   114 |   116 |
| 2027-01-18 |  1299 |  1299 |  1299 |  1310 |  1065 |   114 |   116 |
| 2027-01-25 |  1299 |  1299 |  1299 |  1310 |  1065 |   114 |   116 |
| 2027-02-01 |  1299 |  1299 |  1299 |  1310 |  1065 |   114 |   116 |

## Routes on 2026-12-09

Peak = departures from each route's usual first stop, 9:00-17:00. Implied buses = median trip time / median peak headway, rounded up (an estimate: the feed has no vehicle blocks).

| route         |   trips | first_dep   | last_arr   |   span_h |   stops_on_route |   stop_patterns | origin_stop                   |   trip_min_median |   peak_trips_9_17 |   peak_headway_min_median |   peak_headway_min_max |   implied_buses_C_over_h |   touches_hub |
|:--------------|--------:|:------------|:-----------|---------:|-----------------:|----------------:|:------------------------------|------------------:|------------------:|--------------------------:|-----------------------:|-------------------------:|--------------:|
| A             |     126 | 07:00       | 21:19      |     14.3 |                8 |               2 | College Avenue Student Center |                30 |                74 |                         6 |                     10 |                        5 |             1 |
| B             |     214 | 07:00       | 21:56      |     14.9 |                6 |               2 | Livingston Student Center     |                25 |               137 |                         4 |                      5 |                        7 |             0 |
| BL            |      78 | 06:00       | 26:20      |     20.3 |                8 |               2 | Jersey Mike's Arena           |                25 |                38 |                        13 |                     13 |                        2 |             0 |
| C             |      73 | 07:30       | 22:00      |     14.5 |                4 |               2 | Stadium West Lot              |                12 |                40 |                        12 |                     12 |                        1 |             0 |
| EE            |     171 | 06:00       | 26:54      |     20.9 |               11 |               2 | College Avenue Student Center |                35 |                89 |                         5 |                     11 |                        7 |             1 |
| F             |     140 | 07:00       | 21:10      |     14.2 |                5 |               2 | Red Oak Lane                  |                24 |                80 |                         6 |                      6 |                        4 |             1 |
| H             |     140 | 06:00       | 26:40      |     20.7 |                8 |               2 | Busch Student Center          |                30 |                64 |                         8 |                     15 |                        4 |             1 |
| HLX           |      19 | 07:00       | 17:45      |     10.8 |                2 |               2 | RWJMS Research Tower          |                35 |                14 |                        35 |                     35 |                        1 |             0 |
| Knightsbridge |      22 | 07:00       | 18:58      |     12   |                2 |               3 | The Yard                      |                35 |                14 |                        35 |                     35 |                        1 |             0 |
| LX            |     288 | 06:00       | 26:42      |     20.7 |                6 |               2 | Livingston Student Center     |                30 |               162 |                         3 |                      6 |                       10 |             1 |
| REXB          |      97 | 07:00       | 23:10      |     16.2 |                6 |               2 | Red Oak Lane                  |                36 |                47 |                        12 |                     12 |                        3 |             0 |
| REXL          |     114 | 07:00       | 23:05      |     16.1 |                5 |               2 | Red Oak Lane                  |                36 |                62 |                         8 |                     17 |                        5 |             0 |
| WKND1         |       0 | nan         | nan        |    nan   |              nan |             nan | nan                           |               nan |               nan |                       nan |                    nan |                      nan |           nan |
| WKND2         |       0 | nan         | nan        |    nan   |              nan |             nan | nan                           |               nan |               nan |                       nan |                    nan |                      nan |           nan |

## Stop sequence per route (most common pattern), to check against DOTS maps

- **A** (2 patterns): College Avenue Student Center → The Yard → Student Activities Center (NB) → Stadium West Lot → Hill Center (NB) → Science Building → Busch Student Center → Werblin Recreation Center → College Avenue Student Center
- **B** (2 patterns): Livingston Student Center → Quads → Hill Center (NB) → Allison Road Classrooms → Busch Student Center → Livingston Plaza → Livingston Student Center
- **BL** (2 patterns): Jersey Mike's Arena → Livingston Student Center → Quads → Busch Student Center → Rodkin → Stadium West Lot → Hill Center (NB) → Science Building → Jersey Mike's Arena
- **C** (2 patterns): Stadium West Lot → Hill Center (NB) → Allison Road Classrooms → Hill Center (SB) → Stadium West Lot
- **EE** (2 patterns): College Avenue Student Center → The Yard → SoCam Apts (SB) → Red Oak Lane → Lipman Hall → Biel Road → Henderson → Gibbons → College Hall → SoCam Apts (NB) → Student Activities Center (NB) → College Avenue Student Center
- **F** (2 patterns): Red Oak Lane → Lipman Hall → College Hall → Student Activities Center (NB) → The Yard → Red Oak Lane
- **H** (2 patterns): Busch Student Center → Allison Road Classrooms → Hill Center (SB) → Stadium West Lot → College Avenue Student Center → The Yard → Student Activities Center (NB) → Werblin Recreation Center → Busch Student Center
- **HLX** (2 patterns): RWJMS Research Tower → HELIX H-1 → RWJMS Research Tower
- **Knightsbridge** (3 patterns): The Yard → 33 Knightsbridge Road → The Yard
- **LX** (2 patterns): Livingston Student Center → Quads → College Avenue Student Center → The Yard → Student Activities Center (NB) → Livingston Plaza → Livingston Student Center
- **REXB** (2 patterns): Red Oak Lane → Lipman Hall → College Hall → Hill Center (NB) → Allison Road Classrooms → Hill Center (SB) → Red Oak Lane
- **REXL** (2 patterns): Red Oak Lane → Lipman Hall → College Hall → Livingston Plaza → Livingston Student Center → Red Oak Lane
