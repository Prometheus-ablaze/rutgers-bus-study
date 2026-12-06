# Plan: make the simulated students and buses more realistic

Written 5 Dec 2026. The goal is to replace the simulator's biggest guesses with data. Each item says what we will check, where the data comes from, how it goes into the simulator, and how we will know it worked.

## 0. Start logging real bus positions now (most urgent)

The last weekday classes of the fall term are only days away, and the logger can only record days as they happen. Weekend service is running today (5 Dec).

- **Source:** TripShot's live bus feed, `https://rutgers.tripshot.com/v1/gtfs/realtime/vehiclePosition`. It is public and needs no login. A test request on 5 Dec returned HTTP 200 with a live GTFS-realtime protobuf.
- **Action:** a small logger, `engine/collectors/log_rt.py`, saves the feed every 20 s to `data/systems/rutgers-nb/raw/rt/<date>.jsonl.gz`, about 3–5 MB a day. It runs on this PC, which has to stay on and awake, from 7 am to midnight on weekdays. Keep it running through the last class days, then again from the first week of spring classes (late January 2027).
- **Analysis:** match the positions to stops, then measure stop-to-stop running times, dwell times, headways and bunching for each route and hour.
- **Into the sim:** replace the guessed run-time variation (`runTime.tripCV`, `segmentCV`) and dwell time with measured values. Compare the simulated and real headway spread on B, LX and EE.
- **Done when:** the simulated on-time performance and headway spread match the logged ones within a few points.

## 1. Real student schedules instead of random sections

**What the public Schedule of Classes already gives us** (checked in the cached API data):

| Field | Use |
|---|---|
| `school`, `subject`, `level` (U/G), course number | which school and major a course belongs to; 100-level vs 300/400-level |
| section `majors` / `unitMajors` / `openToText` / `sectionEligibility` | sections reserved for particular majors or class years |
| `campusName`, `buildingCode`, `roomNumber` per meeting | where each section really meets, down to the room |
| `openStatus` (OPEN / CLOSED) | closed sections are full, which tells us something about size |
| `coreCodes` | Core requirement courses that first- and second-years take across majors |

**Steps**

1. **Find each major's home campus.** For every subject, measure the share of its sections that meet on each campus. For example, engineering subjects should come out mostly on Busch and Environmental and Biological Sciences (SEBS) subjects mostly on Cook.
2. **Count how many students are in each major.** Weight majors by real enrollment. The Rutgers Office of Institutional Research publishes enrollment by school and major, and that public source comes first. Use it to give each synthetic student a school, a major and a class year.
3. **Build course loads by year.**
   - First- and second-years: mostly 100–200-level major courses, plus Core and gateway courses such as Expository Writing, calculus and general chemistry.
   - Juniors and seniors: mostly 300–400-level courses in the major.
   - Graduate students: their department's graduate courses.
   - Always respect section restrictions to majors or class years.
4. **Size the sections from data rather than treating them all alike.** Today a 300-seat lecture and a 20-seat seminar get the same chance of being picked. In order of preference:
   1. Real enrollment counts, if a logged-in view shows them (see the next section).
   2. Room capacity from the Rutgers classroom listings, scaled down for sections that are still open.
   3. Even shares, as now.
5. **House students where their school is.** Weight residence halls toward the student's home campus. For example, first-year engineering students lean toward Busch halls.
6. **Simulate one real day.** Keep only meetings on the chosen weekday, and check its exact date against the academic calendar.

**How we will know it worked**
- The share of back-to-back classes on different campuses falls from today's 63% to something plausible.
- Boardings per stop and hour move toward the real counts from item 0, or from Rutgers Transportation if they share any.
- Busy stops shift to match the majors that use them.

## 2. Attendance and riders who aren't going to class

| Parameter | New default | Status |
|---|---|---|
| `demand.attendance` | 0.80: students attend 80% of class meetings | ASSUMPTION, to replace with a source if one turns up |
| `demand.otherRiders` | +10% on top of student class trips, covering trips that aren't to class (dining, library, gym, going home) and faculty and staff riders | ASSUMPTION |

- **Other riders:** these people don't have a class to reach, so they never count toward lateness. They do take room on buses and add boarding time.
  - Spread them over the day in proportion to the class-change waves, but flatter.
  - Their start and end points follow the stops' current boarding shares.
  - Faculty and staff trips lean toward the parking-lot stops.
- **Recording:** both parameters go in `DEFAULTS` and the README's assumption table. The story page shows them as settings you can change.

## 3. Real section enrollment counts (if available)

- **Public first:** check whether the Office of Institutional Research or the public course pages publish counts per section.
- **If only a logged-in page shows them:**
  - You sign in yourself in the browser pane. Claude never types your NetID password or handles Duo.
  - Once you're signed in, Claude reads the pages that show counts.
  - It keeps only numbers per section (index → enrolled / capacity), never student names or IDs.
  - It goes slowly, to stay within Rutgers' acceptable-use rules.
- **Fallback:** room capacity plus open/closed status (step 1.4).

## Order of work

1. Start the bus-position logger now, because the term is ending.
2. Add the attendance setting and the other-riders demand (small engine change).
3. Find each major's campus, weight majors by real enrollment, build course loads by year, then rebuild the data.
4. Check whether enrollment counts are available, and size sections from them.
5. Calibrate run times and dwell times from the logged days, then re-validate everything and update the story page.
