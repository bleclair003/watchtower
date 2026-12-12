// @vitest-environment node
/** Forecast ledger (v0.90.0): checks, baselines, resolution and scores. Invented records only. */
import { describe, expect, it } from 'vitest';
import type { IntelligenceEvent } from '../../shared/domain/types.ts';
import { baseRate, countIn, ledgerEntry, parseCheck, resolveLedger, scoreLedger, type LedgerEntry } from '../../shared/domain/analysis/forecasts.ts';
import { checkReport } from '../../shared/domain/analysis/report.ts';
import type { EvidencePack } from '../../shared/domain/analysis/evidencePack.ts';

const H = 3_600_000;
const T0 = Date.parse('2026-12-01T00:00:00Z');
const ev = (h: number, subtype = 'ship-dark', region = 'eastern-europe'): IntelligenceEvent =>
  ({
    id: `e${h}${subtype}`,
    sourceId: 'invented',
    category: 'maritime',
    regionIds: [region],
    collectedAt: new Date(T0 + h * H).toISOString(),
    publishedAt: new Date(T0 + h * H).toISOString(),
    title: 'Invented record',
    metadata: { subtype },
  }) as unknown as IntelligenceEvent;
const check = { kind: 'count' as const, regionId: 'eastern-europe', signal: 'ship-dark', atLeast: 2 };

describe('forecast checks', () => {
  it('accepts a count check and rejects bad ones with a reason', () => {
    expect(parseCheck(check).check).toEqual(check);
    expect(parseCheck(undefined)).toEqual({ check: null });
    expect(parseCheck({ ...check, kind: 'meter' }).reason).toMatch(/unknown check kind/);
    expect(parseCheck({ ...check, regionId: 'atlantis' }).reason).toMatch(/unknown region/);
    expect(parseCheck({ ...check, signal: 'Bad Signal' }).reason).toMatch(/invalid signal/);
    expect(parseCheck({ ...check, atLeast: 0 }).reason).toMatch(/whole number/);
    expect(parseCheck({ ...check, regionId: 'all' }).check?.regionId).toBe('all');
  });

  it('keeps a checkable forecast within 7 days and unscores one beyond', () => {
    const pack = { generatedAt: '2026-12-10T00:00:00Z', items: [] } as unknown as EvidencePack;
    const base = { probability: 0.6, outcome: 'o', resolution: 'r', statement: 's', check };
    const r = checkReport(
      'x',
      { format: 1, writtenAt: '2026-12-10T00:00:00Z', judgements: [], forecasts: [{ ...base, deadline: '2026-12-12T00:00:00Z' }, { ...base, deadline: '2026-12-25T00:00:00Z' }] },
      pack,
      'now',
    );
    expect(r.forecasts.map((f) => f.check !== null)).toEqual([true, false]);
    expect(r.problems.join(' ')).toMatch(/not scored \(deadline more than 7 days out\)/);
  });
});

describe('baseline, resolution and score', () => {
  // A ship-dark record every 12 h for 10 days, plus noise of another signal and region.
  const history = [...Array.from({ length: 20 }, (_, i) => ev(i * 12)), ev(5, 'cable-proximity'), ev(7, 'ship-dark', 'red-sea')];
  const at = T0 + 240 * H;

  it('counts only the matching signal and region in the interval', () => {
    expect(countIn(history, check, T0, T0 + 24 * H)).toBe(3); // hours 0, 12, 24
    expect(countIn(history, { ...check, regionId: 'all' }, T0, T0 + 24 * H)).toBe(4);
  });

  it('base rate: how often comparable earlier periods met the condition', () => {
    // 24 h periods always hold 2 records (one every 12 h) → condition held every time.
    expect(baseRate(history, check, at, 24 * H, T0)).toEqual({ rate: 1, windows: 37 });
    // 12 h periods hold 1 record → never 2.
    expect(baseRate(history, check, at, 12 * H, T0).rate).toBe(0);
    // Too little history → none.
    expect(baseRate(history, check, at, 24 * H, at - 48 * H)).toEqual({ rate: null, windows: 5 });
  });

  it('resolves yes early, no only after the grace period, and scores against the baseline', () => {
    const writtenAt = new Date(at).toISOString();
    const e1 = ledgerEntry('r1', 0, { statement: 'a', probability: 0.9, deadline: new Date(at + 24 * H).toISOString(), check }, writtenAt, history, T0);
    const e2 = ledgerEntry('r1', 1, { statement: 'b', probability: 0.2, deadline: new Date(at + 12 * H).toISOString(), check: { ...check, atLeast: 5 } }, writtenAt, history, T0);
    expect(e1.baseRate).toBe(1);
    const ledger: LedgerEntry[] = [e1, e2];
    const later = [...history, ev(241), ev(250)];
    // Two records by hour 250 → e1 yes before its deadline; e2 still open inside the grace period.
    expect(resolveLedger(ledger, later, at + 13 * H).map((e) => e.id)).toEqual(['r1#0']);
    expect(e2.status).toBe('open');
    expect(resolveLedger(ledger, later, at + 18 * H).map((e) => e.id)).toEqual(['r1#1']);
    expect([e1.status, e2.status, e1.observed]).toEqual(['yes', 'no', 2]);
    const card = scoreLedger(ledger);
    expect(card).toMatchObject({ open: 0, resolved: 2, yes: 1, brier: 0.025, withBaseline: 2 });
    // Baseline: e1 1.0 (right), e2 0 (right) → Brier 0, so no skill can be computed.
    expect(card.brierBaseline).toBe(0);
    expect(card.skill).toBeNull();
  });
});
