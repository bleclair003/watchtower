import { PROBABILITY_SCALE, type ProbabilityWord, type StoredReport } from './report.ts';

/**
 * Claims ledger (v0.91.0, Phase 47): continuity across analyst reports without narrative lock-in.
 *
 * Every kept judgement is a claim. A later report may:
 * - continue it (`continues: <claimId>`), keeping or changing its probability: a change must cite at
 *   least one evidence id the claim has not cited before, or it is flagged "changed without new evidence";
 * - withdraw it (`withdrawn: [{claimId, reason, evidenceIds}]`): a withdrawal without a reason or without
 *   evidence from the current pack is flagged;
 * - or leave it out, and it lapses.
 * A claim is open only while the latest report asserts it. A judgement that continues an id the ledger
 * does not know, or a claim that is not open, starts a new claim and is flagged. Flags never drop
 * anything: they show where the analyst's continuity was not backed by evidence (following the Codex
 * design review of 2026-12-12: assess fresh first, then check earlier claims; revisions need new evidence).
 */

export const CLAIMS_DOC_ID = 'claims';
const CLAIMS_KEPT = 300;

export type ClaimAction = 'new' | 'maintained' | 'revised' | 'withdrawn' | 'lapsed';

export interface ClaimStep {
  reportId: string;
  writtenAt: string;
  action: ClaimAction;
  probability: ProbabilityWord | null;
  text: string;
  evidenceIds: string[];
  reason?: string;
  flags: string[];
}

export interface Claim {
  id: string;
  status: 'open' | 'withdrawn' | 'lapsed';
  /** Latest wording. */
  text: string;
  probability: ProbabilityWord | null;
  firstAt: string;
  lastAt: string;
  /** Every evidence id cited by the claim so far. */
  evidenceIds: string[];
  history: ClaimStep[];
}

export interface ClaimsDoc {
  updatedAt: string;
  /** Claim[] as JSON, open first, then newest. */
  packed: string;
}

const RANK = new Map<string, number>(PROBABILITY_SCALE.map((p, i) => [p.word, i]));

/**
 * Take one checked report into the ledger (reports must be applied oldest first). Mutates `claims`
 * and the report's judgements (claimId, flags). Returns what changed, for the run log.
 */
export function applyReport(claims: Claim[], r: StoredReport): { added: number; maintained: number; revised: number; withdrawn: number; lapsed: number; flagged: number } {
  const byId = new Map(claims.map((c) => [c.id, c]));
  const touched = new Set<string>();
  const out = { added: 0, maintained: 0, revised: 0, withdrawn: 0, lapsed: 0, flagged: 0 };
  const step = (action: ClaimAction, j: { probability: ProbabilityWord | null; claim: string; evidenceIds: string[] }, flags: string[], reason?: string): ClaimStep => ({
    reportId: r.id,
    writtenAt: r.writtenAt,
    action,
    probability: j.probability,
    text: j.claim,
    evidenceIds: j.evidenceIds,
    ...(reason ? { reason } : {}),
    flags,
  });

  r.judgements.forEach((j, i) => {
    if (j.status !== 'kept') {
      if (j.continues) j.flags.push(`Meant to continue ${j.continues}, but was dropped, so that claim lapses unless withdrawn.`);
      return;
    }
    const prev = j.continues ? byId.get(j.continues) : undefined;
    if (j.continues && (!prev || prev.status !== 'open' || touched.has(prev.id))) {
      j.flags.push(`Continues ${j.continues}, which is ${!prev ? 'not in the claims ledger' : touched.has(prev.id) ? 'already continued in this report' : `${prev.status}`}: recorded as a new claim.`);
    }
    if (prev && prev.status === 'open' && !touched.has(prev.id)) {
      const fresh = j.evidenceIds.filter((e) => !prev.evidenceIds.includes(e));
      const changed = j.probability !== prev.probability;
      const flags: string[] = [];
      if (changed && !fresh.length) flags.push(`Probability changed (${prev.probability ?? 'none'} → ${j.probability ?? 'none'}) without new evidence.`);
      const action: ClaimAction = changed ? 'revised' : 'maintained';
      prev.history.push(step(action, j, flags));
      prev.text = j.claim;
      prev.probability = j.probability;
      prev.lastAt = r.writtenAt;
      prev.evidenceIds = [...new Set([...prev.evidenceIds, ...j.evidenceIds])];
      touched.add(prev.id);
      j.claimId = prev.id;
      j.flags.push(...flags);
      if (flags.length) out.flagged++;
      if (changed) out.revised++;
      else out.maintained++;
      return;
    }
    const id = `${r.id}#${i}`;
    const c: Claim = { id, status: 'open', text: j.claim, probability: j.probability, firstAt: r.writtenAt, lastAt: r.writtenAt, evidenceIds: [...j.evidenceIds], history: [step('new', j, [])] };
    claims.push(c);
    byId.set(id, c);
    touched.add(id);
    j.claimId = id;
    out.added++;
  });

  for (const w of r.withdrawn) {
    const c = byId.get(w.claimId);
    if (!c || c.status !== 'open' || touched.has(c.id)) continue;
    const flags: string[] = [];
    if (!w.reason) flags.push('Withdrawn without a reason.');
    if (!w.evidenceIds.length) flags.push('Withdrawn without citing evidence from the current pack.');
    c.history.push(step('withdrawn', { probability: c.probability, claim: c.text, evidenceIds: w.evidenceIds }, flags, w.reason));
    c.status = 'withdrawn';
    c.lastAt = r.writtenAt;
    touched.add(c.id);
    out.withdrawn++;
    if (flags.length) out.flagged++;
  }

  for (const c of claims) {
    if (c.status !== 'open' || touched.has(c.id)) continue;
    c.status = 'lapsed';
    c.history.push({ reportId: r.id, writtenAt: r.writtenAt, action: 'lapsed', probability: c.probability, text: c.text, evidenceIds: [], flags: [] });
    out.lapsed++;
  }
  return out;
}

/** Steps up or down the probability scale between the first and latest assessment (+ = more likely). */
export const drift = (c: Claim): number => {
  const first = c.history[0]?.probability;
  return first && c.probability ? (RANK.get(c.probability) ?? 0) - (RANK.get(first) ?? 0) : 0;
};

export function packClaims(claims: Claim[], nowIso: string): ClaimsDoc {
  const order = { open: 0, withdrawn: 1, lapsed: 1 } as const;
  const sorted = [...claims].sort((a, b) => order[a.status] - order[b.status] || b.lastAt.localeCompare(a.lastAt)).slice(0, CLAIMS_KEPT);
  return { updatedAt: nowIso, packed: JSON.stringify(sorted) };
}
export const unpackClaims = (d: ClaimsDoc | null): Claim[] => (d ? (JSON.parse(d.packed) as Claim[]) : []);
