# Context: "Rutgers Bus Reliability Pilot" proposal

Source: https://rutgers-transit-pilot-vercel.vercel.app (12 slides, read 2026-12-03). Author: Harsh Agrawal, MS Supply Chain Analytics '27, Rutgers Business School. Initial proposal to Rutgers–New Brunswick Transportation Services, November 2026. Summarized here; the claims below are the deck's, not verified by this study.

## What it proposes
- Problem framing: bunching and uncertain waits, not the number of trips ("it was not knowing when the next one comes").
- A route-level pilot on one route DOTS chooses (author rides B, BL and REXL):
  1. Diagnose (Dec–Jan): historical TripShot stop and on-time data, then stop observation in spring. Output: service profile and top 3 recurring issues.
  2. Shadow mode (spring): a headway-hold engine runs unseen; compare its suggestions with what happened.
  3. On the tablet (if approved): advisory holds at Busch and Livingston Student Centers.
  4. Alongside: demand planning from the Schedule of Classes.
- Built on TripShot (dispatch, live tracking, driver tablets, Planning & Analysis, headway features), not a replacement.
- Success measures: longest gaps, observed waits, riders left behind, OTP, delivered vs. planned trips, accept/skip rates.

## Data points usable in this study
| Item | Value | Use here |
|---|---|---|
| Real-time platform | TripShot (confirms our feed finding) | T6 logger |
| Bunching example | Even 6/6 min gaps: 3.0 min avg wait; bunched 2/10: 4.3 min (+44%). Formula: wait = Σgap² / (2 × total time) | Same as our E[W] = μ/2 (1 + CV²); good for the poster |
| Class endings, Mondays, Fall 2026 extract (Busch + Livingston, 838 meetings) | Biggest waves 11:30–11:45 a.m. (136 classes) and 5:00–5:15 p.m. (138) | Check T10's demand matrix against these |
| Field observation | Six B buses lined up at Busch Student Center, Nov 16, 2026 (possibly planned layover) | Qualitative; a target for T7 |
| Service-level agreement | 2026–27 SLA covers on-time and missed-trip reporting | Metric 4 validation |
| Sources cited | SLA, TripShot announcement, B/BL/REXL route pages, Schedule of Classes, academic calendar, NWS, Athletics events, Chicago headway-control research | Add to our source list |

## How it relates to this study
- Overlap: metric 4 (headway regularity / bunching) and T10 (class-schedule demand).
- Difference: the pilot goes deep on one route with DOTS's internal data and an operational fix; this study goes broad, comparing the whole network with peer universities on 8 metrics using public data.
- The two are complementary: this study's network diagnosis can point to which route a pilot should target.
