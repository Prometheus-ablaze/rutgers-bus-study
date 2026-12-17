# Turning road traffic data into bus running times (methods for an event-driven JS bus simulation)

Scope note: the simulation already has GTFS schedules, TCQSM dwell times, a separate signal-delay model and logged real bus positions (AVL). These notes cover link speeds, variability, calibration and averaging. Signal delay is only touched where it changes how car speeds convert to bus speeds.

Research limits: TRB/National Academies hosts (onlinepubs.trb.org, trid.trb.org, nationalacademies.org) refused or bot-blocked automated fetches during this session. TCQSM 3rd ed. exhibit values could therefore not be read directly. Items marked "domain knowledge, not verified this session" are standard textbook formulas given so a developer can implement them. They should be checked against the primary source before being treated as cited.

## 1. Bus vs car speed relationship (ratios, TCQSM, HCM)

### Takeaway
On shared urban arterials, in-service bus running speed is roughly 0.6-0.9 of general-traffic speed. The classic benchmark is car speed = 1.4-1.6 x bus speed, which means bus speed is about 0.63-0.71 of car speed. Most of the gap comes from stops (decel, dwell, accel), not from cruising. A transferable form is V_bus = a*V_car - b*(stops or signals), fitted separately for peak and off-peak. TCQSM's method adds per-mile running-time losses (min/mi) to a base running time that depends on stop spacing and dwell.

### Cited Findings
- Levinson (1983), using traffic data from several U.S. cities, found that average car speeds are 1.4 to 1.6 times average bus speed. — [Kieu, Bhaskar & Chung, QUT manuscript (Transportation Planning & Technology, 2015, doi 10.1080/03081060.2015.1026104)](https://eprints.qut.edu.au/82348/1/manuscript.pdf)
- Brisbane, Bluetooth car travel times plus bus TSP/AVL data, 3 signalised arterial corridors 2.3-3.3 km long, Aug-Nov 2011. The study fitted three regressions of bus space-mean speed on car space-mean speed (km/h):
  - Model 1, not-in-service bus (7am-9pm, n=626): V_bus = 1.1*V_car - 0.5*n_s, R^2=0.80. n_s = number of signalised intersections. Each signal costs a bus about 0.5 km/h relative to cars, and between signals an empty bus runs about 10% faster than the all-lane car average (buses use the faster lane). Mean car speed was 25.7 km/h; mean NIS bus speed was 25.5 km/h.
  - Model 2, in-service bus, peak (n=580): V_bus = 0.87*V_car - 0.4*n_b, R^2=0.82. n_b = number of bus stops. Mean car speed was 23.2 km/h; mean bus speed was 18.6 km/h, so the ratio of means is about 0.80.
  - Model 3, in-service bus, off-peak (n=1870): includes car speed, n_s and n_b. The coefficients were in an equation image that could not be extracted. The Pearson correlation of bus with car speed was 0.81, bus with signals -0.63, and bus with stops -0.68. Caution: the descriptive table reports a mean off-peak bus speed of 33.5 vs a car speed of 24.8 km/h. That looks inconsistent (it may include school/limited-stop routes or be a table error), so verify it before use.
  - The paper notes that the equations as printed have no explicit intercept in the extracted text. Confirm the intercept from the published version.
  — [Kieu et al., QUT](https://eprints.qut.edu.au/82348/1/manuscript.pdf)
- Classic planning-model conversion (UTPS INET, used in FSUTMS/TNET): transit link time = cruising time at the auto link speed + stop delay time (SDT). SDT is the sum of dwell and accel/decel time, times the number of stops. — [FDOT BD015-07, Calibration of Highway/Transit Speed Relationships (2005)](https://fdotwww.blob.core.windows.net/sitefinity/docs/default-source/research/reports/fdot-bd015-07-rpt.pdf)
- Levinson's accel+decel loss per stop: T = 23.4 - 1.53*X (seconds per stop), where X = stops per mile. For example, 6 stops/mi gives 14.2 s per stop. — [FDOT BD015-07](https://fdotwww.blob.core.windows.net/sitefinity/docs/default-source/research/reports/fdot-bd015-07-rpt.pdf)
- FSUTMS defaults for local buses:
  - Stops per mile: 4-5 in the CBD, 3-4 on the fringe or residential, 2-3 in outlying areas or rural.
  - Average dwell per stop: 48 s in the CBD or fringe, 30 s elsewhere.
  - Acceleration (CUTS 1979): 2.5 mphps at 0-10 mph, 1.5 at 10-30 mph and 0.5 at 30-50 mph.
  - Deceleration: 2.5 mphps.
  - Diesel bus rows: GM V6-71 accelerates at 2.50/1.43/0.51 mphps, with normal deceleration of 2-3 mphps.
  — [FDOT BD015-07](https://fdotwww.blob.core.windows.net/sitefinity/docs/default-source/research/reports/fdot-bd015-07-rpt.pdf)
- TCQSM bus speed method structure (2nd ed. Part 4): speed = 60 / (t_r + t_l), in mph.
  - t_r is the base bus running time (min/mi) from Exhibit 4-56, as a function of stop spacing and average dwell.
  - t_l is the additional running-time losses (min/mi) from Exhibit 4-57, by facility type: bus lane, bus lane blocked by traffic, right turns, mixed traffic, and signals more frequent than stops vs set for buses.
  - Worked example (Scribd copy, unverified against TRB): stops every 880 ft (6/mi) give t_r = 6.80 min/mi; mixed-traffic CBD with signals more frequent than stops adds t_l = 3.75 min/mi; total 10.55 min/mi, or about 5.7 mph.
  — [TCQSM 2nd ed. Part 4 (TRB)](https://onlinepubs.trb.org/onlinepubs/tcrp/docs/tcrp100/Part4.pdf); [Scribd copy](https://www.scribd.com/document/30576490/Transit-Capacity-and-Quality-of-Service)
- The TCQSM table (cited as Table/Exhibit 6-73 in the 3rd ed.) gives an extra running-time loss of up to 2.0 min/mi for bus lanes blocked by traffic, compared with an unobstructed bus lane. — [TCRP, Effects of Strategies to Enforce Bus Lanes (NAP 29526)](https://nap.nationalacademies.org/resource/29526/9780309748926_508.pdf)
- TCQSM 3rd ed. Chapter 6 "Bus Speed Methodology" steps are: section capacity, base bus running time rate (Step 4), skip-stop adjustment, average section speed (Step 7), and average facility speed. Chapter 3 covers stop spacing and the effect of dwell on speed. — [TCRP Report 165 ch. 3](https://onlinepubs.trb.org/onlinepubs/tcrp/tcrp_rpt_165ch-03.pdf)
- A 2025-26 TRB report, "Estimating Bus Speed: Update of the TCQSM Method", validated and recalibrated the 3rd-edition bus speed method using archived bus travel-time data, for the forthcoming TCQSM 4th edition. Practitioners use the method to forecast the effects of bus lanes and stop consolidation. — [TRID record](https://trid.trb.org/View/2742134); [NAP 29469](https://www.nationalacademies.org/read/29469)
- Measured effects of preferential treatments (VISSIM corridor study):
  - Treatments such as TSP and queue jumps cut bus travel time by roughly 1-7%.
  - In the literature, TSP corridor savings ranged from 9-16% across cities and 2-24% across deployments.
  — [Bugg, Crisafi, Lee, Urbanik & Ryus, TRB 2015 (NACTO)](https://nacto.org/wp-content/uploads/1-5_Bugg-Crisafi-Lee-Urbanik-and-Ryus-Effect-of-Transit-Preferential-Treatments-on-Vehicle-Travel-Time_2015-TRB.pdf)
- Bus AVL vs GPS probe cars on the same arterial and days (TriMet, Portland): buses can serve as arterial traffic probes once stop effects are removed. — [Bertini & Tantiyanugulchai, PDXScholar](https://pdxscholar.library.pdx.edu/cengin_fac/495); [SWOV abstract](https://swov.nl/en/publicatie/analysis-transit-bus-probe-vehicle-arterial-performance-measurement)
- High-frequency bus GPS speeds between stops agreed with stationary radar ground truth (Figliozzi & Stoll 2018). That makes between-stop AVL speeds usable for comparison with car probe speeds. — [PSU/bepress](https://works.bepress.com/miguel_figliozzi/145); [TREC PDF](https://trec.pdx.edu/sites/default/files/Utilizing%20High%20Resolution%20Bus%20GPS%20Data%20to%20Visualize%20and%20Identify%20Congestion%20Hot-spots%20in%20Urban%20Arterials.pdf)

### Inferences
- Recommended implementation (the simulation already models dwell and signals separately, so do not double count them):
  1. For each segment between consecutive stops, take the car (probe) speed V_car(seg, t). Strip the car's own signal delay if the probe product includes it. INRIX/HERE/NPMRDS segment speeds do include signal delay.
  2. Bus cruise speed: V_cruise = min(k_cruise * V_car_midblock, V_limit, V_bus_max). Use k_cruise of about 0.9-1.1; Kieu Model 1 found 1.1 for empty buses.
  3. Add the stop penalty from kinematics (accel/decel at the FDOT/CUTS rates above) or from Levinson's 23.4 - 1.53X seconds per stop. Add it only at stops where the bus actually stops, because dwell is already in the TCQSM dwell module.
  4. Add signal delay from the existing module.
  5. Calibrate one multiplicative factor per segment and time band against AVL (Section 5).
  If probe speeds already include signal delay, use instead a simple ratio model V_bus_running = r * V_car with r of about 0.8-0.9 (Kieu peak model: 0.87 minus a per-stop term). Then skip the separate signal module on those segments.
- A ratio of about 0.63-0.71 (the Levinson inverse) is a whole-trip figure that includes dwell. It should not be applied to running time that excludes dwell.

### Gaps
- TCQSM 3rd ed. exhibit values (base running time t_r by stop spacing and dwell; running-time loss table by facility type and CBD/arterial) could not be read because TRB servers refused the connection. Get them from TCRP Report 165 Chapter 6 directly, and check the 4th-edition update (NAP 29469).
- HCM 6th/7th ed. urban street segment method (Chapter 18: running time t_R = 6.0 - l1/(0.0025 L) + 3600 L/(5280 S_f) * f_v + sum of d_ap + d_other, plus control delay). This is domain knowledge, not verified this session; check the exact form and the start-up/proximity adjustment terms in HCM Ch. 18.
- No fetched source gave a multi-city distribution of bus-to-probe speed ratios from INRIX/HERE data.

## 2. Volume-based travel-time functions (BPR, Akcelik, conical)

### Takeaway
Volume-delay functions (VDFs) are assignment-model tools. They are appropriate only when you have volumes and need to predict changes (scenarios). Where probe speed data exist for the actual hour, use empirical speed profiles. They beat a calibrated VDF on arterials, where delay is dominated by signals and queues.

### Cited Findings
- The common BPR defaults are alpha = 0.15 and beta = 4. These assume "practical capacity", about 80% of true capacity. Using them with true capacity systematically underestimates congestion. Dowling et al. (1997) recommend alpha = 0.05, beta = 10 for arterials and alpha = 0.20, beta = 10 for freeways when true capacity is used. — [Boyles, Lownes & Unnikrishnan, Transportation Network Analysis Vol. I (arXiv)](https://arxiv.org/pdf/2502.05182)
- Akcelik's function is derived from steady-state queueing delay. It uses analysis period T, capacity c and a calibration parameter J that reflects link queueing dynamics. On SCAG arterial data, a simplified Akcelik form (with the constant 8 folded into J) had about 40% lower RMS error than standard BPR. — [NCHRP Report 599/Highway Capacity Manual-related NAP chapter 13678](https://nap.nationalacademies.org/read/13678/chapter/121); [TRB Circular EC018 paper](https://onlinepubs.trb.org/onlinepubs/circulars/ec018/19_61.pdf)

### Inferences
- Formulas (domain knowledge, not verified this session):
  - BPR: t = t0 * [1 + alpha*(v/c)^beta].
  - Akcelik (1991): t = t0 + 0.25*T*[(x-1) + sqrt((x-1)^2 + 8*J*x/(c*T))], with x = v/c, T in hours and t per unit distance. Typical J is about 0.1 for freeways and 0.2-1.6 for arterials, rising with the number of signals per km.
  - Spiess conical (1990): f(x) = 2 + sqrt(alpha^2*(1-x)^2 + beta^2) - alpha*(1-x) - beta, with beta = (2*alpha - 1)/(2*alpha - 2) and alpha > 1. Unlike BPR it has a finite slope at x = 0 and stays well-behaved for x > 1.
- For this simulation: use probe-speed profiles for the baseline. Keep a VDF only to perturb speeds in "what if traffic grows X%" scenarios. Apply it as a ratio, t_scen = t_obs * f(x_scen)/f(x_obs), so the observed baseline is preserved.

### Gaps
- No verified source fetched for the official Akcelik J table or the HCM 2010/NCHRP 387 arterial VDF parameters. The NAP pages were blocked.

## 3. Time-of-day speed profiles from probe data and mapping onto GTFS shapes

### Takeaway
Probe products publish segment (TMC or XD) speeds in 5- or 15-minute bins. "Typical" speeds are averages or medians over the same weekday class and bin across weeks. Bus time along a GTFS shape comes from integrating 1/speed over distance across the TMC pieces the shape overlaps, using the speed for the bin in which the bus enters each piece.

### Cited Findings
- SHRP2 L03 and its follow-ups express reliability through the Travel Time Index (TTI = travel time / free-flow travel time) distribution, where a 95th percentile TTI of 1.8 means 80% longer than free flow.
  - The revised models predict percentile TTI from mean TTI with a log form: TTI_95 = 1 + a*ln(mean TTI). The section-level a is about 3.67 (garbled extraction, unconfirmed); an all-data recalibration gives a = 3.4201.
  - If only a recurring-only mean TTI is known, inflate it with the original L03 power equation.
  — [SHRP2 reliability, NAP 22806 ch. 19](https://nap.nationalacademies.org/read/22806/chapter/19); [NAP 22282 ch. 6](https://www.nap.edu/read/22282/chapter/6); [FHWA Analytical Procedures for Reliability Mitigation (ROSA P)](https://rosap.ntl.bts.gov/view/dot/3605/dot_3605_DS1.pdf)

### Inferences
- Implementation (domain knowledge, not verified this session):
  1. Build a table speed[segment][dayType][bin] with 15-min bins, using the median over at least 4-8 matching weekdays and dropping holidays and incident days. Store the 15th/85th percentiles for variability.
  2. Linearly reference each GTFS shape onto the TMC/XD segments by snapping shape points and computing overlap lengths.
  3. Use a time-dependent traversal (FIFO): t = t_enter; for each piece of length L_i, t += L_i / v(i, bin(t)). This respects bin changes mid-trip and keeps the first-in-first-out property.
  4. Convert car speed to bus running speed with the Section 1 method.
- NPMRDS travel times come per TMC in 5-minute epochs. FHWA reliability measures (LOTTR = 80th/50th percentile travel time) are computed over 4 time periods: weekday AM 6-10, midday 10-16, PM 16-20, and weekends 6-20. Domain knowledge, not verified this session.

### Gaps
- Vendor-specific HERE Traffic Patterns and INRIX "typical speed" aggregation rules (bin size, years of history, filtering) were not fetched. Vendor docs need a login.

## 4. Variability: distributions, CoV, correlation, sampling

### Takeaway
Bus segment and trip running times are right-skewed. Lognormal is the default fit for AVL data, with Burr or mixtures where peaks or incidents create heavy tails. Variation is correlated along the trip and within a day. Simulate it as a per-day (or per-trip) common factor times per-segment noise, with AR(1) correlation between consecutive segments, instead of independent draws per segment.

### Cited Findings
- AVL/GPS segment travel times for Indian city buses were predominantly lognormal. The prediction model is built as a lognormal autoregressive model, with log travel time on segment k depending on segment k-1 (AR structure along the route). — [Dhivyabharathi et al., arXiv 1904.03444](https://arxiv.org/pdf/1904.03444)
- Brisbane public transport travel times for the same route and service fitted lognormal best. CoV is among the variability measures used. — [Kieu, Bhaskar & Chung, ATRF 2013 (QUT)](https://eprints.qut.edu.au/62975/18/LeMinhKieu_ATRF2013_Public_transport_TTV_revised.pdf)
- Distribution choice depends on regime: longer windows were normal in peaks and lognormal off-peak. Another study found Burr fit bus travel times better than lognormal. — [Büchel & Corman, arXiv 2102.02292](https://arxiv.org/pdf/2102.02292); [Transport (VGTU) article](https://gc.vgtu.lt/index.php/Transport/article/download/8940/8137)
- Run-time variability differs by route and period, so a fixed slack percentage (traditionally 15-20% of scheduled running time) is wrong for some route-periods. Recovery should come from measured 95th-percentile running times. — [TCRP Report 113 (Furth, Hemily, Muller 2006), MIT OCW copy](https://ocw.mit.edu/courses/1-259j-transit-management-fall-2006/70901041ebf48a357b97288097c4ea28_tcrp_rpt_113.pdf)
- Summing 85th-percentile segment times gives far more than the route's 85th percentile, because segments are not perfectly correlated. Percentiles are not additive. — [TCRP Report 113](https://ocw.mit.edu/courses/1-259j-transit-management-fall-2006/70901041ebf48a357b97288097c4ea28_tcrp_rpt_113.pdf)

### Inferences
- Sampling scheme for a JS discrete-event simulation (derived from the AR-lognormal literature above, with parameters to be fitted to the user's AVL):
  - Day factor: D_d ~ LogNormal(0, sigma_day), drawn once per simulated day (or per day x time band). It captures weather and demand.
  - Trip factor: Z_trip ~ LogNormal(0, sigma_trip), drawn per trip. It captures driver and vehicle effects.
  - Segment noise: e_k = rho*e_{k-1} + sqrt(1-rho^2)*N(0, sigma_seg^2).
  - Running time: t_k = m_k(bin) * D_d * Z_trip * exp(e_k - sigma_seg^2/2). The -sigma^2/2 keeps the mean equal to m_k.
  - Estimate sigma_day from the variance of daily mean log-residuals in AVL, sigma_trip from within-day trip residual means, and sigma_seg and rho from within-trip residual autocorrelation (a variance decomposition / random-effects ANOVA on log residuals).
- Typical magnitudes (domain knowledge, not verified this session; check them against your own AVL):
  - Short urban stop-to-stop segment running time (excluding dwell): CoV often 0.2-0.5.
  - Timepoint-to-timepoint segments: 0.15-0.3.
  - End-to-end route running time: about 0.08-0.15.
  - Lag-1 segment correlation rho is commonly about 0.2-0.5.
  Do not hard-code these; fit them.

### Gaps
- None of the fetched sources reported numeric CoV or rho values for urban bus segments. The search snippets lacked them and the full texts were not fully read.
- No fetched source documented day-factor variance shares for U.S. bus routes.

## 5. Calibration and validation against AVL

### Takeaway
Calibrate segment x time-band speed factors on training days and validate on held-out days. Compare means (bias, MAPE), spread (coverage of observed values within simulated +/-1 sigma and 2 sigma bands, or percentile match), and emergent service metrics (headway CoV, bunching share, on-time %). Least squares on log running times with shrinkage (empirical-Bayes or hierarchical) across sparse segment-hours is a simple and robust choice.

### Cited Findings
- AVL data needs: timepoint endpoint data (arrival and departure) for route running time. About 10% of trips suffices to estimate means, but 100% is needed for extreme values. About 250 observations are needed for a reliable 95th-percentile estimate (at least 5 observations beyond the estimated extreme). — [TCRP Report 113](https://ocw.mit.edu/courses/1-259j-transit-management-fall-2006/70901041ebf48a357b97288097c4ea28_tcrp_rpt_113.pdf)
- Use net running time, which excludes holding/control time. Detect holding as an unusual gap between door close and wheels rolling when the bus is ahead of schedule. — [TCRP Report 113](https://ocw.mit.edu/courses/1-259j-transit-management-fall-2006/70901041ebf48a357b97288097c4ea28_tcrp_rpt_113.pdf)
- Reliability metrics: 95th-percentile waiting time, budgeted and excess waiting time, and 95th-percentile schedule deviation, which are computable from simulated vs AVL departures. — [TCRP Report 113](https://ocw.mit.edu/courses/1-259j-transit-management-fall-2006/70901041ebf48a357b97288097c4ea28_tcrp_rpt_113.pdf)

### Inferences
- Suggested calibration loop (domain knowledge, not verified this session):
  1. Split AVL days into train and test, for example 70/30 by whole days (never by trips, to avoid leaking day factors).
  2. For each segment s and band b, set f_sb = exp(mean(log(t_AVL) - log(t_model))). Shrink toward the route-band mean with weight n/(n + k), with k of about 10-20 observations.
  3. Fit the variance components (Section 4).
  4. Validate:
     - Segment-hour mean error and MAPE. A common target is |bias| < 5% and MAPE < 10-15% at timepoint level.
     - Coverage: about 68% / 95% of held-out observations inside the simulated +/-1 sigma / +/-2 sigma intervals, or a PIT histogram.
     - Route running-time 50th/85th/95th percentile errors.
     - Headway CoV at timepoints.
     - Bunching share (headway < 0.25-0.5 of scheduled).
     - On-time % using the agency window, for example -1/+5 min.
- Open-source references worth checking: SUMO bus stops/`stop` duration calibration, MATSim pt (deterministic schedule-based pt simulation unless the qsim mode is used), and BusSim (Khani/Ali et al.-style bus bunching sim). These were not fetched in this session.

### Gaps
- No fetched source for specific SUMO/MATSim/BusSim calibration procedures or published acceptance thresholds for bus simulations. The thresholds above are conventional, not cited.

## 6. Computing scheduled running times from AVL (percentiles, time bands)

### Takeaway
Scheduled (allowed) running time is set from an observed percentile per running-time period. Mean or 50th percentile suits no-holding operations; 80th-85th percentile suits holding at timepoints. Half-cycle time (running + recovery) is set at the 95th percentile. Time bands are grown as long as possible while (almost) every trip's ideal time stays within a tolerance.

### Cited Findings
- Feasibility criterion: allowed time equals the f-th percentile of observed running time. For example, f = 85% means the trip can be completed on time 85% of the time. — [TCRP Report 113 §4.4.1](https://ocw.mit.edu/courses/1-259j-transit-management-fall-2006/70901041ebf48a357b97288097c4ea28_tcrp_rpt_113.pdf)
- Half-cycle time is set to the 95th-percentile running time (TriMet practice), and recovery = P95 - allowed time. Brussels used a three-parameter rule (95%, 80%, 5 min): half-cycle = P95, and allowed time = P80 - 5 min. That gives an 80% chance of finishing no more than 5 min late and a 95% chance that the next trip starts on time. Without data, recovery is traditionally a fixed 15-20% of scheduled running time. — [TCRP Report 113](https://ocw.mit.edu/courses/1-259j-transit-management-fall-2006/70901041ebf48a357b97288097c4ea28_tcrp_rpt_113.pdf)
- Without holding, TriMet's suggestion is to base timepoint departures on the 40th percentile of cumulative running time from the start of the line, because early running is more harmful than late running. — [TCRP Report 113](https://ocw.mit.edu/courses/1-259j-transit-management-fall-2006/70901041ebf48a357b97288097c4ea28_tcrp_rpt_113.pdf)
- Homogeneous running-time periods: compute an ideal allowed time per scheduled trip (mean or P85), then make periods as long as possible while no more than a set share of trips deviates beyond a tolerance. TriTAPT offers two algorithms. One picks a whole-minute time between the P50 and P80 of each trip. The other uses a single feasibility with a tolerance, for example within 2 min of P85. The report says no "optimal" formulation exists. — [TCRP Report 113 §4.4.3, §5.1](https://ocw.mit.edu/courses/1-259j-transit-management-fall-2006/70901041ebf48a357b97288097c4ea28_tcrp_rpt_113.pdf)
- Passing Moments method (Muller, TU Delft): the time from each timepoint to the end of the line is the f-percentile completion time. For example, f = 70% in the worked example: route time 64 min for the 8:06-8:42 period, 69.7% attainability. Segment times are derived backwards from the end of the line, which puts less slack early in the route and more late. — [TCRP Report 113 §5.2](https://ocw.mit.edu/courses/1-259j-transit-management-fall-2006/70901041ebf48a357b97288097c4ea28_tcrp_rpt_113.pdf)
- U.S. practice commonly sets segment times as mean observed running time plus a slack percentage and sums them, which is inconsistent with percentile-based route times. — [TCRP Report 113 §4.4.2](https://ocw.mit.edu/courses/1-259j-transit-management-fall-2006/70901041ebf48a357b97288097c4ea28_tcrp_rpt_113.pdf)
- The TCQSM 3rd ed. does not address runtime padding or its link to operating margins. A 2026 TCRP report covers operating margin and recovery factor practices for rail. — [NAP 29463](https://www.nationalacademies.org/read/29463/chapter/3)

### Inferences
- For the simulation, derive "simulated schedules" from simulated running-time distributions with the same rules (P50/P85 allowed time, P95 half-cycle). Compare them to the GTFS scheduled times. Systematic GTFS > P85 indicates padded schedules, and the holding logic in the sim then matters a lot.
- When validating, compare percentiles of whole-route time directly. Do not sum segment percentiles.

### Gaps
- TCRP Synthesis reports on AVL-based scheduling practice (for example, typical agency percentile choices by survey) were not fetched.
