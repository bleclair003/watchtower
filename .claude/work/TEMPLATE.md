# <Task name>

Copy to `.claude/work/<task>.md` (git-ignored). Update it in the same step as the work it describes. On resume, check it against `git log`, `git status` and the live state before trusting it. Keep watchlist terms and other private details out of it.

## Goal

What "done" means, in one or two sentences.

## State (update every slice)

- Last updated: YYYY-MM-DD HH:MM UTC
- Last commit: <hash> <subject>
- Last verified: <hash>, `npm run verify` <passed / failed: step>
- Last release: vX.Y.Z, deploy <ok / not done>, collector run <id> <ok / failed>
- Next step: <one concrete action>

## Slices

- [x] <done slice> (commit <hash>, verified)
- [ ] <next slice>
- [ ] <later slice>

## Decisions

- YYYY-MM-DD: <decision>, because <reason>. (Codex consulted: yes/no; disagreement: …)

## Open questions / waiting on the user

- …
