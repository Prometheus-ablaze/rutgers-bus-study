# Traffic signal and traffic speed data sources for New Brunswick / Piscataway NJ (Rutgers bus study)

Research date: 2026-12-05. About 20 tool calls. Search results were mostly summaries, and several official pages (nj.gov GIS page, Transitland, NJDOT 511) either returned no body text or 403. Items marked UNVERIFIED rest on third-party or older sources and need a direct check before the study relies on them. No accounts were created and no keys requested.

## (a) Traffic signal locations

### Takeaway
OpenStreetMap is the only signal-location source I could confirm and query right now: 260 `highway=traffic_signals` nodes sit in a New Brunswick/Piscataway bounding box. I did not find a statewide NJDOT signal layer on NJDOT GIS or NJ Open Data. Only a county layer (Passaic) turned up, and signal ownership in the study area (NJDOT vs Middlesex County vs City vs Rutgers) was not established.

### Cited Findings
- Overpass query run on 2026-12-06 (OSM base timestamp 2026-12-06T00:55Z), bbox south 40.44, west -74.51, north 40.54, east -74.38 (covers New Brunswick, Piscataway, Highland Park, Edison part, North Brunswick, part of East Brunswick): `node[highway=traffic_signals]` count = 260. Of these, 38 carry a `traffic_signals:direction` tag. The same bbox holds 1,313 ways tagged motorway/trunk/primary/secondary. Data is ODbL. Caveat: the count includes pedestrian-only crossing signals and some signals outside the two municipalities; it is a bbox count, not a municipality-boundary count. — [Overpass API](https://overpass-api.de/api/interpreter) (public endpoint, queried with a descriptive User-Agent; first attempt without one returned HTTP 406; one query hit a 502 capacity error). Endpoint notice says it is intended for browser/human-operated tools, with heavy automated use discouraged.
- OSM wiki describes `highway=traffic_signals` as the de facto tag for vehicle signals; sub-tags such as `traffic_signals:direction` exist for approach direction. — [OSM Wiki](https://wiki.openstreetmap.org/wiki/Tag:highway=traffic_signals)
- NJDOT GIS pages list milepost, traffic count stations (about 1,600 stations with coordinates) and other layers; I did not find a statewide traffic signal layer on them. — [NJDOT GIS data](https://www.nj.gov/transportation/refdata/gis/data.shtm), [NJDOT ArcGIS](https://nj.gov/transportation/refdata/gis/arcgis.shtm). (The fetch returned only a title, so this rests on search snippets: UNVERIFIED that no signal layer exists.)
- NJGIN Open Data lists a "Passaic Traffic Signals" layer (2024), a county-level item; producer and statewide coverage not stated. — [NJGIN/BTAA listing](https://geo.btaa.org/catalog/5502d77396f44f82aa619c88652fe5f1_0)
- A hosted ArcGIS "Traffic_Signals_Public" feature service says it is maintained by the System Operations Branch, Division of Traffic Operations. The search result did not name the agency or state, so linking it to NJDOT is unconfirmed. — [ArcGIS service](https://services2.arcgis.com/CcI36Pduqd0OR4W9/ArcGIS/rest/services/Traffic_Signals_Public/FeatureServer/layers)
- Ownership evidence: NJDOT ran a Route 18 Adaptive Traffic Signal System (13 existing signals in Middlesex County, design by Michael Baker, $3.69M federally funded, expected completion late 2017 per NJDOT). — [NJDOT 2017 release](https://www.nj.gov/transportation/about/press/2017/021417a.shtm), [Michael Baker](https://mbakerintl.com/project/nj-route-18-traffic-signal-system-contract-no-1)
- The Route 18 New Brunswick reconstruction included 2 new and 7 improved signals. — [NJDOT Route 18 brochure](https://www.nj.gov/transportation/capital/pd/documents/route18brochure.pdf)
- 2003-04 New Brunswick traffic task force minutes list both Middlesex County Engineering and NJDOT signal staff, so signals in the city are split between agencies. Old document; does not settle current ownership. — [NJDOT Route 18 TM meeting](https://www.nj.gov/transportation/commuter/roads/route18/pdf/tmmtg2.pdf)

### Inferences
- State routes (Route 18, Route 27, Route 26 and so on) are most likely NJDOT-operated, county roads (River Road, Easton Ave parts, Hamilton St parts, Metlars Lane parts) Middlesex County, and the remainder City or Rutgers. This is an inference from road classification and the 2003 minutes, not a confirmed inventory.
- For a student project, an OSM extract cross-checked against satellite imagery is the practical signal-location source; 260 nodes in the bbox is a plausible but unaudited figure.

### Gaps
- Rutgers-owned or Rutgers-operated signals on campus: nothing found.
- Official NJDOT or Middlesex County signal inventory: not found; would need a direct request to NJDOT Traffic Operations or Middlesex County Engineering.
- OSM completeness in the study area was not audited; taginfo per-country counts could not be retrieved (search did not surface them).

## (b) Signal timing plans and phasing

### Takeaway
I found no public source of timing plans for New Brunswick or Piscataway. NJDOT is building automated signal performance measures (ATSPM) and has adaptive control on Route 18 and other corridors, but I found nothing saying timing or ATSPM data is public. Practical routes are an OPRA request or estimating timing from bus GPS traces.

### Cited Findings
- NJDOT adaptive signal corridors exist on Routes 130, 168 and 32, with expansion planned to Routes 40 and 18; COAST-NJ is a tool for evaluating NJDOT signalized intersections; NJDOT has an ATSPM initiative. The page does not say any data is public. — [Rutgers CUPR](https://cupr.rutgers.edu/?p=6839)
- NJDOT's ATSPM 3.0 effort says the designed system will be tested on intersections instrumented with connected-vehicle technology. — [NJDOT Research](https://www.nj.gov/transportation/business/research/pdf/ResearchProcureRFPs/2024/RFP_2024-02.pdf) (from search summary, UNVERIFIED in detail)
- Route 18 adaptive system: 13 signals, built in stages, described as connected signals with fiber and camera systems. — [NJDOT 2017 release](https://www.nj.gov/transportation/about/press/2017/021417a.shtm), [NJDOT 2018 release](https://www.nj.gov/transportation/about/press/2018/072718a.shtm)

### Inferences
- With adaptive control on Route 18, fixed timing plans would not describe real operation anyway; observed delay at signals is a better target than plan values.
- Alternatives (my suggestions, not sourced here): estimate stop-and-wait at signals from bus GPS dwell/stop events, from crowd-sourced probe speeds, or from short video counts at a few intersections.
- OPRA is the standard New Jersey public-records route to ask NJDOT, Middlesex County or the City for timing sheets; I did not find OPRA guidance specific to signal timing, so outcome and cost are unknown.

### Gaps
- Whether NJDOT, the county or the City will release timing plans, and any OPRA precedent for signal timing: not found.
- Whether Route 18 ATSPM/high-resolution controller logs exist and are shareable: not found.

## (c) Real-time signal state (SPaT / MAP / V2X)

### Takeaway
New Jersey has SPaT broadcast pilots and connected-vehicle corridors, but none I found are in New Brunswick/Piscataway, and none are documented as open public feeds. Commercial SPaT services (Audi TLI via TTS) list no New Jersey agency in the sources found.

### Cited Findings
- NJCTII (NJ Connected Technology Integration and Implementation): a fully functional connected-vehicle system at 5 pilot intersections (not named on the page), broadcasting SPaT, TIM, BSM and MAP, described as the first active deployment of SPaT broadcasts integrated with SCATS adaptive signals; about 100 RSUs planned on southern New Jersey corridors (contracts awarded May 2021). Page does not address public data availability. — [NOCoE case study](https://transportationops.org/case-studies/new-jersey-connected-technology-integration-and-implementation-njctii)
- Route 1 / Route 295 Smart and Connected Corridors: over 75 RSUs across 46 miles of US 1 and I-295, aimed at wrong-way-driving detection. This is the Trenton/Mercer area, not Middlesex. — [HNTB](https://www.hntb.com/projects/route-1-route-295-smart-connected-corridors/) (search summary)
- Audi Traffic Light Information gets signal data via Traffic Technology Services (TTS); agencies send data to TTS, which relays to the car over LTE; Audi cited over 22,000 connected intersections with 60+ agencies; the partners listed include Las Vegas area, Virginia DOT, Phoenix and DC, with no New Jersey agency in the sources I saw. — [Audi press](https://audi-mediacenter.com/en/press-releases/audi-networks-with-traffic-lights-in-the-usa-7147), [Traffic Technology Today](https://www.traffictechnologytoday.com/news/connected-vehicles-infrastructure/traffic-technology-services-expanding-its-v2i-service-in-multiple-states.html)
- TTS Personal Signal Assistant sends SPaT and MAP messages for connected intersections. — [Presentation](https://cdn.southbaycities.org/wp-content/uploads/2021/07/01191946/Personal-Signal-Assistant-Presentation.pdf)

### Inferences
- Real-time SPaT for the Rutgers bus routes is very likely unavailable. Not confirmed absent: I could not check Audi's or TTS's current coverage map, and the Audi list is dated.
- SPaT feeds from vendors are tied to OEM/commercial agreements, not student access.

### Gaps
- List of NJCTII pilot intersection locations; any Middlesex County connected-vehicle deployment.
- Any open SPaT API in other US cities (not investigated beyond the TTS/Audi material).
- Current TTS/Audi New Jersey coverage.

## (d) Live and historical traffic speeds and travel times

### Takeaway
No single free source gives street-level speeds for the Rutgers roads. Options: NPMRDS via NJDOT/MPO/RITIS (historical, covers NHS roads, needs agreement); TomTom, HERE and Google (live APIs with free tiers but storage/redistribution limits); Waze for Cities (agency-only). 511NJ is aimed at highways and I found no confirmed developer API.

### Cited Findings
**511NJ / NJDOT**
- 511nj.org shows real-time speeds on interstate and limited-access highways (NJ Turnpike, Garden State Parkway, AC Expressway), sourced from field sensors; a 2010 release mentioned XML/RSS feeds. Old sources. — [NJDOT 511 page](https://www.nj.gov/transportation/commuter/motoristassistance/511nj.shtm), [2010 release](https://nj.gov/transportation/about/press/2010/011410.shtm)
- I found no 511NJ developer/API page. Other states' 511 systems (511NY, 511WI) use free developer keys after a request form and agreement; New York rate limit is 10 calls per 60 seconds. NJ may differ. — [511NY developers](https://511ny.org/developers/doc)
- NJ Transit has a developer portal with terms prohibiting serving its feed directly to others from NJ Transit servers (not a traffic source, but a New Jersey comparison). — [NJT terms](https://developer.njtransit.com/terms/)
- NJDOT publishes a 2023 traffic count dataset with AADT as CSV, plus station coordinates (static). — [NJDOT CSV](https://nj.gov/transportation/refdata/roadway/mdb/TrafficCount2023DataSetwithAADTs.csv), [NJGIN roads](https://nj.gov/njgin/edata/roads/index.html)

**NPMRDS / RITIS / TRANSCOM**
- State DOTs and MPOs can access NPMRDS free through a RITIS account after agreeing to a license; a data-sharing agreement is needed. — [FHWA work zone pub](https://ops.fhwa.dot.gov/publications/fhwahop20028/), [TTI](https://mobility.tamu.edu/project/national-performance-management-research-data-set-npmrds)
- 23 CFR 490.103: the State DOT sets a single travel time data set in coordination with MPOs, so a university request typically goes via NJDOT or the MPO (for Middlesex, the North Jersey Transportation Planning Authority, NJTPA: my inference, not stated in sources). — [eCFR](https://www.ecfr.gov/current/title-23/chapter-I/subchapter-E/part-490/subpart-A/section-490.103)
- RITIS checks for a signed INRIX data use agreement before issuing an account. — [Oregon DOT RITIS](https://www.oregon.gov/odot/data/pages/ritis.aspx)
- An Eastern Transportation Coalition (VPP II) quick-start sheet covers Member States, Associates, Affiliates, Universities and approved sub-contractors, starting with a membership request (2022 doc). — [TETC quick start](https://tn.gov/content/dam/tn/tdot/traffic-engineering/TETC-VPPII-Quick%20Start%20Sheet-06-22-2022.pdf)
- IEEE offers university researchers access to NPMRDS-based data via the NTDAS program (CATT Lab/INRIX). Terms and cost not checked. — [IEEE NTDAS](https://innovate.ieee.org/ntdas/)
- NPMRDS road coverage is National Highway System roads, so many local streets (parts of College Ave, Hamilton St, Metlars Lane) may not be covered. This is not documented in my sources; verify before use. — [FHWA FAQ](https://webarchive.library.unt.edu/web/20161031213638/http:/ops.fhwa.dot.gov/freight/freight_analysis/perform_meas/vpds/npmrdsfaqs.htm)
- TRANSCOM data feeds: nothing found in these searches (not verified).

**Commercial APIs**
- TomTom (official pricing page, per search summary): free monthly quotas listed as 2.5K Traffic Flow and Incidents vector tiles, 200K Traffic Flow segment data, 20K Intermediate Traffic API; no credit card for free tier. Older/third-party figures of 2,500 per day exist and conflict. Check the live pricing page. — [TomTom pricing](https://developer.tomtom.com/pricing), [TomTom Traffic API docs](https://docs.tomtom.com/traffic-api/)
- Google Routes API: traffic-aware requests are billed on Pro SKUs, free cap 5,000 requests per month per Pro SKU (Essentials 10,000, Enterprise 1,000). Pricing pages were cached copies of unclear date. — [Google Routes billing](https://developers.google.com/maps/documentation/routes/usage-and-billing), [Google pricing](https://developers.google.com/maps/billing-and-pricing/pricing)
- HERE: sources conflict. A HERE blog says up to 250,000 free transactions a month; HERE's pricing page lists Base plan 0 to 5,000 free per month then EUR 2.20 per 1,000; the Limited Plan was retired 2025-08-31. Terms v2.5 dated July 1, 2026 exist. Traffic-specific caps and storage rules not found. — [HERE plans](https://developers.here.com/plans), [HERE commercial terms](https://www.here.com/pricing/commercial-terms), [HERE developer terms](https://developers.here.com/terms-and-conditions)
- Waze for Cities: free for public agencies that manage traffic or infrastructure (also event organizers on review); partners get a private feed (XML/JSON) and sign terms agreeing not to publish the data (2018 article, check current terms). A student team is not an eligible partner by itself. — [Waze partner FAQ](https://support.google.com/waze/partners/answer/10453062), [Route Fifty](https://route-fifty.com/digital-government/2018/12/how-waze-partners-with-cities-on-data-sharing/303402)
- Mapbox traffic: not researched (no source).

### Inferences
- Storing or redistributing live API results (Google, HERE, TomTom) is typically restricted by their terms. I did not read those clauses, so check before building a stored dataset.
- Free tiers allow only a few thousand to hundreds of thousands of calls a month, enough to poll a handful of road segments every few minutes, not citywide history.
- Historical speeds for earlier dates cannot be bought back from the free live APIs; only NPMRDS/RITIS or INRIX-type products give archives.

### Gaps
- Whether NJDOT has a public 511NJ developer feed and its terms; TRANSCOM feed access; Mapbox traffic terms and pricing.
- Whether Rutgers (e.g. VTC/CAIT) already holds RITIS/NPMRDS access that a student project could use; not found.
- Exact current free-tier numbers and storage clauses for HERE, TomTom, Google.

## Rutgers transit as an observed travel-time source

### Takeaway
Rutgers publishes a static GTFS and a GTFS-realtime feed (TripShot publisher on Transitland), but Rutgers DOTS pages still point riders to PassioGo, so which vendor currently serves live positions is unclear. Terms and URLs were not retrievable.

### Cited Findings
- Transitland lists a Rutgers University GTFS feed (publisher TripShot) and a companion realtime feed (vehicle positions, trip updates, alerts); Transitland requires a subscription to view or download realtime copies. The page itself returned HTTP 403 to me, so details come from the search summary. — [Transitland static](https://www.transit.land/feeds/f-rutgers~nj), [Transitland realtime](https://www.transit.land/feeds/f-rutgers~nj~rt)
- Rutgers DOTS pages say the Transloc app no longer serves Rutgers routes and direct riders to PassioGo; a Rutgers Construction notice says TripShot will become the official transit app (date unclear). — [Rutgers DOTS PassioGo](https://ipo.rutgers.edu/dots/passiogo), [Rutgers notice](https://construction.rutgers.edu/node/1276)
- Rutgers DOTS questions go to dotshelp.rutgers.edu. — [Rutgers DOTS](https://ipo.rutgers.edu/dots/passiogo)

### Inferences
- If the realtime feed is usable, logging vehicle positions gives observed segment run times and dwell at signals, which is the best proxy for signal delay on Rutgers routes. License and rate limits are unknown.

### Gaps
- Feed licence, public URLs, whether the realtime feed is open, and current vendor (PassioGo vs TripShot).
- Any Rutgers or NJDOT studies of campus bus running times: not found in these searches. The Rutgers Voorhees Transportation Center and Rutgers Transportation Services were not searched directly.

## Other: counts and corridor studies

### Takeaway
Static counts are available; corridor material found relates to Route 18 construction, not to bus delay.

### Cited Findings
- NJDOT Traffic Count 2023 dataset with AADT (CSV) and about 1,600 stations. — [NJDOT CSV](https://nj.gov/transportation/refdata/roadway/mdb/TrafficCount2023DataSetwithAADTs.csv)
- NJDOT Route 18 project, traffic mitigation plan and task force documents (construction-era, 2000s and 2017 onward). — [Traffic mitigation plan](https://nj.gov/transportation/commuter/roads/route18/pdf/trafficmitplan.pdf), [NOCoE Route 18 case study](https://transportationops.org/system/files/uploaded_files/2025-08/NJDOT%20New%20Jersey%20Route%2018%20Rehabilitation%20Project%20Incident%20Management%20Task%20Force%20-%20NOCoE%20Case%20Study.pdf)

### Gaps
- New Brunswick city traffic studies, Middlesex County counts and any campus-specific traffic studies: not found.
