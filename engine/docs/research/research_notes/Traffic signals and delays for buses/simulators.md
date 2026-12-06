# Traffic simulators for adding signals and traffic delay to a campus bus simulation (status as of Dec 2026)

Scope note: about 20 tool calls. Primary pages for SUMO, UXsim, CityFlow, MovSim, LibSignal, Aimsun, Caliper, CARLA and PTV were read or searched. Several details (MATSim signals, Vissim features, CTM, A/B Street internals, WebAssembly options) were NOT confirmed from sources and are in Gaps. Any statement without a link is not sourced.

## 1. Modelling level, car-following/lane-change, signal representation, buses/stops/dwell/TSP

### Takeaway
SUMO is the only open tool where microscopic buses, GTFS import, bus stops with dwell, fixed/actuated/delay-based/custom signals and bus-priority logic are all documented in one place. Commercial tools (Vissim, Aimsun, TransModeler) cover TSP natively but were only lightly verified here. CityFlow, UXsim, MovSim and traffic-simulation.de are research or teaching engines with signals but little or no transit modelling.

### Cited Findings
**SUMO (Eclipse)**
- Microscopic; models each vehicle, pedestrian and public-transport object; multimodal incl. buses; TraCI for live control; imports OSM, VISUM, VISSIM, MATSim, OpenDRIVE networks; demand from counts, OD matrices or population models — [SUMO home](https://eclipse.dev/sumo/)
- Signals: `static` (fixed-time), `actuated` (gap-based, minDur/maxDur), `delay_based`, NEMA (since 1.11.0), custom rule-based actuated logic (conditions, assignments, functions), runtime control via TraCI (setPhase, setProgramLogic etc.), offsets and coordinated actuated phases; `tlsCoordinator.py` computes green-wave offsets — [SUMO Traffic Lights](https://sumo.dlr.de/docs/Simulation/Traffic_Lights.html)
- Bus priority building blocks: detector restricted to bus vTypes plus custom condition; function `d:DETID` returns maximum stop arrival delay of PT vehicles for use in rules. No dedicated TSP section on that page — [SUMO Traffic Lights](https://sumo.dlr.de/docs/Simulation/Traffic_Lights.html)
- netconvert guesses signal programs by default: fixed 90 s cycle, speed-derived yellow, optional all-red; actuated via `--tls.default-type actuated`; osmWebWizard creates actuated signals by default — [SUMO Traffic Lights](https://sumo.dlr.de/docs/Simulation/Traffic_Lights.html)
- Buses: vehicles with ordered `<stop>` lists on `<busStop>` areas; `duration` is the minimum stop time, `until` gives schedule-holding, `extension` limits boarding extension; GTFS import via `gtfs2pt.py`, OSM PT import via osmWebWizard, `ptlines2flows.py` generates until/duration by background simulation — [SUMO Public Transport](https://sumo.dlr.de/docs/Simulation/Public_Transport.html)
- Car-following/lane-change model names (Krauss default, IDM, SL2015 etc.) were not retrieved in this session.

**MATSim**
- Agent-based framework; agents iteratively adjust daily plans; whole days simulated second by second; transit among modes (car, walk, bike, drt, transit) — [MATSim](https://www.matsim.org/)
- pt2matsim converts GTFS, HAFAS or OSM into a mapped MATSim schedule — [pt2matsim](https://github.com/matsim-org/pt2matsim)

**PTV Vissim / Visum**
- Vissim: microscopic. TSP studies in Vissim with signal-controller emulators and dwell-time models appear widely in theses (e.g. University of Alberta adaptive TSP, nearside-stop dwell regression) — [search results incl. Alberta thesis](https://era.library.ualberta.ca/items/7eb1042a-e346-4ac6-9492-b00a34549442/download/dc740e6f-a46e-433b-928c-12e43e1b97fd)
- Visum (macroscopic planning) not researched.

**Aimsun Next**
- Hybrid micro/meso; mesoscopic transit services need a transit plan in the Dynamic Scenario; with actuated control or transit priority, cut the section after the bus stop to avoid unrealistic detector behaviour — [Aimsun 26 meso PT manual](https://docs.aimsun.com/next/26.0.0/UsersManual/MesoPublicTransport.html)
- Priority types per transit line ("Alternative", "Serve All") in v22 tutorial — [Aimsun 22 advanced control](https://docs.aimsun.com/next/22.0.2/Tutorials/10_Advanced_Control/10_Advanced_Control.html)
- Transport for London used Aimsun for TSP/EVP/BRT assessment — [Traffic Technology Today](https://www.traffictechnologytoday.com/news/traffic-management/transport-for-london-converting-its-one-model-into-aimsun-next-platform.html)

**TransModeler (Caliper)**
- Models TSP and queue-jump strategies for bus/rapid transit; SE edition includes TSP and preemption — [Caliper TransModeler](https://caliper.com/TransModeler/publictransit.htm), [Caliper store SE](https://www2.caliper.com/store/product/transmodeler-se-download/)

**CityFlow**
- Microscopic, multithreaded, Python API for RL; signal-control research (PressLight, CoLight); benchmark vs SUMO on grids up to 30x30; no bus support mentioned on the repo page — [CityFlow GitHub](https://github.com/cityflow-project/CityFlow)

**UXsim**
- Macroscopic/mesoscopic; Newell car-following with X-model extension, incremental node model, DUO route choice; signals supported (incl. RL example) — [UXsim GitHub](https://github.com/toruseo/UXsim)

**MovSim / traffic-simulation.de**
- MovSim: microscopic lane-based Java simulator; IDM, ACC, OV, Gipps, Krauss, Nagel-Schreckenberg, KKW; MOBIL lane change; traffic lights supported — [MovSim GitHub](https://github.com/movsim/movsim)
- traffic-simulation.de: JavaScript/HTML5 source with IDM, ACC and MOBIL — [movsim/traffic-simulation-de](https://github.com/movsim/traffic-simulation-de)
- Other small JS simulators exist (a vanilla-JS IDM/MOBIL intersection sim with 4-phase signals; RoadTrafficSimulator in CoffeeScript) but are hobby-grade — [search result](https://cloud.musetechnical.com/trafficsim/documentation.html)

**A/B Street**
- 2D simulator built on OSM data; models bus/bike/turn/parking lanes, transit stops, traffic signals; cars, bikes, pedestrians, transit; development now focused on the osm2streets library — [abstreet docs](https://a-b-street.github.io/docs/software/abstreet.html), [OSM wiki](https://wiki.openstreetmap.org/wiki/A/B_Street)

**LibSignal**
- RL signal-control library with CityFlow and SUMO back ends and converters between them — [LibSignal GitHub](https://github.com/DaRL-LibSignal/LibSignal)

**CARLA**
- Driving/AV simulator on Unreal; builds traffic lights, stops and yields from OpenDRIVE; light timing adjustable via API — [CARLA search](https://carla.org/2025/09/16/release-0.9.16)

### Inferences
- For bus running time, a mesoscopic or even macroscopic model (UXsim) may suffice; microscopic detail (lane changes, car-following) matters little for link travel time plus signal delay on a campus network.
- CARLA, CityFlow and LibSignal target AV/RL research and are poor fits for bus-schedule studies.

### Gaps
- Cell Transmission Model implementations: no sources gathered. (Background knowledge only: CTM is macroscopic, first-order kinematic wave; simple to write in JS.)
- Vissim/Visum feature specifics (car-following Wiedemann 74/99, signal API, dwell model) not verified from PTV pages.
- Flow (the RL wrapper over SUMO/Aimsun), Treiber's own signal handling, A/B Street bus-priority behaviour: not researched.
- WebAssembly-based traffic simulators: none found.

## 2. Licence and cost

### Takeaway
SUMO, CityFlow, UXsim, A/B Street-class tools are free; Vissim, Aimsun and TransModeler need paid or applied-for academic licences.

### Cited Findings
- SUMO: EPL-2.0 and GPL-2.0 (dual) — [SUMO home](https://eclipse.dev/sumo/)
- CityFlow: Apache-2.0 — [CityFlow](https://github.com/cityflow-project/CityFlow)
- UXsim: MIT — [UXsim](https://github.com/toruseo/UXsim)
- MovSim: GPL-3.0; commercial use needs contact — [MovSim](https://github.com/movsim/movsim)
- pt2matsim: reported GPL-2.0 by an aggregator, unconfirmed; MATSim core licence not stated on its home page — [pt2matsim listing](https://awesome.ecosyste.ms/projects/github.com%2Fmatsim-org%2Fpt2matsim)
- CARLA: code MIT, assets CC-BY, per a fork README only — [CARLA search](https://github.com/ORNL/carla)
- PTV: academic full version "price on request"; student version free; thesis and research licences free to apply for; a Civitas page says pricing starts from about EUR 5,000 (date unknown) — [PTV academia](https://www.ptvgroup.com/en/about/academia), [Civitas Vissim](https://www.civitas.eu/tool-inventory/ptv-vissim)
- Caliper: full TransModeler one-year licence listed at $6,000; SE v8 at $1,995-$2,995; older TransModeler 7 listing $12,000-18,000; prices inconsistent, confirm with Caliper — [Caliper store](https://www2.caliper.com/store/?p=45405)
- Aimsun: editions and prices page exists, figures not retrieved — [Aimsun editions](https://www.aimsun.com/aimsun-next-editions-prices/)
- LibSignal: licence not stated on the page.

### Inferences
- A free Vissim thesis/research licence or student version might serve a one-off campus study, but terms (junction/link limits, non-commercial) must be checked.

### Gaps
- Aimsun and Vissim current prices; Visum price; MATSim licence confirmation (believed GPL, unverified).

## 3. Data needs (network, demand, signal timing)

### Takeaway
SUMO has the most complete OSM-to-simulation toolchain, including guessed signal programs; real timings for New Brunswick/Piscataway signals would still need local sources.

### Cited Findings
- SUMO imports OSM, builds demand from counts/OD/population, signals edited in netedit or imported or auto-generated — [SUMO home](https://eclipse.dev/sumo/)
- SUMO osmWebWizard imports PT for a selected area; gtfs2pt.py needs a geo-referenced network — [SUMO PT](https://sumo.dlr.de/docs/Simulation/Public_Transport.html)
- UXsim OSM import is experimental (`uxsim[advanced]`, Python 3.11+) — [UXsim](https://github.com/toruseo/UXsim)
- A/B Street takes everything from OSM — [abstreet docs](https://a-b-street.github.io/docs/software/abstreet.html)
- pt2matsim maps GTFS to a MATSim network — [pt2matsim](https://github.com/matsim-org/pt2matsim)
- Caltrans (2026) TSP performance metrics define trip duration and intersection delay using GTFS-RT — [Cal-ITP](https://dot.ca.gov/cal-itp/tsp-performance-metrics)

### Inferences
- Background traffic demand (non-bus cars) is the weakest data: counts for Rutgers/Route 18/Route 1/Easton Ave corridors would come from NJDOT/DVRPC sources, not checked here.

### Gaps
- Availability of signal timing plans for New Brunswick and Piscataway not researched.

## 4. Browser use, JS callability, precomputation, run times

### Takeaway
No major engine runs natively in a browser except the JS traffic-simulation.de code and tiny hobby sims. Practical route: run SUMO (or UXsim) offline, export per-link/per-time-of-day travel times and signal delays, and load them into the JS engine as lookup tables.

### Cited Findings
- SUMO is C++/Python, runs on Windows/Linux/macOS; TraCI live control; claims unlimited network size — [SUMO home](https://eclipse.dev/sumo/)
- UXsim (Python) claims about 60,000 vehicles on a city network in about 30 s, 1 million vehicles in about 40 s; optional C++ engine under 1 s for the 60,000-vehicle grid example; no browser/WASM mention — [UXsim](https://github.com/toruseo/UXsim)
- CityFlow is multithreaded C++ with Python API; benchmarked against SUMO — [CityFlow](https://github.com/cityflow-project/CityFlow)
- MovSim is Java/Maven; traffic-simulation.de is the JS/HTML5 source — [MovSim](https://github.com/movsim/movsim), [traffic-simulation-de](https://github.com/movsim/traffic-simulation-de)
- LibSignal provides Gym environments over CityFlow/SUMO — [LibSignal](https://github.com/DaRL-LibSignal/LibSignal)

### Inferences
- A campus network of roughly a dozen km of road and a few dozen signals is small enough that SUMO runs far faster than real time; precomputation of travel-time multipliers per link and hour, plus a signal-delay distribution per intersection, is cheap.
- A simple JS-side alternative: model each signal as a fixed-cycle delay (expected delay about c(1-g/c)^2 / (2(1-x)) by Webster, background knowledge, not sourced) with random phase, no external simulator needed.

### Gaps
- No verified WASM build of SUMO, CityFlow or UXsim. Run times for Vissim/Aimsun not found.

## 5. Calibration support and published bus/transit uses

### Takeaway
Calibration against AVL/GTFS-RT is done by hand-tuning in all tools; published TSP studies exist for Vissim, Aimsun and SUMO.

### Cited Findings
- SUMO TSP studies: Turku, Finland master's thesis (stop time and bus travel time analysis, files on GitHub) — [Helenius thesis](https://www.doria.fi/bitstream/10024/180003/2/helenius_philip.pdf); Ingolstadt bus priority with 25-level hierarchy reporting up to 87% travel-time reduction for prioritised buses — [DLR SUMO conf 2024](https://sumo.dlr.de/pdf/2024/5-1.pdf)
- A Florida study tested transferability of parameters calibrated to maximise correlation between simulated and field travel times (simulator not confirmed) — [Public Transport 2023](https://ideas.repec.org/a/spr/pubtra/v15y2023i3d10.1007_s12469-023-00329-4.html)
- Vissim: many theses calibrate to AVL/field data, e.g. Southampton AVL bus priority — [Soton](https://eprints.soton.ac.uk/464936/1/895084.pdf)
- Aimsun digital-twin bus reliability (Tees Valley) — [Aimsun](https://www.aimsun.com/latest/digital-twin-automates-bus-reliability-for-tees-valley/)
- SUMO can generate stop durations and until-times from a background simulation — [SUMO PT](https://sumo.dlr.de/docs/Simulation/Public_Transport.html)

### Inferences
- Because the project already has GTFS timetables and possibly AVL, the cheapest calibration is fitting per-link travel-time multipliers and dwell to observed segment times, rather than calibrating a full microsimulator.

### Gaps
- No Rutgers-specific or New Brunswick signal study found. Calibration toolkits (e.g. SUMO calibrators/Optuna) not researched.

## 6. Maturity, activity, documentation

### Takeaway
SUMO is the most active and best documented open option; others are slower-moving research codes.

### Cited Findings
- SUMO releases: 1.26.0 (29 Jan 2026), 1.27.0 (21 May), 1.27.1 (25 Jun), 1.28.0 (8 Oct), 1.29.0 (3 Dec 2026), per changelog (date format read as DD.MM.YYYY; fetch tool summarised the page, verify) — [SUMO changelog](https://sumo.dlr.de/docs/ChangeLog.html)
- Aimsun Next 26 released 3 Dec 2025 (Next 24: 16 Apr 2024; no source found for 25) — [Aimsun new features](https://www.aimsun.com/new-features/)
- CARLA 0.9.16 (16 Sep 2025); official site now shows CARLA 1.0 on Unreal Engine 5.8, release date not found — [CARLA](https://carla.org/)
- GitHub stars: CityFlow about 1.0k; MovSim 340; UXsim 264; LibSignal 205 — repo pages above. Last-commit dates were not shown on the fetched pages.
- A/B Street: development focus shifted to osm2streets; the project has a postmortem page, suggesting reduced activity — [A/B Street postmortem](https://a-b-street.github.io/docs/project/history/retrospective/index.html)
- Vissim: 2025 help exists; 2026 version/release not confirmed — [Vissim 2025 help](https://cgi.ptvgroup.com/vision-help/VISSIM_2025_ENG/Content/1_Einfuehrung/Eigensch_Versionen.htm)
- TransModeler: v8 listed in store; release date not found.

### Inferences
- Recommended approach for this project (judgement): use SUMO offline (OSM network of New Brunswick/Piscataway, gtfs2pt buses, signals guessed then adjusted) to produce per-link, per-hour travel-time and per-intersection delay tables; feed those to the JS worker. Fallback with no external tool: Webster-style signal delay plus congestion multiplier by hour, calibrated to GTFS-RT/AVL segment times.

### Gaps
- Latest release dates for UXsim, CityFlow, MovSim, LibSignal, MATSim (repo pages did not display them); documentation quality assessments beyond SUMO were not made.
