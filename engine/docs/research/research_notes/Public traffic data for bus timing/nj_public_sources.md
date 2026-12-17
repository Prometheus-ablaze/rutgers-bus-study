# Public-sector traffic speed / travel-time / volume data for New Brunswick, Piscataway, Highland Park (Middlesex County, NJ), as of December 2026

Scope note: research done 2026-12-08 with about 20 search/fetch calls. Several NJ pages (njdot traffic.shtm, 511ny developer pages) render with JavaScript and could not be read fully. Claims with no source are in Inferences or Gaps.

## NJDOT traffic monitoring: MS2 TCDS / Transportation Data Management System, count stations, hourly volumes and speeds

### Takeaway
NJDOT runs its public traffic-count portal on MS2 (ms2soft.com). It is free, needs no login and holds AADT, count details and reports, plus turning-movement counts. It is the best free source of volumes for Route 18, Route 27, US 1 and county roads near campus. It has volume (and some class and speed) counts, mostly 48-hour short counts, and no continuous travel-time data.

### Cited Findings
- NJDOT's traffic count reports page links four public tools. The Transportation Data Management System (TCDS) for current count details and reports is at https://njdot.public.ms2soft.com/tcds/tsearch.asp?loc=Njdot&mod=TCDS. The Traffic Viewer AADT map is at https://njdot.public.ms2soft.com/TDMS.UI_Core/trafficviewer. Historical reports up to 2020 are at https://www.njtms.org/map/. Turning Movement Counts are at https://njdot.ms2soft.com/TDMS.UI/tmc/dashboard?loc=njdot. Page last updated May 1, 2025. — [NJDOT Traffic Count Reports](https://dot.nj.gov/transportation/refdata/roadway/trafficreport.shtm)
- For turning movement counts, "Only the most recent Turning Movement Counts are currently available"; historical TMCs will be uploaded over time, newest first. — [NJDOT Traffic Count Reports](https://dot.nj.gov/transportation/refdata/roadway/trafficreport.shtm)
- The same NJDOT section also lists Traffic Volume Counts, Vehicle Classification, a Speed Monitoring System, a Truck Weight Monitoring Program, Weigh-in-Motion data, and Public Roadway Mileage & VMT. — [NJDOT Traffic Count Reports](https://dot.nj.gov/transportation/refdata/roadway/trafficreport.shtm)
- Program size: about 6,000 short-term (48-hour) count sites, 95 permanent Weigh-in-Motion sites, 58 Traffic Volume System (TVS) sites and 76 Major Station sites. — [NJDOT Traffic page (via search summary)](https://www.nj.gov/transportation/refdata/roadway/traffic.shtm); TVS site list: [tvs_sites.pdf](https://nj.gov/transportation/refdata/roadway/pdf/tvs_sites.pdf)
- The NJ Traffic Monitoring Program document dates from 2014 and is outdated. It once said current counts were on the NJDOT intranet only; the public MS2 portal has since replaced that. — [NJDOT Traffic Monitoring Program PDF](https://www.nj.gov/transportation/refdata/roadway/pdf/program.pdf)
- NJDOT posts a statewide AADT CSV at https://nj.gov/transportation/refdata/roadway/mdb/TrafficCount2023DataSetwithAADTs.csv with columns Location ID, LRS Id, LRS Location Point, Latitude, Longitude, Functional Class, Rural/Urban, County, Community, AADT, AADT Year, Perm Station, Direction. Each location has one 2-way row plus rows by direction and lane. The file has no road-name column. — [NJDOT 2023 AADT CSV](https://nj.gov/transportation/refdata/roadway/mdb/TrafficCount2023DataSetwithAADTs.csv)
- Middlesex rows found in the first 15% of that CSV, all 2-way 2023 AADT:
  - 00018C, New Brunswick City: 73,850
  - 00018D, Piscataway Twp: 43,494
  - 004124, "New Brunswick Twp": 97,805
  - 004114, North Brunswick: 111,929
  - 00001A, South Brunswick: 55,366
  
  The ID prefix seems to encode the route (00018 = Route 18), but this is not confirmed. — [NJDOT 2023 AADT CSV](https://nj.gov/transportation/refdata/roadway/mdb/TrafficCount2023DataSetwithAADTs.csv)
- NJDOT describes Route 18 as carrying over 80,000 vehicles per day (older agency statement). — [NJDOT Route 18 page](https://nj.gov/transportation/commuter/roads/route18/)

### Inferences
- Access: free, public web, no account. Licence: NJ government public data; I found no explicit licence text on the pages. Cost: $0. A student can use it today.
- Time resolution: AADT is annual. MS2 TCDS count reports usually give 15-minute or hourly volumes for each 48-hour count; per-station hourly tables are where you get time-of-day volume profiles. Speed bins exist only where the count used speed-capable equipment (TVS/WIM/speed-monitoring sites). Standard MS2 behaviour, not checked on the NJ instance.
- Historical, not real-time. Short counts on a given segment are typically repeated every few years, not continuously.
- Coverage: state routes (18, 27, US 1) are almost certainly counted. County roads (Easton Ave CR 527/514 area, River Rd, Hamilton St, Joyce Kilmer, Metlars Ln, Davidson Rd) may have NJDOT or county counts in TCDS. Bartholomew Rd and College Ave/George St inner segments are less likely. Check by clicking around the Traffic Viewer map.
- Turning-movement counts at key intersections (Route 27/Albany St, Route 18 ramps) are useful for setting signal-delay assumptions in the simulation.

### Gaps
- Could not read the full traffic.shtm page (JS-rendered), so the site counts above come from a search-engine summary.
- Did not confirm which named campus roads have TCDS stations, or whether any continuous (TVS/WIM) station sits within New Brunswick, Piscataway or Highland Park. Needs a manual map check.
- Could not confirm whether the NJ MS2 instance offers bulk CSV export or an API. MS2 normally allows per-report export.

## 511NJ and TRANSCOM: public speed / travel-time feed or API, and historical export

### Takeaway
I found no current public 511NJ developer API. TRANSCOM has offered a free, registration-based XML feed (data.xcm.org) with link travel times for NY/NJ/CT since 2010, but its 2026 status is unconfirmed. Neither gives historical exports to the public; historical TRANSCOM/INRIX data goes through RITIS/agency channels.

### Cited Findings
- NJDOT Mobility Planning coordinates NJ's "511 Suite of Services" (511nj.org, phone line, voice assistants) through TRANSCOM. It also coordinates procurement of RITIS, INRIX, "511NJ Connect" and Drivewyze through The Eastern Transportation Coalition (TETC). Contact: Vandana Mathur, 609.963.1190. Page updated March 18, 2025. — [NJDOT Mobility & Systems Engineering](https://www.nj.gov/transportation/capital/pd/sme_tm.shtm)
- NJDOT Mobility Engineering uses INRIX probe data to analyse traffic impacts and construction delay. — [NJDOT Mobility & Systems Engineering](https://www.nj.gov/transportation/capital/pd/sme_tm.shtm)
- In 2011 the 511NJ interactive map showed real-time speeds on interstates and limited-access highways (including the Turnpike and Parkway). — [NJDOT press release 2011](https://www.nj.gov/transportation/about/press/2011/110711w.shtm); [NJDOT 511 web page](https://www.nj.gov/transportation/commuter/511/web.shtm)
- A 2010 announcement described the TRANSCOM XML beta feed. It covered events and roadway travel times for NY/NJ/CT, needed "free registration" and was accessed via data.xcm.org. — [MTA developer group post](https://groups.google.com/g/mtadeveloperresources/c/gt2cUSoIR4o)
- Registering with 511NY does not give access to TRANSCOM feeds; TRANSCOM needs its own registration. — [NYC DOT developer group](https://groups.google.com/g/nyc-dot-dev/c/p2ht5palwBg)
- For comparison, 511NY has a documented REST API: free developer key, throttled to 10 calls per 60 s, and you must describe your intended product. — [511NY developer resources (search summary)](https://511ny.org/developers/resources)
- A Rutgers-linked FHWA/NJDOT report looked at real-time travel-time data for the Route 1 and Route 18 corridors (traveler information for colleges and large employers). It mentions an "NJDOT Traveler Information API" in its contents. — [Traveler Information Application for Route 1 and Route 18 Corridors (ROSAP 56144)](https://rosap.ntl.bts.gov/view/dot/56144)

### Inferences
- For a student JS simulation, 511NJ is at most a real-time visual check, not a data source. Scraping the 511NJ website would likely break its terms and is fragile.
- The TRANSCOM feed (if still running) is real-time only. A student would have to log it themselves for weeks to build a history, and its links mostly cover freeways and major state routes, probably Route 18 and US 1 but not campus streets.

### Gaps
- Current (2026) status, URL and terms of the TRANSCOM data feed / data.xcm.org were not confirmed. No TRANSCOM "OpenReach" or "Data Exchange" public product was found.
- Did not find 511NJ terms of use for automated access.

## NPMRDS (INRIX 5-minute travel times on NHS) and RITIS Probe Data Analytics: coverage and access for Rutgers / students

### Takeaway
NPMRDS is free to state DOTs and MPOs through RITIS under an INRIX data use agreement. Universities can get the same data commercially through IEEE's "National Transportation Data & Analytics Solution" (NTDAS, price on request). A student most realistically gets access through a Rutgers faculty or centre account (CAIT/VTC) or an NJDOT/NJTPA-sponsored project, not on their own.

### Cited Findings
- FHWA: NPMRDS gives average travel times on the National Highway System, "available to State Departments of Transportation and Metropolitan Planning Organizations"; distributed via npmrds.ritis.org (contact npmrds@ritis.org). — [FHWA Operations Performance Measurement](https://ops.fhwa.dot.gov/perf_measurement/index.htm)
- State and other transportation agencies can use NPMRDS free through a RITIS account after agreeing to the licence; access requires a data sharing agreement. — [TTI NPMRDS project page](https://mobility.tamu.edu/project/national-performance-management-research-data-set-npmrds)
- FHWA re-selected INRIX to supply NPMRDS data through 2026. — [INRIX press release](https://inrix.com/press-releases/usdot-npmrds/)
- In July 2026 FHWA issued a request for information on providing NPMRDS, including REST API access and daily raw and processed data. The next contract is therefore being procured, so the vendor or format may change after 2026. — [Govly listing](https://app.govly.com/public/opportunities/16847954)
- IEEE NTDAS (with the CATT Lab and INRIX) offers NPMRDS travel time and speed data to "academic institutions and non-profit organizations":
  - covers 400,000+ NHS segments and the full TMC network
  - trucks and passenger vehicles
  - resolution as fine as 5 minutes, history back to 2017
  - speed, Travel Time Index, Buffer Time Index, Planning Time Index, raw data download
  
  Pricing: "contact us". — [IEEE NTDAS](https://innovate.ieee.org/ntdas/)
- The CATT Lab describes NTDAS as for "university researchers" and "academic and teaching purposes" (post of March 10, 2025). — [CATT Lab](https://www.cattlab.umd.edu/national-transportation-data-analytics-solution-powered-by-ieee-and-npmrds/)
- NTDAS rule: every user at an organization needs their own RITIS account; shared logins are not allowed. — [IEEE NTDAS Getting Started Guide 2024](https://ntdas.ieee.org/wp-content/uploads/IEEE-NTDAS-Getting-Started-User-Guide.2024.pdf)
- RITIS accounts outside a DOT require the organization to sign an INRIX data use agreement (Oregon DOT example). State DOT partners get "flow-down rights" to extend RITIS / Probe Data Analytics to other agencies in the state. — [Oregon DOT RITIS](https://www.oregon.gov/odot/Data/Pages/RITIS.aspx); [CATT Lab PDA-CMP](https://www.cattlab.umd.edu/pda-cmp/)
- NJDOT coordinates RITIS/INRIX procurement through TETC (contact above). — [NJDOT Mobility & Systems Engineering](https://www.nj.gov/transportation/capital/pd/sme_tm.shtm)

### Inferences
- Road coverage (not checked against an NHS map):
  - US 1 and NJ 18 are almost certainly on the NHS with TMC segments.
  - NJ 27 through New Brunswick (Albany St / Somerset St area) is a principal arterial and is likely NHS.
  - Easton Ave (CR 527) might have TMCs in the full INRIX network (NTDAS says "full TMC network") but would not be in the NHS-only NPMRDS.
  - College Ave, George St, Hamilton St, Bartholomew Rd, Davidson Rd and Metlars Ln are unlikely to have NPMRDS coverage.
- NPMRDS data is licensed: no redistribution of raw INRIX data. Publishing derived aggregate values (e.g. mean peak speed by segment) in a student simulation would generally need the licence holder's agreement. Check the specific DUA.
- Practical route: ask a Rutgers CAIT or Voorhees Transportation Center researcher whether they already hold RITIS/NTDAS or NJDOT-sponsored RITIS access, then request a one-time aggregated export (e.g. 15-minute average speeds by TMC for Routes 18, 27 and 1 for a semester) for research use.

### Gaps
- Could not confirm whether Rutgers (CAIT/VTC) currently holds RITIS or NTDAS access. No public source found.
- NTDAS price not published.
- Did not check the NHS designation of NJ 27 and CR 527 against the FHWA NHS map.

## NJTPA, Middlesex County, City of New Brunswick, Rutgers studies

### Takeaway
NJTPA's Congestion Management Process uses NPMRDS-style reliability measures and publishes region-level reports, not raw segment data. Local corridor studies (Easton Ave, the Albany St/New Brunswick Station area, Route 18 reconstruction) hold one-off counts and LOS figures, useful as calibration snapshots but mostly old.

### Cited Findings
- NJTPA must keep a Congestion Management Process; Plan 2050 includes a CMP appendix with eight objectives and multimodal performance measures, and a system performance report that tracks NHS travel time reliability. — [NJTPA Plan 2050 CMP appendix](https://www.njtpa.org/NJTPA/media/Documents/Planning/Plans-Guidance/Planning%20for%202050/draft%20final/F-Congestion-Management-Process.pdf); [System Performance Report](https://www.njtpa.org/NJTPA/media/Documents/Planning/Plans-Guidance/Planning%20for%202050/draft%20final/B-System-Performance-Report-update.pdf)
- NJTPA performance-measures appendix (January 2026) has federal PM3 reliability measures. — [NJTPA Appendix L Performance Measures](https://njtpa.org/wp-content/uploads/2026/01/Appendix-L-Performance-Measures-ADA.pdf)
- NJTPA lists planning applications and tools at its "planning tools overview" page. — [NJTPA Planning Tools](https://njtpa.org/planning-tools-overview/)
- NJTPA subregional study: Easton Avenue corridor (Somerset and Middlesex counties) final report. — [NJTPA Easton Avenue Final Report](https://www.njtpa.org/NJTPA/media/Documents/Planning/Subregional-Programs/Studies/Somerset%20and%20Middlesex%20counties%20Easton%20Avenue/EastonAvenueFinalReportRevise.pdf?ext=.pdf)
- Rutgers CAIT study "Congestion and Safety Near New Brunswick Station" covers Albany St (NJ 27) at Easton Ave (CR 514) and at George St (CR 672). — [CAIT](https://cait.rutgers.edu/?p=1030)
- NJDOT Route 18 traffic mitigation plan (December 2004) covers Albany St signal timing in New Brunswick. — [NJDOT Route 18 mitigation plan](https://nj.gov/transportation/commuter/roads/route18/pdf/trafficmitplan.pdf)
- CAIT project RU8466 (2007-08) measured AM-peak day-to-day travel times on 15-20 NJ highways with GPS probe runs. — [CAIT RU8466](https://cait.rutgers.edu/?p=1143); [ROSAP 34540](https://rosap.ntl.bts.gov/view/dot/34540)
- NJDOT posts regulatory speed-limit traffic orders by route, e.g. Route 27. These are posted limits, not measured speeds, but give free-flow caps for the simulation. — [NJDOT Route 27 speed orders](https://www.nj.gov/transportation/refdata/traffic_orders/speed/rt27.shtm)

### Inferences
- These are free PDFs (public, $0) usable for one-off calibration figures (peak-hour volumes, intersection LOS/delay). They are historical snapshots, not time series.
- The NJTPA PM3 tables are region-level and will not give the per-segment, per-hour speeds a bus simulation needs.

### Gaps
- The FY2026 NJTPA CMP Appendix G URL returned 404, so the CMP data sources and any public CMP web map were not confirmed.
- No Middlesex County Office of Planning or City of New Brunswick traffic count datasets were found online. Contact the county engineering and planning offices or file an OPRA request.
- No Rutgers Transportation Services / Rutgers master plan traffic study was found in this search.

## FHWA HPMS AADT, NJ AADT maps, Highway Statistics

### Takeaway
For AADT, the NJDOT MS2 Traffic Viewer and the 2023 AADT CSV (above) are the direct sources. FHWA HPMS repeats the same NJDOT-submitted AADT on federal-aid roads with no extra time detail.

### Cited Findings
- NJDOT 2023 AADT CSV (see section 1). — [NJDOT CSV](https://nj.gov/transportation/refdata/roadway/mdb/TrafficCount2023DataSetwithAADTs.csv)
- NJDOT publishes GIS/ArcGIS roadway data downloads. — [NJDOT GIS ArcGIS page](https://nj.gov/transportation/refdata/gis/arcgis.shtm)
- FHWA lists its other policy data programs (HPMS, Highway Statistics). — [FHWA Other Data Programs](https://highways.dot.gov/policy/policy-information/other-data-programs)

### Inferences
- HPMS is annual AADT only, so it adds little beyond NJDOT for bus timing, except as a GIS layer already joined to road geometry.

### Gaps
- Did not check the HPMS shapefile download URL or NJ year in this session.

## NJDOT signal timing / volume via OPRA (brief)

### Takeaway
Anything not posted (signal timing plans, raw count files, municipal or county studies) can be requested under NJ's Open Public Records Act. Covered in earlier research; not re-checked here.

### Cited Findings
- Turning-movement counts are already public via MS2 (no OPRA needed). — [NJDOT Traffic Count Reports](https://dot.nj.gov/transportation/refdata/roadway/trafficreport.shtm)

### Inferences
- For county roads (Easton Ave, River Rd, Hamilton St etc.), the custodian is Middlesex County, and for city streets the City of New Brunswick, not NJDOT.

### Gaps
- No new OPRA-specific findings in this session.

## Academic and open-data datasets (CAIT, data.nj.gov)

### Takeaway
No public academic or NJ open-data dataset with continuous speeds on the listed campus roads was found. The relevant academic work is old reports, and data.nj.gov did not show traffic speed data for this area.

### Cited Findings
- CAIT reports (above) are PDF studies, not downloadable time-series datasets. — [CAIT](https://cait.rutgers.edu/?p=1030)
- A third-party marketplace lists "NJ Traffic Counts Data", apparently a repackaging of NJDOT counts. Use the NJDOT original instead. — [John Snow Labs listing](https://www.johnsnowlabs.com/marketplace/nj-traffic-counts-data/)

### Inferences
- For campus streets (College Ave, George St, Bartholomew Rd), public-sector sources are probably thin. The simulation will likely need Rutgers bus AVL (Passio/TransLoc) archives, commercial or free map APIs, or the student's own measurements for those streets.

### Gaps
- data.nj.gov was not searched directly in this session (tool budget). A quick keyword check there for "traffic" and "speed" is still recommended.
