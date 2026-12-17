# Transit-derived and open sources of bus running-time data (Rutgers–New Brunswick, late 2026)

Note on method: besides web search, I checked some endpoints directly on 2026-12-08 at about 22:21 America/New_York (03:21 UTC, Dec 9), using plain GET/POST requests with no credentials. Those results are marked "direct probe". Transitland pages returned HTTP 403 to automated fetches. The Overpass (OSM) servers refused or failed the query, so I could not measure OSM maxspeed coverage.

## 1. Rutgers campus buses: real-time vendor, feeds, API, terms, catalog listings

### Takeaway
Rutgers campus buses run on **Passio GO** (Passio Technologies); TransLoc no longer serves Rutgers. Passio publishes an **open, keyless GTFS static feed and GTFS-RT endpoints** for Rutgers (agency/system id 1268) at passio3.com, plus an undocumented JSON API behind passiogo.com. Transitland lists a Rutgers RT feed (`f-rutgers~nj~rt`). Neither the Rutgers static feed nor the RT feed appears in the Mobility Database catalog. When probed at 10:21 PM on a Tuesday, both the GTFS-RT VehiclePositions feed and the JSON bus endpoint returned **zero vehicles**, so live content needs to be checked during daytime service before anything is built on it.

### Cited Findings
- Rutgers Transportation pages send riders to Passio GO (rutgers.passiogo.com and the app) for GPS bus tracking and say the TransLoc app no longer serves Rutgers routes. The Newark SLA for July 2025–June 2026 names Passio GO as the official tracking app, and the summer 2026 New Brunswick schedule page links to Passio GO. — [Rutgers IPO Passio GO page](https://ipo.rutgers.edu/dots/passiogo); [Real-Time Bus Information](https://ipo.rutgers.edu/node/1064); [NB summer 2026](https://ipo.rutgers.edu/transportation/buses/nb/summer2026); [Newark SLA](https://go.rutgers.edu/hxpbmqqt)
- One Rutgers page says real-time info is in the NJ Transit app's MyBus section, which looks outdated or mistaken next to the other pages. Another page says the MyRutgers app shows real-time arrivals. — [Rutgers IPO node](https://ipo.rutgers.edu/node/1064) (as summarized by search; conflicting with [Passio GO page](https://ipo.rutgers.edu/dots/passiogo))
- **Static GTFS (direct probe):** `https://passio3.com/rutgers/passioTransit/gtfs/google_transit.zip` returned 200, about 468 KB, no key needed. Publisher is "Passio Technologies", agency_id 1268 "Rutgers University". feed_info lists feed_start_date 20261207, feed_end_date 20270107, feed_version 20260917. Contents: 9 files, 88 stops, about 5,700 trips, about 41,100 stop_times rows, shapes.txt included, and stop_times carries `timepoint=1` and `shape_dist_traveled` in metres (e.g., 575.86). Routes include A, B, B/L Loop, C, EE, F, H, LX, REXB, REXL, weekend, overnight and summer routes, each with separate "Exam" variants. Newark (Campus Connect, Penn Station) and Camden routes are in the same feed. — direct probe of [passio3.com Rutgers GTFS](https://passio3.com/rutgers/passioTransit/gtfs/google_transit.zip)
- **GTFS-RT (direct probe):** `https://passio3.com/rutgers/passioTransit/gtfs/realtime/vehiclePositions` and `.../tripUpdates` returned HTTP 200 with no key (`access-control-allow-origin: *`, `x-powered-by: Express`, `x-ratelimit-limit: 6000` per remote IP). `.../serviceAlerts` also returned 200. The VehiclePositions payload was only 15 bytes: a FeedHeader with gtfs_realtime_version "2.0" and a current timestamp (~1796786460, matching the request time) but **no entities**. — direct probe of [Passio GTFS-RT vehicle positions](https://passio3.com/rutgers/passioTransit/gtfs/realtime/vehiclePositions)
- **Passio JSON API (direct probe):** POST `https://passiogo.com/mapGetData.php?getRoutes=2` with `json={"systemSelected0":"1268","amount":1}` returned the route list (e.g., Camden, ON1 Overnight 1, with "outdated" flags). `getBuses=2` with `json={"s0":"1268","sA":1}` returned `{"buses":{"-1":[{"-1":[]}]}, "time":{"1268":"10:21 PM"}}`, i.e. no buses at that moment, with overnight routes 26280/26281 listed as excluded. This API is undocumented, and I found no public terms of use for it. — direct probe of [passiogo.com](https://passiogo.com/mapGetData.php?getRoutes=2)
- Transitland has a feed record `f-rutgers~nj~rt` for Rutgers realtime. The page itself returned 403 to my fetch, so I could not read the URLs or license fields. — [Transitland f-rutgers~nj~rt](https://www.transit.land/feeds/f-rutgers~nj~rt)
- Mobility Database catalog (feeds_v2.csv, downloaded 2026-12-08): **no Rutgers bus GTFS or GTFS-RT entry**, though 126 other passio3.com feeds are listed. The only New Brunswick NJ entry is the Veo Rutgers GBFS (scooter/bike) feed, CC-BY-4.0. — [Mobility Database feeds CSV](https://files.mobilitydatabase.org/feeds_v2.csv)
- Update interval: I found no Passio documentation that states the RT refresh rate. Passio does not publish developer docs or terms for these endpoints that I could find.

### Inferences
- The best primary source for campus-bus running times is **self-collected polling of the Passio GTFS-RT VehiclePositions feed** (or the JSON API), joined to the Passio static GTFS. The shapes plus `shape_dist_traveled` make linear referencing easy.
- The empty feed at about 10:20 PM on a Tuesday in the last week of fall classes could mean (a) only overnight routes were running and they are excluded, (b) Passio's GTFS-RT omits vehicles not assigned to trips, or (c) a feed problem. A daytime test poll is required before the feed is trusted. If GTFS-RT stays empty while the app shows buses, the JSON `getBuses` endpoint is the fallback.
- The rate limit of 6000 requests per window per IP is generous for 10–30 s polling of one feed. The window length was not given; the reset header was an epoch time.
- Because the feed bundles separate "Exam" route variants and seasonal routes, any running-time dataset has to be stratified by service period (regular semester, exam weeks, summer, weekend).

### Gaps
- Official update interval and terms of use for Passio GTFS-RT and JSON APIs: not found.
- Whether the Rutgers GTFS-RT feed ever carries trip_id/route_id in VehiclePositions during service hours: not verified, since the probe happened when the feed was empty.
- License and redistribution fields of the Transitland `f-rutgers~nj~rt` record: page blocked (403).

## 2. NJ Transit bus GTFS-RT (routes 810/811/814/815/818 etc.) as a road-speed probe

### Takeaway
NJ Transit offers bus GTFS and GTFS-RT (vehicle positions, trip updates) through its **developer portal**, which requires registration and accepting terms. It issues username/password credentials, caps use at **100,000 requests/day**, and allows redistribution only from your own server. The static bus GTFS is public and mirrored in the Mobility Database. The RT feeds are not, and the refresh interval is undocumented in sources I could read.

### Cited Findings
- njtransit.com/developer-tools now redirects (302) to `developer.njtransit.com/registration/login`. — direct probe of [NJT developer tools](https://njtransit.com/developer-tools)
- Under the NJT data feed agreement, a developer clicks "I agree" and submits an online registration form, then receives API account credentials. The agreement covers Rail/Bus APIs, GTFS and GTFS-RT. Use above 100,000 requests/day needs NJT's written consent. Data may be downloaded, hosted on the developer's own or a third-party server, and redistributed from there. Apps may not serve data directly from NJT servers. Data must be used as-is, cannot be represented as accurate or timely, and users must be warned if latency exceeds one minute. The feeds are "not to be relied on for commercial purposes", NJT may change or discontinue them without notice, and the agreement says nothing explicit about research or archiving. — [NJT Agreement for Access to Data Feeds](https://developer.njtransit.com/terms/)
- Third-party clients point to bus GTFS-RT at `https://pcsdata.njtransit.com/api/GTFS/` with username/password auth. A Ruby gem exposes `bus_gtfs.vehicle_positions` and a newer "G2" bus feed (`bus_gtfs_g2`). These libraries are not endorsed by NJ Transit. — [Go njtransit client](https://pkg.go.dev/github.com/errornil/njtransit); [Ruby njtransit gem](https://www.ruby-toolbox.com/projects/njtransit)
- Static NJT bus GTFS is public at `https://www.njtransit.com/bus_data.zip`, mirrored by Mobility Database as mdb-508 (official, active, last extracted 2026-11-26, with shapes). The Mobility Database has no NJT bus GTFS-RT entry. — [Mobility Database feeds CSV](https://files.mobilitydatabase.org/feeds_v2.csv)
- Transitland lists an NJ Transit bus feed (`f-dr5-nj~transit~bus`). Its cached realtime copies need a Transitland subscription to view or download. — [Transitland NJT bus](https://www.transit.land/feeds/f-dr5-nj~transit~bus) (page 403 to my fetch; summarized from search snippet)
- GTFS-RT best practice says VehiclePositions/TripUpdates should be no more than 90 s old. That is a freshness target, not NJT's documented cadence. — [GTFS Realtime Best Practices](https://gtfs.org/documentation/realtime/)

### Inferences
- With one registered account, polling NJT bus VehiclePositions every 30 s uses about 2,880 requests/day, far under the 100k cap. Filtering to the 81x routes through New Brunswick (Route 27/French St, George St, Route 1 corridors) can be done client-side.
- NJT buses would give speeds on shared streets (e.g., George St, Albany St, Route 27/French St, Route 18 near downtown) at all hours. They would serve as an independent check on road congestion, apart from campus-bus dwell behavior. The trade-off is that NJT stop spacing and dwell patterns differ, so a segment speed has to be computed between non-stop reference points or with dwell removed.
- The terms do not explicitly forbid archiving for research. Storing data on your own server is expressly permitted, so building a private archive appears allowed. Confirm with NJT if the results will be published.

### Gaps
- Exact G2 endpoint names, refresh interval and whether VehiclePositions includes trip_id for all buses: not found in official docs. The portal is behind login.
- Specific route numbers serving New Brunswick in the current (late 2026) NJT bus GTFS were not verified. The route list in the brief (810, 811, 814, 815, 818) should be confirmed against bus_data.zip.

## 3. Historical GTFS-RT archives covering Rutgers or NJ Transit bus

### Takeaway
I found **no public historical archive of Rutgers Passio or NJ Transit bus vehicle positions**. Transitland caches only *recent* RT snapshots, behind a subscription. Its deep archive covers static GTFS (back to 2015). Mobility Database archives static GTFS only for these agencies. Deep RT archives exist elsewhere (NYC MTA Bus Time, NSW Australia) and are useful as method testbeds, not for New Brunswick. In practice, **a New Brunswick dataset has to be collected going forward**.

### Cited Findings
- When a feed's license allows redistribution, Transitland keeps a recent copy of each GTFS-RT endpoint, viewable or downloadable with a subscription. Non-redistributable feeds have no downloads. Archive downloads come with the Transitland+, Hobbyist/Academic and Enterprise plans. Non-commercial hobbyists and academics can get free credits for up to 500 historical *static* GTFS downloads. The static archive dates back to 2015. — [Transitland feed archive](https://www.transit.land/feeds/archive); [Transitland plans & pricing](https://www.transit.land/plans-pricing/); [Interline blog](https://www.interline.io/blog/downloading-archived-gtfs-feed-versions-from-transitland/)
- Mobility Database lists NJT bus (mdb-508) and rail (mdb-509) static GTFS with `latest.zip` mirrors. No RT entries for NJT or Rutgers. — [Mobility Database feeds CSV](https://files.mobilitydatabase.org/feeds_v2.csv)
- NYC: a community archive captured MTA Bus Time SIRI positions at about 30–60 s intervals (timestamp, vehicle, lat/lon, bearing, trip, next stop, distance from stop) from July 2017 onward in S3, not endorsed by the MTA. The MTA hosts official archived Bus Time data for older periods (e.g., Aug–Oct 2014). — [Bus-Data-NYC/mta-bus-archive](https://gh.r-mj.com/Bus-Data-NYC/mta-bus-archive); [MTA archived Bus Time data](https://bustime.mta.info/developers/archive-data/)
- NSW (Australia) Open Data Hub publishes historical GTFS and GTFS-R bundles, including bus vehicle positions. — [NSW historical GTFS and GTFS-R](https://opendata.transport.nsw.gov.au/dataset/e808b274-e3e5-433b-bc0f-1c19227b33f1)
- Cal-ITP's public bucket reportedly holds TIDES-format `vehicle_locations` and `trips_performed` tables (single-source claim). — [its-feed.com TIDES article](https://its-feed.com/articles/tides-transit-data-specification/)

### Inferences
- Transitland's recent-RT cache might give a short back-window for Rutgers if the feed license allows redistribution, but it is not a historical series.
- A Rutgers–NJ data series would start from the first day of the project's own poller. Plan for at least one full semester, since semester, exam and break periods all differ.

### Gaps
- Academic archives specific to Rutgers buses (e.g., by Rutgers CAIT or the Bloustein School) were not found. Rutgers Transportation might hold Passio AVL history internally, available only on request.
- How far back Transitland's RT cache goes for `f-rutgers~nj~rt`: not determinable (403).

## 4. Methods and tools: GTFS-RT vehicle positions to stop-to-stop / segment running times

### Takeaway
The standard pipeline is: (1) poll VehiclePositions every 10–30 s. (2) Project each ping onto the trip's shape (linear referencing; full map-matching with OSRM/Valhalla only if there is no shape). (3) Clean the data: drop layovers, backward moves and implausible speeds. (4) **Linearly interpolate the time the bus crosses each stop or segment boundary** between consecutive pings. (5) Difference the crossing times into segment running times, then bin by time of day and service period. Open tools exist for parts of this pipeline; TIDES is the emerging storage schema.

### Cited Findings
- **rt2gtfs** (2026, arXiv): matches vehicle positions to scheduled stops and **linearly interpolates** the empirical arrival time at each stop. It notes that not all stops can be matched to live observations. — [rt2gtfs arXiv](https://arxiv.org/html/2603.11477)
- Interpolating between AVL updates assumes constant speed within each gap. A 2026 IET ITS paper addresses estimating intermediate bus positions between AVL updates. — [López et al. 2026, IET ITS](https://ietresearch.onlinelibrary.wiley.com/doi/10.1049/itr2.70381)
- A third-party NYC project (not MTA methodology) builds speed samples from two pings of the same bus on the same trip 20–300 s apart, assigned to the segment ending at the next stop. It discards layovers, backward moves and speeds above 60 mph. — [nyc-transit-ripple PR #6](https://github.com/edwinteng/nyc-transit-ripple/pull/6)
- The MTA publishes segment-level bus speed analysis ("Mapping movement: exploring NYC bus route shapes through segment-level speed data"). — [MTA article](https://www.mta.info/article/mapping-movement-exploring-nyc-bus-route-shapes-through-segment-level-speed-data)
- **gps2gtfs** (open source, PyPI): converts raw GPS to GTFS-like structured output, including running times between stops, dwell times and arrival/departure times. — [gps2gtfs arXiv 2412.15221](https://export.arxiv.org/pdf/2412.15221)
- **gtfs-segments** (Python ≥3.9, v2.x, UIUC, JOSS / Journal of Public Transportation 2024): splits a GTFS bus network into stop-to-stop segments (start stop, end stop, path) with distances. This makes it a ready source of segment geometry to which RT pings can be referenced. — [gtfs-segments PyPI](https://pypi.org/project/gtfs-segments); [JOSS paper](https://joss.theoj.org/papers/10.21105/joss.06306.pdf)
- **TransitClock** (formerly Transitime) consumes raw vehicle positions and generates predictions and GTFS-RT TripUpdates; it internally matches AVL to trips and stops. — search summary of [camsys/gtfs-realtime and related listings](https://github.com/camsys/gtfs-realtime) (the README was not read directly)
- **gtfsrealtime** R package (CRAN) has a vignette on reading and handling vehicle positions. — [gtfsrealtime vignette](https://cran.r-project.org/web/packages/gtfsrealtime/vignettes/positions.html)
- **TIDES** spec: `vehicle_locations` holds timestamped vehicle locations and speeds. `stop_visits` summarizes arrival/departure/boarding events by trip and stop per service date. The design is that event tables like vehicle_locations feed a summarization step producing `stop_visits` and `trips_performed`. — [TIDES table schemas](https://tides-transit.github.io/TIDES/main/tables/); [TIDES architecture](https://tides-transit.github.io/TIDES/main/architecture/)

### Inferences
- With 30 s pings and campus bus speeds of about 15–25 mph, a bus covers roughly 200–350 m between pings, which is comparable to many campus stop spacings. Interpolated crossing times therefore carry an error of up to about ±15 s per boundary. That error averages out in segment-hour means but inflates per-trip variance. Use longer segments (timepoint-to-timepoint) or poll faster (10 s) if per-trip variability matters.
- Dwell time is mixed into stop-to-stop times. To isolate road running time, define segments between mid-block points, or detect dwell as consecutive pings with near-zero movement near a stop.
- The Passio static feed's `shape_dist_traveled` and `timepoint` flags mean timepoint-to-timepoint segments can be built directly, without map-matching.
- Store raw pings in a TIDES-like `vehicle_locations` table and derived crossings as `stop_visits`. That keeps the dataset interoperable.

### Gaps
- I did not find a maintained, turnkey open-source tool that takes a stream of GTFS-RT VehiclePositions and outputs segment-by-hour running times end to end. Most projects cover only parts of the pipeline.
- I did not find "Bus Observatory NYC" as a named product. NYC equivalents found were the community bus archive and the MTA segment-speed work.
- TransitMatters and OneBusAway methods were not reviewed in detail.

## 5. OpenStreetMap maxspeed coverage in New Brunswick as a free-flow baseline

### Takeaway
I could **not measure** maxspeed tag coverage: overpass-api.de refused the query (ban message for this client) and the mirrors returned errors. This remains an open item. Running the same Overpass query from another network, or tallying a Geofabrik NJ extract with osmium/pyrosm, should settle it.

### Cited Findings
- No sourced data obtained. The direct probe failed: overpass-api.de responded with a "banned" message, and overpass.kumi.systems and overpass.private.coffee returned HTML error pages.

### Inferences
- Speed limits are a poor free-flow proxy for urban bus segments in any case. Signals, crosswalks and campus speed humps dominate, so a free-flow baseline is better taken empirically, e.g., as the 10th–15th percentile of observed off-peak segment times from the AVL data. This is reasoning, not a sourced finding.

### Gaps
- Share of primary/secondary/tertiary/residential ways in the New Brunswick bbox (approx. 40.47–40.53 N, −74.49 to −74.41 W) carrying `maxspeed`; values on George St, College Ave, NJ 27, NJ 18, US 1.

## 6. Published findings: days of AVL needed; segment running-time variability (CV)

### Takeaway
The literature commonly reports **segment running-time CV by time of day** from AVL. Studies use samples ranging from a few weeks to multiple years, but I found **no explicit published rule for the number of days** needed for stable segment-hour means. It has to be derived from the standard sample-size formula using the observed CV.

### Cited Findings
- CV is defined as SD / mean travel time and is used as the reliability metric per trip segment between consecutive timepoints by time of day (Minneapolis–St. Paul AVL study, El-Geneidy et al.). — [Analyzing Transit Service Reliability Using Detailed Data from AVL (McGill TRAM)](https://tram.mcgill.ca/Research/Publications/AVL_reliability_MN.pdf). I could not extract the full text from the PDF, so I could not verify its specific CV values or data period.
- Diab & El-Geneidy (2013) analyze variation in bus running times with AVL in Montreal (St-Michel). — [Diab & El-Geneidy 2013](https://tram.mcgill.ca/Research/Publications/St_Michel_variation.pdf) (specific figures not extracted)
- A Melbourne tram reliability study used 217,782 trips across routes and years. — [ScienceDirect, Melbourne tram AVL](https://www.sciencedirect.com/science/article/pii/S2095756415000239)
- An alternative to CV for skewed distributions: (P90 − P10) / median. — [Using Minimum Travel Time… Tram Transit, Applied Sciences 2024](https://doi.org/10.3390/app142411599)

### Inferences
- Rule of thumb from sampling theory (not a sourced figure): to estimate a segment-hour mean within ±e (relative) at 95% confidence, n ≈ (1.96·CV/e)². With CV = 0.2–0.3 and e = 10%, n ≈ 15–35 traversals per segment-hour cell. Weekday campus routes with 5–10 min headways give 6–12 traversals per hour, so **about 3–6 weekdays of clean data** per cell is enough for means. Percentiles (P85/P90) need several times more, i.e. multiple weeks. Weekday/weekend and semester/exam strata multiply the requirement.

### Gaps
- Published typical CV values for short urban bus segments (stop-to-stop vs timepoint-to-timepoint): not extracted with verifiable numbers in this session.
- No study found that directly reports the "days of AVL needed" for stable segment-hour estimates.
