# Calibrating and validating bus-simulation traffic and signal delays against AVL / GTFS-RT vehicle positions

Scope note: findings come mostly from search abstracts and a handful of fetched pages. Several PDFs (SUMO OSU paper, Zhao et al. queue paper, MDPI Wasserstein/SUMO paper) were not readable by the fetch tool, so only abstract-level facts are cited from them. Anything not carrying a link is labelled Inference and is my own engineering judgement, not a sourced claim.

## 1. Turning sparse pings into segment travel times and stop arrival/departure events; separating dwell, running and signal delay

### Takeaway
Standard practice is: filter pings, snap to the route shape (linear referencing along the GTFS shape rather than full map matching), interpolate arrival/departure at stop-geofence crossings, then subtract dwell from running time. At 15-30 s pings, stop arrival/departure and segment running time are recoverable to roughly +/- one ping interval, but dwell shorter than the ping interval and signal delay are not separately observable per vehicle; they must be inferred statistically.

### Cited Findings
- The MBTA open-source transit-performance system uses the GTFS-RT Vehicle Positions feed "to determine actual arrival and departure events for all trips at all stops", and falls back on Trip Updates predictions when positions don't give them; dwell times are stored per stop, headways per stop, and travel times per origin-destination stop pair. The repo page does not give the thresholds or formulas — [MBTA transit-performance](https://www.github.com/mbta/transit-performance)
- MBTA/TRB paper describes customer-weighted metrics computed in real time from GTFS-RT, compared against the agency's older vehicle-telemetry system, with outputs largely agreeing; authors argue any agency publishing GTFS-RT can reproduce it — [TRID: Measuring Transit Agency Performance Using Open Realtime Data](https://trid.trb.org/view/1393881)
- A zero-speed rule is used in a GPS-to-GTFS study: arrival = speed goes to zero near a stop, departure = next non-zero speed; buffer around stops of about 50 m, widened to 100 m if no points fall inside; dwell becomes 0 when matched timestamps are at the same location — [Los Angeles Metro bus data analysis using GPS trajectory and schedule data](https://ar5iv.arxiv.org/html/1909.00955)
- Singapore bus-GPS study: exact transit time at a downstream stop detected with >50% precision/recall; >80% when an error of up to 1 minute is allowed; the interpolation step is "crucial" and more frequent updates improve arrival estimates. LA data in that comparison had ~3 min reporting — [Towards spatiotemporal integration of bus transit with data-driven approaches (arXiv 2402.17866)](https://arxiv.org/abs/2402.17866); see also [LA Metro paper](https://ar5iv.arxiv.org/html/1909.00955)
- GPS-2-GTFS (open-source Python, PyPI) converts raw transit GPS to GTFS-format records using geo-buffer mapping, parallel processing and data filtering to handle volume, discontinuities and localization error — [arXiv 2412.15221](https://arxiv.org/abs/2412.15221)
- TriMet's TransitCast / gtfs-monitor (Go) polls a GTFS-RT vehicle feed and records transit times between consecutive stops in an `observed_stop_time` table; goal was to test whether such data beats a historical-mean travel time. Last release v0.1.4, Oct 2021; likely unmaintained — [pkg.go.dev transitcast](https://pkg.go.dev/github.com/OpenTransitTools/transitcast)
- Decomposition of bus travel time into dwell, inter-stop running time from vehicle locations, and red-light waiting computed from estimated signal timing plans, with sensitivity analysis — [TRID: Decomposition and Sensitivity Analysis of Bus Travel Times](https://trid.trb.org/View/2639370)
- Vehicle-to-vehicle variability in running time is "mainly caused by different delay times at traffic signals, conflicts with pedestrians, or differences in driving behavior" — [Frontiers in Built Environment 2020](https://www.frontiersin.org/journals/built-environment/articles/10.3389/fbuil.2020.00070/epub)
- A high-resolution AVL inter-stop study found dwell time and average inter-stop speed were the main drivers of inter-stop travel time — [Southampton eprint](https://eprints.soton.ac.uk/466055/1/1033546.pdf) (via search summary only)
- Feed quality: gtfs.org best practice says Vehicle Positions should not be older than 90 s; Google treats a position as stale at 15 min; a feed whose header timestamp advances while positions don't makes buses look stationary. CUTR/USF review of agency feeds found widespread errors (54 feeds with errors, 58 with warnings) and missing vehicle timestamps — [gtfs.org best practices](https://gtfs.org/realtime/best-practices), [Google stale-position guidance](https://support.google.com/transitpartners/answer/10104663), [CUTR poster](https://ppms.trec.pdx.edu/media/project_files/GTFS-realtime_lessons_learned_-_TRB_2018_-_Poster-v3.pdf)

### Inferences
- Pipeline suggestion (Inference): (1) dedupe on (vehicle_id, vehicle timestamp), drop pings where position repeats while the feed timestamp advances without the vehicle's own timestamp changing; use the vehicle timestamp, not fetch time. (2) Project each ping onto the trip's GTFS shape to get distance-along-route s(t); enforce monotonic s via isotonic regression or a running max (campus loops are tight, so full HMM map matching is rarely needed; project only onto the assigned route's shape, with a heading/segment-continuity check at loop overlaps). (3) Linearly interpolate s(t) to get the time a bus crosses each stop point and each segment boundary; crossing times are then exact at the interpolation level, error bounded by ping gap and by acceleration within the gap (at 30 s and 20 km/h a bus moves ~170 m per gap).
- Dwell: with 15-30 s pings, dwell shorter than about one ping gap is mostly unobservable. Use `current_status=STOPPED_AT` where present, otherwise "speed < ~1 m/s and within ~30-50 m of stop". Report dwell as censored/binned rather than as a precise number, and compare simulated vs real dwell only in distribution, not per event.
- Running time between stops = (departure of stop i) to (arrival of stop i+1). Segment-level running time between stops includes signal and queue delay; signal delay cannot be separated per trip from pings alone unless a ping lands inside the stopped period near an intersection (see section 2).
- Practical data volume: a segment-by-hour travel-time distribution needs a few tens of observations per cell for a mean/percentile match; for P90 you want >100 (Inference, standard sampling-theory rule of thumb). Weekdays in an academic term are the unit; December-onward logs give roughly 1-2 pings/min/bus.

### Gaps
- No source found that quantifies dwell/arrival error specifically for 15-30 s pings; the figures above are inference.
- Passio/Rutgers feed specifics (whether `current_status`, `stop_id`, bearing, speed and a vehicle-level timestamp are populated) were not researched; check the logged data directly.

## 2. Inferring signal locations, cycle lengths and red durations from trajectories; minimum data

### Takeaway
Probe-trajectory methods exist and work with pooled sparse data, but all published ones use many vehicles (hundreds of trajectories per intersection) and at a 1-3 s sampling interval; with one bus fleet at 15-30 s, per-intersection cycle estimation is only feasible for a few intersections with many passes, and a more realistic goal is estimating mean/distribution of stopped delay at each signal (the quantity the sim needs) rather than the timing plan.

### Cited Findings
- Large-scale FCD method (2025): raw FCD sampled every 3 s; trajectories pooled into 1-hour windows across weekdays (weekends separate), about 710 valid trajectories per intersection on average. Cycle length: FFT gives five candidate periods; timestamps are folded modulo each candidate and a one-sample KS test against uniform picks the best. Accuracy offline ACC-5 = 0.913, ACC-3 = 0.815 (ACC-n presumably within n seconds); online across 10,000 intersections ACC-5 = 0.827. Red/green: sort waiting times, find the gradient inflection / piecewise-linear intersection; offline ACC-5 0.848. Pitfalls named: GPS error in urban canyons, queue stop-position bias (queued vehicles start late), FFT confusing cycle with half/multiples, schedule (time-of-day) changes within a window — [Traffic Signal Phase and Timing Estimation with Large-Scale Floating Car Data (arXiv 2507.14190)](https://arxiv.org/html/2507.14190v1)
- Earlier IEEE work: correct cycle time detected with as few as 30 trajectories at 99% accuracy (for temporally sparse trajectories; abstract-level) — [Learning Traffic Light Parameters with Floating Car Data (IEEE)](https://ieeexplore.ieee.org/document/7313485)
- EPFL abstract: select GPS points after the stop line as green-state instants, FFT for cycle length, then fold all data into one cycle to overcome sparsity — [hEART 2018 abstract](https://transp-or.epfl.ch/heart/2018/abstracts/5260.pdf)
- Sparse-observation period estimation using an approximate-GCD algorithm (IEICE 2018) — [IEICE Trans. Inf. Syst.](https://www.jstage.jst.go.jp/article/transinf/E101.D/4/E101.D_2016IIP0022/_article)
- Zhao et al.: queue length and traffic volume from probe trajectories using the stopping positions of probes in queues to solve for the penetration rate (a single-variable equation), then scale up; claimed usable at very low penetration — [arXiv 1810.09237](https://arxiv.org/abs/1810.09237)
- Bus-specific: Waterloo thesis estimates the distribution of stopped bus delay at signals plus maximum queue extent from archived AVL/APC data (mean, SD, 90th percentile, by time of day/day of week/season), calibrated and validated against field queue/stopped-delay measurements, judged accurate enough for prioritising TSP; no numeric error in the abstract. Companion paper reports explaining 96% of the variation in mean bus delay at signals (Grand River Transit) — [UWSpace thesis](https://uwspace.uwaterloo.ca/handle/10012/6600), [TRR 2259 paper](https://journals.sagepub.com/doi/10.3141/2259-15)
- AVL arrival-prediction work notes dwell-time model accuracy is needed to predict arrival at an intersection, and dwell variability differs by stop — [TRB dwell time trends paper](https://is.muni.cz/el/fi/podzim2016/IA080/66033014/66276482/ANALYSIS_OF_TRENDS_IN_TRANSIT_BUS_DWELL_TIME_DATA_trb17-crc.pdf?lang=en)
- A 2026 Pavia study estimates recoverable (TSP-addressable) delay by comparing peak vs off-peak bus travel times from agency AVM data alone — [Sustainability 18(4288)](https://re.public.polimi.it/retrieve/c25cc378-7f83-4725-bb69-dd354ebf9e8d/sustainability-18-04288.pdf) (search-summary level)

### Inferences
- Locating signals from bus data (Inference): per ping, compute speed; mark "stopped away from a stop" events (speed < ~1 m/s, > ~40 m from any stop). Histogram their along-route positions; clusters that persist across many trips at the same place mark signals/stop signs/crosswalks. Cross-check against OpenStreetMap `highway=traffic_signals` nodes, which should be the prior; use the data only to confirm which OSM signals actually cause stops and to find unmapped ones.
- Stop probability and delay per signal (Inference): fraction of passes that stop (p_stop) and the distribution of delay among stoppers. For a fixed-time signal with random arrivals, p_stop ~ r/C (red share) and mean delay ~ r^2/(2C); red share can be backed out from p_stop, and cycle length is bounded from the maximum stopped delay (about one red). This gives parameters the sim can use directly (red share, cycle) even when the cycle cannot be resolved to the second.
- Cycle by FFT/folding needs many timestamps of events tied to a signal phase (e.g. departure after a stop = start of green). With 30 s pings, "departure from queue" is observed only to +/- 15-30 s, which is of the same order as the cycle, so folding on bus data alone is likely not identifiable; I found no published result at this sampling rate. Treat as unsupported unless the logged data contains near-1 s pings.
- Minimum data (Inference from the cited methods): cycle estimation in published work uses ~30 (best case, dense) to ~700 (3 s sampling) trajectories per intersection per time-of-day window; bus-only campus data will probably fall below this for all but the busiest intersections. Pool by period (peak/off-peak, weekday) and assume the plan is stable inside a period.
- Campus note (Inference): many New Brunswick signals are on city/county roads and may be actuated/coordinated, so cycles vary with demand; a stochastic stop-probability + delay-distribution model is more defensible than a fixed cycle/offset model.

### Gaps
- No published method found for cycle-length inference from buses sampled at 15-30 s; all cited methods use 1-3 s FCD or dense AVL.
- Exact error figures for the Waterloo method not found (abstract only).
- Sparse-ping details of Zhao et al. (penetration thresholds) unreadable.

## 3. Calibration and validation methods and metrics

### Takeaway
Use FHWA Vol. III only as a structural template (it targets freeway/arterial vehicle flows and speeds, not bus running times); the practical bus-simulation targets are per-segment/hour means and percentiles, a distributional distance (KS, Wasserstein), and headway/bunching statistics, tuned by a black-box optimiser (SPSA, Bayesian optimisation) over a small number of parameters.

### Cited Findings
- FHWA Traffic Analysis Toolbox Vol. III, 2019 update: four criteria — (I) time-variant outliers: 95% of simulated points inside the 2-sigma band (if <20 intervals, at most one outside); (II) time-variant inliers: 66% of simulated points inside the 1-sigma band, and two non-adjacent critical intervals inside the envelope; (III) Bounded Dynamic Absolute Error (representative-day check using other days in the cluster); (IV) Bounded Dynamic Systematic Error (bias). Formulas for III and IV were image-only in the fetched source — [TxDOT Microsimulation Manual 13.5.2.4](https://www.txdot.gov/manuals/des/tsp/chapter-13-microsimulation-analysis/13-5-calibration/13-5-2-acceptability-criteria/13-5-2-4-fhwa-traffic-analysis-toolbox--volume-iii.html); FHWA text at [FHWA-HOP-18-036 ch. 5](https://ops.fhwa.dot.gov/publications/fhwahop18036/chapter5.htm)
- 2004-era criteria (still widely used): travel time within 15% or 1 minute if higher; GEH < 3 acceptable fit (3-5 acceptable on local roads, > 5 unacceptable); TxDOT applies GEH < 3 on state facilities and GEH < 5 for at least 85% of local segments — [TxDOT 13.5.2 Acceptability Criteria](https://www.txdot.gov/manuals/des/tsp/chapter-13-microsimulation-analysis/13-5-calibration/13-5-2-acceptability-criteria.html); the 2019 column of that table gives no numeric travel-time or GEH thresholds — [TxDOT 13.5.2.4](https://www.txdot.gov/manuals/des/tsp/chapter-13-microsimulation-analysis/13-5-calibration/13-5-2-acceptability-criteria/13-5-2-4-fhwa-traffic-analysis-toolbox--volume-iii.html)
- Headway/regularity: TCQSM (2003) headway adherence based on CoV of headways; LOS A = CoV 0.00-0.21 ("clockwork"), E = 0.53-0.74, F > 0.75 (as reproduced in a secondary paper, not checked against the manual); alternatives are headway deviation (actual minus scheduled) or adherence within a window (e.g. +/- 3 min); schedule adherence window example 1 min early to 3 min late; bunching = adjacent buses forming pairs, producing long and short headways — [NAP TCRP report chapter](https://www.nap.edu/read/26163/chapter/3), [TCQSM-based paper summary](https://www.witpress.com/Secure/elibrary/papers/UT11/UT11019FU1.pdf)
- AVL/APC reliability framework (MIT): practical metrics from AVL/APC including running-time and headway variability for a Boston route — [MIT thesis](https://dspace.mit.edu/bitstream/handle/1721.1/34381/70125571-MIT.pdf?sequence=2)
- SUMO calibration with SPSA/W-SPSA/Bayesian optimisation exists in an open-source framework (hEART 2023), including BO auto-tuning of SPSA hyper-parameters; SPSA convergence degrades in higher-dimensional problems (Kostic et al. 2017, cited via a Sri Lankan SUMO paper) — [hEART 2023 paper 4548](https://transp-or.epfl.ch/heart/2023/abstracts/hEART_2023_paper_4548.pdf), [TUM Bayesian-optimised SPSA](https://mediatum.ub.tum.de/doc/1701188/document.pdf)
- SUMO calibration framed as minimising the gap between simulated and observed trip travel times, SPSA suited to noisy/expensive objectives — [arXiv 2501.10934](https://arxiv.org/pdf/2501.10934)
- A 2026 Sustainability paper (Athens) calibrates SUMO behavioural parameters against trajectory-based travel-time distributions; final configuration reduced the Wasserstein distance by about 55.8% (optimiser not confirmed from snippet) — [Sustainability 18(7210)](https://mdpi-res.com/d_attachment/sustainability/sustainability-18-07210/article_deploy/sustainability-18-07210.pdf)
- A one-sample KS test is used inside the FCD signal method to select a cycle by comparing folded timestamps to uniform — [arXiv 2507.14190](https://arxiv.org/html/2507.14190v1)

### Inferences
- Recommended metric set (Inference): per (segment, period) compute mean, median, P85/P90 running time, CoV; report mean absolute % error across cells and a "within 15% (or +/- N s)" pass rate, reusing the FHWA 15% idea; add per-cell two-sample KS and 1-D Wasserstein (scipy.stats.ks_2samp, wasserstein_distance, in Python; trivial in JS). Use bootstrap CIs on real percentiles since n is small; a sim run should be replicated (e.g. 20-30 seeds) and the sim distribution pooled before comparing.
- Apply the FHWA 1-sigma/2-sigma band test per segment by taking daily real means per hour, computing the empirical mean +/- 1 and 2 SD across days, and checking that simulated hourly means land inside at least 66% / 95% of the time. This is a faithful adaptation and gives a defensible pass criterion.
- GEH is for volumes; it is only useful here if you compare passenger boardings or bus counts per hour; skip it for travel times. RMSE/MAPE for segment means, KS/Wasserstein for distributions, CoV-of-headway and bunching share (headway < 0.5 scheduled) for service regularity.
- Calibration order (Inference): (1) fix free-flow speed/acceleration and stop geometry so off-peak minimum running times match real P10-P25; (2) calibrate dwell distribution per stop-type; (3) calibrate signal parameters (p_stop, mean red) from stop-event stats; (4) congestion delay by time-of-day multipliers on the link speeds. Optimise 5-20 parameters with Bayesian optimisation (e.g. Optuna/scikit-optimize in Python) on a loss like sum over cells of Wasserstein + lambda*|mean error|; for a JS sim, run the optimiser in Node by calling the sim headless. SPSA is cheaper for more parameters but noisier.
- Hold out validation days (e.g. calibrate on first 60% of days, validate on rest, or on a different term) to avoid overfitting.

### Gaps
- FHWA 2019 BDAE/BDSE formulas and any 2019 numeric travel-time threshold not retrieved (image-only source); verify from FHWA-HOP-18-036 / Appendix N directly.
- GEH formula itself not retrieved from a source (well known: sqrt(2(M-C)^2/(M+C)), Inference).
- TCQSM 3rd edition CoV thresholds not verified.

## 4. Published bus-simulation calibrations with AVL/GPS data and achieved accuracy

### Takeaway
Few papers combine custom/SUMO/Vissim bus simulation with AVL-based calibration and report numeric accuracy; the closest match to a campus use case is Ohio State's CABS work, which calibrated SUMO to bus-GPS intersection travel times.

### Cited Findings
- Ohio State (Kalra, Tulpule, Isaman; SUMO Conference 2022): calibrated SUMO for a section of campus (Woody Hayes Drive) using CABS bus GPS/AVL data: compute average travel time at intersections from GPS, tune model to match, treating travel time as a proxy for flow, no infrastructure counts needed. Numeric errors not retrieved (PDF unreadable) — [SUMO Conference Proceedings vol. 3](https://www.tib-op.org/ojs/index.php/scp/article/view/167); related: [Buses as Traffic Probes at OSU](https://kb.osu.edu/items/4a4a8ebf-4721-5bca-8bc1-7af809fc5ac9)
- A stochastic bus-modelling paper argues calibration and validation are rarely performed in bus-movement modelling literature (uses AVL and smart-card data, not SUMO) — surfaced via search, no direct link retained; treat as weak.
- Bologna large-scale SUMO scenario work notes realistic results need a time-consuming calibration step — [IRIS Unina paper](https://www.iris.unina.it/retrieve/0248960b-7068-4c7e-a19a-e7cb9d37ec2f/3615899.3627932.pdf) (search-summary level)
- Waterloo thesis: AVL/APC-based delay model validated against field queue/delay; "sufficient accuracy" but no error numbers in the abstract — [UWSpace](https://uwspace.uwaterloo.ca/handle/10012/6600)

### Inferences
- Typical accepted tolerance in practice is the FHWA-style 15% on travel time; no source found quantifying achieved bus-running-time error for SUMO/Vissim vs AVL, so set your own target (e.g. segment-hour mean within 15% or 10 s, route end-to-end within 10%).

### Gaps
- Could not find a peer-reviewed bus simulation calibrated to GTFS-RT specifically (as opposed to AVL/GPS) with reported MAPE/RMSE. Vissim-with-AVL examples were not found in this pass.

## 5. Open-source tools and how others build time-of-day travel-time distributions

### Takeaway
There is no single drop-in library for 15-30 s GTFS-RT to segment travel-time distributions; the usable pieces are archivers, MBTA/TransitCast-style event derivation, and general GTFS libraries, and the distribution-building step is just grouped quantiles you will write yourself.

### Cited Findings
- MBTA transit-performance (IBI Group; GTFS + GTFS-RT Vehicle Positions/Trip Updates; travel time, headway, dwell, on-time, schedule adherence; passenger-weighted metrics; operational data warehouse since May 2015) — [GitHub mbta/transit-performance](https://www.github.com/mbta/transit-performance), [IBI Group](https://ibigroup.com/?p=38817)
- `fjlanasa/tpm`: framework for transit performance from GTFS-RT; defines headway = time between arrivals at a stop, dwell = time at a stop, travel time = between two stops — [GitHub fjlanasa/tpm](https://github.com/fjlanasa/tpm)
- TransitCast (OpenTransitTools, Go) as above — [pkg.go.dev](https://pkg.go.dev/github.com/OpenTransitTools/transitcast)
- `camsys/gtfs-realtime` archives realtime feeds into a partitioned Postgres database; `bus_kalman` interpolates bus travel times from NYC MTA real-time data; a GTFS-RT-to-SQL parser is used in OpenMobilityData — [GitHub camsys/gtfs-realtime](https://github.com/camsys/gtfs-realtime)
- R package `gtfsrealtime` notes most analytical work needs archived data — [CRAN gtfsrealtime](https://cran.r-project.org/web/packages/gtfsrealtime/readme/README.html)
- `gtfs_segments` (UTEL-UIUC; PyPI `gtfs-segments`) builds stop-to-stop segments from static GTFS, aimed at stop spacing — [docs](https://gtfs-segments.readthedocs.io/); `gtfs_kit` is listed on gtfs.org as a Python GTFS analysis toolkit — [gtfs.org resources](https://www.gtfs.org/resources/gtfs); `gtfs_functions` (Bondify) also exists — [GitHub](https://github.com/Bondify/gtfs_functions)
- GPS-2-GTFS Python package — [arXiv 2412.15221](https://arxiv.org/abs/2412.15221)
- Highly available GTFS-RT positions archive system (2025) — [arXiv 2508.01121](https://arxiv.org/html/2508.01121v1) (surfaced in search; contents not reviewed)
- Waterloo method outputs mean, SD and 90th percentile of delay by time of day, day of week and season, compiled by route — [UWSpace](https://uwspace.uwaterloo.ca/handle/10012/6600)

### Inferences
- Build travel-time distributions (Inference): key = (segment_id, day_type, hour or 30-min bin); store raw per-trip segment times (not just means) so you can compute quantiles, ECDFs, and fit lognormal/shifted-gamma; trim trips with >X-minute outliers (breaks, deadheading, layovers) by flagging trips whose dwell at timepoints exceeds the layover threshold. Separate term dates, exam periods and holidays (campus demand shifts). Pandas groupby + numpy quantile suffices; DuckDB/SQLite window queries are a good fit for a D1/SQL log.
- Use Python offline for processing (pandas, shapely/pyproj for linear referencing, scipy for KS/Wasserstein) and export per-segment-per-period quantile tables as JSON for the browser sim to read and compare in-page.

### Gaps
- Did not inspect repo code of tpm, TransitCast or MBTA for exact event-detection thresholds.
- No Swiftly public method documentation was retrieved; Swiftly-style metrics not covered.
- gtfs_kit feature set not verified.

## Cross-cutting pitfalls (Inference unless cited)
- Time base: use the vehicle timestamp; a feed that refreshes its header without new positions yields phantom stops ([Google guidance](https://support.google.com/transitpartners/answer/10104663)).
- Survivorship: logged buses are only those in service; exclude deadhead, layover, and trips with route/trip_id mismatches.
- Censoring at stops: dwell < ping gap is invisible; compare simulated vs real dwell in distribution at coarse bins.
- Confounding: segment running time contains dwell at the stop near the intersection (near-side/far-side stops); define segments between stop-departure and next-stop-arrival and keep signal-adjacent stops flagged.
- Bunching/holding: observed headways include driver holding at timepoints; reproduce holding in sim before comparing headway CoV.
- Don't tune on the validation days; report uncertainty with replicate sim runs.
- Starting December 2026, only winter/exam period data exists: calibrate separately for term-time and expect to recalibrate.
