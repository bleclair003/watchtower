---
name: consult-codex
description: Get an independent second opinion from Codex on a hard WATCHTOWER decision (architecture, analysis method, difficult bug, critical review). Use selectively - about 10-15% of model usage - and never for routine work.
---

# Consult Codex

## When

Yes: complex design decisions, independent architecture reviews, inference or scoring methodology (convergence, anomaly baselines, hypothesis ranking), a bug that has resisted two honest attempts, critical review of a risky change.

No: routine coding, docs, tests, lookups, anything a quick read of the code settles. Usually a single question per decision, with no back-and-forth loops.

## How

1. Work out your own answer first, so Codex is reviewing a concrete proposal.
2. Write a self-contained question (under ~3,000 words): the goal, constraints, your proposal, only the relevant code excerpts, and 2–4 specific questions. Ask for a brief, concrete answer.
3. Public context only: no secrets, keys, private records, production logs, watchlist terms, alert-rule names, uids or emails, and no conversation history.
4. Send it:
   - In a session where the `watchtower-codex` MCP server is loaded: the `ask_codex` tool.
   - Otherwise: write the question to a scratchpad file and run
     `node scripts/ask-peer.cjs codex < <question-file>` from the repo root (Codex runs read-only and keeps no session).
5. Treat the reply as advice. Check its claims against the code. Adopt what holds up, and say what you changed because of it.
6. Report significant unresolved disagreements to the user, with both positions and your recommendation. If Codex does not reply, say so; never assume agreement.
