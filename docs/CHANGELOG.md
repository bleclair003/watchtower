# Changelog

## [0.91.0] — 2026-12-12 — Claims ledger (Phase 47)

### Added
- **Claims ledger** (`snapshots/claims`, latest 300). Every kept judgement in an analyst report becomes a claim with a stable id. A later report can continue it (`continues`), with the same or a revised probability, or withdraw it (`withdrawn`, with a reason and current evidence). A claim it leaves out lapses. A claim is open only while the latest report asserts it.
- **New-evidence rule:** a revised probability must cite at least one evidence id the claim has not cited before, or the judgement is flagged "changed without new evidence". Withdrawals without a reason or current evidence are flagged, and so are continuations of unknown or closed claims (recorded as new claims). Flags never remove anything.
- The open claims and those closed in the last 7 days are written to the private analysis repository for the analyst.
- **ANALYSIS page:** an AN0C "Claims over time" panel: each claim's status, its history (new → maintained → revised …), how far its probability has moved since it was first made, withdrawal reasons and flags. Judgements in a report show their claim id or the claim they continue.
- **Analyst instructions, prompt version 3:** assess fresh first, then continue, withdraw or let lapse each open claim; never restate a claim only because it was made before.

### Notes
- The ledger starts with the next imported report; the two reports of 12 Dec before 18:00 UTC are not in it.
- The new-evidence rule checks evidence ids, not whether the new evidence is relevant.

## [0.90.0] — 2026-12-12 — Forecast scoring (Phase 47)

### Added
- **Scored forecasts.** An analyst forecast can now carry a machine-checkable condition: at least N records of one signal in one region between the report and the deadline (within 7 days). The collector resolves it from the stored records: yes as soon as the count is reached, no 6 hours after the deadline (sources publish late).
- **Baseline for every forecast:** how often the same condition held in earlier periods of the same length, computed from history before the report was written (at least 8 periods, stepped every 6 hours). Forecasting what nearly always happens earns nothing.
- **Forecast ledger** (`snapshots/forecasts`, latest 500): every scored forecast, its baseline, the count seen so far and its outcome. A scorecard gives the Brier score of the analyst and of the baseline on the same forecasts, and skill (above 0 beats history). The ledger and scorecard are also written to the private analysis repository so the analyst can calibrate against its own record.
- **ANALYSIS page:** an AN0F "Forecast track record" panel with the scorecard and the ledger, and a scored or not-scored tag on each forecast in a report. A warning shows while fewer than 20 forecasts have resolved.
- **Analyst instructions, prompt version 2:** how to write a check, why the baseline matters, and to read the ledger after the fresh assessment.

### Notes
- Only record counts can be checked. Meter levels, indicator states and named events cannot yet; such forecasts are shown but not scored.
- A source outage can decide a count forecast; the coverage panel shows outages.
- Baseline periods overlap, so the baseline is a rough base rate, and with about 22 days of history long forecasts have few periods behind them.

## [0.89.0] — 2026-12-12 — Analyst reports: format, check and import (Phase 47)

### Added
- **Analyst reports.** A scheduled Claude session (on the owner's plan) will read the evidence pack and write a report: judgements that cite evidence ids, with an estimative-probability word, reasoning, other explanations, what would weaken each and what to watch; optional forecasts; region notes; gaps; and how the view changed since the last report. "Nothing to infer" is an allowed answer. Instructions: `docs/ANALYST_PROMPT.md` (prompt version 1).
- **Traceability check** (`shared/domain/analysis/report.ts`). Before the app shows a report, the collector drops judgements that cite no evidence or an id not in the pack they were written from, flags numbers that appear in none of the cited items, and drops forecasts without a probability, an observable outcome, a resolution rule and a deadline within 30 days. Every field is length-capped and shown as plain text. The check proves claims point at real evidence, not that they are right.
- **Exchange through a private repository.** The workflow opens a private GitHub repository with a write deploy key (Actions secret `ANALYSIS_DEPLOY_KEY`). On runs in UTC hours 0, 6, 12 and 18 (and every manual run) the collector publishes the evidence pack there (kept 7 days); every run imports new reports from it, from the default branch or any branch a session pushed to, into `snapshots/analysis` (latest 20). Nothing from the repository is printed in the public run log, only counts. The database key never leaves GitHub Actions.
- **ANALYSIS page:** an AN0 "Analyst report" panel above the evidence pack: headline, kept judgements with their cited items and links, forecasts, gaps, continuity, a "Removed by the check" list, and the probability scale. Labelled MACHINE INFERENCE. Demo mode shows a simulated report put through the same check.

### Notes
- **Not running yet:** the scheduled Claude task needs GitHub connected to the owner's Claude account so the cloud session can open the private repository. Until then the panel says no report exists.
- Not yet built: forecast scoring, the claims ledger beyond the previous report, backtesting, longer base rates.

## [0.88.0] — 2026-12-12 — Evidence pack and ANALYSIS page (Phase 47)

### Added
- **Evidence pack.** Every collection run now builds a compact package of what the last 6 hours show, stored as `snapshots/evidence`. It is what the scheduled analyst report will reason over:
  - Stories, reports, grouped tracking records, indicators, the regional activity index, meters at level 3 or higher, convergence hotspots and flagged infrastructure. Each item has a citable id, source, time, and is labelled *observed* (a source reported it) or *derived* (WATCHTOWER computed it).
  - **Counts against comparable windows:** records per region and signal compared with every earlier 6-hour window (about 89 on live data), giving the usual count, the 90th percentile, the percentile of this window, and how many windows stand behind the comparison. Under 8 earlier windows means no comparison.
  - **Meaningful absences:** signals usually reported in a region (median 3 or more) that are missing now, listed only when the sources that usually report them are working.
  - **Coverage:** failing sources (known outages marked), quiet sources and indicator coverage per region, so an outage is not read as calm.
  - **Independent origins:** stories say how many independent origins stand behind them, so outlets repeating one agency count once.
  - **Selection rules** and anything left out by the limits are recorded. Source text is marked as untrusted data.
  - No user data: no watchlists, alert rules or watch areas.
- **ANALYSIS page.** Shows the pack: coverage, the comparison table, absences and every evidence item with its id and link. A JSON download lets you take the pack elsewhere.

### Notes
- On live data the pack is about 55,000 characters (roughly 14,000 tokens) and takes about 3 seconds to build from the records the run already loads. It costs one more document write per run, and the page costs one read per visit.
- Comparisons use the stored history, about 22 days today, and do not adjust for time of day or weekday.
- The design was reviewed with Codex: separate forecasts from indicators to watch, treat checks as traceability rather than truth, show denominators and coverage, and record selection. No unresolved disagreements.

### Not done
- The scheduled analyst report itself (next), the forecast ledger and backtesting.

## [0.87.3] — 2026-12-12 — Aircraft records follow the AIR layer

### Fixed
- **Military aircraft marks follow AIR.** Military aircraft sightings and flight-pattern records (about 80 located records on the live map) now show on the GOC map only with AIR on, like the ship records in 0.87.2. They stay in the feed, and a selected record is always drawn.

### Notes
- **Aircraft emergencies still always show.** These are ADS-B emergency squawks, only a handful at a time, and each is an event in its own right rather than routine tracking.

## [0.87.2] — 2026-12-12 — Ship records follow their map layers

### Fixed
- **Ship marks no longer clutter the GOC map when the ship layers are off.** Records from ship tracking were drawn as ordinary event markers whatever the layer settings: about 180 at a time on the live map.
  - Sanctioned-ship sightings and cable approaches now show only with SANCTIONED on.
  - Tankers and cargo ships going dark or reappearing now show only with SHIPS on.
  - The records stay in the intelligence feed. A record selected in the feed is always drawn, and the legend's "Plotted" count follows the map.

### Not done
- Military aircraft sightings (about 80 located records) still show with AIR off.

## [0.87.1] — 2026-12-12 — ODIN power outages marked unavailable

### Changed
- **US power outages (ODIN) is marked as a known outage.** Since about 21:30 UTC on 10 Dec, every page on odin.ornl.gov, including its home page and robots.txt, answers "404 page not found". No notice of a move was found.
  - The source still shows as failing in source health, and the Sources page lists it as unavailable.
  - Its failure no longer turns every collection run red, so a red run again means something new broke.
  - The collector still makes its one request per run, so the source turns green on its own when ODIN returns.
  - The last stored outage map stays, with its age shown.

### Not done
- If ODIN has moved for good, the source needs a new endpoint or removing.

## [0.87.0] — 2026-12-12 — UN Security Council listings on sanctions records (Phase 46)

### Added
- **UN listings on UK sanctions records.** When new UK designations include UN Security Council listings, the record now says how many, with their UN reference numbers (e.g. KPi.012). It also notes that every UN member state must apply them.
  - The references come from the UK Sanctions List's own `UNReferenceNumber` field (Open Government Licence), not from the UN.
  - Records also carry `unListed` and `unRefs` metadata.

### Notes
- **The UN consolidated list is not read directly.** un.org's terms of use allow personal, non-commercial use "without any right to … compile or create derivative works". Matching the list against other records would arguably be one.
  - The UK list covers UN designations the UK has implemented, which normally happens within days. A UN listing the UK has not yet carried over is missed until it does.
- Tests use the existing trimmed UK fixture (three Taliban-regime entries with UN references) and invented names.

## [0.86.0] — 2026-12-12 — Earthquakes near infrastructure (Phase 46)

### Added
- **Earthquakes on the infrastructure check.** A USGS earthquake now counts as "near" a power plant, nuclear site, refinery, dam or port when the epicentre is within a distance that grows with magnitude: about 20 km at M5, 45 km at M6, 100 km at M7 and 225 km at M8.
  - The site card lists it as "earthquake, N km from the epicentre".
  - No new source: this uses the USGS records already collected.

### Notes
- **The distance is a rough reach of strong shaking, not a damage estimate.** It ignores depth, local ground and the site's design, and the card says so.
- **Earthquakes do not raise the infrastructure meter**, which measures attacks and fires near sites. A site flagged only by a quake drops out of the meter.
- **Germany's travel advice was not added.** The ministry's open-data terms ask users to take the advice over in full and keep it current, and to write first naming the application and accepting the terms. WATCHTOWER shows only levels, so it does not meet those terms as they stand.

## [0.85.1] — 2026-12-12 — Satellite element reads paused

### Changed
- **The collector no longer reads CelesTrak.** Its robots.txt, seen on 12 Dec, disallows automated access for all agents to the element files the satellites layer uses (`/NORAD/elements/gp*.php`) and to the catalogue lookups (`/satcat/record*.php`).
  - CelesTrak's usage policy addresses machine-to-machine use of the same queries. WATCHTOWER follows robots.txt, so reads stay paused until CelesTrak says a 12-hourly script is welcome or robots.txt changes.
  - Our 24 Nov note recorded gp.php as allowed. Either robots.txt changed since then or that check was wrong.
- **The stored elements stay**: 261 satellites, read 12 Dec 06:31 UTC. The SATS layer, region pass lists and overpasses keep working, but positions drift as the elements age.
  - Element ages over 3 days are flagged. Overpasses leave out elements more than 7 days from a record's time.
  - Every satellite view now says the updates are paused, and why.

### Not done
- **Re-entries and decays (audit 6.5):** blocked for the same reason.

## [0.85.0] — 2026-12-12 — Satellite overpasses for located records (Phase 46)

### Added
- **Satellite overpasses on feed records.** Open a record located exactly or to a city and press CHECK SATELLITE OVERPASSES.
  - Lists the imaging and military satellites whose ground track came within 500 km of the point, 6 hours either side of the record's time.
  - Each row gives the time before or after, the distance from the point and the satellite's height.
  - Uses the occurred time when the source gives one, and otherwise says it used the published or collected time.
  - Computed in your browser from the stored CelesTrak elements. No new source, nothing new collected.

### Notes
- **A pass is not an image.** Whether a satellite collected anything depends on its tasking, pointing, swath and cloud, none of which is public. The list says so.
- **Accuracy.** Elements more than 3 days from the record's time are flagged as rough. Beyond 7 days the satellite is left out, and the list says how many were.
- **City-level records.** Distances are approximate, and the list says so.
- **Not done:** overpasses in dossiers and the SITREP.

### Tooling (since 0.84.1)
- `npm run verify` runs every check with short output, and a pre-commit secret scan blocks secrets.
- Agent skills for releases, new sources, live checks and second opinions.
- Fixed the intermittent rule-builder browser test: it skipped a click when the page rendered slowly.

## [0.84.1] — 2026-11-24 — Satellites in their own document

### Changed
- **Satellite elements moved to their own document** (`snapshots/satellites`). The first live run put them in the map layers document, which reached 865 KB against Firestore's 1 MiB document limit; the elements were 94 KB of that. Past the limit, the map layers would stop updating. The elements are now read only when the SATS layer is on or a region's passes are asked for.
- **Run log warning** when the layers document passes 900 KB, so the next large layer is moved before it hits the limit.

## [0.84.0] — 2026-11-24 — Satellites (Phase 46)

### Added
- **Satellite elements from CelesTrak.** Covers military satellites with public orbits (about 45) and Earth imaging and resource satellites (about 167).
  - Read at most every 12 hours, as compressed CSV, following CelesTrak's usage policy. After a failed read the collector waits 12 hours instead of retrying, because CelesTrak firewalls clients that repeat failing requests.
  - Kept in the private, sign-in-only layers document and not republished.
- **SATS map layer** (off by default). Positions are computed in your browser with SGP4 (satellite.js 6) every 20 seconds while the layer is on.
  - Clicking a satellite shows its ground track for the past and next 45 minutes.
  - The card gives its height, orbit, element age (flagged when over 3 days), and the next pass over each watch region in the next 12 hours.
  - Shareable links (`sel=sat:<NORAD id>`) turn the layer on.
- **Region pages: satellite passes** in the next 6 hours. Computed on request, since it is a few hundred thousand position calculations.

### Notes
- **What a pass means:** the ground track crosses the region, not that anything was imaged.
- **Accuracy:** positions from public elements are good to a few kilometres near the epoch and drift after it.
- **Gaps:** many classified satellites are not in the public catalogue.
- **Library version:** satellite.js 7 bundles a WebAssembly build the site's bundler cannot package, so version 6.0.2 is used.

## [0.83.1] — 2026-11-24 — Canada: sub-national entries skipped

### Fixed
- Canada's file lists the Azores with the sub-national code "PT-20". It was counted as a rejected item on the first live read; sub-national codes are now skipped.

## [0.83.0] — 2026-11-24 — Travel advice from more governments (Phase 45)

### Added
- **Canada's travel advice** (Global Affairs Canada open data, Open Government Licence – Canada).
  - Each country is at one of four levels, from "take normal security precautions" to "avoid all travel".
  - A record is written when a level is raised or lowered, or a country appears. Text-only updates are not recorded.
  - The level is also stored on the US 1–4 scale, so rules can compare them.
- **US CDC travel health notices** (public domain), Level 1 to 4. Countries are read from the place names, including provinces such as Ituri and Nord-Kivu in the DR Congo.
- **Joint raises.** When two or more governments (US, Canada, UK) raise their travel advice for the same country within 72 hours, a record is written. Two governments is WATCH, three is STRONG, so your "New STRONG signal convergence" alert rule catches a three-government raise. The UK publishes no levels; its change note counts as a raise when it says the FCDO now advises against all, or all but essential, travel.
- **Region pages: "Travel advice by government"**, with each government's latest advice per country (US level, Canada level, UK change note, CDC notices) and joint raises flagged.
- **Country convergence:** Canada joins the travel-advice feed, which stays one feed because governments share information. CDC Level 3–4 notices are a new anomaly signal from a separate feed; Level 1–2 are context.

### Not added
- **Australia's Smartraveller:** its site drops automated requests, and there is no open data feed.

## [0.82.0] — 2026-11-24 — PLA activity around Taiwan (Phase 44)

### Added
- **Daily PLA activity around Taiwan.** Taiwan's Ministry of National Defense counts the Chinese military aircraft (and how many crossed the median line) and ships it detects around Taiwan every day.
  - **Where the numbers come from:** the MND's website disallows automated readers, so WATCHTOWER reads the same figures from Skyfaring's PLA Tracker. The tracker copies each release verbatim, keeps a corrections log, and publishes under CC BY 4.0.
  - **Records:** one per day, credited to both and labelled as a secondary source. A day the tracker later corrects is rewritten.
- **Levels:** each day is compared with the 60 days before it.
  - **ABOVE USUAL** is 3 or more typical spreads above usual. That was about 40 days in the past year, most of them routine "joint combat readiness patrols".
  - **SURGE** is 6 or more. That was about 8 days in the past year, the large exercises; 30 December 2025 had 130 aircraft, 18 spreads above usual.
- **Taiwan Strait region page:** a panel with the latest day, aircraft and ships against usual, a 90-day chart and the busiest day of the year.
- **Indicator** "TWSTRAIT PLA aircraft or ship surge around Taiwan": experimental, weighted 0, catalog v27.
- **Country convergence:** a SURGE day is now an anomaly signal for Taiwan, from a new feed (Taiwan MND daily report). Ordinary days are context.

### Not added
- **Japan's Joint Staff** scramble and ship notices: the ministry's site refuses automated requests.
- **PLATracker** (the Google Sheet): it has no licence and asks users to write first.

## [0.81.0] — 2026-11-24 — Competing hypotheses (Phase 43)

### Added
- **Competing hypotheses board in dossiers.** This is Analysis of Competing Hypotheses, the structured technique from CIA analyst Richards Heuer.
  - List up to 8 possible explanations, each with a note on what would have to be true.
  - Mark each record in the dossier against each explanation: very consistent (CC), consistent (C), neutral (N), inconsistent (I) or very inconsistent (II), with an optional one-line reason.
  - The board ranks explanations by the evidence **against** them (I = 1, II = 2). Evidence that fits one explanation usually fits others too; evidence that rules one out is what separates them.
- **Honesty rules on the board:**
  - **One origin counts once.** Records crediting the same agency (Reuters, AP, TASS…), or from the same source, add only their strongest mark, and the board lists which records were merged.
  - **Weak evidence is shown separately.** Evidence against that rests on records assessed unconfirmed or disputed, or on single-source, unverified or experimental records, is counted on its own.
  - **The ranking is checked on confirmed evidence.** It is recomputed from records assessed confirmed only, with a warning when the leader changes.
  - **Ties and non-diagnostic records are flagged.** A tie at the top is stated, and a record marked the same for every explanation is flagged as not helping choose.
- **Export:** the Markdown export includes the ranking, the warnings, and every mark with its reason.
- **Convergence records bring their evidence.** Adding a convergence record to a dossier (from the feed or the suggestions) also adds the records behind it that are loaded, so each signal can be marked on its own.

### Changed
- **Firestore rules:** dossiers may carry a `hypotheses` list of at most 8 entries. The app validates every explanation and mark. Older dossiers are unchanged.

## [0.80.0] — 2026-11-24 — Convergence alerts and country convergence (Phase 42)

### Added
- **Country-level convergence.** Covers signals that have a country but no position:
  - routing hijacks and leaks, and DDoS surges (only those *not* marked routine by their own rules);
  - internet outages (IODA, Cloudflare), new censorship (OONI);
  - US and UK travel advice changes, prediction-market swings, missile launches, WHO outbreak news;
  - located anomalies that carry a country.

  Daily front reports, sanctions designations, Security Council meetings, military flights and sanctioned ships are context only. A country needs anomalies of two or more types from two or more independent feeds in 48 hours (WATCH); three or more feeds is STRONG. Shown under BY COUNTRY in each region page's Signal convergence panel, with every signal behind it.
- **New hotspots become records** (source `watchtower-convergence`, credibility experimental). A record is written when a map or country hotspot first appears, and when it goes from WATCH to STRONG.
  - A map hotspot within 150 km of one seen in the last 24 hours counts as the same place, so a place that stays lit is not reported every run.
  - Each record lists the records behind it (`metadata.signalEventIds`) and links to the map or region page.
  - Convergence now runs before alerting, so a rule can fire in the same run.
- **Alert rule presets:** NEW STRONG CONVERGENCE (WARNING) and ANY NEW CONVERGENCE (ADVISORY) in the rule builder. There is a new condition field, `metadata.level` (watch or strong), and `metadata.change` now suggests `upgraded`.
- **Sources:** a new retrieval method, `derived`, for WATCHTOWER's own analysis.

### Notes
- On the live dry run (2026-11-24), the United Arab Emirates was a STRONG country hotspot. Within two days it had an IODA connectivity drop, a DDoS surge at 65% of its 29-day peak, and a large route leak by a Bahraini network. Cloudflare's routing data (from public route collectors) and its DDoS data (from its own network) count as separate feeds. The first runs after release will record every hotspot already lit as new.

## [0.79.2] — 2026-11-24 — aisstream connections fixed

### Fixed
- **aisstream.io had failed every run since about 01:00 UTC** with "did not confirm the subscription within 8 s". Probes from GitHub showed why. Under aisstream's current load, the WebSocket handshake takes 15–25 s, or sometimes never completes. Once the connection opens, the confirmation follows within half a second. The collector's 8-second timer started at connect time, so it gave up before the connection had even opened. Now:
  - a connection gets 40 s to open, then 10 s from opening to confirm;
  - the 25-second listening window starts at the confirmation;
  - a first connection that fails within 45 s is followed by a second one with a full window.

  The message-type filter was ruled out: filtered and unfiltered subscriptions behaved the same.
- **AIS probe:** it now prints connection timings and can subscribe like the collector (`filter` input).

### Notes
- aisstream's own issue tracker has had reports of slow or refused connections since August, which they put down to load. Some connections will still fail, and Fintraffic's feed keeps the Baltic covered when they do.

## [0.79.1] — 2026-11-24 — Collector state fix

### Fixed
- **Ship tracking state could not be saved.** The 17:00 UTC run failed on the AIS ships source with Firestore's "too many index entries" error. Firestore indexes every field of a map; the ship tracker's state, with thousands of keyed entries for ships, tracks, positions and Finnish fixes, passed its limit of 40,000 index entries per document. Each source's state is now stored as a single JSON string, exempt from indexing (`firestore.indexes.json`). Older documents are read as before until their next write. Nothing was lost except that run's state update.

## [0.79.0] — 2026-11-24 — Signal convergence (Phase 42)

### Added
- **Signal convergence.** Each run, WATCHTOWER looks for places where different kinds of signal line up in the last 72 hours. Every located record is sorted into a signal type:
  - **anomalies:** GPS interference (high), aircraft patterns and emergency squawks, ships going dark, ships lingering over cables or pipelines, tanker traffic surges or drops, navigational warnings of notable kinds, earthquakes of magnitude 4 or more, fire clusters, located military or unrest reports;
  - **context:** military flights, sanctioned ships passing through, and medium GPS interference, which is near-constant in parts of the Middle East and the Baltic.

  A hotspot needs anomalies of at least two types, from at least two independent feeds, within 150 km. Two signals from the same feed (for example a ship going dark and another lingering over a cable, both AIS) do not count as independent. Two feeds is WATCH; three or more is STRONG.
- **CONVERGE map layer:** a dashed ring at each hotspot's reach and a marker showing its feed count. The card lists the anomaly and context types, the span, and every signal behind the hotspot with links to the source records. Shareable map links (`sel=conv:`).
- **Signal convergence panel** on each region page, with a link that opens each hotspot on the map.

### Notes
- A hotspot is a coincidence worth a look, not evidence that the signals are linked. Busy sea lanes and standing jamming put signals together by chance, and with four days of history WATCHTOWER cannot yet tell chronic places from new ones.
- On the first live check (2026-11-24), the Gulf of Finland was the one hotspot. It had ships going dark and sanctioned ships lingering near Nord Stream, C-Lion 1 and the Baltika cable, with high GPS interference recorded nearby.
- The one-off Kystverket probe workflow was removed: Norway's raw AIS stream did not accept connections. Norway will come through BarentsWatch once a client is registered.

## [0.78.0] — 2026-11-24 — Tanker traffic levels in the Gulf of Finland (Phase 41)

### Added
- **Tanker traffic levels.** Every collection run counts the tankers in three zones, using Fintraffic's feed (every ship Finland's receivers hear):
  - the Primorsk and Vyborg approaches;
  - the Ust-Luga approaches;
  - the whole Gulf of Finland.

  Each count is split into moving and at anchor and kept per hour for 60 days. The last 24 hours are compared with the zone's own earlier days. Once a zone has 7 days of history, a level 3 or more typical spreads above or below usual becomes a SURGE or DROP record. A drop can follow strikes on the oil terminals or loading halts; a surge can be a loading rush or a queue at anchor.
- **Panel on the Eastern Europe region page:** a 30-day line per zone, the last 24 hours, tankers at anchor, the usual level and the status.
- **Indicator** "EASTEUR tanker traffic surge or drop": experimental, weighted 0. Catalog v26.

### Notes
- Records start after a week of counts. Weather, ice and receiver gaps also move the counts.

## [0.77.0] — 2026-11-24 — Ships going dark (Phase 40)

### Added
- **Ships going dark.** Fintraffic's feed reports every ship its Finnish receivers hear each run, so WATCHTOWER can now flag a tanker or cargo ship that stops broadcasting AIS while still at sea. All of these must hold:
  - it was heard on at least three runs in a row;
  - at its last fix it was under way (2 knots or more, not anchored, moored or aground);
  - it was more than 15 km from a port;
  - it has now been silent between one and six hours;
  - at least three other ships are still heard within 30 km of its last position, and within 30 km of where it would be by now at its last speed and course. Receivers are working where it should be, so it has not just sailed out of range.

  Each flag is a record placed at the last position; sanctioned ships are marked. When the ship is heard again, a second record says how long it was gone and how far it moved.
- **DARK rings on the SHIPS layer** at the last known position (thicker for sanctioned ships), with a count in the legend.
- **Indicator** "EASTEUR ships going dark": two in 72 hours is elevated, five triggered. Experimental, weighted 0. Catalog v25.
- **Ports in Finland, Sweden, Denmark, Germany and Norway** (Wikidata) are now excluded, for the dark-ship check and the cable watch alike.

### Notes
- Turning AIS off is sometimes lawful (security threats), and receivers fail. A flag is a lead to check, not proof of evasion.
- Only Finnish coverage qualifies: aisstream's 25-second sample cannot tell silence from not being sampled.

## [0.76.0] — 2026-11-24 — Finland's AIS feed (Phase 39)

### Added
- **Fintraffic Digitraffic AIS.** Finland's official, keyless AIS feed (CC BY 4.0) gives every vessel its coastal receivers hear across the Gulf of Finland, Gulf of Bothnia and northern Baltic, and a vessel database with type, name, IMO and destination.
  - It is fetched once per run and merged with the aisstream.io listen for the sanctioned-ship check, the cable watch and the SHIPS layer.
  - Tankers and cargo ships in Finnish waters appear at once, with full 24-hour tracks, and sanctioned ships there are matched by IMO every run.
  - First live read: 572 recent positions, 75 tankers and 158 cargo ships, among them Russian-flagged tankers bound for Ust-Luga and Vyborg.
- **Resilience:** when aisstream.io fails but Fintraffic answers, the AIS sources keep working instead of counting an outage. aisstream failures are still counted and shown in the run log.
- Fintraffic is credited on the map legend, the ship cards and the Sources page, as its licence asks.

## [0.75.1] — 2026-11-24 — AIS: tolerate the first run, pause before reconnecting

### Fixed
- The new tanker and cargo source failed outright when its first run could not listen. It now tolerates two failed listens in a row from the first run on, like the sanctioned-ship source.
- The second AIS connection now waits 3 seconds. Failures cluster when connections come within a minute or two of each other (back-to-back runs, or a retry straight after a silent connection), so the service may be turning away rapid reconnects. That is not confirmed: aisstream.io documents no limit.

## [0.75.0] — 2026-11-24 — Tanker and cargo traffic, shipping lanes (Phase 38)

### Added
- **SHIPS layer: tankers and cargo ships with their last 24 hours.** It comes from the same AIS listen as the sanctioned-ship check, so it adds no connection.
  - The map shows arrows pointing along each ship's course: orange for tankers, blue for cargo ships. Each has a faint line for its last 24 hours, one point per collection run.
  - A ship's card shows its name, AIS type (and hazardous-cargo class), flag, IMO and MMSI, the destination the crew typed, speed and course, the length of its track, whether it is on a sanctions list, and any undersea cables within 20 km. It links to MarineTraffic for the live position.
  - Map search finds ships by name, IMO, MMSI or destination, and ships can be selected in links.
- **Coverage, measured with a 2-minute AIS probe:** North Sea about 2,900 ships, Baltic about 960, eastern Mediterranean about 100, Black Sea about 60, Korea 22, South China Sea 7. The Gulf, Red Sea and Taiwan Strait have none: aisstream.io's volunteers have no receivers there. The layer covers the Baltic, North Sea, Black Sea and eastern Mediterranean.
- **The sanctioned-ship check (and the cable watch) now also covers the Black Sea and eastern Mediterranean.**
- **LANES layer:** global commercial shipping lanes, major to minor (Benden 2022, georeferenced from the CIA ocean map, CC BY-SA 4.0). They show where traffic usually runs; they are not live.

### Notes
- A ship states its type every few minutes, so one 25-second listen sees the type of only some ships. The collector remembers types between runs, so the layer fills in over the first hours.
- Tracks join one point per run with straight lines; they are not the real path.
- The map shows at most 800 ships: watch-region seas first, tankers before cargo.
- Traffic is in its own document (`snapshots/ships`), read only while SHIPS is on.

## [0.74.1] — 2026-11-24 — AIS: give up on silent connections sooner

### Fixed
- The error logging added in v0.73.0 showed what actually happens: some aisstream.io connections are never confirmed and stay silent for the whole window ("did not confirm the subscription"), so the retry never got a chance. A connection not confirmed within 8 seconds is now abandoned, and a second one gets the rest of the window.

## [0.74.0] — 2026-11-24 — Watch areas (Phase 37)

### Added
- **Draw your own watch areas.** The new AREA tool on the GOC map draws a circle (click the centre, then the edge) or a polygon (click the corners, then FINISH). You then name it and choose:
  - whether records inside it alert you;
  - at what level;
  - for which categories;
  - whether to notify Discord.

  The owner and editors can draw, edit and delete areas; every member can see them. In demo mode they stay in your browser.
- **Alerts:** a new record with an exact position inside an area alerts through the normal inbox, cooldown and Discord path. That covers strikes, fires, aircraft, aircraft emergencies, ship sightings, cable flags and conflict events. Run logs never show area names.
- **WATCH layer and area card:** areas drawn dashed with their names. Clicking one shows records inside in the last 24 hours and 7 days, and what is inside right now on the loaded layers: military aircraft, emergencies, sanctioned ships, NGA warnings, GPS interference and GPS-loss points, UCDP events, bases, sites, cables and pipelines.
- **AREAS page** (in the navigation): every area with its alert and recent counts. Each area has its own page listing the records inside and everything inside it now, with a link that opens the map on it.
- Areas can be selected in map links.

### Security
- Firestore rules: a new `watchAreas` collection. Members can read it; the owner and editors write it, with the shape, size and alert fields checked. Saves must bump the version. Emulator tests cover it.

### Fixed before release
- Firestore cannot store nested arrays, so polygon corners are stored as `{lo, la}` objects. Without that, saving a polygon would have failed on the live site; the emulator test caught it.

### Notes
- Only records with exact coordinates are tested. A report placed only at a city or country is not "inside" an area.
- To reshape an area, delete it and draw it again.

## [0.73.0] — 2026-11-24 — AIS reliability and cable watch (Phase 36)

### Fixed
- **AIS failures.** The aisstream.io connection failed in 29 of the last 60 collection runs ("connection failed" 9–16 s into the 25-second listen), turning each run red. The listener now:
  - keeps what it heard when the stream drops after it started;
  - opens a second connection for the time left when the first fails early;
  - logs the close code or error detail.

  The source tolerates two failed listens in a row and fails on the third. In between, the map keeps the last sightings and shows how old they are, and the run log says what happened.

### Added
- **Sanctioned ships lingering near undersea cables and pipelines.** A sanctioned vessel heard on AIS within 2 km of a mapped line (see the CABLES layer) gets a record, exactly placed, naming the line and its operator, when it is:
  - moving under 4 knots, or
  - seen near the same line again 30 or more minutes later.

  Positions within 10 km of a known port are ignored. There is one record per ship, line and day. This is the pattern behind the 2023–2024 Baltic damage (Balticconnector, C-Lion 1, BCS East-West, Estlink 2).
- **Indicator** "EASTEUR sanctioned vessel lingering near undersea cable": experimental, weighted 0. The existing sanctioned-vessels indicator now counts sightings only (definition v2). Catalog v24.

### Notes
- AIS is sampled for about 25 seconds a run, so most slow passes are never heard, and most that are heard are innocent (waiting, drifting, slow steaming).
- Mapped routes are approximate.
- Ports in Finland, Sweden, Germany and Denmark are not in the site file, so anchorages near them are not excluded yet.

## [0.72.0] — 2026-11-23 — Corroboration (Phase 35)

### Added
- **Independent origins.** Stories count independent origins, not just outlets. Two outlets whose reports credit the same news agency (Reuters, AP, AFP, TASS, Xinhua, IRNA, Yonhap, KCNA, Anadolu and others) count as one origin, and so do reports with near-identical text: a reprinted wire story is not corroboration. The feed shows "N OUTLETS · 1 ORIGIN" and says which agency, and each story records when a second independent origin first reported it.
- **Alert follow-ups.** An alert that rests on a single media report is watched for 72 hours.
  - If an independent origin reports the same story in that time, WATCHTOWER raises a follow-up alert one level higher ("Corroborated: …"), naming the publishers. There is at most one follow-up per rule and story, and it is not held back by the rule's cooldown.
  - The original alert shows CORROBORATED.
  - If nothing independent arrives within 72 hours, the original shows UNCONFIRMED.
  - Alerts on official or sensor records are not watched.
- **UNCONFIRMED in the feed.** A media report that no independent origin has confirmed 48 hours later carries an UNCONFIRMED tag (on the GOC feed and region pages). Official and sensor records never do.

### Notes
- Corroboration makes a report likelier, not true. Feeds carry headlines and short summaries, so an agency credited only in the full article is missed.
- Unconfirmed reports are tagged, not hidden or faded (faded text would fail the contrast check).

## [0.71.0] — 2026-11-23 — Undersea cables, disputed areas, nuclear facilities, embassies (Phase 34)

### Added
- **CABLES layer.** Undersea telecom cables, power cables of 100 kV or more, and oil and gas pipelines in the watch-region seas, from OpenStreetMap: 197 lines. They include C-Lion 1 and BCS East-West (both cut in November 2024), Estlink 1 and 2, Balticconnector, Nord Stream, TurkStream, Blue Stream, SUMED and SEA-ME-WE segments.
  - Clicking a line shows its operator, voltage or substance, sanctioned ships seen within 20 km in the last 48 hours, and NGA warnings within 50 km.
  - A sanctioned ship's card now lists cables and pipelines within 20 km.
- **DISPUTED layer.** 99 disputed areas, breakaway regions, buffer zones and leased territories worldwide, from Natural Earth: the Korean DMZ and the islands under UN jurisdiction, the Golan Heights and the UNDOF zone, Abkhazia, South Ossetia, Transnistria, the Spratly and Paracel Islands, Kashmir and more. Each card says who administers the area and who claims it.
- **Other nuclear facilities and embassies** in the site file (INFRA layer), from Wikidata:
  - 20 nuclear facilities, including Natanz, Fordow, Arak, the Tehran Research Reactor, Yongbyon, Taechon, Negev (Dimona), Mayak, and research reactors in Poland, Jordan, Korea and the Philippines.
  - 112 embassies and consulates.
  - Both get the "activity near sites" checks: 10 km for nuclear facilities, as for plants, and 1 km for embassies. Embassies are matched by exact location only, never by name.
- Map search finds named cables, pipelines and disputed areas; links can select them.

### Notes
- **TeleGeography's cable map was not used.** Only its map images are freely licensed; the raw cable data is sold under a paid licence.
- OpenStreetMap routes are approximate, and coverage outside Europe is thin: the Gulf, Red Sea and Asian seas have few mapped cables.
- Natural Earth lags events: its Donetsk and Luhansk lines predate 2022, and Artsakh dissolved in 2024. These are not front lines.
- Only some embassies have a location on Wikidata, mostly consulates in Russia and Vietnam. Wikidata's "nuclear facility" class also includes a former test range (Kapustin Yar) and a contaminated lake (Karachay).
- Wikidata was limiting queries to one a minute during an outage; the builder now waits when told to.

## [0.70.1] — 2026-11-23 — Routing and DDoS rules fixed after the first live read

### Fixed
- **Route hijacks.** The first live read found over 100 high-confidence hijacks in a week. Most were between neighbouring networks in one country (Ukrainian ISP to Ukrainian ISP), usually misconfiguration.
  - Only hijacks across a border between two watch-region countries are now notable (for example a Russian network announcing Ukrainian addresses). The rest are routine: hidden from the feed by default, shown on the CYBER page with "show routine".
  - Leaks under 100 address blocks stay routine.
  - The region indicators count notable hijacks only.
- **DDoS.** Attack traffic is spiky: most days are near zero, with a few large days. Comparing a day with the median gave ratios in the thousands (3,113× for the UAE).
  - A day is now measured against the biggest day of the four weeks, and a surge is half that peak or more.
  - The panel shows the share of the peak, the peak day, and how many days had attack traffic.
- **The first run's records were rewritten, not deleted.** Its 265 routing records and 4 DDoS records were re-read once and rewritten under these rules (routine where they no longer qualify).

## [0.70.0] — 2026-11-23 — Routing and DDoS (Phase 33)

### Added
- **Route hijacks and leaks (CYBER page, panel C6, and the feed).** Every hour the collector reads Cloudflare Radar's route-hijack detections with confidence 8 or more out of 10, and its route-leak detections. It keeps those involving networks registered in watch-region countries; the United States is left out because its routing changes so often.
  - A hijack is a network announcing address blocks that belong to another, so their traffic can be diverted, intercepted or dropped.
  - A leak passes on routes it should not; it is usually a mistake. Leaks under 100 blocks are marked routine.
  - Each event becomes a record naming both networks and the address blocks.
- **DDoS levels (panel C7).** Once a day, for each watch-region country, the collector reads the network-layer attack traffic that Cloudflare saw aimed at targets there over the last 28 days.
  - Each country gets a 28-day line on its own scale.
  - Yesterday is compared with that country's usual level. A surge (3× the median and 3+ typical spreads above it) becomes a record.
- **Indicators per region** "route hijack" and "DDoS surge": experimental, weighted 0. Catalog v23.

### Notes
- These detections say what happened, not who did it. Hijacks are often misconfigurations.
- Cloudflare only sees attacks on networks it protects, so the DDoS lines are a sample, not a national total. Countries are not compared with each other.
- The endpoints follow Cloudflare's API reference. The first collection run with the token is the first live test.

## [0.69.0] — 2026-11-23 — GPS interference (Phase 32)

### Added
- **GPS interference layer (GPS button).** Once an hour the collector samples ten 250 nm circles over the watch regions: the Baltic, Gulf of Finland, Black Sea, Eastern Mediterranean, Iraq and the northern Gulf, Hormuz, the Red Sea, Korea, the Taiwan Strait and the South China Sea. It counts the aircraft reporting degraded GPS accuracy. The data is from adsb.lol, with adsb.fi used for any circle where adsb.lol fails.
  - **Degraded** means an ADS-B version 2 aircraft, flying at 1,000 ft or more, reporting position accuracy (NACp) below 8, about 93 m. An aircraft the network flags as having lost GPS that was working before also counts.
  - Each 1° square with 10 or more sightings in the last 24 hours is coloured by the share degraded: under 2%, 2–10%, or 10% or more.
  - Red rings mark the last good positions before aircraft lost GPS, where interference begins.
  - Dotted circles show what is sampled.
  - Clicking a square shows its counts, the lost-GPS points in it, and any NGA GPS-interference warnings within 500 km. It links to adsb.lol and to GPSJam for the same day, for comparison.
- **Records:** a region gets a record when a square there reaches high (10% or more, with at least 5 degraded sightings) in an hourly sample of the last 6 hours, and was not high over the 24 hours before. Records are made at most once a day per region, and only after a day of history, so areas jammed every day do not repeat.
- **Indicator** "GPS interference spreading", per region: elevated at one such record in 72 hours, triggered at three. It is experimental, weighted 0. Catalog v22.

### Notes
- First live sample (22:35Z, night in Europe): 378 aircraft in all ten circles, 10 of 257 counted sightings degraded, 6 aircraft flagged as having lost GPS near the southern Baltic. Squares fill in over the first day.
- The layer shows where aircraft see interference, not who causes it. A badly installed transponder can colour a quiet square, and hourly samples miss short episodes. Areas without receivers (Iran, much of Russia, open ocean) have no data.
- About 240 requests a day to adsb.lol, within its limit of 500 a day per address.

## [0.68.0] — 2026-11-23 — Map tools (Phase 31)

### Added
- **Shareable links.** The GOC address bar now holds the map position and zoom, the layers (and their time and operator filters, and imagery), the feed filters, the selected item and a ruler measurement. Reloading, bookmarking or sending the link brings the same view back. **LINK** copies it. Opening a link applies its layers to your saved layer settings.
- **The map reopens where you left it**, in this browser.
- **FIND ON MAP** searches what is loaded on the map, so it costs no reads: watch regions, bases, aircraft by callsign, registration, hex or type, sanctioned ships by name, IMO, MMSI or destination, US Navy areas and ship names, straits, infrastructure sites and 3,258 airports (loaded on first use). Picking a result flies there and opens its card; an airport gets a ring. Layers that are off are not searched, and the results say which.
- **RULER**: click two points for the great-circle distance in km and nautical miles, the bearing and the back bearing. A click on a marker measures from its exact position. Esc or DONE ends it; the measurement stays in the link.
- **PNG** saves the map with a header (time, layers, feed window, region, centre, ruler) and a footer (map and imagery credits, the link). Demo snapshots say DEMO DATA (SIMULATED). Cards and the legend are not in the image.

### Notes
- Distances use a spherical Earth, within about 0.5% of the true figure.
## [0.67.0] — 2026-11-23 — Alert feedback and scorecard (Phase 30)

### Added
- **Feedback on alerts.** In the inbox, the owner and editors can mark an alert *useful*, *irrelevant*, *false positive* or *wrong category*, with an optional note. Choosing the same verdict again clears it. Feedback does not acknowledge the alert. Alerts without a verdict show a [RATE] link.
- **Missed-incident log.** Log something WATCHTOWER missed, or caught hours late, with when it happened, regions, category, where you learned of it and a note.
- **SCORECARD tab** on the Alerts page, over the last 30 days:
  - share of alerts reviewed; useful and false-positive shares; how many WARNING and CRITICAL alerts were useful
  - the same per level and per rule, with the rule versions behind the alerts; a rule with 5+ reviews and under 30% useful is flagged NOISY
  - missed and late incidents, by region and category, with the median lateness
  - collector reliability over 7 days: runs, the share with every source answering, and the sources that failed most

  Every share shows how many it is out of, and the tab says when there are fewer than 20 reviewed alerts to judge from. In demo mode it shows labelled simulated numbers.
- New alerts record the indicator catalog version in force, next to the rule version.

### Security
- Firestore rules: alert updates may now also set or clear `feedback` (a known verdict, a note of at most 500 characters, a time). New `missedIncidents` collection: readable by members, written by the owner and editors, shape checked, saves must bump the version. Emulator tests cover both.

### Notes
- Opening the scorecard reads the alerts of the last 30 days (up to 1,000), the missed log, and about 170 collection-run documents.
- Older alerts have no catalog version.

## [0.66.1] — 2026-11-23 — Navigational warnings back; regional radio frequencies

### Fixed
- **Navigational warnings are back on the map.** NGA's portal has been down for maintenance since about 20 November, so the source failed on every run. NGA's maintenance page posts the warnings in force as plain-text files (NAVAREA IV and XII, HYDROLANT, HYDROPAC, HYDROARC). When the API fails, the collector now reads those instead. The map legend then says so and gives the time the list was in force: 21 Nov 22:45Z in the first read, with 413 warnings, 80 of the kinds mapped. Records link to the file they came from.
- **Warning records were all rejected.** Their positions (the centre of the warned area) were marked as region-level, which the validator does not allow with coordinates. They are now city-level. The first daily-file run had marked those warnings as seen; the source ignores that list once, so active warnings issued in the last week get recorded.
- The NGA source is no longer flagged as a known outage. If both the API and the daily files fail, the run shows red.
- **Ships hit in a "security incident"** (struck, on fire, sunk) are now classed as attacks on shipping, not "other". The first read has four such vessels in the Strait of Hormuz.

### Added
- **Regional frequencies.** The region radio panels now list the HF air traffic and VOLMET (aviation weather) families for:
  - **Middle East:** MID HF and MID VOLMET
  - **Red Sea:** Africa HF and Africa VOLMET
  - **Korea and Taiwan:** East Asia HF and West Pacific VOLMET
  - **South China Sea:** SEA-2 HF and Southeast Asia VOLMET

  Each entry links its source: the RadioReference and HFUnderground frequency lists. Taiwan also gets SEA-2.

### Notes
- The daily files are only as fresh as NGA makes them; they had not changed in about 36 hours when first read. Warnings issued after their in-force time are missing until NGA updates them or the portal returns. The API route is still untested against a live answer.
- Frequencies that a public source could not confirm (Middle East military, Iranian navy) are still left out.

## [0.66.0] — 2026-11-23 — Aircraft grouping and unusual hours (Phase 27, completed)

### Added
- **Groups.** Each check looks for 3 or more tankers, surveillance or command aircraft and bombers flying together (all above 10,000 ft, within 300 km of each other). It makes a record when no such group has been seen in that 3° square of the watch area in 30 days. The record names each aircraft and the spread, e.g. "3 strategic aircraft together — MIDEAST watch area: 1 tanker, 1 surveillance, 1 bomber". VIP transports are not counted.
- **Unusual hours.** For every watch area, each check notes how many notable aircraft (tankers, surveillance, bombers, transports, command posts, VIP transports) are airborne in that UTC hour. A record is made when 2 or more are up in an hour that had none on all but one of the last 14 days, with at least 12 of those days checked.
- Both feed each region's experimental "unusual aircraft movement" indicator (description updated, weight still 0), and SITREP lists them as "unusual grouping" and "unusual hour".

### Notes
- Both need history. Grouping has its own 14-day learning period from today, so it flags from about 2026-12-07; unusual hours needs 12 days of checks at each hour, so it starts flagging around 2026-12-05.
- Over the US, transports are left out of the hour counts, as for the other aircraft records. Aircraft below 1,000 ft are not counted, so aircraft parked at a base with transponders on do not count as flights.
- Likely false alarms: exercises, ferry flights (often in groups and at odd hours), and receiver coverage changing what can be seen.

## [0.65.0] — 2026-11-23 — Conflict-region radio (Phase 29)

### Added
- **Shortwave panel** on each region page, and on the RADIO page once a region is picked. It lists transmissions from the EiBi schedule:
  - **Aimed at the region**, e.g. foreign broadcasters' services in its languages.
  - **From stations in the region**, e.g. state broadcasters' foreign services.
  - **Military, numbers and other utility stations** in their own section: Russian channel markers, numbers stations, VOLMETs.

  By default only what the schedule lists for this hour is shown. Each row gives its times, days, language, origin or target and relay site. Each frequency opens the public receiver nearest the region, already tuned.
- **Local radio panel**: up to 8 internet radio stations per country in the region from the Radio Browser directory, news and talk first. Each links to the station's own page and stream.
- **Local radio on records.** An opened record with a country gets a LISTEN line with that country's top two stations.
- Two daily sources, `eibi-schedules` and `radio-browser-stations`. Neither makes records.

### Notes
- The radio data has its own document (`snapshots/radio`, about 380 KB), so the dashboard and map layers do not grow. It is read once per visit, only where a radio panel or LISTEN line needs it.
- A schedule is not a log. "On now" means listed for now; outages, frequency changes and jamming do not show. Station entries are community-submitted and can be wrong or dead.
- Short-range military radio near front lines (VHF/UHF, often encrypted) is out of reach and out of scope. Utility-station sections carry the same legal note as Phase 28.
- The unusual-aircraft grouping and odd-hours work moves to v0.66.

## [0.64.0] — 2026-11-22 — Radio listening links (Phase 28)

### Added
- **RADIO page** and a radio panel on each region page. Each panel is a hand-picked list of shortwave frequencies with what you would hear, the mode, best times and the sources it comes from:
  - US Air Force HF network (HFGCS)
  - Shannon VOLMET
  - North Atlantic oceanic air traffic
  - Maritime distress channels
  - For Eastern Europe, UVB-76 "The Buzzer" and "The Pip"

  Every frequency opens the nearest public receiver already tuned to it. The panel also lists the three nearest receivers, and where the sources give a day/night pair, it marks the frequency to try now.
- **Listen links on records.** An opened record with a location gets a LISTEN line:
  - Aircraft records: LiveATC for the nearest airport within 200 km.
  - Any record in the US: Broadcastify scanner feeds for the state.
  - Aircraft far out over the North Atlantic: oceanic HF on the nearest receiver.
  - UK points say why there is no air traffic control audio: UK law.
- **Receiver list source** `kiwisdr-receivers`: the public KiwiSDR list (about 850 online receivers), fetched once a day. It makes no records.
- An airport table (OurAirports, public domain, 3,258 airports). It loads only when a located record is opened.

### Notes
- WATCHTOWER only links. It never plays, records, transcribes or re-streams audio, and it never connects to a receiver. Receivers take 4–8 listeners each, so one may be busy.
- Each panel carries a legal note. Listening rules differ by country, and in the UK (Wireless Telegraphy Act 2006 s.48) only broadcasts such as VOLMET are allowed.
- Frequencies not confirmed by a public source (Russian Navy, NATO) are left out. Watch regions without a confirmed station of their own show the global list.
- The unusual-aircraft work planned as v0.64 (grouping, odd hours) moves to v0.65.

## [0.63.1] — 2026-11-22 — Event times

### Added
- **Exact times in the feed.** Each row shows the time next to its age (`14:32Z · 3h`; older rows show the day). The time is when the record says it happened, else when it was published, else when it was collected. Hovering says which, and gives all three.
- **When an emergency code came up.** Each check notes when it first saw an aircraft on 7500/7600/7700 and keeps that time while the aircraft stays on the code. If the previous check (no more than 75 minutes earlier) ran for that code and did not see it, the record says the code was set between the two checks. Otherwise it says the time it was set is not known. The time shows in the record's summary, as its "occurred" time, and on the map dot's hover.

### Notes
- adsb.lol does not say when a crew set a code, so the best WATCHTOWER can do is a window of about 30 minutes between checks. Emergencies already on a code before this release show the earlier check as first seen and give no window.

## [0.63.0] — 2026-11-22 — Unusual aircraft movement (Phase 27)

### Added
- **Holds.** The aircraft collector keeps each tanker's, surveillance or command aircraft's, bomber's and VIP transport's last 4 hours of positions. An aircraft that stays within 60 km for an hour or more (three 30-minute samples) above 10,000 ft is holding. A record is made when no aircraft of that kind has held in that 1° square in 30 days.
- **First appearances.** A record is made when an aircraft type is seen in a watch area for the first time in 30 days (tankers, surveillance, bombers, airlift, command posts, VIP transports; airlift not in the US).
- **Learning period.** Nothing is flagged until the memory is 14 days old (from 6 Dec 2026), because before that every hold and type would look new. The map legend's aircraft section says when flagging starts.
- **Indicator** "unusual aircraft movement" per region: experimental, weight 0, ELEVATED at 1 record in 72 h, TRIGGERED at 3.
- The SITREP lists these records under Significant developments ("unusual hold", "first appearance").

### Notes
- The records do not carry `aircraftClass`, so the tanker/surveillance/bomber and airlift volume indicators do not count them twice.
- Positions are stored as short text per aircraft (Firestore cannot store arrays inside arrays). Memory older than 60 days is dropped.
- Limits: a 30-minute sample misses short orbits; only aircraft that broadcast are seen.

## [0.62.0] — 2026-11-22 — Aircraft in the SITREP

### Changed
- **A single aircraft is no longer a significant development.** The SITREP listed every tanker, transport or surveillance sighting cited by an active air indicator. Now only exceptional aircraft are listed one by one: bombers, airborne command posts (E-6B, E-4B) and government VIP transports.
- **Heavy air activity is one line.** When an air indicator (strategic air or airlift, per region) is ELEVATED or TRIGGERED, the SITREP gives one line with the aircraft count and the ELEVATED threshold from the usual level, citing the sightings behind it.
- Aircraft sightings are no longer listed under "Conflicting or unverified reports": they are sensor readings, not claims to corroborate.

## [0.61.1] — 2026-11-22

### Fixed
- The GOC map toolbar (GRID, AREAS, BASES …) ran past the map and under the intelligence feed on 1920 px screens. Panel header buttons now wrap onto a second line when they do not fit, at every width.

## [0.61.0] — 2026-11-22 — Time filters for map layers

### Added
- **CONFLICT time filter** on the GOC map: last 30 days (the whole monthly release), or the last 14, 7 or 3 days. UCDP runs about a month behind, so the days are counted back from the newest day in the release, not from today (a window from today would always be empty). The legend shows the dates on screen and "N of M" when a filter is on.
- **NAVWARN age filter**: any age, or issued within 30 days, 7 days or 48 hours. Warnings without an issue date are hidden when a limit is set; the legend says which limit is on.
- **30D** button on the intelligence feed's time window (feed records and their map dots).
- Both map choices are remembered in this browser with the other map settings.

### Fixed
- `vite.config.ts` read the security headers from `firebase.json` as a single site; since the address move `hosting` is a list, which stopped tests and the preview server from starting. It now takes the app site's headers.

## [0.60.0] — 2026-11-22 — Several people (Phase 26)

### Address
- The site moved to **https://watchtower-hq.web.app** (a second Firebase Hosting site in the same project; `watchtower.web.app` and `watchtower-ops.web.app` are reserved by other projects). The old address answers with a permanent redirect that keeps the path. The new address is an authorised sign-in domain; everyone signs in once there (sign-ins are kept per address). Discord briefs link to the new address.

### Added
- **Roles.** Anyone can sign in with Google; they wait (role *pending*, no access) until the owner approves them as a **viewer** (sees everything, keeps a personal watchlist) or an **editor** (also edits incident dossiers and acknowledges or dismisses alerts). Alert rules and people stay with the **owner** (the existing `owner` claim). The owner can also remove access (*blocked*) or forget an entry.
- **USERS page** (owner only): who has signed in, when they were last seen, and buttons to set each person's role. A waiting person's screen opens the dashboard by itself once approved.
- Each person's role on the Settings page.

### Changed
- Firestore rules: collected data, alerts, alert rules (read) and dossiers (read) open to viewers and editors; dossier writes and alert triage to editors; a new `members` collection that only the owner lists or changes. Every role is checked by the rules, not just hidden in the app (6 new emulator tests).
- Edit controls are hidden or disabled for roles that cannot use them (alert rules, ACK / DISMISS, new / edit / delete dossier, + DOSSIER).
- The collector reads up to 50 watchlists (was 10) and raises alerts only from the owner's and editors' lists, so a viewer can never post to the shared Discord channel.

### Limits
- Rules look up the person's role on each request: one extra Firestore read per query, well inside the free quota for a handful of people.
- Until the owner signs in once on this version, the owner's watchlist is recognised by having no member document.
- Emails and names in `members` are visible only to the owner and to each person for their own account.


## [0.59.0] — 2026-11-22 — Navigational warnings, aircraft emergencies, conflict events (Phase 25)

### Added
- **Navigational warnings** (source `nga-msi`): the U.S. NGA's active broadcast warnings to shipping (NAVAREA IV/XII, HYDROLANT, HYDROPAC). Kept: missile and rocket firings, live firing, military exercises, GPS interference, piracy, mines and cable work, each with the warned area parsed from the text. A record when a warning first appears; hollow rings and dashed areas on the map (NAVWARN toggle). A warning counts for every watch region any point of its area falls in.
- **Aircraft emergencies** (source `adsb-emergencies`): aircraft squawking 7500 (hijack code), 7600 (radio failure) or 7700 (emergency), from adsb.lol. Red markers with the callsign and code (with the AIR toggle). Military aircraft, 7500s and emergencies in a watch region abroad show in the feed; other civil emergencies (mostly medical or technical diversions) are routine and hidden by default.
- **Conflict events** (source `ucdp-ged`): the Uppsala Conflict Data Program's monthly candidate release — coded incidents of organised violence with sides, place and deaths. Watch-region events located to a province or better on the map (CONFLICT toggle; colour = state-based, non-state or one-sided, size = deaths) and one record per region per month with its totals. October 2026 at release: 269 events and 6,237 deaths in Eastern Europe, 638 and 2,122 in the Middle East, 463 and 2,059 around the Red Sea.
- Map legend sections for the three layers.

### Changed
- Panel headers wrap (buttons on their own scrolling line) below wide-desktop width, not only on phones: the map now has 17 layer buttons.

### Limits
- **NGA's portal was under maintenance at release** (HTTP 503 to every client: an outage, not blocking). The adapter follows the documented field layout and is tested on invented samples, but not yet on a live answer; the source shows as failing until the portal returns.
- UCDP candidate data are preliminary and about a month behind: a picture of last month, not today. The US watch area also covers northern Mexico, so the US region only counts events UCDP codes in the United States.
- A source can be marked with a **known outage** (`knownOutage` in the registry): it still shows as failing in source health, but no longer turns the whole collection run red. NGA is marked so while its portal is under maintenance.
- Emergency codes are set by crews and not verified; 7500 is often a mis-set transponder. One check per 30-minute run, so short emergencies are missed.


## [0.58.0] — 2026-11-22 — Phone layout

### Changed
- **Panel headers** wrap on phones: the title keeps its own line and the buttons move to a second line that scrolls sideways (the map's 15 layer buttons no longer squeeze the title into three lines).
- **Map legend** starts closed on phones, where it covered most of the map; tap LEGEND to open it.
- **Indicators** table fits a phone screen: window, since, last triggered and weight move into each row's details, and the baseline cell wraps.
- **Sources** table fits a phone screen: priority, source (with its organisation), status and link; method, authentication, polling, feasibility and last success move into the row details.
- The **meters region grid** and the **censorship grid** keep the region or country column pinned while the other columns scroll sideways.
- **Touch screens:** buttons and selects are at least 24 px tall, and text fields use 16 px text so iPhones no longer zoom in when a field is tapped.
- Diagnostics rows use a narrower label column on phones (no sideways scroll).


## [0.57.1] — 2026-11-22

### Fixed
- **Indicator baselines no longer count time before a source existed as quiet history.** The engine assumed every source back-filled 30 days on its first run. Live-only sources (aircraft positions, satellite fire detections, the media-volume count) cannot, so their "history" was empty and any activity looked very unusual — under the old ratio rule too. A source now counts as back-filled only when its records reach back before its first run, and history starts at its earliest record. At release this leaves 1 of the 64 baseline indicators with a full 28-day history (CISA's exploited-vulnerability catalog); the rest use their fixed thresholds and say "Baseline not applied" until about 2026-12-21.
- Ukraine front and air-attack readings quote the usual level (median) the score is measured from, not the mean.
- Unusual readings: indicators that measure the same thing as a meter (airlift and strategic aircraft, media volume, connectivity, KEV) count in the meter's group, so one movement counts once.


## [0.57.0] — 2026-11-22 — Anomaly detection (Phase 24)

### Added
- **How unusual is it?** A shared anomaly module (`shared/domain/anomaly.ts`) measures each reading's distance from its usual level in units of that series' own typical spread (median and median absolute deviation of earlier periods, with a floor for the natural randomness of counts). 2+ is unusual, 3+ very unusual; −2 or less is an unusual drop (only for series that are normally busy). Steady rises or falls are found with the Mann–Kendall trend test.
- **Unusual readings** meter for each region (METERS, UNUSUAL column): how many independent kinds of measurement are unusual at the same time — spikes, drops and trends from the region's meters, and indicators scoring 2+. Several unrelated things moving together is rarer than one.
- Ukraine front intensity and air attacks show a **10-day trend**; a steady rise lifts them to at least GUARDED.
- Indicators page: the baseline column shows the usual count, its typical spread and the current score.

### Changed
- **Indicators with a baseline (64)** set their thresholds from earlier windows' median + 2 typical spreads (ELEVATED) and + 3 (TRIGGERED) instead of 2–3× the mean. A burst weeks ago no longer raises the bar, and small counts are judged by their natural randomness. Catalog v20.
- **Usual-level meters** (air surge, buildup vs noise, the reporting drop in information blackout, cyber, Pentagon after-hours, rising actors) are levelled by how unusual the count is once the typical spread is known; the "N× usual" figure is still shown. Cyber is raised to at least ELEVATED by an unusual week of warnings.
- Ukraine front and air-attack meters are scored against the spread of the previous 14 days or nights instead of a plain ratio.

### Limits
- Scores need history. Records began on 2026-11-20, so meter scores switch on with the 14-day baselines (about 2026-12-04); indicators use back-filled publication dates and score sooner. The cut-offs (2 and 3) are conventions, not yet backtested. Unusual is not the same as dangerous: holidays, a source outage or one big story can all move readings.


## [0.56.0] — 2026-11-22 — Internet censorship (Phase 23)

### Added
- **OONI censorship measurements** (source `ooni`): whether WhatsApp, Telegram, Signal, YouTube, Instagram, X/Twitter and Facebook are reachable in 12 watch-region countries (Russia, Belarus, Ukraine, Iran, Iraq, Syria, Yemen, Egypt, Saudi Arabia, Turkey, China, Vietnam), from volunteers' tests. Two countries are read per run (each about every three hours) to stay within the API's fair use.
- **Internet censorship grid** on the CYBER page (C5): blocked (50%+ of tests failed in 2 days), partial (20–50%), ok or no data, with a NEW tag when a service is at least 25 points worse than the 14 days before.
- A record when a service **becomes** blocked ("OONI: Telegram looks blocked in Iraq — 100% of 52 tests failed (usually 27%)"); new blocks raise the region's **information blackout** meter (2 each, max 4).

### Not done
- **UKMTO maritime incidents**: the UKMTO incident list is public and under the Open Government Licence, but its data host answers command-line tools and refuses Node requests (HTTP 403 bot protection). WATCHTOWER does not work around bot protection; the work is parked on a local branch pending UKMTO's permission or a feed.

### Limits
- Failures can come from network faults as well as blocking; China, Syria and Yemen have few tests. OONI data is CC BY-NC-SA 4.0 (non-commercial, attribution, same licence for derived data).


## [0.55.0] — 2026-11-22 — Overnight air attacks on Ukraine (Phase 22)

### Added
- **Air attack tracker** (source `ua-air-force`): the Ukrainian Air Force's morning report as published in English by Ukrinform — drones and missiles launched (ballistic separately), shot down or suppressed, hit and debris locations. Figures and a link only. Back-fills about two weeks.
- **Overnight air attacks** section in the Ukraine front panel (Eastern Europe page): last night's figures with the share shot down, a 21-night trend and a table of the last 7 nights.
- **Air attacks on Ukraine** meter (METERS topic monitors, Eastern Europe): last night's launches against the previous 14 nights (1.2× LOW … 3× HIGH); 40+ missiles in a night is ELEVATED and 80+ HIGH on its own.
- A record per night ("Overnight attack on Ukraine (night to 20 Nov): 404 drones, 84 missiles; 380 drones, 82 missiles shot down or suppressed").
- The Ukrinform article reader now includes list items (weapon lists are bulleted).

### Limits
- Ukraine's own figures (one side); counts are parsed from text (headline figures preferred; dates and model numbers such as S-400 ignored) and are approximate. Some nights give no missile count, and nights whose report is titled differently are missed (four of the 14 back-filled nights at release).


## [0.54.0] — 2026-11-22 — Layers in their own document

### Changed
- **Map and page layers are stored in their own document** (`snapshots/layers`): aircraft, fleet, chokepoints, sanctioned ships, displacement, base activity, prediction markets, infrastructure, actors, power outages, FAA layers, radiation, space weather, CYBER and Ukraine front data (about 145 kB). They no longer count toward the dashboard document's 900 kB budget, so the feed keeps its full 700 most recent records instead of the ~570 it had shrunk to. The website reads both documents (one extra read per load) and still accepts older snapshots with layers inline. The run log shows both sizes.


## [0.53.1] — 2026-11-22

### Fixed
- Territorial claims are taken from news headlines only: a Polymarket question ("Will Russia capture … ?") had been listed as a Russian claim.


## [0.53.0] — 2026-11-22 — Ukraine front (Phase 21)

### Added
- **Ukraine front panel** on the Eastern Europe page: the General Staff of the Armed Forces of Ukraine's daily update — combat engagements, airstrikes, guided bombs, kamikaze drones, shelling — with a 21-day trend; a table of attacks per front sector (Pokrovsk, Kostiantynivka, Lyman, Huliaipole …) against each sector's 7-day average with a 14-day sparkline and the settlements named; the sectors with no Russian offensive action; "today so far" from the evening update; and **territorial claims in headlines** (Russian and Ukrainian, labelled by side, 14 days).
- Sources `ua-general-staff` (the General Staff's updates as reported in English by Ukrinform — the General Staff's own site refuses automated requests; figures and settlement names are kept, not the article text; first runs back-fill about two weeks) and `ukrinform-war` (Ukrinform war news).
- **Ukraine front intensity** meter (METERS topic monitors, Eastern Europe): the latest full day's engagements against the previous 14 days (1.1× LOW … 2× HIGH), the busiest sectors and those well above their recent mean.
- A daily record per full day ("Ukraine General Staff, 20 Nov: 203 combat engagements — most in Pokrovsk 26, …").

### Limits
- Activity figures are Ukraine's own (one side); per-sector counts are parsed from text and approximate. Claims come from headlines and are not verified.
- No front lines or areas of control yet: DeepStateMap's API needs a key (requested 2026-11-22); ISW's geodata needs ISW's written consent; TASS and the Russian MoD refuse automated access; ISW's site sits behind a bot challenge and is not read.


## [0.52.1] — 2026-11-22 — Routine records toggle

### Changed
- **IODA connectivity drops outside every watch region are hidden from the GOC feed and map by default** (46 of 47 at release: Nigeria, DR Congo, US Virgin Islands …; IODA states no cause). IODA outages inside a watch region, and Cloudflare outages with a stated cause, always show.
- The AIRCRAFT toggle became **ROUTINE HIDDEN (n)**, covering routine aircraft sightings and these outages (its tooltip gives both counts). Picking either source in the source filter shows all of its records. Nothing is deleted; the CYBER page still lists all disruptions.


## [0.52.0] — 2026-11-22 — Quieter GOC feed

### Changed
- **Routine military-aircraft sightings are hidden from the GOC feed and map by default** (about 35 a day: tankers, airlift and surveillance aircraft on ADS-B). A new **AIRCRAFT HIDDEN (n)** toggle next to OFF-TOPIC shows them; they also show when the aircraft source is selected in the source filter. Bombers and command or VIP aircraft (E-4B, E-6B, SAM/Air Force One callsigns) always show. Nothing is deleted: the sightings still feed the air-surge meters, region pages and alerts, and live positions stay on the AIR layer.


## [0.51.1] — 2026-11-22

### Fixed
- The KEV collector now reads the whole catalog once when its 30-day list is missing (the first run after v0.51.0 got "not modified" and left the CYBER table empty), and EPSS retries on the next run when there was nothing to score.


## [0.51.0] — 2026-11-22 — CYBER page (Phase 20)

### Added
- **CYBER page** (`/cyber`, new nav tab): a summary strip (exploited vulnerabilities in 30 days, ransomware-linked, EPSS ≥ 50%, CISA alerts, ongoing disruptions), the cyber meter, and four panels:
  - **Known exploited vulnerabilities (C1)** — everything added to CISA's KEV catalog in 30 days (from the catalog itself, so nothing is lost to feed trimming): CVE (linked to NVD), product and weakness, ransomware link, FIRST EPSS score and percentile, federal due date.
  - **CISA alerts and advisories (C2)** — 30 days; routine ICS, medical-device and KEV-announcement items hidden behind a toggle.
  - **National cyber agencies (C3)** — UK NCSC (news and threat reports), Canadian Centre for Cyber Security (alerts; routine vendor-patch advisories left out), JPCERT/CC, CERT-UA (Ukraine; English titles fetched once per new article).
  - **Internet disruptions (C4)** — Cloudflare Radar (with its stated cause) and IODA, 7 days.
- New sources `ncsc-uk`, `cccs-canada`, `jpcert`, `cert-ua` (cyber records in the feed under Global cybersecurity; CERT-UA also Eastern Europe) and `first-epss` (scores for the KEV entries of the last 30 days, every 6 hours).
- The feed parser reads RSS 1.0 (RDF) feeds; the RSS adapter can add fixed regions to every item.

### Limits
- CERT-UA publishes its public articles about monthly (latest 15 Apr 2026 at release), mostly in Ukrainian.
- EPSS is a model score; for KEV entries (already exploited) it ranks how widely exploitation is expected.
- Ransomware victim tracking (ransomware.live) needs a free key under its terms and is not used yet.


## [0.50.1] — 2026-11-21

### Fixed
- The space weather meter showed "data as of 2d ago" because it used the time of NASA's model run; it now shows when the feeds were last read.


## [0.50.0] — 2026-11-21 — CME detector and space weather (Phase 19)

### Added
- **NASA DONKI** (source `nasa-donki`, every 2 hours, via api.nasa.gov with the existing api.data.gov key as a header): CME analyses and WSA-Enlil model runs from the last 14 days. A CME with a predicted Earth arrival becomes a record ("CME expected to reach Earth ~23/11 00:00 UTC (glancing blow), model Kp 2–4"); a revised arrival 6+ hours away is a new record. Observed geomagnetic storms are recorded with their G level.
- **NOAA SWPC** (source `noaa-swpc`, every run): the official R/S/G scales now and for three days, the planetary K-index, and watches, warnings and alerts. Records for G2+, R3+ or S2+ messages, a K-index of 6+, or a watch naming a CME.
- **Space weather meter** (METERS topic monitors): the highest of the current G scale (G1 LOW … G4+ HIGH), R3+/S2+ events, NOAA's three-day G forecast (one step lower) and any CME due at Earth within 72 hours (the G level of NASA's model Kp).
- **Space weather panel** (METERS, M10): scales now, the three-day outlook, Kp, CMEs heading for Earth with model Kp and speed, and notable NOAA messages.
- Predicted CME arrivals appear on the METERS 30-day calendar.

### Limits
- Arrival times are model predictions, usually within about ±7 hours; a CME's strength depends on its magnetic field, which is known only when it arrives.
- Without the api.data.gov key the collector falls back to NASA's shared DEMO_KEY, which has a low hourly limit per IP address.


## [0.49.0] — 2026-11-21 — Radiation detection (Phase 18)

### Added
- **Three official gamma dose-rate networks**, each station judged against its own usual level (a running average of its normal readings; raised readings never move it):
  - `bfs-odl` — Germany, Federal Office for Radiation Protection, ~1,550 stations reporting, hourly (open data, dl-de/by-2-0);
  - `stuk-radiation` — Finland, STUK via the FMI open data service, ~245 stations, 10-minute averages (CC BY 4.0); the closest open network to Russia's Leningrad and Kola plants;
  - `epa-radnet` — United States, 16 EPA RadNet monitors (Washington, Yaphank/Brookhaven, Boston, Atlanta, Jacksonville, Omaha, Colorado Springs, Carlsbad/WIPP, Idaho Falls/INL, Richland/Hanford, San Francisco, Los Angeles, San Diego, Honolulu, Fairbanks, San Juan), two read per run; a new monitor's usual level starts from its own previous two weeks.
- **Detection**: a station is *elevated* at 2× its usual level and at least +0.10 µSv/h, *high* at 0.5 µSv/h and at least +0.3 (or 1.0 µSv/h with no usual level yet). Raised stations within 100 km form a group; a record is made for a group of 3+, any high station, or any raised RadNet monitor (once per group per 6 hours).
- **RAD map layer** (GOC, on by default; also in SETTINGS): only stations above their usual level are drawn (amber elevated, red high), with their reading; legend lists the networks and station counts.
- **Radiation meter** (METERS topic monitors): high station 4, alerting group 3, other raised stations 0.5 (max 1); withheld while usual levels build.

### Fixed
- The map legend had grown taller than the map on smaller screens, pushing its LEGEND toggle out of reach; it is now capped to the map's height and scrolls.

### Limits
- Rain washes natural radon products to the ground and can double readings for a few hours, which is why single stations count for little.
- Germany and Finland are not watch regions: they are early warning for a release in Eastern Europe. Ukraine's own stations (SaveEcoBot API) need a key; the EU EURDEP network has no public live API.
- Usual levels for Germany and Finland build over the first day of runs.


## [0.48.0] — 2026-11-21 — Better FAA data (Phase 17)

### Added
- **Flight restriction shapes and times** (`faa-tfr`): VIP, security and special TFRs now carry their outline from the FAA TFR map service, start and end times (UTC), reason and altitude from each TFR's detail page (fetched once per TFR, 15 new ones per run). Record summaries include the times and reason. Record ids are unchanged.
- **FAA airport status** (source `faa-airport-status`, NAS Status public JSON, every run): ground stops, ground delay programs, arrival and departure delays and closures at US airports, at the FAA's own airport positions. Records only for ground stops and delay programs whose cause is not weather, traffic volume or runway work (e.g. "equipment / outage", security).
- **FAA notices for US flights abroad** (source `faa-airspace-notices`, the FAA's "Prohibitions, Restrictions and Notices" page, every 3 hours): SFARs and KICZ prohibition and advisory NOTAMs per country or sea area, tied to watch regions (Iran, Iraq, Syria, Saudi Arabia, Persian Gulf → Middle East; Russia, Ukraine, Belarus → Eastern Europe; Yemen, Somalia → Red Sea; North Korea → Korean Peninsula). A document that appears after tracking began becomes a record; those present at the start are standing notices.
- **FAA map layer** (GOC toggle FAA, on by default; also in SETTINGS): TFR outlines by type (VIP lime, security pink, special blue; solid while active, faint before they start, labelled when zoomed in) and airports with a ground stop (red), delay program (orange), delays (yellow) or closure (grey), white-ringed when the cause is not weather or volume. Legend section "FAA airspace".
- **Airspace meter for every region** (METERS column AIRSP): new FAA notices for the region in 14 days (3 each, max 6; standing bans listed, not scored), headlines about airspace closures, suspended flights, GPS jamming or no-fly zones (1 / 2–3 / 4+ publishers: 1 / 2 / 3); in the US, ground stops and delay programs not caused by weather or volume (2 each, max 4) and 8+ airports in ground stops at once (+3).

### Limits
- The TFR list, shapes and airport status are undocumented endpoints behind public FAA sites and may change. The NOTAM API (foreign airspace closures, danger areas, GPS interference) needs FAA credentials and is not used yet.
- FAA notices cover only what the US regulator tells US operators; other countries' aviation authorities are not read.


## [0.47.1] — 2026-11-21 — Snapshot size guard covers map layers

### Fixed
- The snapshot was trimmed to 900 kB **before** the map layers (aircraft, fleet, chokepoints, sanctioned ships, power outages …) were attached, so the stored document had grown to about 933 kB against Firestore's 1 MiB limit. It is now trimmed again just before it is written (oldest records left out first, logged as `SNAP`), so a large layer can no longer push it over.
- Power-outage county outlines are capped at about 40 kB in the snapshot (largest outages first), so a big storm stays within budget.


## [0.47.0] — 2026-11-21 — Power outages (Phase 16)

### Added
- **US power outages from ODIN** (source `odin-power-outages`): the Outage Data Initiative Nationwide (US Department of Energy / Oak Ridge National Laboratory) public API, no key. Every run reads customers without power by county from the utilities that report to ODIN (about 150–160, including CenterPoint, PacifiCorp, MidAmerican and Hawaiian Electric), with ODIN's own county outlines.
- **POWER map layer** on GOC (on by default; also in SETTINGS): counties with 50+ customers out shaded amber to red (50+, 1k+, 10k+, 100k+), labelled when zoomed in; legend shows the US total, states, shaded counties, age and the number of reporting utilities.
- **Records** in the feed, alerts and archive when a state reaches 25k, 100k, 250k, 500k or 1M customers out (once per state per day per step), region United States, no invented coordinates.
- **Power-outage meter for every region** (METERS column POWER, region pages): internet outages that Cloudflare attributes to power cuts (nationwide 3, regional 1, max 2), headlines about power cuts, blackouts or attacks on the power system from 1 / 2–3 / 4+ publishers (1 / 2 / 3), and in the US the largest state outage on ODIN (5k LOW, 25k GUARDED, 100k ELEVATED, 500k HIGH).

### Limits
- ODIN counts only the utilities that report to it, so US totals are a floor; it gives no causes, and no reliable per-state customer base, so no percentages are shown.
- Outside the US there is no free live outage feed; PowerOutage.us (paid, scraping barred) and ENTSO-E (token, unclear reuse terms) were not used.


## [0.46.1] — 2026-11-21 — Infrastructure drawn as squares

### Changed
- Critical infrastructure is now drawn as **squares** (coloured by type), so it no longer looks like the bases layer (dots for US installations, rings worldwide). Flagged sites are larger squares outlined in red. The legend shows the same shapes and labels the two sections "● Bases" and "■ Infrastructure".


## [0.46.0] — 2026-11-21 — Like-for-like comparisons (Phase 15 item 12)

### Changed
- **Usual levels compare like with like** (`usualLevel` in `shared/domain/meters/util.ts`): every UTC day a meter's window covers is matched with earlier whole days of the same kind — Saturdays with Saturdays, Mondays with Mondays, and holidays with holidays — and the expected count is the sum of those daily means, weighted by how much of each day the window covers. Holidays are left out of the weekday averages.
- Used by buildup vs noise (news and posture), air surge, the reporting drop in information blackout, cyber's usual week and Pentagon after-hours. Each meter card now says which comparison it used.
- **Holidays** (`shared/domain/holidays.ts`), computed by rule: US federal holidays on their actual date, Christmas Eve, Boxing Day, New Year's Eve, Good Friday and Easter Monday. Lunar-calendar holidays are not included.
- Holiday counts are kept by the collector for three years (`collectorState/holidayCounts`), because a run loads only about 45 days of records — so next year's Thanksgiving can be compared with this year's.

### Limits
- Needs 3 earlier days of each weekday in the window (about mid-December 2026) and 2 earlier holidays (from about New Year 2027); until then the plain average of all earlier days is used and the card says so — with a warning when a holiday falls in the window.
- Days are UTC days, so the first hours of a US holiday evening fall on the next UTC day.
- Different holidays are pooled (Thanksgiving with Christmas); a quiet holiday is compared with quiet holidays in general, not the same holiday a year earlier, until years of history exist.


## [0.45.0] — 2026-11-21 — Known dates ahead (Phase 15 item 11)

### Added
- **Curated known dates** (`shared/domain/knownDates.ts`, 27 entries): fixed national days and anniversaries for each watch region (e.g. 3 Jan Soleimani, 11 Feb Iranian Revolution, 24 Feb Russia's full-scale invasion, 15 Apr Day of the Sun, 9 May Victory Day, 20 May Taiwan inauguration, 27 Jul Korean armistice, 9 Sep DPRK founding, 7 Oct, 10 Oct Double Ten, 19 Nov Galaxy Leader seizure); regular exercises by the month they are usually held, marked approximate (Freedom Shield ~March, Balikatan ~April–May, Han Kuang ~July, Ulchi Freedom Shield ~August); and elections only once confirmed — Taiwan's local elections and nuclear-energy referendum on 28 November 2026 (Central Election Commission).
- Shown in the METERS 30-day calendar (tagged DATE), in a **Known dates ahead — 90 days** list under it, in a **Known dates ahead — 120 days** panel on each region page, and in a **Known dates (next 7 days)** section of the daily brief. Each date links to its Wikipedia article and says why it matters.
- Lunar-calendar dates (Ashura, Quds Day, Israeli Independence Day) move each year and are not listed; other elections whose dates were ambiguous were left out rather than guessed.


## [0.44.0] — 2026-11-21 — Missing regulars (Phase 15 item 8)

### Added
- **Missing regulars** meter (METERS topic monitors, lead/lag lab): a source that normally publishes every day — new items on 80% of days or more, learned from 7+ days of history and judged by when WATCHTOWER first collected each item — has published nothing for longer than 24 hours or three times its usual gap, whichever is longer, while it still loads. Sources that fail to load stay with source health (STALE, OFFLINE), so the two never overlap.
- The **daily brief** names quiet daily sources in its collector-health section ("… nothing new for 30 h (usually 8 a day) — reachable but quiet").
- Event-driven sources (earthquakes, sanctions, launches, outbreak reports) never qualify as daily, so they are not flagged.

### Limits
- Needs 7 days of history: shows BUILDING until about 2026-11-27.
- A quiet official feed can mean a holiday or a website change as well as a deliberate silence.


## [0.43.0] — 2026-11-21 — Source track record (Phase 15 item 7)

### Added
- **Source track record** panel on the METERS page (30 days, recomputed each run): for each news and official source, its leading reports (no other publisher had the story in the 48 hours before), how many another publisher carried within 48 hours, the same for strike and attack headlines, the median hours until pickup, and reports still pending (under 48 hours old).
- Matching is the story grouping or 3+ shared content words — stricter than the coverage-gap check — and reports published before collection began are not judged.
- The panel states plainly that a low rate is not a finding of error: exclusives, regional focus, official releases nobody re-reports and uncollected outlets all lower it.

### Changed
- Generic words (war, end, government, president, minister…) no longer count toward matching headlines, for both coverage gaps and the track record: an IRGC drone headline had matched an unrelated US funding headline through "end" and "war".

### Checked against the real records of 2026-11-21 (judged as if three days later)
BBC 5 of 19 leading reports carried by others, Military Times 2 of 7, NPR 1 of 5, UN 1 of 5, Al Jazeera 0 of 21. Al Jazeera's shared stories had been carried by the BBC first (so its versions were following, not leading); its leading reports covered Gulf, African and Israeli-politics stories the other collected outlets did not carry.


## [0.42.0] — 2026-11-21 — Who's first (Phase 15 item 6)

### Added
- **Who's first** panel on the METERS page (30 days, recomputed each run):
  - **News outlets**: in every story carried by two or more publishers, who published first, how often each outlet was first, and its median delay in hours when it was not.
  - **Sensors and official sources against the news**: earthquakes (USGS M5.5+), internet outages (Cloudflare, IODA), disaster alerts (GDACS orange/red) and UK travel-advice updates in hours; DPRK launches (Yonhap), WHO outbreak reports, sanctions designations and US advisory changes in whole days, because those sources give a date or a fixed hour rather than the real time. Each record is paired with the first news report of the same kind about the same country within 48 hours.

### Changed
- **Story grouping is much faster**: each headline's topic and place words are now computed once per run instead of for every comparison (the gazetteer scan made grouping grow with the square of the input). 3,210 headlines now group in under a second; 214 took about a second before. This also speeds up "What changed", corroboration and coverage gaps.

### Limits
- Feed publication times, collected every 30 minutes: differences under an hour are noise. Pairs are matched by kind of event and country, so some will be coincidences.


## [0.41.0] — 2026-11-21 — Coverage gaps (Phase 15 item 5)

### Added
- **Coverage gaps** per region (METERS grid column GAPS; region strips): stories about the region reported by only one side over 72 hours — Al Jazeera; BBC; US media (NPR, Defense News, Military Times); official sources (UN News, war.gov, UK MOD, IAEA, Air Force, Marines) — that one side ran 2+ times or that are strike reports, while another side had 3+ reports about the region. The detail lists each possible gap with which sides did not carry it, and how many reports each side published.
- Says plainly when only one side reported on the region, or when no side reported enough to assess gaps.

### Checked against the real records of 2026-11-21
The first version flagged five false gaps: the same events told in different words ("Russian missiles hit Poland" on Al Jazeera, "Russian missile hits Poland…" on the BBC; "Kerch Bridge" vs "Crimean Bridge"). A second, looser match now treats a story as covered when another side has a report sharing two content words. Over 10 days of data the remaining possible gaps were plausible: Al Jazeera's two reports on the Saudi-led coalition intercepting Houthi missiles, the BBC's report of Kuwait repelling an Iranian attack, UN News on children killed in Yemen.


## [0.40.0] — 2026-11-21 — People and groups (Phase 15 item 4)

### Added
- **Tracked people and groups** (`shared/domain/actors.ts`, 42 entries, names and spellings only — no titles): Hamas, Hezbollah, IRGC/Quds Force, Houthis/Ansar Allah, al-Shabaab, Wagner/Africa Corps, PLA, China Coast Guard, Netanyahu, Khamenei, Putin, Zelensky, Kim Jong Un, Xi Jinping, Trump, Hegseth and others, each tied to its regions. Counted in record titles and summaries per day (14 days), 24 h / 72 h / 7 d; RISING when 72-hour mentions are 3× the usual level (5+), after 14 days of history.
- **New names**: candidate proper names in sentence-case headlines (BBC, Al Jazeera, UN News, NPR, Defense News, Military Times), minus places, institutions and tracked names, compared with every name seen since tracking began (collector-only registry `collectorState/nameRegistry`, up to 30,000 names). Shown after 2 headlines within 7 days of first appearance. The first run learns the names already in the news without flagging them.
- **People and groups** meter per region (METERS grid column ACTORS; region strips; lead/lag lab), a **People and groups** panel on the METERS page and region pages (counts and a 14-day line per name; new names with a sample headline), and a **New names in the news** section in the daily brief.

### Tuned against the real headlines of 2026-11-21
Names stop at punctuation and possessives ("Steve Rosenberg: Historic …", "India’s Manipur"); phrases containing place words ("Crimean Bridge") and generic capitalised phrases ("Weekly Full Episode", "Coast Guard", "Iron Curtain") are dropped. From 20 raw candidates to 3 real names (Jensen Huang, Gianni Infantino, Steve Rosenberg).


## [0.39.0] — 2026-11-21 — Language temperature (Phase 15 item 3)

### Added
- **Language temperature** per region (METERS grid column TONE, region strips, lead/lag lab): the tone of the region's news headlines over 72 hours, −100 (calming) to +100 (escalating), with a day-by-day breakdown for 7 days, the most frequent listed words, and the hottest and calmest headlines as evidence.
- **Open word lists** in `shared/domain/language.ts`: 24 escalation and 12 de-escalation entries with weights (e.g. airstrike, invasion, mobilisation 2; strike, attack, interception 1; warns, troops 0.5; ceasefire, peace deal 2; talks 1; summit 0.5). A de-escalation word next to a failure word ("ceasefire collapses", "talks stall", "deadlock") counts as escalation.
- Compared with the region's usual temperature once 14 days of history exist; with fewer than 5 headlines the level is capped at GUARDED.

### Tuned against the real headlines of 2026-11-21
Removed false hits: "attack" as an adjective (attack drones), unit and product names ("bomb wings"), weapons named as topics ("missile shortages", now weight 0.5), "deployment" outside military use, "gun down" matched as "downs", "weapon release" read as a prisoner release, and a battlefield retreat read as de-escalation. Added "missiles hit …" as an act. Readings then: Middle East +39, Red Sea +50 (3 headlines, capped), Eastern Europe +17, US +5.


## [0.38.0] — 2026-11-21 — Infrastructure proximity (Phase 15 item 2)

### Added
- **Critical infrastructure dataset** (`public/data/infrastructure.json`, built by `scripts/build-infrastructure.ts`): 941 sites in the watch-region countries — 40 nuclear plants, 458 power plants of 500 MW+, 38 oil refineries, 191 dams, 214 ports.
  - WRI Global Power Plant Database v1.3.0 (CC BY 4.0, data to 2021): plants of 500 MW+ and all nuclear plants.
  - Wikidata (CC0): all nuclear plants and oil refineries; dams and ports with an English Wikipedia article. Wikidata nuclear plants within 5 km of a WRI plant are merged (e.g. Zaporizhzhia / Zaporozhye); Barakah (UAE) comes from Wikidata. Crimea follows the internationally recognised border.
- **Proximity check** (collector, every run, about 0.1 s): records in 72 hours that are near a site — a new fire cluster or an exactly located military record within 10 km of a nuclear plant or 5 km of others (aircraft positions excluded) — or that name it with its type ("Zaporizhzhia nuclear plant", "Port of Odesa"; bare place names never count).
- **Map:** INFRA toggle (off by default) shows all sites by type; flagged sites are always shown, ringed red and labelled. Click any site for a card (fuel and capacity, sources and licences, Wikipedia/OpenStreetMap, matching records).
- **Infrastructure proximity** meter per region (METERS grid column INFRA; region strips; lead/lag lab).

### Limits
- Wikidata misses some major sites (Abqaiq, Kharg Island terminal, Tuapse and Abadan refineries); WRI data stops in 2021 and may include closed plants.
- A fire near an industrial site can be routine (flares, field burning); new-cluster filtering removes standing flares only.


## [0.37.0] — 2026-11-21 — Prediction markets (Phase 15 item 1)

### Added
- Source **polymarket**: odds on geopolitics questions that name a watch region, read about hourly through Polymarket's public, documented Gamma API (no key). Only traded questions (event volume $100k+, market $25k+), one open market per event, up to 40; the US region is never assigned from a market. 36 questions at release (Israel–Iran ceasefire, China–Taiwan, Strait of Hormuz traffic, NATO–Russia, Russia–Ukraine ceasefire, Iranian leadership…).
- A record when a market moves 15 points or more in 24 hours (feeds "What changed", alerts and the watchlist).
- **Prediction markets** meter (largest 24-hour move; in the lead/lag lab) and a **Prediction markets** panel on the METERS page and on region pages (odds, 24-hour change, 14-day line, link to the market). Every view says these are betting odds, not WATCHTOWER's assessment.

### Checked before building
- Polymarket: Terms of Use forbid scraping the website with robots and restrict API data for professional trading firms and market-data resellers; WATCHTOWER uses only the API and is neither.
- Kalshi: not used — its developer agreement forbids storing API data except for your own trading on Kalshi.
- Metaculus: not used for now — its API now requires an account token.


## [0.36.0] — 2026-11-21 — Pentagon after-hours index

### Added
- **Pentagon after-hours** meter (METERS page, US region strip, lead/lag lab): a stand-in for the "Pentagon pizza" idea using real signals of night-time work, 22:00–06:00 US Eastern (daylight saving handled):
  - US defence news posted at night — war.gov, Air Force and Marines, the only US defence feeds whose timestamps carry a real time of day (checked against stored records; the others are stamped at fixed hours);
  - US airborne command posts (E-6B Mercury; E-4B Nightwatch by its 1973–75 serials) and government VIP transports (SAM, SPAR, VENUS, EXEC, AF1/AF2 callsigns) seen on ADS-B at night.
  Each is compared with its usual level over 72 hours; a part counts only with 2 or more night items; withheld until 14 days of history (VIP flights from this release, so their baseline starts 2026-11-21).
- Military aircraft source: command posts and VIP transports are now recorded (with `aircraftRole`), including over the US where routine airlift is skipped. They keep class `other`, so tanker, ISR and airlift indicators and meters do not count them.

### Why not pizza
Google Maps "popular times" — the data behind PizzINT and the Pentagon Pizza Report — has no API, and scraping it breaches Google's terms. The Signal Lab research record for the pizza index now points to this meter.


## [0.35.0] — 2026-11-21 — Meters and monitors (Phase 14)

### Added
- **21 meters and monitors** computed by the collector every run (see [docs/METERS.md](METERS.md)): escalation ladder, evacuation risk and buildup vs noise per region; air surge, naval presence, maritime risk per chokepoint, sanctions pressure, arms flow, Washington attention, diplomatic temperature, strategic weapons, information blackout, economic stress, humanitarian strain, homeland board and cyber weather; days-since counters; a 30-day calendar; corroboration and visibility per region; and a lead/lag lab.
- **METERS page** (new module): region grid, topic monitors, counters, calendar, and a detail view with each meter's parts, evidence, limits and a sparkline of recent runs. **Meters strip** on every region page. **Lead/lag lab** in Signal Lab.
- Meters are stored in `snapshots/meters` (one extra read per dashboard load); a collector-only long history (`collectorState/meterHistory`, 3-hourly, 120 days) feeds the lead/lag lab.
- Launch Library 2: scheduled military launches in the next 30 days are kept for the calendar (same request as before).

### Limits
- Meters that compare against a usual level show BUILDING until 14 days of records exist (around 2026-12-04).
- No meter is a probability of conflict or attack; each shows its evidence and data date.


## [0.34.0] — 2026-11-21 — Watchlist

### Added
- **Watchlist** (Settings → Watchlist): up to 100 people, units, bases or terms, each with up to 5 other spellings. Stored per user at `watchlists/{uid}` (demo mode: this browser only).
- **Highlights:** feed records that name a watchlist item (whole words, title or summary) get an amber edge and a **WATCH: term** tag, on the GOC and region pages. Short all-capital terms (IRGC, PLA) match only in capitals.
- **Alerts:** items set to alert raise one alert per new matching record (chosen level), stored with the other alerts and sent to Discord when a webhook is configured, at most one message an hour per item. Records collected before the item was added never alert.
- Firestore rules: `watchlists/{uid}` readable and writable only by the owner for their own uid; top-level shape and 100-item cap enforced; every save must bump `version` by 1. The collector validates each item and reports an invalid list instead of using it.

### Limits
- Matching is by spelling, not meaning: a name shared by different people or places matches all of them; add other spellings for transliterations.
- Alerts need the collector run after the item is added; matches among older records are highlighted but never alerted.


## [0.33.0] — 2026-11-21 — Activity near bases

### Added
- **Base activity** (collector, every run): for all 3,606 installations on the map, the records this week that name the installation or lie within 50 km of it, against its usual week over up to four earlier weeks of loaded history. About 20 ms per run.
- **Unusual** = at least 3 records from 2+ sources and 3× the usual week. No flags until 21 days of history exist (1.2 days at release, so flags start around Dec. 11); until then the card says the usual level is not yet known.
- Map: amber ring on installations with unusual activity; legend entry with the count (or "building baseline").
- Installation card: **Activity — last 7 days** block (records, how matched, sources, usual level, UNUSUAL tag).

### Changed
- Installation name matching (card and activity): a short name that is only a country or city is no longer used ("Kuwait" for Kuwait Naval Base, "Los Angeles" for Los Angeles Air Force Base), and a site named only after a place ("Pentagon", "West Bank") is matched by location, not name.

### Limits
- Location matches count only military, unrest, aviation, maritime, diplomatic and cyber records; weather warnings, earthquakes, fire detections and disaster declarations near a base are left out.
- A name match is a mention, not an event at the base. Bases that are often in the news have a high usual level, so they are flagged only on a real jump.


## [0.32.0] — 2026-11-21 — What changed

### Added
- **What changed — last 24 h** panel on every region page: indicators that changed state (with from → to and direction), stories whose first report is in the last 24 hours (multi-publisher first), and notable official warnings. The RAI change and record counts stay in the page header.
- GOC Regional Watch: a **24H** line per region (indicators up or down, new stories, warnings).
- Daily brief: new **Indicator changes (24 h)** section.
- Indicator evaluations now record `previousState` (null on a first evaluation), carried while the state is unchanged.

### Changed
- Embassy drawdowns (ordered or authorized departure, suspended operations) now count as notable official warnings in the brief.
- `isNotableWarning` and the news filter moved to `shared/domain/changes.ts`, shared by the brief and the new panels.

### Limits
- Built from the data already loaded (no extra reads): the newest ~700 records on the dashboard.
- Evaluations stored before this release have no previous state, so changes from before it show as "now ELEVATED" rather than from → to, and returns to NORMAL are not shown until the next real change.


## [0.31.0] — 2026-11-21 — Refugee and displacement figures

### Added
- Source 41, **UNHCR Refugee Data Finder** (official API, no key), once a day: four tables (this year and last, by country of origin and of asylum), 32 watch-region countries.
- Region pages: **Displacement — UNHCR** panel with people who fled abroad, internally displaced people (IDPs) and refugees hosted, per country, with the change against the previous year when 5% or more. Countries with no figures are named (Taiwan).
- Context only: no records or indicators, since the figures change twice a year.

### Real data at release (2026 mid-year vs 2025)
- Lebanon IDPs 64,000 → 431,000; refugees hosted 535,000 → 892,000.
- Ukraine: 5.2 million refugees abroad, 3.9 million IDPs. Sudan is outside the watch regions.


## [0.30.0] — 2026-11-21 — Economic stress: currencies and oil

### Added
- Source 39, **exchange rates** (fawazahmed0/exchange-api, CC0): 28 watch-region currencies against the dollar, every 6 hours, compared with 7 and 30 days earlier. A record when a floating currency loses 5% in a week or 10% in a month, or a pegged one 2%; one per currency per week. jsDelivr with the Cloudflare Pages mirror as fallback.
- Source 40, **EIA crude oil spot prices** (Brent, WTI), using the existing api.data.gov key (CONGRESS_API_KEY) in a header. A record on a 10% move in 7 days or 20% in 30 days.
- Catalog v19 (166 indicators): **currency stress** for the seven geographic regions (weight 1) and an experimental **oil price spike** (rises only; weight 0).
- Condition field `metadata.direction`.

### Real data at release
- No watch currency crossed a threshold (largest: shekel 3.9% weaker in 7 days, rial 5.6% in 30 days).
- Brent $92.94 on Nov. 17, down 22% in 30 days (recorded; not counted by the spike indicator).


## [0.29.0] — 2026-11-21 — WHO outbreak reports

### Added
- Source 38, **WHO Disease Outbreak News** (official API; the old RSS returns 404). Every 3 hours; 45 days back-filled (10 reports).
- Countries from the report title ("Disease - Country, Country and Country"; UN-style names such as "the Russian Federation" handled). High-consequence pathogens are flagged in the title: Ebola, Marburg, Lassa, CCHF, Nipah, MERS/SARS, novel and avian influenza, plague, anthrax, hantavirus, and clusters of unknown cause.
- Catalog v18 (158 indicators): **WHO outbreak report** for the seven geographic regions (1 = elevated, 2 in 30 days = triggered; weight 1).


## [0.28.0] — 2026-11-21 — Military space launches

### Added
- Source 37, **Launch Library 2** (The Space Devs, free, no key): completed orbital launches whose mission is "Government/Top Secret", whose operator is military (e.g. Russian Space Forces, South Korea's Agency for Defense Development, IRGC), or that come from North Korea or Iran. Every 3 hours; 30 days back-filled (8 launches).
- Owner country = launch site's country, except Baikonur (Kazakhstan) = Russia. Records belong to that country's region (US launches to the United States region; China is in no watch region).
- Catalog v17 (151 indicators): **North Korean space launch** (high), **Iranian space launch**, and an experimental **global military launch tempo**.


## [0.27.0] — 2026-11-21 — Satellite imagery

### Added
- **IMAGERY** control on the GOC map (off by default): NASA GIBS daily global mosaics under the map labels and all WATCHTOWER overlays.
  - True colour, VIIRS NOAA-20 (~375 m) and MODIS Terra (~250 m), any day; defaults to yesterday, since today's mosaic is still being filled in.
  - Night lights, VIIRS NOAA-20 day/night band, any day; and the **Black Marble 2016** baseline of normal night lights for comparison.
- The legend names the product and day, with its limits (clouds, swath gaps, moonlight), and credits NASA EOSDIS GIBS.
- Security policy: `gibs.earthdata.nasa.gov` allowed for images and tile requests.

### Notes
- Suomi-NPP products are no longer served (404 on 2026-11-21); NOAA-20 is used. Imagery is loaded by the browser only when turned on; the collector does not use it.


## [0.26.0] — 2026-11-21 — Congress

### Added
- Source 36, **Congress.gov** (free api.data.gov key, `CONGRESS_API_KEY` secret, sent in a header): war-powers and use-of-force resolutions, arms-sale and nuclear-cooperation disapprovals, NDAA actions, and hearings of the armed services, intelligence, foreign affairs/relations and homeland security committees. Every 2 hours; one record per measure and latest action (introduction, committee step, floor vote); 30 days back-filled.
- Catalog v16 (148 indicators): **Congress war-powers action** (weight 2) and **Congress security attention** (experimental) for the six foreign regions.
- Skipped as NOT CONFIGURED until the key is set.


## [0.25.0] — 2026-11-21 — Federal Register

### Added
- Source 35, the **Federal Register API** (free, no key): security- and foreign-policy executive orders and presidential documents, **new or terminated national emergencies**, Commerce (BIS) **export-control rules**, and State Department **terrorist designations and revocations**. Three small queries every 2 hours; 30 days back-filled.
- Skipped: commemorative proclamations, routine annual continuations of national emergencies, unrelated orders, and OFAC notices (the sanctions lists cover them). Countries from the title and abstract.
- Catalog v15 (136 indicators): **US national emergency declared** (weight 2, high) and **US executive actions** (experimental) for the six foreign regions.

### Fixed during testing (real data)
- "Era of Super Intelligence" (an AI order) matched on "intelligence"; a procedural State notice mentioning designations was counted as one.


## [0.24.0] — 2026-11-21 — DoD contract awards

### Added
- Source 34, **DoD daily contract announcements** (war.gov; every award of $7.5 million or more, about 11 a business day). The RSS is read every run with a conditional request; each new day's page once.
- Each award is parsed for service, contractor (or "N companies (multiple-award)"), amount, purpose, contract number, munitions, and Foreign Military Sales customers. Amounts of IDIQ, "maximum" and not-to-exceed awards are labelled **ceiling**.
- Only notable awards become records: **$1 billion or more**, **munitions of $100 million or more**, and **any FMS award to a watch-region partner** (tagged to the partner's region). In 10 real days: 92 awards, 6 records.
- Catalog v14 (124 indicators), experimental: **munitions and missile contract awards** (US) and **US arms-sale contract awards** per foreign region.

### Fixed during testing (real data)
- "Missile Range instrument" ships were counted as munitions; multiple-award ceilings were not labelled; "for fiscal 2027 … production" was taken as the purpose.


## [0.23.0] — 2026-11-21 — US embassy drawdowns

### Added
- The State Department advisory adapter now reads each advisory's **embassy posture**: ordered or authorized departure of US government staff, and suspended embassy operations ("lifted" / "ended" / "resumed" wording counts as none).
- When a reissued advisory adds or lifts one of these, a separate record is created, e.g. "Iraq: ORDERED DEPARTURE of US government staff — State Department travel advisory (Level 4)". Advisory records also carry `departure` and `operationsSuspended`.
- Catalog v13 (117 indicators): **US embassy drawdown** for the six foreign watch regions (30 days; weight 3, high).
- On 2026-11-21 the advisories state an ordered departure for Belarus, and suspended operations for Yemen, Sudan, Afghanistan, Russia and Belarus. These standing conditions are the baseline; only changes are recorded.

### Checked and not used
- US embassy sites (*.usembassy.gov, including their security-alert RSS) refuse all scripted requests (CloudFront 403 "Technical Difficulties", for curl too).


## [0.22.0] — 2026-11-21 — North Korean launches and nuclear tests

### Added
- Source 33, **Yonhap News Agency** (English all-news RSS): headlines reporting that North Korea fired missiles, rockets or a satellite, or conducted a nuclear test. One record per kind and Korea day, rewritten as the URGENT / LEAD / LD versions of the story arrive. Forecasts and warnings ("may fire", "preparing") are excluded.
- Catalog v12 (111 indicators): **North Korean missile launch** (1 launch day = elevated, 2 in a week = triggered; weight 2, high) and **North Korean nuclear test reported** (30 days; weight 3, high). The USGS explosion-typed seismic indicator remains the independent check for a test.

### Checked and not used
- Japan Ministry of Defense notices are the best official source (times, apogee, range, EEZ), but the site’s Cloudflare protection challenges scripted clients; getting around it would mean evading bot protection. The CNS North Korea missile database and CTBTO are behind the same kind of challenge; South Korea’s JCS has no feed.

### Limits
- Yonhap is a news agency, usually citing South Korea’s Joint Chiefs of Staff; first reports change. The feed holds about two days, so there is no history before 2026-11-21.


## [0.21.0] — 2026-11-21 — UN Security Council

### Added
- Source 32, **UN Security Council**: every meeting (verbatim record or closed-meeting communiqué) and adopted resolution from the **UN Digital Library** (MARC XML), and failed drafts and vetoes from the **UN press-release RSS**. Read every 2 hours.
- Meetings are tagged to countries from the UN catalogue's own subject terms and the agenda (UN names such as "Iran (Islamic Republic of)" and "Territories occupied by Israel" mapped).
- Resolutions show the tally and who voted against or abstained (e.g. Haiti GSF, 12-0-3: China, Pakistan and Russia abstained).
- Catalog v11 (109 indicators): **Security Council attention** (meetings above the 28-day baseline) and **draft fails or is vetoed** (30 days, weight 2, high) for the six foreign watch regions.

### Limits
- The Security Council website refuses scripted requests (bot challenge), so the programme of work and "emergency meeting" labels are not available. Meetings are catalogued 1–3 days late. Vetoes are read from press-release titles; the feed holds only the latest 10 items, so a check every 2 hours is needed to keep up.


## [0.20.0] — 2026-11-21 — Sanctioned vessels on AIS (Baltic and North Sea)

### Added
- Source 31, **sanctioned vessels on AIS**: each collection run listens to aisstream.io for 25 seconds over the Baltic Sea (incl. the Gulf of Finland) and the North Sea + Channel, while the other sources are collected, so the run is not longer.
- Ships are matched against the vessels on the OFAC, EU and UK sanctions lists: by **IMO** from the ship's own identity message (permanent; survives re-flagging, and the MMSI is then remembered) or, for OFAC entries, by **MMSI** (dropped when the ship's identity message shows a different IMO, i.e. a reassigned MMSI).
- **SANCTIONED** map layer on the GOC: pink ship icons for sightings in the last 48 hours (faded after 6 hours); the card shows the lists, programmes, match basis, broadcast name, speed, course and destination.
- Records: one per vessel, area and day. Catalog v10 (97 indicators): **sanctioned vessels in the Baltic** (Eastern Europe, experimental).
- Adapters can read other sources' saved state (the sanctions lists' vessel identifiers).

### Limits
- Only ships with AIS on, near volunteer receivers, during the 25-second window. Identity messages come every ~6 minutes, so IMO matches build up over several runs.


## [0.19.0] — 2026-11-21 — Sanctions (OFAC, EU, UK)

### Added
- Sources 28–30: the **US OFAC SDN list**, the **EU consolidated financial sanctions list** and the **UK Sanctions List** (official XML files, 20–30 MB each). OFAC is checked every run with a conditional request; the UK every 6 hours; the EU once a day (its file takes over a minute to generate).
- New designations are found by comparing each list with its previous copy. EU and UK entries carry designation dates, so their first run back-filled 30 days; OFAC entries have no dates, so its first run only stores a baseline.
- Records: one per list, day and target country, e.g. "UK sanctions: 20 new designations targeting Russia — 11 vessels, 9 entities". The target country comes from the sanctions programme; for thematic programmes (terrorism, cyber, human rights) the wording is "linked to …", from addresses and nationality. Vessel flags are never used (flags of convenience).
- Sanctioned vessels with identifiers are kept for item 4b: OFAC 1,570 (840 with MMSI), UK 693 (IMO), EU 41 (IMO).
- Catalog v9 (96 indicators): **new sanctions designations** (against a 28-day baseline) and **large sanctions package** (25+ in one batch) for the six foreign watch regions.
- Adapters can raise the download size and time limits per request (official files up to 64 MB).

### Limits
- Removals from the lists are not recorded. A designation is a legal measure, not proof of the conduct alleged.


## [0.18.0] — 2026-11-21 — Chokepoint traffic (IMF PortWatch)

### Added
- Source 27, **IMF PortWatch daily chokepoint transits** for the Strait of Hormuz, Bab el-Mandeb, Suez Canal, Bosporus, Taiwan Strait and Malacca Strait. One small query a day; the 2025 averages and chokepoint points monthly.
- Status per chokepoint from the last 7 days: **reduced** (under 70% of the 2025 average), **severely reduced** (under 40%), or **sudden drop** (40% below the previous four weeks).
- **STRAITS** map layer on the GOC: a diamond per chokepoint coloured by status and labelled with the change. The card has a 90-day trend against the 2025 average, with hover for daily counts.
- Records weekly while a chokepoint is disrupted, and once when it returns to normal.
- Catalog v8 (84 indicators): **chokepoint traffic reduced** (weight 1) and **severely reduced or falling fast** (weight 3) for the Middle East (Hormuz), Red Sea (Bab el-Mandeb), Eastern Europe (Bosporus) and Taiwan Strait.
- First run (2026-11-21): Hormuz severely reduced (2.3 ships a day vs 85.5 in 2025, −97%), Bosporus reduced (48.6 vs 92.4, −47%).

### Decided
- aisstream.io was evaluated with a real key and rejected: no coverage at any of the five chokepoints (see the source registry). The probe was removed.
- IMF terms prohibit automated bulk download without permission. The owner chose to use PortWatch anyway, with a minimal footprint and attribution; recorded in the source registry.


## [0.17.1] — 2026-11-21 — Aircraft regions by country and open water

### Fixed (found on live data)
- Aircraft records were assigned to a watch region whenever the position fell inside the region's box, and the boxes also cover neighbouring countries: an Italian C-27J over Slovakia was recorded as Eastern Europe. An aircraft now counts for a region only when it is over one of the region's countries, or over open water inside the box. Over any other country it is not recorded.
- Borders for every non-watch country added (`collector/geo/other-countries.json`, Natural Earth 1:50m, public domain, built by `scripts/build-other-countries.ts`). Somaliland counts with Somalia.
- The one stored record affected was corrected in place by `scripts/retag-aircraft.ts`, with a note; nothing was deleted.

### Limits
- Over US coastal waters an aircraft does not count for the United States region (US borders only).


## [0.17.0] — 2026-11-21 — US Navy fleet (USNI News)

### Added
- Source 26, the **USNI News Fleet and Marine Tracker** (weekly), read from the main USNI News feed, which carries the full text. Each tracker is parsed into named areas ("Arabian Sea", "Sasebo, Japan") and the ships listed in them.
- **FLEET** map layer on the GOC: a ship marker with a wide faint halo at each named area's reference point, brighter where a carrier or big-deck amphibious ship is listed, labelled with hull numbers. The card lists the ships, the tracker date and its age, and links to the article. Areas too vague to place ("Japan", "Pacific Ocean") are not drawn.
- Records when a carrier or big-deck amphibious ship appears in a new area compared with the previous tracker (about one to five a week).
- Catalog v7 (76 indicators): **US carrier or big-deck arrival** for the Middle East, Red Sea, Eastern Europe, South China Sea, Taiwan Strait and Korean Peninsula (21-day window; 1 = elevated, 2 = triggered; weight 2).
- Feed parser: reads RSS `content:encoded`.

### Limits
- Weekly and approximate: positions are up to a week old, by named area only. Some weeks are missing from the feeds. Submarines and most auxiliaries are not listed.


## [0.16.0] — 2026-11-21 — Military aircraft (ADS-B)

### Added
- Source 25, **military aircraft on ADS-B** (adsb.lol, ODbL; falls back to adsb.fi). Each collection run takes a snapshot of every aircraft the network flags as military, about 40 to 90 with a position worldwide.
- **AIR** map layer on the GOC: plane icons pointing along their track, coloured by class (tanker, surveillance/command, bomber, airlift, fighter, helicopter, other). Callsigns from regional zoom. A card shows callsign, type, altitude, speed, position age and a link to the live track. Positions older than 90 minutes are not drawn.
- Records for tankers, surveillance/command aircraft, bombers and airlift inside the watch areas: one per aircraft, area and day. Airlift is not recorded for the US, where it is constant.
- Catalog v6 (70 indicators), all experimental (weight 0): tanker/surveillance/bomber activity per region, and airlift activity per region except the US, each against a 14-day baseline.

### Limits
- Only aircraft that broadcast ADS-B are seen; many military flights do not. Coverage is thin over the Gulf, Red Sea and Taiwan Strait.
- KC-46, KC-10, A330 MRTT and E-4B share airliner type codes, so they show as "other".


## [0.15.1] — 2026-11-21 — Filter bases by operating country

### Added
- Operator filter next to BASES on the GOC map: all operators, or one country (each listed with its count, largest first). DoD sites count as US. Where Wikidata records no operator, the host country is assumed and the card says so. Former states (Soviet Union, Yugoslavia) are not listed. BASES off still hides every base. The choice is saved per device.
- Installation card: OPERATOR COUNTRY line.


## [0.15.0] — 2026-11-21 — Military installations worldwide

### Added
- 2,775 current military installations outside the US from Wikidata (CC0), drawn as rings coloured by who operates them: US-operated abroad (94 sites, e.g. Ramstein, Kadena), other foreign-operated (e.g. Russia at Khmeimim and Tartus), national or not recorded. On the GOC map and the region pages.
- Installation card for worldwide sites: type, host country, operators (may include former), Wikipedia/Wikidata/OpenStreetMap links, related records.
- `scripts/build-installations-world.ts` (one query per class; the endpoint times out on a single query).

### Changed
- Installation markers fade when zoomed out. Short-name matching now uses the host country (was US-only), and knows international base names ("Air Base", "RAF").


## [0.14.0] — 2026-11-21 — Military installations (United States)

### Added
- BASES map layer: 831 US military installations from the DoD MIRTA dataset (2024, CC BY 4.0), coloured by branch, faded when inactive, labelled when zoomed in. Also on the USA region page.
- Installation card: dataset facts, FAA flight restrictions and WATCHTOWER records that name it or lie within 50 km, each with the reason; Wikipedia and OpenStreetMap links.
- `scripts/build-installations.ts` rebuilds the data file from the official source.

### Fixed (found while checking real data)
- Short-name matching would have linked "Clear", "Hill", "March" and "Hawaii" to unrelated stories, and English "Norfolk" to Naval Station Norfolk. Short names now count only in US records, and common words, surnames and big-city names are excluded.


## [0.13.0] — 2026-11-21 — United States (domestic) watch

### Added
- Eighth watch region, United States (domestic): events inside the US, with emphasis on the military and homeland security. A bare "US" in a headline never counts; US places, US-based sources and US borders do. US bases abroad map to their host countries.
- 9 sources (24 total): FAA security/VIP flight restrictions, DHS NTAS, FEMA declarations, NWS Extreme alerts, Air Force and Marine Corps news, Military Times, Defense News, NPR National; BBC US & Canada feed.
- Catalog v5 (57 indicators): NTAS advisory, military-installation incident (2 independent sources to trigger), National Guard deployment, security flight-restriction burst, major disaster.
- Region page: a States panel for the US.

### Fixed (found on live data)
- A Central/South America trip and a US base in Japan (Kadena) were first counted as domestic.


## [0.12.0] — 2026-11-21 — Region pages

### Added
- REGIONS index and one page per watch region: RAI with 24 h change and score breakdown in RAI points, recent RAI runs, every region indicator, a 7-day map, latest relevant reports grouped as stories, countries and categories. Linked from the GOC watchlist and the `REGION <code>` command. No extra database reads.
- OPINION tag on opinion columns (feed and region pages); the daily brief already excludes them.


## [0.11.0] — 2026-11-21 — Daily brief

### Added
- Daily brief to Discord: RAI and 24 h change, active indicators, notable official warnings, top stories (multi-source first, opinion and off-topic excluded), collector health. Sent once a day at/after 11:00 UTC, with retries; deterministic and source-linked.
- Collect workflow: `send_brief` option for a manual test send; dashboard URL for links in Discord messages.
- Dry runs print the brief.


## [0.10.2] — 2026-11-21 — Relevant topics only

### Changed
- News items are now shown only when their headline is about a relevant topic: security, politics, law and rights, humanitarian, economy and energy, disasters. Previously only sport, entertainment and similar pieces were hidden. Watch regions do not decide relevance. 17 of 78 live news items were hidden on the first check.


## [0.10.1] — 2026-11-21 — Off-topic news hidden

### Added
- Sport, entertainment, arts, science and lifestyle news items are marked OFF-TOPIC and hidden by default in the feed, the map, the region report counts and SITREP. A feed toggle shows them, with the reason on each. Security stories, watch-region stories and classified topics are never hidden.


## [0.10.0] — 2026-11-21 — Stories

### Added
- Stories: the feed groups reports of the same event from different headline feeds into one entry. It shows the publishers, a corroboration label (1 publisher / N publishers / official included), the shared words that grouped them, and every report with its link. A STORIES ON/OFF toggle switches back to all items. Computed in the browser, so it costs no Firestore reads.
- Checked against live headlines: page-template groups from one official publisher, and place-name-only matches, were found and excluded.


## [0.9.4] — 2026-11-21 — Firestore read cost

### Fixed
- Each run re-read every event from the last 31 days (up to 2,000, and truncated beyond that). With 15 sources, hourly collection would have exceeded the Spark free tier of 50,000 reads/day within about 2–3 weeks, and the cap would have cut baselines short. The collector now keeps a day-bucket cache (`eventDays`): ~45 reads per steady run, measured on the emulator, with no cap.
- New-item checks read only ids outside the cache.

### Added
- Each run logs its Firestore document reads.

### Changed
- Collection every 30 minutes (external scheduler at :00 and :30); GitHub fallback every 6 hours at minute 15.


## [0.9.3] — 2026-11-21 — Health check fixes

### Fixed
- GitHub's schedule skipped five hourly collections in a row. Collect can now be started hourly by an external scheduler (workflow_dispatch with `trigger: schedule`); GitHub's cron is a 4-hourly fallback.
- IODA: outages seen only on the Google Transparency Report signal are no longer imported (multi-day false "outages" in Finland and Norfolk Island).
- Outage and fire-cluster titles include their start date, so repeated events for one country are distinguishable.


## [0.9.2] — 2026-11-20 — Cloudflare Radar live

### Fixed
- First live Radar run (15 outages): 8 had no location because network-scoped outages keep their country in the network details; 3 of those were attributed to military action. Countries now come from both places.
- Links to Cloudflare's internal tracker are replaced by the public Outage Center page.

### Added
- Revisable sources: a source can declare that it edits items after publication. Changed records are rewritten in place, keeping the original `collectedAt` and adding `metadata.revisedAt`. Cloudflare Radar uses this.


## [0.9.1] — 2026-11-20 — FIRMS live; country check

### Fixed
- First live FIRMS run (12,373 detections → 15 new clusters): 9 "Korea" clusters were in north-east China, plus one each in Sudan and Turkey, because watch areas are rectangles. Clusters are now kept only inside the region's own countries (Natural Earth 1:50m borders, collector-only), and carry a country code. The 15 stored records were re-tagged in place, with a correction note; none deleted.


## [0.9.0] — 2026-11-21 — Free-key sources

### Added
- NASA FIRMS adapter: new satellite fire clusters (novelty filter removes gas flares and continuing fires).
- Cloudflare Radar adapter: analyst-annotated internet outages with an attributed cause.
- Catalog v4 (48 indicators): attributed shutdown or military-action outage per region; experimental new-fire-cluster volume.
- Secret registry: API keys come only from the environment and are redacted from errors and logs. Sources without a key are skipped as NOT CONFIGURED.

### Rejected
- ACLED: no API on personal accounts; the EULA excludes this kind of dashboard use.


## [0.8.0] — 2026-11-20 — Source expansion

### Added
- 10 collectors (13 total): UK FCDO travel advice, USGS earthquakes, GDACS, IODA internet outages, U.S. DoD news, UK MOD, IAEA, UN News, BBC World (4 feeds), Al Jazeera.
- Generic RSS/Atom adapter; headline gazetteer and keyword topic classifier, with the basis recorded on every record; `general` news category.
- First exact-coordinate records on the map (USGS, GDACS).
- Indicator catalog v3 (36 indicators): FCDO updates and IODA connectivity drops per region, Korea non-earthquake seismic events, experimental media conflict-reporting volume.
- `collector/inspect.ts`: shows how live items would be tagged, without writing anything.

### Changed
- The dashboard snapshot holds 700 events (was 400). Summaries in the snapshot are cut to 280 characters; full text stays in the archive.

### Fixed
- Atom summaries in XHTML form (GOV.UK) were read as empty.

## [0.7.0] — 2026-11-20 — Phase 7: Refinement & deployment

### Added
- Deployed to Firebase Hosting (https://watchtower-b9b2a.web.app) with CSP, HSTS, Permissions-Policy, COOP and cache headers.
- Playwright end-to-end suite: 57 tests (every module, key flows, mobile, CSP violations, axe WCAG A/AA). Runs in CI.
- Skip-to-content link; module error boundary; one-time reload when a chunk from an older deploy is missing.

### Changed
- Route modules are code-split: first-load JavaScript falls from 469 KB to 285 KB (144 KB to 91 KB gzipped).
- `fg-dim` and `inactive` text colours lightened to meet WCAG AA contrast (4.6:1 or better).

### Security
- SITREP and dossier Markdown exports collapse and escape source text, and say that quoted source text is data, not instructions. This guards against prompt injection from feed content when an export is pasted into an AI assistant.


## [0.6.0] — 2026-11-20 — Phase 6: Advanced analysis

### Added
- SITREP generator: deterministic, eight sections, source-linked, backfill separated, limitations; Markdown "Export Intelligence Context".
- Historical Operations Replay: hindsight-safe (collectedAt ≤ T), re-runs the indicator engine per frame, LATE tags, hidden-by-default hindsight panel with later outcomes.
- Signal Lab: record-volume and RAI-history charts, backtesting against dossier outcomes (lead times, misses, false alarms, co-activation, data sufficiency), experimental research records.
- Collector writes one `raiHistory` point per run; owner-read-only security rule and test.
- Catalog v2: research metadata for experimental signals; new experimental "State Dept advisory tempo (global)".
- Bounded archive service with read counts and truncation reporting.

### Fixed (found during verification)
- Replay and backtest windows rounded the end down to the hour, excluding the most recent collection.
- Charts scaled text with the container; they now draw at real pixel width.


## [0.5.0] — 2026-11-20 — Phase 5: Incident dossiers

### Added
- Incident model (`shared/domain/incidents/`): denormalized evidence records, operator assessments, notes, linked dossiers, attached indicators; full validation.
- Three-clock timeline (occurred / published / collected) with flagged fallbacks and reporting/collection lags.
- Deterministic, explainable related-record suggestions.
- Markdown evidence-packet export with analytical caveats.
- UI: dossier index, dossier workspace (draft + save, discard, unsaved-changes guard, conflict reload), + DOSSIER on feed items.
- Security rules for `incidents`: owner-only, shape/size limits, `version` must increase by exactly 1, `createdAt` immutable; emulator tests.

### Fixed
- Suggestions no longer link records on advisory boilerplate ("Do Not Travel").


## [0.4.0] — 2026-11-20 — Phase 4: Alerting

### Added
- Alert rule model and validation (`shared/domain/alerts/`): event, indicator-state and RAI-crossing triggers; edge-based evaluation; first-look semantics for new rules; browser test mode.
- Collector alert stage: deterministic alert ids, write-before-notify, per-rule cooldown, one Discord message per rule per run, delivery outcome recorded, failures reported (exit 2).
- Discord delivery: strict webhook URL validation, markdown/mention neutralization, `allowed_mentions` empty, single 429 retry, URL never logged.
- UI: Alert Center (inbox with ack/dismiss, rules list, graphical rule builder with JSON mode and live validation), top-bar open-alert counter, alert delivery status in status strip and Diagnostics.
- Workflows: `DISCORD_WEBHOOK_URL` passed to Collect; new *Test alert delivery* workflow.
- Security rules for `alertRules` (shape-validated owner writes), `alerts` (ack/dismiss only), `collectorState` (hidden) with emulator tests.

### Fixed
- Relative ages no longer show "+<1m" for timestamps a few seconds ahead of a stale clock.


## [0.3.0] — 2026-11-20 — Phase 3: Indicator & Warning Engine

### Added
- Declarative condition language with allow-listed fields and own-property lookups (`shared/domain/indicators/conditions.ts`).
- Deterministic indicator evaluator with source-health gating (UNKNOWN / DATA_UNAVAILABLE), windows, distinct-source corroboration, baselines with history-sufficiency checks, evidence capture, and state continuity.
- Regional Activity Index v0: coverage, per-source cap (60%), severity weighting, bands, 24 h change from recorded history, full breakdown.
- Catalog v1 (16 indicators) built only on sources actually collected; Pentagon Pizza Index kept as experimental with NO DATA.
- Collector evaluates after every run (one events query feeds both evaluation and snapshot), logs transitions to `indicatorHistory`, supports `--evaluate-only`; snapshot schema v2.
- UI: Indicators page (thresholds, baselines, conditions, evidence links, experimental section, browser preview), RAI and breakdown in the watchlist, evidence tags in the feed, live indicator status.
- `firstSuccessAt` on source status.

### Fixed
- CISA "Adds N KEV to Catalog" announcements were counted as non-routine alerts, double-counting KEV evidence; now classified `kev-announcement` and excluded.
- Guidance documents (`/resources-tools/`) classified as `guidance` (routine).


## [0.2.0] — 2026-11-20 — Phase 2: live collection

### Added
- Collector (`collector/`) on Node 24 type-stripping: polite HTTP client, entity-safe RSS/Atom parser, RFC-822 date parser, sanitization, validation gate, content-hash idempotency.
- Adapters: State Dept travel advisories (level-change detection, FIPS→ISO mapping), CISA advisories, CISA KEV.
- Firestore store (Admin SDK) and in-memory store; dashboard snapshot (1 read per dashboard load).
- GitHub Actions workflows: hourly `Collect`, `CI`, and `Grant owner`.
- Browser: lazy-loaded Firebase SDK, Google sign-in with popup→redirect fallback, owner custom-claim gate, Firestore repository, auto-refresh, live source health, OVERDUE detection, real Diagnostics, feed badges (LEVEL ▲/▼, ROUTINE, RANSOMWARE).
- Firestore security rules (owner claim, read-only collected data) with emulator tests.
- Emulator workflow scripts: `emulators`, `collect:emulator`, `dev:emulator`, `grant-owner:emulator`.

### Verified
- Real sources → emulator: 2,034 items fetched and 75 imported; a second run imported 0 (30 duplicates suppressed, KEV returned 304).
- 69 unit/component tests and 6 rules tests pass; the production dependency audit is clean.

### Known limitations
- The production project is not connected yet (operator steps in DEPLOYMENT.md §2).
- `firebase-tools` (dev-only CLI) carries 13 moderate transitive advisories; none of it ships to the browser or the collector.

## [0.1.0] — 2026-11-20 — Phase 0 + Phase 1 (demo data)

### Added
- Vite 8 + React 19 + TypeScript (strict) + Tailwind CSS 4 project.
- Shared domain model: events (with `dataOrigin`, `sourceClass`, required `locationPrecision`), regions, sources, indicators, collection runs.
- Source registry with live feasibility probes for 18 candidate sources.
- Global Operations Center: regional watchlist, MapLibre world map (OpenFreeMap, recoloured), intelligence feed with provenance, filters, system status strip.
- Command console with autocomplete (`/` to focus).
- Source Directory, Diagnostics and Settings pages; retro effects with reduced-motion support.
- Clearly labelled demonstration dataset (29 fictional records).
- 31 unit / component tests.
- Documentation set and Firebase config scaffolding (rules, indexes, hosting).

### Known limitations
- No live collection, indicators, RAI or alerts yet; the UI labels each as not deployed.
- Map is not covered by automated tests (WebGL).
