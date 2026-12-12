---
name: add-source
description: Add a new data source to WATCHTOWER - a terms, licence and robots.txt gate first, then the domain module, collector adapter, validation, demo data, tests and docs. Use when the user asks for a new feed, dataset or source.
---

# Add a source

## Gate: may we use it? (before any code)

Delegate the evidence gathering to the `source-vetter` agent, or do it yourself for a quick case. Then decide yourself; the vetter's verdict is input, not approval.

Record for the user, with links and short quotes:

1. **Terms / licence**: commercial-use or attribution conditions (e.g. CC BY needs a credit line; CC BY-NC is fine because WATCHTOWER is non-commercial).
2. **robots.txt** for the exact path. A disallow is a hard stop.
3. **Access**: free, no key, or a free key the user must register for. $0 only.
4. **Rate limits / usage policy**: the read frequency that respects them.
5. **Bot protection**: a 403, Akamai drop or CAPTCHA means stop. Never spoof a browser user agent or work around it.
6. **Republishing**: can the data be shown in the private, sign-in-only app? Keep raw data out of public places such as logs and the repo.

Blocked or unclear means stop and report alternatives. Do not build "for now".

## Build (in this order)

1. **Domain module** `shared/domain/<name>.ts`: source id constant, parser (pure, tested on real fixture text), types, any assessment logic (baselines via `compare()` in `shared/domain/anomaly.ts`).
2. **Adapter** `collector/adapters/<name>.ts`: returns `{events, rejected, itemsSeen, notModified, state, note}`; polite fetch (conditional headers, backoff, no 4xx retry); read-frequency guard in `state`; `revisable` with `metadata.revisionKey` if records can be corrected upstream.
3. **Register** in `shared/domain/sources.ts` and `collector/adapters/index.ts`; region/indicator wiring if needed (bump the catalog version when the catalog changes).
4. **Validation rules hold**: id = 32-hex `contentHash`; coordinates only at exact or city precision, never invented; provenance (source, URL, retrieval method) on every record; observed vs inferred labelled.
5. **Snapshot**: if it adds a layer, check the size. The layers document must stay well under 1 MiB (the run log warns at 900 KB). Large data gets its own document, like `snapshots/ships` and `snapshots/satellites`.
6. **UI** panel or map layer, with the credit line where the licence requires it.
7. **Demo data** in `src/data/demo/`, marked simulated and with `[SIMULATED]` text.
8. **Tests**: parser on a real (trimmed) fixture, adapter state and frequency guard, validation rejections, a demo-mode UI test. Public repo: invented text in tests, no real watchlist terms.
9. **Docs**: `docs/SOURCE_REGISTRY.md` row, CHANGELOG, roadmap. Then release with the `release` skill.

## Live check after release

Confirm with a manual collector run that the source reports OK or a sensible note, not OFFLINE, and that records arrived (see `live-check`).
