# Commercial and crowd-sourced traffic data APIs for New Brunswick, NJ streets (as of Dec 2026)

Research date: 2026-12-08. All prices in USD unless noted. Pricing pages were fetched live where possible; where only a search-engine summary was available, this is flagged.

## TomTom: Traffic Flow API, Traffic Stats / MOVE, free limits, storage terms

### Takeaway
TomTom's `flowSegmentData` gives exactly the fields a bus model wants (currentSpeed, freeFlowSpeed, currentTravelTime, freeFlowTravelTime, confidence, FRC road class down to FRC6 "local road"), but it is **one point per call**, and the current pricing page lists only **20K free Segment Data requests/month** (older material says 2,500/day). Historical products (Traffic Stats, Area/Route Analysis in MOVE) are "Contact Sales" with only a 30-day trial and no academic program found. Storage rights for API results are not clearly stated publicly.

### Cited Findings
- flowSegmentData response fields: `currentSpeed` (computed from currentTravelTime and segment length), `freeFlowSpeed`, `currentTravelTime` (seconds, "based on fused real-time measurements"), `freeFlowTravelTime`, `confidence` (0–1), `frc`, `roadClosure`, `coordinates`; optional `openLr` segment code. Request is a single `point` (lat,lon) plus `zoom`; returns "the road fragment closest to the given coordinates." — [TomTom Flow Segment Data docs](https://docs.tomtom.com/traffic-api/documentation/traffic-flow/flow-segment-data)
- Road classes defined FRC0 (motorway) through FRC6 ("Local road"); FRC4 "Local connecting road", FRC5 "Local road of high importance". Docs say "roads of lower importance are only visible at higher zoom levels"; docs do not state that every FRC has live data everywhere. — [TomTom Flow Segment Data docs](https://docs.tomtom.com/traffic-api/documentation/traffic-flow/flow-segment-data)
- Current pricing page (docs.tomtom.com/pricing, 2026): "Free monthly requests per API, no credit card needed." Traffic Flow Segment Data: **Free 20K monthly**; Traffic Flow/Incidents vector & raster tiles: Free 200K monthly each; Traffic Incidents Details: Free 2.5K monthly; Routing API: Free 20K monthly; Matrix Routing: Free 2.5K monthly. Per-1000 prices beyond free were not shown on the fetched page. Traffic Stats, Area Analytics, Route Monitoring, O/D Analysis, Junction Analytics: "Contact Sales". — [TomTom pricing](https://docs.tomtom.com/pricing)
- Conflicting/older figure: TomTom developer pricing/FAQ (per search summary) listed **2,500 free non-tile requests per day** and 50,000 free tile requests/day, with Traffic Flow non-tile requests at **$0.75 per 1,000** beyond the free allowance; FAQ said daily free amounts apply on all plans, and over-limit requests return HTTP 429. — [TomTom developer pricing (now redirects)](https://developer.tomtom.com/pricing); [TomTom FAQ](https://developer.tomtom.com/platform/documentation/faqs). The price-announcement page lists no dated change — [TomTom price announcement](https://docs.tomtom.com/pricing/price-announcement)
- MOVE Portal offers a **30-day free trial** of reports including Route Analysis and Area Analysis; Traffic Stats Batch has a 60-day evaluation per one doc page; API access requires a TomTom account manager/partner. No academic/student licence found. — [TomTom Traffic Stats product page](https://www.tomtom.com/products/traffic-stats); [Traffic Stats docs intro](https://docs.tomtom.com/traffic-stats/documentation/user-guide/introduction); [MOVE portal guide](https://developer.tomtom.com/move-portal/guides/introduction)
- Storage: TomTom developer T&Cs define "Results" (information the Maps APIs return, e.g. route information) but the operative storage/caching clause could not be retrieved (page rendered without body text). A third-party compliance summary states TomTom's "public docs are unclear" and developer/freemium plans "generally don't grant long-term storage rights". — [TomTom developer T&Cs](https://docs.tomtom.com/legal/terms-and-conditions); [gotime compliance summary (third party)](https://gotime.readthedocs.io/en/stable/compliance.html)

### Inferences
- The pricing model appears to have moved from a **daily** free allowance (2,500/day) to a **monthly** per-API allowance (20K/month for Segment Data) sometime in 2025–2026; no announcement date was found. Under the monthly model a 100-segment, 15-minute sampling plan exhausts the free tier in ~2 days.
- TomTom's Traffic Flow vector tiles (200K free/month) cover an area per tile, so area-wide sampling via tiles could be far cheaper than point queries, but tiles carry relative/visual flow, not necessarily per-segment km/h — needs verification.
- Traffic Stats (historical, by time-of-day, route analysis) is the ideal TomTom product for "typical speeds" but is sales-gated; the 30-day MOVE trial could plausibly yield a one-off Route Analysis export for key corridors, subject to trial terms on reuse.

### Gaps
- Exact current per-1000 price for Segment Data beyond 20K/month (fetched page showed tiers without prices).
- The actual TomTom clause on storing Results, building historical datasets, or publishing derived numbers.
- Whether TomTom has live data on FRC5/FRC6 streets in downtown New Brunswick (e.g., Easton Ave, College Ave) — requires testing.

## HERE: Traffic API v7 flow, Traffic Patterns, free limits, caching terms

### Takeaway
HERE Traffic API v7 `/flow` accepts a **bounding box** and returns every flow item inside it (speed, speedUncapped, freeFlow, jamFactor), so one request can cover all of New Brunswick. Base Plan free tier is reported as **5,000 Traffic transactions/month**; HERE Platform terms (2020 version) cap caching of output at **30 days** except internal testing/evaluation. Historical products (Traffic Patterns, Traffic Analytics) are licensed separately.

### Cited Findings
- v7 flow fields: `jamFactor` 0.0–10.0 (10 = closed); `freeFlow` = reference speed with no traffic (m/s); `speed` = expected speed capped at the legal limit; `speedUncapped` = may exceed the limit; under `currentFlow`. Example request `https://data.traffic.hereapi.com/v7/flow?locationReferencing=shape&in=bbox:...`. — [HERE Traffic API flow docs](https://docs.here.com/traffic-api/docs/flow); [HERE jam factor filter](https://docs.here.com/traffic-api/docs/flow-filter-jam-factor-flow-1); [HERE how to request flow](https://docs.here.com/traffic-api/docs/how-to-request-flow-data)
- Free tier: HERE billing FAQ says the dashboard shows 5,000 free for Traffic; a EUR price listing shows Traffic 0–5,000 free, then €2.20/1,000 for 5,001–200,000. Payment method required up front; not charged unless over free tier. — [HERE KB billing FAQ](https://docs.here.com/here-kb/docs/how-is-billing-for-a-developer-here-platform-account); [HERE Base Plan pricing](https://developers.here.com/plans); [local-eyes HERE reseller pricing (third party)](https://local-eyes.nl/pricing/)
- Price change: from **April 1, 2026** HERE Base Plan prices rose 6% for new contracts/renewals. — [HERE commercial terms v2.5, updated July 1, 2026](https://www.here.com/pricing/commercial-terms)
- Older freemium figures (250,000 transactions in 2018) are obsolete. — [HERE 2018 freemium press release](https://www.here.com/sites/g/files/odxslz256/files/2020-07/20180801_HERE%20announces%20industry-leading%20freemium%20plan%20for%20developers%20to%20build%20location-aware%20applications.pdf)
- HERE Platform terms (Oct 2020) prohibit caching or storing outside the HERE Platform any Output from HERE Content or Location Services "for more than 30 days, unless it is solely for Customer's internal testing and evaluation purposes"; licence is limited to "Permitted Use Cases identified in the Supplement". — [HERE Platform terms Oct 2020](https://www.here.com/en-gb/terms/here-platform-terms-october-2020)
- Historical products: **Traffic Patterns** = speed ratio relative to free-flow for each **15-minute interval** of the day per segment; **Traffic Analytics Speed Data** = daily speeds at 5-minute granularity; both licensed products. — [HERE GIS Data Suite: historic traffic patterns](https://docs.here.com/gis-data-suite/docs/historic-traffic-patterns); [HERE Traffic Analytics intro](https://docs.here.com/traffic-analytics/docs)

### Inferences
- HERE's bbox flow query makes HERE the cheapest live-sampling option by far (one call per 15-min sample for the whole study area, ~96/day), well within 5,000/month even for a full month of 24-hour sampling (~2,900 calls).
- The 30-day storage cap (if still current) would make a permanent historical speed table built from live HERE calls non-compliant unless treated as "internal testing and evaluation"; publishing derived averages on a public site is not clearly permitted.

### Gaps
- Official current HERE pricing page returned 403; the 5,000 free Traffic transactions and post-free price came from a KB FAQ and a reseller listing.
- Whether the 30-day cache clause survives in the current (2025/2026) HERE terms; no academic pricing for Traffic Patterns found.
- How many v7 flow items cover FRC5-level streets in New Brunswick.

## Google Maps Platform: Routes API traffic-aware durations, 2025 pricing, caching

### Takeaway
Since **March 1, 2025** Google replaced the $200 monthly credit with per-SKU free caps. Traffic-aware routing (`TRAFFIC_AWARE` / `TRAFFIC_AWARE_OPTIMAL`) bills at the **Pro** SKU: **5,000 free/month, then $10 per 1,000** (Compute Routes Pro and Compute Route Matrix Pro, matrix billed per element). Google's terms allow caching only lat/lng (30 days) and place_id; there is no caching allowance for durations/speeds, so storing results for a simulation or publishing derived numbers is the most restricted of all providers.

### Cited Findings
- Routes SKUs (per 1,000, monthly): Compute Routes/Route Matrix **Essentials** 10,000 free, $5.00 → $4.00 → $3.00 → $1.50 → $0.38; **Pro** 5,000 free, $10.00 (≤100K) → $8.00 (100K–500K) → $6.00 → $3.00 → $0.75 (5M+); **Enterprise** 1,000 free, $15.00 → ... Roads API Speed Limits: 5,000 free, $20/1,000, "limited access". — [Google Maps Platform pricing](https://developers.google.com/maps/billing-and-pricing/pricing)
- Free caps by tier (Essentials 10,000 / Pro 5,000 / Enterprise 1,000) took effect with the change to the $200 monthly credit; some SKU names changed starting **March 1, 2025**. Subscription plans: Starter $100/mo (50K calls), Essentials $275/mo (100K), Pro $1,200/mo (250K). — [Google Maps Platform billing FAQ](https://developers.google.com/maps/billing-and-pricing/faq); [pricing overview](https://developers.google.com/maps/billing/overview/)
- Pro tier is triggered by "advanced features such as the `TRAFFIC_AWARE` or `TRAFFIC_AWARE_OPTIMAL` route modifiers"; real-time traffic models billed at higher rate. Matrix billing: elements = origins × destinations. Max 100 elements/request with `TRAFFIC_AWARE_OPTIMAL`, otherwise 625; rate limit 3,000 elements/minute. — [Routes API usage and billing](https://developers.google.com/maps/documentation/routes/usage-and-billing)
- Caching: Service Specific Terms let the customer temporarily cache **latitude/longitude values from the Routes API for up to 30 consecutive calendar days**, then delete; place_id may be cached separately. Section number varies by version (e.g. 15.3 → 20.3). — [Google Maps Platform Service Specific Terms](https://cloud.google.com/maps-platform/terms/maps-service-terms); [archived version 2025-10-01](https://cloud.google.com/archive/maps-platform/terms/maps-service-terms-20251001); [Routes API policies](https://developers.google.com/maps/documentation/routes/policies)
- A third-party compliance summary: Google "full response payloads are effectively not permitted long-term." — [gotime compliance summary (third party)](https://gotime.readthedocs.io/en/stable/compliance.html)
- A Google developer forum thread debates whether saving derived visualizations from Routes API data is allowed, citing the same caching clause; no official answer. — [Google Developer forums](https://discuss.google.dev/t/data-visualisations-with-routes-api-data/279145)

### Inferences
- Future `departureTime` with `TRAFFIC_AWARE` returns Google's predicted ("typical") traffic for that time, so a time-of-day profile could in principle be sampled once rather than live; but because durations are not in the cacheable list, keeping those numbers in a simulation dataset or publishing them is very likely outside the terms.
- Google is the most expensive per sample (2–13x others) and the most restrictive on storage; best used only for spot validation, not as the data source of record.

### Gaps
- Could not retrieve the full current Service Specific Terms text (page too long for the fetcher); the general ToS "no caching / no derived datasets" wording was not quoted directly.
- Whether future-departure requests (typical traffic, not real-time) are billed at Pro or Essentials: docs say real-time traffic is billed higher but tie it to departure "now".

## Mapbox: driving-traffic Directions, Traffic/Movement data, free tier, terms

### Takeaway
Mapbox Directions (incl. `driving-traffic`) and Matrix each give **100,000 free/month**, then **$2.00 per 1,000**. Directions returns per-segment `speed`, `duration`, `congestion_numeric`, and route `duration_typical` (typical conditions), with `depart_at` for future times. Mapbox Traffic Data and Movement Data are separately licensed (contact sales). A no-caching clause is reported by a third party but could not be confirmed on Mapbox's ToS page.

### Cited Findings
- Directions: 0–100,000 requests/month free; 100,001–500,000 $2.00/1,000; 500,001–1M $1.60; 1M–5M $1.20; same tiers for Matrix (per element) and Map Matching. Traffic Data and Movement Data: no public per-unit pricing, "Access is provided via a Mapbox Traffic Data license." — [Mapbox pricing](https://www.mapbox.com/pricing)
- `driving-traffic` profile: max 25 coordinates; `depart_at` supported; duration is "a prediction for travel time based on historical travel data and live traffic"; route/leg/step include `duration_typical` "under typical conditions (not taking into account live traffic)". Annotations: `speed` (m/s per coordinate pair), `duration`, `distance`, `congestion` and `congestion_numeric` (0–100, driving-traffic only), `maxspeed` (posted speed limit, beta), `closure`. — [Mapbox Directions API docs](https://docs.mapbox.com/api/navigation/directions/)
- Live traffic in driving-traffic reflects speeds "directly observed in the last 15 minutes"; availability varies by country. — [Mapbox Directions getting started](https://docs.mapbox.com/help/getting-started/directions)
- Mapbox says caching rules are in the "Restrictions and limits" section of each API page. — [Mapbox API caching guide](https://docs.mapbox.com/help/dive-deeper/api-caching.md)
- Third-party summary quotes Mapbox ToS as "you may not cache, store, or export any map content from the Services" and classifies persisting responses as "Prohibited" without a separate commercial agreement — [gotime compliance summary (third party)](https://gotime.readthedocs.io/en/stable/compliance.html). The fetched Mapbox ToS (last updated March 31, 2024) did not surface that sentence; it contains a Directions disclaimer requirement ("YOU MUST DISCLOSE THIS POLICY TO YOUR USERS") — [Mapbox Terms of Service](https://www.mapbox.com/legal/tos). Conflict unresolved.
- Mapbox Traffic Data product documentation exists (typical/historical speed files) — [Mapbox Traffic Data overview](https://docs.mapbox.com/traffic-data/overview/); [Traffic data guide](https://docs.mapbox.com/data/traffic/guides/data)

### Inferences
- Mapbox has the most generous free tier for route-based sampling (100K/month covers ~10 weekdays of 100 routes × 96 samples), and `duration_typical` provides a built-in typical-traffic value per call.
- If the no-caching clause applies to Directions responses, storing results for a simulation/publication is not permitted under standard terms.

### Gaps
- The exact Directions "Restrictions and limits" caching text (page truncated at 100K chars); `driving-traffic` Matrix coordinate limit; Mapbox Traffic Data academic pricing.

## Waze for Cities (Waze Partners)

### Takeaway
Free, but eligibility is for **government agencies, private road operators, and major event organizers/venue operators**; universities are not named. Feed contains **jams, alerts, irregularities** (not speeds on uncongested roads), updated every 2 minutes, plus free BigQuery up to 1 TB/month.

### Cited Findings
- Eligible: government agencies or private road operators; major event organizers and venue operators "pending a review"; Waze accepts applications from organizations unsure of eligibility. Free of charge. — [Waze for Cities](https://www.waze.com/en/ccp); [What is the Waze for Cities partnership program?](https://support.google.com/waze/partners/answer/10618477); [Apply for Waze for Cities](https://support.google.com/waze/partners/answer/10453062?hl=en)
- Feed: alerts, irregularities, jams within a partner polygon; updated every 2 minutes; XML or JSON GeoRSS; partners may analyze up to 1TB/month in BigQuery free. — [Waze partners help](https://support.google.com/waze/partners/answer/9326703); [Waze for Cities help center](https://support.google.com/waze/partners/WFC?hl=en)
- No source found addressing universities specifically.

### Inferences
- A student project's realistic route is via a government partner (City of New Brunswick, Middlesex County, NJDOT) that already holds or applies for the feed; Rutgers itself might apply as a venue operator (stadium events) but that is speculative.
- Jam records include speed/delay only for congested stretches, so Waze is useful for detecting bottlenecks, not for a complete speed table.

### Gaps
- Waze data-use terms on redistribution/publication; whether any NJ agency covering New Brunswick is already a partner.

## Uber Movement

### Takeaway
Uber Movement is decommissioned: movement.uber.com now 301-redirects to `uber.com/business/movement-decommissioning`. Coverage was never New Brunswick; the 2019 Speeds product covered NYC, Seattle, Cincinnati, Nairobi, London.

### Cited Findings
- movement.uber.com returns a 301 redirect to `https://uber.com/business/movement-decommissioning` (that target page returned 404 when fetched). — [movement.uber.com](https://movement.uber.com/)
- Movement Speeds launched May 2019 in five cities: New York City, Seattle, Cincinnati, Nairobi, London; data was downloadable. — [Uber newsroom: Movement street speeds](https://www.uber.com/us/en/newsroom/movement-street-speeds)
- Original Movement data was released as CSV under Creative Commons Attribution Non-Commercial. — [TechCrunch 2017](https://techcrunch.com/2017/08/30/uber-movement-traffic-data-finally-makes-it-out-of-beta/)

### Inferences
- NYC speeds archives (if anyone mirrored them under CC BY-NC) do not cover New Brunswick and are pre-2020; low value.

### Gaps
- Exact shutdown date (commonly cited as 2023) not confirmed by a primary source here.

## INRIX, StreetLight Data, Replica: academic access and cost

### Takeaway
INRIX: free API access only via the competitive **INRIX x MetroLab Challenge** (up to 5 teams, 1 year, requires a local-government partner and NDA). StreetLight: says it **has hit its limit for free academic access**; offers discounted student/research licences and a free "InSight Go" subset. Replica: no free academic program found; access mainly via agency licences.

### Cited Findings
- INRIX x MetroLab Challenge (run with FAS) selects up to 5 teams for free access to INRIX APIs for up to 1 year; for researchers working with local government partners; evaluation agreement + mutual NDA; 2026 cycle closed, results at TRB Jan 2027. — [FAS INRIX x MetroLab Challenge 2026](https://fas.org/publication/inrix-metrolab-challenge-2026/); [INRIX + MetroLab Challenge](https://inrix.com/inrix-metrolab-challenge/); [INRIX 2026 finalists](https://inrix.com/blog/inrix-and-metrolab-announce-2026-challenge-finalists-to-advance-urban-mobility/)
- StreetLight: "has hit our limit for free access to StreetLight InSight® for academic research. We cannot guarantee access for research projects without funding"; offers budget-conscious licences to students/professors; older page says free access for mission-aligned research (likely outdated). InSight Go free subset. — [StreetLight transportation research](https://www.streetlightdata.com/transportation-research/); [StreetLight research info](https://info.streetlightdata.com/transportation-research); [InSight Go trial](https://learn.streetlightdata.com/insight-go?hsLang=en)
- Replica: access typically via agency licences (e.g. Indianapolis MPO licence for member agencies); research uses showcased but no academic program. — [Indy MPO Replica data](https://www.indympo.org/maps-and-data/replicadata); [Replica reports & studies](https://replicahq.com/reports-and-studies)

### Inferences
- Rutgers (e.g. via its transportation research centers) or NJTPA/NJDOT may already license StreetLight/INRIX/Replica; asking those holders is more realistic than direct purchase. Prices for all three are quote-based; none published.

### Gaps
- Published price points for INRIX, StreetLight, Replica (none public); whether Rutgers holds an existing licence.

## Azure Maps / Bing Maps, OpenRouteService, Valhalla, OSM maxspeed

### Takeaway
Bing Maps for Enterprise is retired for free/basic users (June 30, 2025) and ends entirely June 30, 2028; Azure Maps (TomTom-sourced) gives **1,000 free Traffic and 1,000 free Routing transactions/month**, caching only for latency up to 6 months. OpenRouteService has no live traffic. Valhalla can ingest **historical speeds in 5-minute buckets per week** (2,016 values) if you supply them; this is the natural open-source engine for a self-built speed table.

### Cited Findings
- Bing Maps for Enterprise: no new licences from June 30, 2024; free/basic accounts until June 30, 2025; services end June 30, 2028; migrate to Azure Maps (Traffic built with partners like TomTom). — [Bing Maps blog: retirement options](https://blogs.bing.com/maps/2025-01/What-are-my-options-regarding-Bing-Maps-for-Enterprise-Retirement); [Azure Maps blog](https://azure.microsoft.com/en-us/blog/azure-maps-reimagining-location-services-with-cloud-and-ai-innovation/)
- Azure Maps pricing: Traffic 1,000 free monthly transactions; Routing 1,000 free; matrix counts one transaction per 4 cells; paid per-1000 price not shown on fetched page; 500K+ contact. — [Azure Maps pricing](https://azure.microsoft.com/en-us/pricing/details/azure-maps/)
- Azure Maps caching limited to reducing latency, at most the shorter of header TTL or six months, no redistribution (third-party summary citing Microsoft terms). — [gotime compliance summary](https://gotime.readthedocs.io/en/stable/compliance.html); [Microsoft Maps product terms](https://www.microsoft.com/en-us/maps/product/terms)
- OpenRouteService: "does not include any kind of live data, so also no live traffic data"; statistical traffic only on self-hosted instance with licensed HERE data, or experimental CSV integration (Uber-Movement-format). — [ORS forum: Can ORS support traffic?](https://ask.openrouteservice.org/t/can-ors-support-traffic/6139); [ORS forum: statistical traffic sources](https://ask.openrouteservice.org/t/statistical-traffic-data-sources-that-can-be-used-with-ors/7253); [FOSS4G 2023 talk](https://talks.osgeo.org/foss4g-2023/talk/FLNJZX/)
- Valhalla historical traffic: CSV per edge with optional `historical_speeds` = km/h in **5-minute intervals over a whole week (2,016 values from Sunday 0:00)**, DCT-II compressed to 200 coefficients, loaded with `valhalla_add_predicted_traffic`. Valhalla's speeds page says traffic is not included in speed calculations (conflicting/possibly outdated). — [Valhalla historical traffic](https://valhalla.github.io/valhalla/mjolnir/historical_traffic); [Valhalla predicted speeds](https://valhalla.github.io/valhalla/python/predicted_speeds/); [Valhalla speeds](https://valhalla.github.io/valhalla/speeds)
- Posted speed limits per segment are also available as Mapbox's `maxspeed` annotation (beta) and Google Roads Speed Limits ($20/1,000, limited access). — [Mapbox Directions docs](https://docs.mapbox.com/api/navigation/directions/); [Google pricing](https://developers.google.com/maps/billing-and-pricing/pricing)

### Inferences
- OSM `maxspeed` tags (ODbL, freely storable/publishable with attribution) give a legal free-flow upper bound, but completeness on New Brunswick local streets was not checked; it is not traffic data.
- Best legal architecture: self-host Valhalla on OSM and feed it speeds the project collects itself (e.g. from Rutgers bus GPS/AVL) rather than vendor-derived speeds, avoiding storage restrictions.

### Gaps
- Azure Maps paid per-1000 traffic price; OSM maxspeed coverage in New Brunswick (not researched/sourced).

## Practical estimate: ~100 route segments every 15 minutes across a weekday

### Takeaway
100 segments x 96 samples (24 h) = **9,600 calls per weekday** (7,200 for 6am–midnight). For a 20-weekday month that is **~192,000 calls**. HERE (bbox) needs only ~96 calls/day and is free; Mapbox covers ~10 weekdays free (~$184/month for 20); TomTom point queries ~ $5/day or ~$130/month at the older $0.75/1K rate; Google traffic-aware is ~$46 for a single weekday and ~$1,690/month. Legally, none of the standard-tier terms clearly permit keeping the data permanently or publishing derived numbers.

### Cited Findings (inputs)
- Google Pro: 5,000 free/month, $10/1K to 100K, $8/1K 100K–500K; matrix billed per element; 100 elements/request max with TRAFFIC_AWARE_OPTIMAL. — [Google pricing](https://developers.google.com/maps/billing-and-pricing/pricing); [Routes billing](https://developers.google.com/maps/documentation/routes/usage-and-billing)
- Mapbox: 100K free/month, $2/1K to 500K. — [Mapbox pricing](https://www.mapbox.com/pricing)
- TomTom: Segment Data 20K free/month (current page); older $0.75/1K and 2,500/day. — [TomTom pricing](https://docs.tomtom.com/pricing); [TomTom developer pricing](https://developer.tomtom.com/pricing)
- HERE: 5,000 free Traffic/month, then ~€2.20/1K; v7 flow takes a bbox. — [HERE KB](https://docs.here.com/here-kb/docs/how-is-billing-for-a-developer-here-platform-account); [HERE flow docs](https://docs.here.com/traffic-api/docs/flow)
- Azure Maps: 1,000 free Traffic/month. — [Azure Maps pricing](https://azure.microsoft.com/en-us/pricing/details/azure-maps/)

### Inferences (calculations; my arithmetic)
| Provider | Calls/weekday (24h) | 1 weekday cost | 20 weekdays (192K) cost | Notes |
|---|---|---|---|---|
| HERE v7 flow (bbox) | ~96 (1 bbox per sample; a few more if area split) | $0 | $0 (~1,920 calls < 5,000 free) | Cheapest; 30-day storage cap (2020 terms) |
| TomTom flowSegmentData (1 point/segment) | 9,600 | $0 under 20K/month; under old daily model 7,100 over x $0.75/1K = ~$5.3 | (192K-20K) x $0.75/1K = ~$129 (price unverified for new model) | Storage terms unclear |
| Mapbox Directions driving-traffic (1 req/segment) | 9,600 | $0 | (192K-100K) x $2/1K = ~$184 | Also returns duration_typical; caching reportedly prohibited |
| Google computeRoutes / 1x1 matrix, TRAFFIC_AWARE (Pro) | 9,600 | (9,600-5,000) x $10/1K = ~$46 | 95K x $10 + 92K x $8 per 1K = ~$1,686 | Durations not cacheable |
| Azure Maps Traffic | 9,600 | exceeds 1,000 free; paid rate not found | n/a | TomTom-sourced |
- A full 100x100 matrix would be 10,000 elements per sample, so segment pairs should be queried as individual routes or 1x1 matrices, not a square matrix.
- Typical-traffic alternative: Google (future departureTime) and Mapbox (`duration_typical`) can yield a time-of-day profile from one pass of 9,600 calls instead of weeks of live sampling — within Mapbox's free tier, ~$46 on Google — but storing those numbers is the legal blocker.
- For a student project in NJ that wants to keep data and publish derived travel times, the defensible options are: (1) HERE live sampling under the "internal testing and evaluation" carve-out for model calibration only, publishing aggregated conclusions rather than raw vendor speeds (still a grey area); (2) obtaining a written licence/permission (TomTom MOVE trial, StreetLight student licence, INRIX challenge via a government partner); (3) building speeds from the project's own observations (bus GPS) plus OSM, which has no vendor restrictions.

### Gaps
- None of the providers' standard terms were found to explicitly permit publishing derived travel-time numbers on a public website; a written confirmation from the chosen provider is needed.
- Current TomTom overage price and HERE USD price could not be confirmed on official pages.
