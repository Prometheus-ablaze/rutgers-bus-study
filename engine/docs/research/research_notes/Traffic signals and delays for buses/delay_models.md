# Traffic signals and delays for buses: analytical and lightweight delay models for an event-driven bus simulation

Research status note: web fetching was patchy (several PDFs/NAP pages returned 403, redirects or binary). Items marked **[textbook, not fetched]** are standard formulas from my own background knowledge that I could not re-verify against a retrieved page in this session; treat them as "check before citing". Everything under "Cited Findings" has a source I actually read or a search-result snippet (snippet-only items flagged). Nothing below was invented to fill gaps; gaps are listed explicitly.

## 1. Signal delay: Webster, HCM uniform/incremental/initial-queue delay, progression, and a per-vehicle sampling model

### Takeaway
For a campus bus sim, the cheapest defensible per-bus signal model is deterministic-schedule sampling: given cycle C, effective red r = C - g, and a signal offset, a bus arriving at a random cycle phase waits 0 on green and (time to green) on red, giving E[wait] = r²/(2C) and P(stop) = r/C. Webster/HCM formulas are aggregate (mean delay per vehicle for a lane group), so use them to sanity-check or to add a queue/overflow term at high v/c, not to sample individual buses.

### Cited Findings
- Webster (1958) delay: d = C(1-λ)² / [2(1-λx)] + x² / [2q(1-x)] - 0.65 (C/q²)^(1/3) x^(2+5λ); λ = green ratio g/C, x = degree of saturation, q = flow. First term = uniform-arrival delay, second = random delay, last = empirical correction. — [Akgungor & Bullen, Analytical Delay Models for Signalized Intersections (ITE/NACTO host)](https://nacto.org/wp-content/uploads/analytical_delay_models_for_signalized_intersections_akgungor.pdf) (formula text was OCR-garbled but matches the standard form; I also confirmed term structure via search snippet of the same paper)
- Webster found the correction term is 5-15% of total delay; the common simplification drops it and multiplies the first two terms by 0.9: d = 0.9 [C(1-λ)²/(2(1-λx)) + x²/(2q(1-x))]. — [Akgungor & Bullen](https://nacto.org/wp-content/uploads/analytical_delay_models_for_signalized_intersections_akgungor.pdf); same 0.90 factor in [NPTEL Module 7](https://archive.nptel.ac.in/content/storage2/courses/105101008/572_Delay_A/point5/point.html)
- Uniform delay UD = (C/2)(1-g/C)² / (1-(g/C)X); at X=1 reduces to UD = (C/2)(1-g/C) = r/2 style form; random delay RD = X²/[2v(1-X)] (v = arrival rate). Capacity c = s·g/C. — [NPTEL Module 7](https://archive.nptel.ac.in/content/storage2/courses/105101008/572_Delay_A/point5/point.html)
- Validity: uniform-delay model reliable up to about X = 0.85; overflow (oversaturated) deterministic model reliable from about X = 1.15; neither accurate between; Webster random term is unbounded as X -> 1. — [NPTEL Module 7 point6](https://archive.nptel.ac.in/content/storage2/courses/105101008/572_Delay_A/point6/point.html) (search snippet only)
- Miller (1963) suggested overflow delay is negligible when degree of saturation < 0.5. — [Akgungor & Bullen](https://nacto.org/wp-content/uploads/analytical_delay_models_for_signalized_intersections_akgungor.pdf)
- 1985 HCM: stopped delay d = 0.38 C(1-λ)²/(1-λx) + 173 x² [ (x-1) + sqrt((x-1)² + 16x/c) ] (15-min period); 1994 HCM replaced the x² term with a calibration term m (arrival type/platooning), x-dependent, with k=0.5; HCM overestimates delay at high x because of the x² calibration term. — [Akgungor & Bullen](https://nacto.org/wp-content/uploads/analytical_delay_models_for_signalized_intersections_akgungor.pdf)
- Akcelik's time-dependent generalisation: d = 0.5C(1-λ)²/(1-λx) + 900T[(x-1) + sqrt((x-1)² + m(x-x0)/(cT))]; delay parameter k = 0.5 in HCM, 1.0 in Akcelik's alternative; k varies with analysis time T and x (fits like k = 0.0545 ln(T)+0.6915 reported). — [Akgungor & Bullen](https://nacto.org/wp-content/uploads/analytical_delay_models_for_signalized_intersections_akgungor.pdf)
- HCM structure: control delay = uniform + incremental + initial queue delay; uniform dominates at low/moderate volumes; incremental accounts for random arrivals and cycle overflow (HCM 2000 text; I could not retrieve HCM 7th chapter 19 text). — [PTV Vistro HCM2000 doc via search](https://cgi.ptvgroup.com/vision-help/VISTRO_2021_ENG/Content/PTV_Vistro_UserManual_EN/HCM_2000_for_Signalized_Intersections.htm)
- HCM platoon ratio Rp = P·C/g (P = fraction of vehicles arriving on green); arrival types 1 (worst) to 6 (best); Rp bins: AT1 <=0.50, AT2 0.50-0.85, AT3 0.85-1.15, AT4 1.15-1.50 (AT5 ~1.67, AT6 ~2.0 in a second table). — [NPTEL](https://archive.nptel.ac.in/content/storage2/courses/105101008/543_TrProg/point3/point.html); [arXiv 2211.14426](https://arxiv.org/pdf/2211.14426) (search snippets)
- fPA values conflict between sources (0.93 for AT2 and 1.15 for AT4 in one; 0.99 and 0.96 in another); AT1, 3, 5, 6 = 1.0 in both. Check the HCM table directly. — [WP urban streets (Scribd)](https://www.scribd.com/document/434173137/WP-3r0-urban-streets-pdf); contradicted by [Qatar Univ. paper](https://journals.qu.edu.qa/index.php/CIC/article/download/3967/2639/11901)
- Signal delay is a key source of bus travel-time variability; a PSU dissertation reports signal delay is nearly linear in red-phase duration. — [Glick et al., TRR (Portland 5-s AVL)](https://ppms.trec.pdx.edu/media/project_files/Exploring_Applications_of_Second-Generation_Archived_Transit_Data.pdf); [PSU dissertation](https://pdxscholar.library.pdx.edu/open_access_etds/1832) (snippet)

### Inferences
- **[textbook, not fetched] HCM uniform delay**: d1 = 0.5 C (1 - g/C)² / (1 - min(1,X) g/C) · PF. **Incremental**: d2 = 900 T [ (X-1) + sqrt( (X-1)² + 8 k I X / (c T) ) ], T = analysis period in hours (0.25 default), k = 0.5 for pretimed, I = 1.0 isolated (upstream filtering factor). **d3** = initial-queue delay, zero when no residual queue at period start. **PF** = (1-P) fPA / (1 - g/C) (as I recall, matches the search-snippet inputs P, g/C, fPA). Check vs HCM 7th ch.19 before citing.
- **Per-vehicle sampling for the sim (derivation, not from a source)**: Treat signal as periodic with cycle C, green window [o, o+g) mod C (o = offset of green start in sim-clock). On arrival at stopline at time t: phase = (t - o) mod C; if phase < g wait 0 else wait = C - phase. For a bus with phase independent of the signal (uncoordinated): P(stop) = r/C = 1 - g/C, E[wait | all buses] = r²/(2C), E[wait | stopped] = r/2, wait | stopped ~ U(0, r). This reproduces HCM/Webster uniform delay (the first Webster term at x->0 is C(1-λ)²/2 = r²/(2C)). For coordinated arteries, shift the phase distribution: arrival phase concentrated near green start gives lower P(stop); progression factor PF scales d1 by (1-P)fPA/(1-g/C), equivalent to biasing arrival-phase to green.
- **Deterministic-bus alternative**: since the sim has absolute clock time, the exact wait given arrival time is determined by the schedule. The randomness is only the arrival phase, which comes from upstream running-time variation. If arrival-time spread (std of running time between signals) is above ~ C/4, phase is effectively uniform and r²/(2C) is good; if buses are tightly scheduled to a coordinated timetable, use the actual clock phase.
- Add queue term only when approach v/c > ~0.85: bus first discharges after the queue ahead; add n_q · h (n_q = vehicles queued at arrival, h = saturation headway ~ 2 s/veh) or use the Webster random term x²/(2q(1-x)) capped (it explodes at x->1; cap x at 0.95).
- Saturation flow per lane, effective green = green + yellow - lost time (about 4 s total): textbook, not fetched.
- Typical US urban cycles: 60-120 s; for 40-70 g/C, example C=90, g/C=0.5: r=45, P(stop)=0.5, E[wait]=11.25 s per intersection; C=120,g/C=0.4: P=0.6, E=18 s. These are arithmetic from the formula.

### Gaps
- Could not retrieve HCM 7th edition Chapter 19 text (equations, PF table, default k/I, changes vs HCM 6th). The 7th edition largely keeps the 6th-ed. delay structure but I have no sourced confirmation.
- No source found that measured accuracy of Webster vs HCM vs field data beyond Akgungor & Bullen's comparisons (not fully read: file text is partially OCR-garbled).
- FHWA Signal Timing Manual delay equations: the archived FHWA page ([ops.fhwa.dot.gov/publications/fhwahop08024/chapter3.htm](https://ops.fhwa.dot.gov/publications/fhwahop08024/chapter3.htm)) only refers to HCM Chapter 16 and gives no delay equations.

## 2. Link delay: BPR, Akcelik, Davidson, speed-flow, time-of-day profiles

### Takeaway
BPR t = t0 [1 + 0.15 (v/c)^4] with the original values assumed "practical capacity" (~80% of true capacity); using true capacity with 0.15/4 underestimates congestion. For an urban campus route, link running-time = free-flow time times a time-of-day multiplier is the pragmatic approach; BPR/Akcelik only matter if v/c ever approaches 0.8.

### Cited Findings
- BPR: t_a(v_a) = t_a0 (1 + 0.15 (v_a/c_a)^4); α = 0.15, β = 4. — [Wikipedia Route assignment](https://en.wikipedia.org/wiki/Route_assignment); [Boyles, Lownes, Unnikrishnan, Transportation Network Analysis (arXiv 2502.05182)](https://arxiv.org/pdf/2502.05182)
- Traditional 0.15/4 were estimated with capacity = "practical capacity" (~80% of true capacity, speeds about 15% below free-flow, roughly LOS C); using them with true capacity systematically underestimates congestion. With true capacity: Horowitz (1991) α=0.83, β=5.5 freeways; Dowling et al. (1997) α=0.05, β=10 arterials and α=0.20, β=10 freeways. — [Boyles et al.](https://arxiv.org/pdf/2502.05182)
- Akcelik function: t = t0 + (T/4) [ (x-1) + sqrt( (x-1)² + 8 J x / (u T) ) ] with x = v/c (their form: x_ij/u_ij), T = analysis period length, J = queueing-dynamics parameter; conical function is another standard choice. — [Boyles et al. eq. 4.15](https://arxiv.org/pdf/2502.05182) (OCR text; symbols partly garbled)
- Calibration comparison table: Akcelik τ ~ 0.09-0.11 across facility types, modified Davidson J ~ 0.008-0.01; lower τ suggested for freeways/coordinated signals and higher for uncoordinated arterials; Davidson J is tied to area type. Table column layout unclear, verify. — [search results incl. NCHRP chapter and SCIRP table](https://www.scirp.org/html/htmltables\1-3500176Templetes\1-3500176_table_3.htm) (snippet only)
- A Florida/NCHRP-type source notes the constant 8 in the Akcelik formula is subsumed in J in some versions. — [NAP 13678](https://nap.nationalacademies.org/read/13678/chapter/121) (snippet only; page itself blocked)

### Inferences
- **[textbook, not fetched] Davidson**: t = t0 [1 + J x / (1 - x)], x = v/c; singular at x->1 so modified versions linearise beyond x ~0.9. BPR and Davidson shapes differ mainly near/above capacity.
- For a campus bus sim: define each link's multiplier m(t) = t_link(t)/t_free from a time-of-day profile (AM/PM peaks, class changeover peaks on the hour/ten-past), either from observed AVL running-time ratios or from BPR with a demand profile v(t)/c. Draw running time = t0 · m(t) · LogNormal noise. BPR requires volumes you probably do not have, so empirical multipliers are more defensible.
- Arterial speed-flow: for signalised arterials most delay is intersection control delay not midblock, so BPR with arterial parameters (α=0.05, β=10, true capacity) gives small midblock penalty until v/c ~1.

### Gaps
- No verified time-of-day profile data for New Brunswick / Rutgers; no verified HCM speed-flow curves for urban streets (HCM urban-street free-flow speed and segment running time not retrieved).

## 3. Car-following and queue models; when a full traffic model is needed

### Takeaway
IDM and Newell are microscopic and need vehicle-level leader/follower state; for 10 routes and a few dozen signals, a delay-distribution plus per-signal schedule model is sufficient. Point-queue (vertical queue) or CTM would only be warranted if you need spillback between nearby signals (e.g. College Ave / Easton Ave corridor) or modelling shared-lane bus-car interaction.

### Cited Findings
- IDM: dv/dt = a [1 - (v/v0)^δ - (s*(v,Δv)/s)²], s* = s0 + vT + vΔv/(2√(ab)); example values (in line with original calibration): v0=30 m/s, T=1.5 s, a=0.73 m/s², b=1.67 m/s², s0=2 m, δ=4. — [Wikipedia IDM](https://en.wikipedia.org/wiki/Intelligent_driver_model)
- Newell's simplified car-following model yields a triangular fundamental diagram in steady state; the linear car-following model and the kinematic-wave model with a triangular diagram are equivalent under consistent parameters; Newell (1993) model needs boundary cumulative flows. — [Wikipedia Newell car-following](https://en.wikipedia.org/wiki/Newell%27s_car-following_model); [Berkeley SIAM paper](https://bayen.berkeley.edu/sites/default/files/siam11_v2.pdf) (snippets)
- CTM: Daganzo's numerical scheme for the kinematic-wave (LWR) equation; Lebacque showed it is the first-order Godunov discretisation. — [Wikipedia CTM](https://en.wikipedia.org/wiki/Cell_Transmission_Model)

### Inferences
- **[textbook, not fetched]** Newell: x_n(t+τ) = x_{n-1}(t) - d (or position shifted by wave travel time τ and jam spacing d); CTM: cell flow = min(sending, receiving), sending = min(v·ρ, Q), receiving = min(Q, w(ρ_jam - ρ)); point queue = deterministic queue with no physical length (departures at capacity), spatial queue adds storage limit.
- Cost: IDM per-vehicle per-timestep (0.1-0.5 s) is heavy for browser event-driven sim with hundreds of cars; Newell/CTM cheaper; point queue with cumulative curves (arrival/departure curves, delay = horizontal distance) is cheapest and is event-driven friendly.
- Recommended tiers: (A) schedule-phase signal wait + lognormal link noise (cheapest, recommended); (B) add per-approach point-queue at signals computed from cumulative curves for peak hours; (C) CTM/IDM only if modelling spillback/blocking.

### Gaps
- No peer-reviewed source retrieved that quantifies when a full microscopic model changes bus running-time predictions compared with a delay-distribution model.
- Point queue vs spatial queue definitions (Newell/Daganzo) were not retrieved; described from background only.

## 4. How transit studies model signal/traffic delay; TSP effects; AVL decomposition; TCQSM

### Takeaway
Transit literature splits bus trip time into running, dwell, signal/queue delay and (re-entry) delay; TSP typically saves several seconds per equipped intersection and about 2-18% trip time (8-12% typical). TCQSM equations could not be retrieved, so exact TCQSM signal-delay guidance remains a gap.

### Cited Findings
- TSP (TCRP Synthesis 83 via ITS KRS summary): North American travel-time savings about 2-18% with 8-12% typical; Oakland San Pablo Ave buses saved 5 s average per intersection. — [ITS KRS 2013-b00847](https://www.itskrs.its.dot.gov/2013-b00847) (via search snippet; page returned 403 on fetch, so details are secondary)
- TCRP Report 118 (BRT Practitioner's Guide) summary cites a European 10 s/intersection average signal delay reduction and a 2-18% bus running-time improvement range (from TCRP Reports 90/100 and TRR 184). — [ITS KRS 2009-b00613](https://www.itskrs.its.dot.gov/2009-b00613) (snippet only)
- A 2002 "Effectiveness of Bus Signal Priority" summary: about 5 s reduction in bus delay per TSP-equipped intersection. — [ITS KRS](https://www.itskrs.its.dot.gov/2007-b00345) (snippet only; could not verify page)
- TCQSM dwell time definition: time serving passengers plus door open/close; everything else keeping the bus at the curb is delay. NACTO: signal waits grow with approach v/c and cross-street frequency; TSP helps most when queues are short; shorter signal cycles reduce bus red wait. — [NACTO reliability](https://nacto.org/publication/transit-street-design-guide/introduction/why-transit-streets-matter/reliability-matters/); [NACTO short cycles](https://nacto.org/publication/transit-street-design-guide/intersections/signals-operations/short-signal-cycles)
- TCQSM re-entry delay (traffic blocking merge back from off-line stop) is cited in Alhadidi & Rakha. — [arXiv 2104.09266](https://pdf.arxiv.org/pdf/2104.09266) (snippet)
- AVL decomposition (Portland TriMet Route 9, 14.8 mi, 22 westbound trips, 5-s AVL): average speed 17.1 mph; dwell was 27% of average 1 h 17 min trip time; stopped-slow (<5 mph) accounted for 27-38% of time (stop time uncertain, includes dwell and signal/queue stops). — [Glick, Feng, Bertini, Figliozzi, TRR](https://ppms.trec.pdx.edu/media/project_files/Exploring_Applications_of_Second-Generation_Archived_Transit_Data.pdf) (read from the PDF text). Note: the paper text states "dwell 27%... gap-stop 38%"; the snippet is ambiguous about whether 38% includes dwell, so treat as total slow/stopped time of 27-38%.
- Other decomposition work: Boston-area linear regression on low-resolution AVL splitting trip time into running, dwell and intersection delay ([TRID 1392256](https://trid.trb.org/View/1392256)); decomposition with fare data and signal timing plans ([TRID 2639370](https://trid.trb.org/View/2639370)); Portland finding that dwell time and inter-stop speed are the main drivers of total time ([TriMet final report](https://rosap.ntl.bts.gov/view/dot/32928/dot_32928_DS1.pdf)); log-normal is a commonly recommended fit for bus running time/ travel time on urban corridors ([ETH thesis](https://research-collection.ethz.ch/bitstream/handle/20.500.11850/263929/1/Buechel_Corman.pdf)). All via search snippets.

### Inferences
- A defensible model for the sim: running time_link = free-flow/cruise time x multiplier; plus stop delay at signals sampled by phase (section 1) with P(stop) = r/C; plus dwell; plus lognormal noise on running time (CV maybe 0.1-0.2, to be calibrated from AVL).
- TSP effects can be modelled as removing a fraction of red wait (e.g. 5-10 s per equipped intersection, 8-12% total trip), but campus buses may not have TSP; scenario parameter only.
- Bus bunching models (not retrieved): the sim should reproduce bunching naturally through dwell time proportional to passenger load (positive feedback) and noise; no source retrieved for specific bunching equations.

### Gaps
- TCRP Report 165 (TCQSM 3rd ed.) equations for bus running time, signal delay (average red time, intersection delay), near/far-side stop effects: not retrieved (only front matter surfaced).
- Primary TSP reports (TCRP Synthesis 83, TCRP 118, TCRP 169-type, Utah TSP) were not read directly; TSP numbers are secondary summaries.
- Per-intersection measured bus signal delay in seconds from AVL (typical 10-25 s?) was not found with a sourced number.
- No source for dwell regression coefficients (the TRB 2017 dwell-time paper surfaced via search but I did not read it): [Analysis of Trends in Transit Bus Dwell Time Data](https://is.muni.cz/el/fi/podzim2016/IA080/66033014/66276482/ANALYSIS_OF_TRENDS_IN_TRANSIT_BUS_DWELL_TIME_DATA_trb17-crc.pdf?lang=en).

## 5. Unsignalised intersections, stop signs, pedestrian crossings (College Avenue)

### Takeaway
I found no sourced quantitative delay values for buses at unsignalised intersections or heavy pedestrian crossings; only qualitative/related pedestrian-signal material surfaced. For the sim, treat these as empirical stochastic delay distributions calibrated from local AVL or from field observation, rather than modelling them analytically.

### Cited Findings
- Pedestrian crossing time: FHWA assumption of 4 ft/s walking speed drove San Francisco retiming towards 3 ft/s; effect of longer ped phases on bus schedules described as unknown. — [UChicago thesis](https://knowledge.uchicago.edu/record/2795/files/Agnes%20Lo%20Final%20BA%20Thesis.pdf) (snippet)
- FHWA archive summarises Dunn and Pretty / Griffiths pedestrian-delay formulas relating pedestrian delay to cycle and WALK time (pedestrian, not bus, delay). — [FHWA pedbike 98107 section 4](https://www.fhwa.dot.gov/publications/research/safety/pedbike/98107/section4.cfm)

### Inferences
- **[textbook, not fetched]** HCM two-way stop control delay: d = 3600/c + 900T[(x-1) + sqrt((x-1)² + (3600/c)x/(450T))] + 5 (s/veh), with c = movement capacity from critical gap/follow-up time (gap acceptance). A bus at a stop sign adds stop-and-go time loss (~ 5-10 s) on top. Not sourced here.
- For a crosswalk with heavy pedestrian flow, a bus yielding is like a gap-acceptance process: P(blocked) ~ pedestrian arrival rate x crossing time; a Poisson-arrival blocking model gives expected wait. Calibrate from observations on College Ave (not retrieved).
- Easiest defensible implementation: for each flagged crossing/stop sign, add a delay = 0 with prob 1-p, else a draw from a shifted exponential/lognormal with mean from field counts, time-of-day modulated by class change peaks.

### Gaps
- No sources found for measured bus delay from pedestrian crossings or stop signs in a campus/downtown context, nor for College Avenue / New Brunswick specifics (Rutgers bus pedestrian conflict studies). Local AVL or video counts would be needed.
- HCM TWSC/AWSC equations not retrieved this session.
