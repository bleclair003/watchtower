import type { IntelligenceEvent } from '../types.ts';
import { isOffTopic } from '../relevance.ts';
import { getRegion } from '../regions.ts';
import { signalOf, timeOf } from './evidencePack.ts';

/**
 * Forecast ledger and scoring (v0.90.0, Phase 47).
 *
 * A forecast in an analyst report may carry a machine-checkable condition: "at least N records of
 * signal S in region R between the time the report was written and the deadline". The collector then
 * resolves it from stored records and scores it, so the analyst's track record is measured rather
 * than asserted.
 *
 * - Outcome: yes as soon as the count reaches N (records time-stamped from writtenAt to the deadline);
 *   no once the deadline is RESOLVE_GRACE_HOURS past (sources publish late) and the count is still short.
 * - Baseline: the share of earlier periods of the same length, ending before the report was written,
 *   in which the condition held (stepped every 6 h; overlapping, so read it as a rough base rate). This
 *   is "what you would have said knowing only history". Fewer than MIN_BASE_WINDOWS periods → none.
 * - Score: Brier score (mean squared error of the probability, 0 best, 0.25 = always 50%) for the
 *   analyst and for the baseline on the same forecasts; skill = 1 − analyst / baseline (above 0 beats
 *   history). Few resolved forecasts mean a noisy score: the count is always shown with it.
 */

export const FORECASTS_DOC_ID = 'forecasts';
/** Checkable forecasts must resolve within this many days (records are kept about 22 days). */
export const MAX_CHECK_DAYS = 7;
export const RESOLVE_GRACE_HOURS = 6;
export const MIN_BASE_WINDOWS = 8;
const LEDGER_KEPT = 500;
const H = 3_600_000;
const STEP = 6 * H;

export interface ForecastCheck {
  kind: 'count';
  regionId: string;
  signal: string;
  atLeast: number;
}

export interface LedgerEntry {
  /** reportId#index */
  id: string;
  reportId: string;
  statement: string;
  probability: number;
  check: ForecastCheck;
  writtenAt: string;
  deadline: string;
  baseRate: number | null;
  baseWindows: number;
  status: 'open' | 'yes' | 'no';
  observed: number;
  resolvedAt?: string;
}

export interface ForecastDoc {
  updatedAt: string;
  /** LedgerEntry[] as JSON, newest first. */
  packed: string;
}

export interface Scorecard {
  open: number;
  resolved: number;
  yes: number;
  brier: number | null;
  /** Over resolved forecasts that have a baseline. */
  withBaseline: number;
  brierAnalyst: number | null;
  brierBaseline: number | null;
  skill: number | null;
}

/** Validate a check written by the analyst; returns null (with a reason) when it cannot be scored. */
export function parseCheck(v: unknown): { check: ForecastCheck | null; reason?: string } {
  if (v === undefined || v === null) return { check: null };
  const c = v as Record<string, unknown>;
  if (c.kind !== 'count') return { check: null, reason: `unknown check kind "${String(c.kind).slice(0, 20)}"` };
  const regionId = typeof c.regionId === 'string' ? c.regionId.trim() : '';
  const signal = typeof c.signal === 'string' ? c.signal.trim() : '';
  const atLeast = c.atLeast;
  if (regionId !== 'all' && !getRegion(regionId)) return { check: null, reason: `unknown region "${regionId.slice(0, 40)}"` };
  if (!/^[a-z0-9][a-z0-9-]{1,59}$/.test(signal)) return { check: null, reason: `invalid signal "${signal.slice(0, 40)}"` };
  if (typeof atLeast !== 'number' || !Number.isInteger(atLeast) || atLeast < 1 || atLeast > 10_000) return { check: null, reason: 'atLeast must be a whole number from 1 to 10000' };
  return { check: { kind: 'count', regionId, signal, atLeast } };
}

const matches = (e: IntelligenceEvent, c: ForecastCheck) => !isOffTopic(e) && signalOf(e) === c.signal && (c.regionId === 'all' || e.regionIds.includes(c.regionId));

/** Records matching the check with a time in [from, to]. */
export function countIn(events: IntelligenceEvent[], c: ForecastCheck, from: number, to: number): number {
  let n = 0;
  for (const e of events) {
    const t = timeOf(e);
    if (t >= from && t <= to && matches(e, c)) n++;
  }
  return n;
}

/** Share of earlier periods (same length, ending at or before `at`) in which the condition held. */
export function baseRate(events: IntelligenceEvent[], c: ForecastCheck, at: number, durationMs: number, historyStart: number): { rate: number | null; windows: number } {
  const times = events
    .filter((e) => matches(e, c))
    .map(timeOf)
    .filter((t) => t < at)
    .sort((a, b) => a - b);
  let windows = 0;
  let held = 0;
  for (let end = at; end - durationMs >= historyStart; end -= STEP) {
    const start = end - durationMs;
    // Count records in [start, end) by binary search.
    let lo = 0;
    let hi = times.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (times[m] < start) lo = m + 1;
      else hi = m;
    }
    let lo2 = lo;
    let hi2 = times.length;
    while (lo2 < hi2) {
      const m = (lo2 + hi2) >> 1;
      if (times[m] < end) lo2 = m + 1;
      else hi2 = m;
    }
    windows++;
    if (lo2 - lo >= c.atLeast) held++;
  }
  return windows >= MIN_BASE_WINDOWS ? { rate: Math.round((held / windows) * 1000) / 1000, windows } : { rate: null, windows };
}

/** New ledger entry for a checkable forecast, with its baseline computed from history before it was written. */
export function ledgerEntry(
  reportId: string,
  index: number,
  f: { statement: string; probability: number; deadline: string; check: ForecastCheck },
  writtenAt: string,
  events: IntelligenceEvent[],
  historyStart: number,
): LedgerEntry {
  const w = Date.parse(writtenAt);
  const b = baseRate(events, f.check, w, Date.parse(f.deadline) - w, historyStart);
  return {
    id: `${reportId}#${index}`,
    reportId,
    statement: f.statement,
    probability: f.probability,
    check: f.check,
    writtenAt,
    deadline: f.deadline,
    baseRate: b.rate,
    baseWindows: b.windows,
    status: 'open',
    observed: 0,
  };
}

/** Update open entries from the records; returns the entries resolved by this call. */
export function resolveLedger(entries: LedgerEntry[], events: IntelligenceEvent[], now: number): LedgerEntry[] {
  const changed: LedgerEntry[] = [];
  for (const e of entries) {
    if (e.status !== 'open') continue;
    const from = Date.parse(e.writtenAt);
    const deadline = Date.parse(e.deadline);
    e.observed = countIn(events, e.check, from, Math.min(deadline, now));
    if (e.observed >= e.check.atLeast) {
      e.status = 'yes';
      e.resolvedAt = new Date(now).toISOString();
      changed.push(e);
    } else if (now >= deadline + RESOLVE_GRACE_HOURS * H) {
      e.status = 'no';
      e.resolvedAt = new Date(now).toISOString();
      changed.push(e);
    }
  }
  return changed;
}

const brier = (pairs: [number, number][]) => (pairs.length ? Math.round((pairs.reduce((s, [p, o]) => s + (p - o) ** 2, 0) / pairs.length) * 1000) / 1000 : null);

export function scoreLedger(entries: LedgerEntry[]): Scorecard {
  const resolved = entries.filter((e) => e.status !== 'open');
  const o = (e: LedgerEntry) => (e.status === 'yes' ? 1 : 0);
  const withBase = resolved.filter((e) => e.baseRate !== null);
  const a = brier(withBase.map((e) => [e.probability, o(e)]));
  const b = brier(withBase.map((e) => [e.baseRate!, o(e)]));
  return {
    open: entries.length - resolved.length,
    resolved: resolved.length,
    yes: resolved.filter((e) => e.status === 'yes').length,
    brier: brier(resolved.map((e) => [e.probability, o(e)])),
    withBaseline: withBase.length,
    brierAnalyst: a,
    brierBaseline: b,
    // A perfect baseline (Brier 0) leaves no room to beat it.
    skill: a !== null && b !== null && b > 0 ? Math.round((1 - a / b) * 100) / 100 : null,
  };
}

export function packLedger(entries: LedgerEntry[], nowIso: string): ForecastDoc {
  const sorted = [...entries].sort((x, y) => y.writtenAt.localeCompare(x.writtenAt) || x.id.localeCompare(y.id)).slice(0, LEDGER_KEPT);
  return { updatedAt: nowIso, packed: JSON.stringify(sorted) };
}
export const unpackLedger = (d: ForecastDoc | null): LedgerEntry[] => (d ? (JSON.parse(d.packed) as LedgerEntry[]) : []);
