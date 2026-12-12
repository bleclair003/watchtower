# WATCHTOWER

A $0-cost OSINT dashboard. React 19 + Vite + TypeScript app on Firebase Hosting (https://watchtower-hq.web.app); private, sign-in-only Firestore (project `watchtower-b9b2a`); a Node collector run by GitHub Actions every 30 minutes (`.github/workflows/collect.yml`). The repository is public.

## Non-negotiables

- **No fabricated data.** Every record carries provenance (source, URL, retrieval method). Coordinates only at exact or city precision, never invented. Label observed vs inferred, and mark demo data as simulated.
- **$0 recurring cost.** Free sources and free tiers only.
- **Honest limits.** Say what a feature cannot show, in the app and in reports.
- **Respect sources.** Follow the terms and licence (with the credit line where required), robots.txt and rate limits. Never bypass bot protection (403s, Akamai drops, CAPTCHAs) and never spoof a browser.
- **Secrets never enter the repo.** The service-account key is used only via `GOOGLE_APPLICATION_CREDENTIALS=C:/Users/Brody/.watchtower/service-account.json`. Don't read, print or copy it.
- **Run logs and the repo are public.** No secrets, watchlist terms, alert-rule names, area names, uids or emails in logs, commits, tests or docs. Tests use invented text.
- **No test data in production.** Live checks are read-only.
- World Monitor code is AGPL: never copy it.
- Report after each milestone: what shipped, what was verified live, what is not done.

## Code map

| Path | What |
|---|---|
| `shared/domain/` | Pure domain logic shared by app and collector: sources, snapshot shape, indicators, alerts, incidents/hypotheses, convergence, anomaly baselines, per-source parsers |
| `collector/` | `run.ts` entry, `pipeline.ts` (validate, store, snapshot, convergence, alerting), `adapters/` (one per source, registered in `adapters/index.ts`), `store/` (Firestore and in-memory), `lib/`, `test/` |
| `src/` | App: `pages/`, `components/`, `data/` (repositories, demo data in `data/demo/`), `lib/`, `state/` |
| `rules-tests/`, `firestore.rules`, `firestore.indexes.json` | Security rules and their emulator tests |
| `e2e/` | Playwright suite (demo-mode build) |
| `docs/` | CHANGELOG, DEVELOPMENT_ROADMAP, SOURCE_REGISTRY, ARCHITECTURE, DATA_MODEL, TESTING and others |

Adapters return `{events, rejected, itemsSeen, notModified, state, note}`. Source state is stored as `{stateJson}`. Snapshot documents: `snapshots/dashboard` (capped at 900 KB), `snapshots/layers` (warns at 900 KB; Firestore's limit is 1 MiB), `snapshots/ships`, `snapshots/satellites`.

## Commands

```bash
npm run verify          # every check, short output; full logs in .verify/<step>.log
npm run verify:quick    # typecheck + unit + lint
npm run verify -- --only unit,e2e
npm run secret-scan     # staged changes (also runs as the pre-commit hook)
node scripts/secret-scan.mjs --all   # audit every tracked file
npm run collect:dry     # live fetch and parse of real sources; writes nothing
```

The pre-commit hook lives in `.githooks/`. Enable it once per checkout with `git config core.hooksPath .githooks`.

## Skills and agents (`.claude/`)

- `release`: the whole release routine, ending in a release record.
- `add-source`: terms, licence and robots gate first, then the build checklist.
- `live-check`: read-only Firestore inspection.
- `consult-codex`: when and how to ask Codex for a second opinion.
- Agent `source-vetter`: gathers terms, licence and robots evidence for a proposed source. The main agent decides.

## Working practice

- Check `docs/CHANGELOG.md` and the current code for recent changes before building on memory.
- Edit with the Edit or Write tools, or a Python script for many exact replacements. Bash heredocs with quotes and backslashes break on this Windows setup. Files use LF in the repo; keep existing line endings.
- Run manual collector runs clear of the scheduled :00 and :30 runs.
- **Long work** (several releases or sessions): keep a progress file in `.claude/work/<task>.md` from `.claude/work/TEMPLATE.md` (git-ignored). Update it in the same step as the work. On resume, check it against `git log`, `git status` and the live state before trusting it.

## Second opinions (Codex)

Claude does about 85–90% of the work. Consult Codex selectively (about 10–15%) for complex design decisions, independent architecture reviews, analysis methodology, difficult debugging and critical analysis. Follow the `consult-codex` skill: form your own answer first, send a concise self-contained question with only the relevant code and public context, treat the reply as advice to verify, and report significant unresolved disagreements to the user.

```powershell
Get-Content question.txt | node scripts/ask-peer.cjs codex
```

In sessions with the `watchtower-codex` MCP server loaded, use its `ask_codex` tool instead. Never send credentials, private data, production logs or watchlist terms. No automatic forwarding or repeated exchanges. If Codex does not reply, say so instead of assuming agreement.
