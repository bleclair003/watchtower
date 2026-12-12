import type { EvidenceItem, EvidencePack } from './evidencePack.ts';
import { MAX_CHECK_DAYS, parseCheck, type ForecastCheck } from './forecasts.ts';

/**
 * Analyst reports (v0.89.0, Phase 47). A scheduled Claude session reads an evidence pack and writes a
 * report as JSON; the collector checks it here before the app shows it.
 *
 * The check is about traceability, not truth (reviewed with Codex, 2026-12-12):
 * - A judgement must cite evidence ids, and every id must exist in the pack it was written from.
 *   Otherwise it is dropped (an invented id is the clearest sign of an unsupported claim).
 * - Numbers in a claim that appear in none of the cited items are flagged for review, not dropped:
 *   a legitimate inference can state a number the items do not.
 * - Probability words must come from the published scale; forecasts need a probability, an observable
 *   outcome, a deadline within 30 days and a resolution rule, or they are dropped.
 * - Every field is length-capped and treated as untrusted text (the app renders it as plain text).
 */

export const REPORT_FORMAT_VERSION = 1;
export const ANALYSIS_DOC_ID = 'analysis';
/** Reports kept in snapshots/analysis (newest first). */
export const REPORTS_KEPT = 20;

/** Estimative-probability words (after US ICD 203), with the ranges they stand for. */
export const PROBABILITY_SCALE = [
  { word: 'almost no chance', range: '1–5%' },
  { word: 'very unlikely', range: '5–20%' },
  { word: 'unlikely', range: '20–45%' },
  { word: 'roughly even chance', range: '45–55%' },
  { word: 'likely', range: '55–80%' },
  { word: 'very likely', range: '80–95%' },
  { word: 'almost certain', range: '95–99%' },
] as const;
export type ProbabilityWord = (typeof PROBABILITY_SCALE)[number]['word'];
const WORDS = new Set<string>(PROBABILITY_SCALE.map((p) => p.word));

export interface Judgement {
  claim: string;
  probability: ProbabilityWord | null;
  evidenceIds: string[];
  reasoning: string;
  alternatives: string[];
  weakenedBy: string[];
  watch: string[];
  /** Set by the check. */
  status: 'kept' | 'dropped';
  flags: string[];
  /** v0.91.0: id of an earlier claim this judgement continues (as written by the analyst). */
  continues: string | null;
  /** v0.91.0: claim id assigned when the claims ledger takes the judgement in. */
  claimId?: string;
}

/** v0.91.0: an earlier claim the analyst withdraws, with the reason and the evidence that changed its view. */
export interface Withdrawal {
  claimId: string;
  reason: string;
  evidenceIds: string[];
}

export interface Forecast {
  statement: string;
  /** 0–1. */
  probability: number;
  outcome: string;
  deadline: string;
  resolution: string;
  evidenceIds: string[];
  /** v0.90.0: machine-checkable condition; null = not scored. */
  check: ForecastCheck | null;
}

export interface CitedItem {
  kind: EvidenceItem['kind'];
  text: string;
  at: string;
  url?: string;
}

export interface StoredReport {
  /** File name stem in the analysis repository, e.g. "2026-12-12T1845Z". */
  id: string;
  format: number;
  writtenAt: string;
  importedAt: string;
  packGeneratedAt: string;
  model: string;
  promptVersion: string;
  headline: string;
  nothingToInfer: boolean;
  judgements: Judgement[];
  forecasts: Forecast[];
  regions: { regionId: string; status: string }[];
  gaps: string[];
  continuity: string | null;
  withdrawn: Withdrawal[];
  /** Text of every cited item, from the pack the report was written from. */
  cited: Record<string, CitedItem>;
  /** What the check changed, in plain words. */
  problems: string[];
  simulated?: boolean;
}

export interface AnalysisDoc {
  updatedAt: string;
  /** Report ids already imported (so a report is never imported twice). */
  imported: string[];
  /** Newest first, at most REPORTS_KEPT, as one JSON string. */
  packed: string;
}

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const strs = (v: unknown, maxItems: number, max: number): string[] => (Array.isArray(v) ? v.map((x) => str(x, max)).filter(Boolean).slice(0, maxItems) : []);
const ids = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string').map((x) => x.trim()))].slice(0, 20) : []);
/** Numbers worth checking: two or more digits, or with a decimal point or percent sign. */
const NUMBERS = /\b\d{2,}(?:[.,]\d+)?%?|\b\d+[.,]\d+%?|\b\d+%/g;

/** Check a report written from `pack`. Throws only when the file is not a report at all. */
export function checkReport(id: string, raw: unknown, pack: EvidencePack | null, importedAt: string): StoredReport {
  if (!raw || typeof raw !== 'object') throw new Error('not a JSON object');
  const r = raw as Record<string, unknown>;
  if (r.format !== REPORT_FORMAT_VERSION) throw new Error(`unknown format ${String(r.format)}`);
  const problems: string[] = [];
  const items = new Map((pack?.items ?? []).map((i) => [i.id, i]));
  if (!pack) problems.push('The evidence pack this report was written from was not found, so no judgement could be checked and all were dropped.');
  const cited: Record<string, CitedItem> = {};
  const cite = (i: string) => {
    const it = items.get(i);
    if (it) cited[i] = { kind: it.kind, text: it.text, at: it.at, ...(it.url ? { url: it.url } : {}) };
  };

  const judgements: Judgement[] = (Array.isArray(r.judgements) ? r.judgements : []).slice(0, 8).map((j: Record<string, unknown>) => {
    const evidenceIds = ids(j?.evidenceIds);
    const flags: string[] = [];
    const word = str(j?.probability, 40).toLowerCase();
    const probability = WORDS.has(word) ? (word as ProbabilityWord) : null;
    if (!probability) flags.push(`Probability word "${word || 'none'}" is not on the scale.`);
    const unknown = evidenceIds.filter((e) => !items.has(e));
    let status: Judgement['status'] = 'kept';
    if (!evidenceIds.length) {
      status = 'dropped';
      flags.push('Cites no evidence.');
    } else if (unknown.length) {
      status = 'dropped';
      flags.push(`Cites ids not in the evidence pack: ${unknown.join(', ')}.`);
    }
    const claim = str(j?.claim, 400);
    if (status === 'kept') {
      evidenceIds.forEach(cite);
      const citedText = evidenceIds.map((e) => `${items.get(e)!.text} ${items.get(e)!.detail ?? ''}`).join(' ');
      const missing = [...new Set(claim.match(NUMBERS) ?? [])].filter((n) => !citedText.includes(n.replace('%', '')));
      if (missing.length) flags.push(`Check: ${missing.join(', ')} not found in the cited items.`);
    }
    return {
      claim,
      probability,
      evidenceIds,
      reasoning: str(j?.reasoning, 900),
      alternatives: strs(j?.alternatives, 4, 300),
      weakenedBy: strs(j?.weakenedBy, 4, 300),
      watch: strs(j?.watch, 4, 300),
      status,
      flags,
      continues: str(j?.continues, 60) || null,
    };
  });
  const dropped = judgements.filter((j) => j.status === 'dropped').length;
  if (dropped) problems.push(`${dropped} judgement(s) dropped for missing or unknown evidence ids.`);

  const writtenAt = str(r.writtenAt, 40);
  const written = Date.parse(writtenAt);
  const forecasts: Forecast[] = [];
  for (const f of (Array.isArray(r.forecasts) ? r.forecasts : []).slice(0, 6) as Record<string, unknown>[]) {
    const p = typeof f?.probability === 'number' ? f.probability : NaN;
    const deadline = str(f?.deadline, 40);
    const d = Date.parse(deadline);
    const evidenceIds = ids(f?.evidenceIds).filter((e) => items.has(e));
    const ok = p > 0 && p < 1 && Number.isFinite(d) && Number.isFinite(written) && d > written && d - written <= 30 * 86_400_000 && str(f?.outcome, 10) && str(f?.resolution, 10);
    if (!ok) {
      problems.push(`Forecast dropped (needs a probability between 0 and 1, an outcome, a resolution rule and a deadline within 30 days): "${str(f?.statement, 120)}".`);
      continue;
    }
    evidenceIds.forEach(cite);
    const statement = str(f.statement, 400);
    let { check, reason } = parseCheck(f.check);
    if (check && d - written > MAX_CHECK_DAYS * 86_400_000) {
      check = null;
      reason = `deadline more than ${MAX_CHECK_DAYS} days out`;
    }
    if (reason) problems.push(`Forecast kept but not scored (${reason}): "${statement.slice(0, 120)}".`);
    forecasts.push({ statement, probability: Math.round(p * 100) / 100, outcome: str(f.outcome, 300), deadline: new Date(d).toISOString(), resolution: str(f.resolution, 300), evidenceIds, check });
  }

  return {
    id,
    format: REPORT_FORMAT_VERSION,
    writtenAt: Number.isFinite(written) ? new Date(written).toISOString() : importedAt,
    importedAt,
    packGeneratedAt: str(r.packGeneratedAt, 40),
    model: str(r.model, 60) || 'not stated',
    promptVersion: str(r.promptVersion, 20) || 'not stated',
    headline: str(r.headline, 300),
    nothingToInfer: r.nothingToInfer === true,
    judgements,
    forecasts,
    regions: (Array.isArray(r.regions) ? r.regions : [])
      .slice(0, 12)
      .map((x: Record<string, unknown>) => ({ regionId: str(x?.regionId, 40), status: str(x?.status, 300) }))
      .filter((x) => x.regionId && x.status),
    gaps: strs(r.gaps, 8, 300),
    continuity: str(r.continuity, 900) || null,
    withdrawn: (Array.isArray(r.withdrawn) ? r.withdrawn : []).slice(0, 12).map((w: Record<string, unknown>) => {
      const evidenceIds = ids(w?.evidenceIds).filter((e) => items.has(e));
      evidenceIds.forEach(cite);
      return { claimId: str(w?.claimId, 60), reason: str(w?.reason, 400), evidenceIds };
    }).filter((w) => w.claimId),
    cited,
    problems,
  };
}

/** Add newly checked reports to the stored list (newest first, capped), remembering every imported id. */
export function mergeReports(doc: AnalysisDoc | null, added: StoredReport[], nowIso: string): AnalysisDoc {
  const prev: StoredReport[] = doc ? (JSON.parse(doc.packed) as StoredReport[]) : [];
  const all = [...added, ...prev].sort((a, b) => b.writtenAt.localeCompare(a.writtenAt)).slice(0, REPORTS_KEPT);
  return {
    updatedAt: nowIso,
    imported: [...new Set([...(doc?.imported ?? []), ...added.map((r) => r.id)])].slice(-500),
    packed: JSON.stringify(all),
  };
}
export const unpackReports = (d: AnalysisDoc | null): StoredReport[] => (d ? (JSON.parse(d.packed) as StoredReport[]) : []);
