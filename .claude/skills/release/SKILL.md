---
name: release
description: Ship a WATCHTOWER version end to end - checks, docs, version bump, deploy, commit, push, a manual collector run and a release record. Use whenever a feature or fix is ready to go live.
---

# Release a WATCHTOWER version

Work through the steps in order. Stop at the first failure, fix it, and restart from the failed step. Never skip a step silently: if one cannot run, say so in the release record.

## 1. Checks

```bash
npm run verify
```

All six steps must pass (typecheck, unit, lint, build, e2e, rules). On a failure, read `.verify/<step>.log`, fix, rerun. If e2e fails once with a click timeout on the first run after a build, rerun `npm run verify -- --only e2e` once; a second failure is real. Note the commit and result from `.verify/last.json`.

## 2. Docs (all three, every release)

- `docs/CHANGELOG.md`: new `## [X.Y.Z] — YYYY-MM-DD — Title (Phase N)` section at the top with **Added / Changed / Fixed / Notes**. Plain words; say honestly what is NOT done.
- `docs/DEVELOPMENT_ROADMAP.md`: tick items `- [x] … — vX.Y.Z`, add open items `- [ ]`.
- `docs/SOURCE_REGISTRY.md`: only when a source was added or changed — URL, kind, licence or terms, what is kept, read frequency, credit line if required.

## 3. Version

Bump `"version"` in `package.json` (minor for features, patch for fixes).

## 4. Deploy

```bash
npx firebase deploy --only hosting --project watchtower-b9b2a
```

Add `firestore:rules` when `firestore.rules` changed and `firestore:indexes` when `firestore.indexes.json` changed. Deploying is outward-facing: it is part of the release the user asked for, but never deploy work the user has not asked to release.

## 5. Commit and push

- Run `node scripts/secret-scan.mjs` on the staged changes first (the pre-commit hook does this too).
- Commit message `vX.Y.Z: short title`, ending with the attribution trailer from the session's instructions.
- `git push`. Never force-push.

## 6. Live check

1. Manual collector run, kept clear of the scheduled :00 and :30 runs (start it between :05–:25 or :35–:55):
   ```bash
   gh workflow run collect.yml -f trigger=manual
   gh run list --workflow=collect.yml --limit 1
   gh run watch <run-id> --exit-status
   ```
2. Read the log for the summary, not the whole thing:
   ```bash
   gh run view <run-id> --log | grep -E "Snapshot:|WARN|ERROR|FAIL|OFFLINE|rejected" | head -40
   ```
3. If the release touched a source or snapshot document, confirm it with a read-only Firestore check (see the `live-check` skill).
4. Open https://watchtower-hq.web.app and confirm the new feature renders, or say it was not checked.

## 7. Release record (in the report to the user)

- Version, commit hash, and that verify passed on that commit.
- Deploy result (hosting / rules / indexes).
- Collector run id and outcome, plus anything new in WARN/ERROR lines.
- What was checked live and what was not.
- What is not done yet (roadmap items left open).

Run logs are public: never paste secrets, watchlist terms, alert-rule names, area names, uids or emails into them, into commit messages or into the report.
