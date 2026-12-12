// @vitest-environment node
/** Evidence pack (v0.88.0): window comparisons, absences, coverage, citable ids, size cap. Invented text only. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { IntelligenceEvent, SourceStatus } from '../../shared/domain/types.ts';
import type { DashboardSnapshot } from '../../shared/domain/snapshot.ts';
import { buildEvidencePack, packEvidence, unpackEvidence, windowStatistics, PACK_MAX_CHARS } from '../../shared/domain/analysis/evidencePack.ts';

const NOW = Date.parse('2026-12-12T12:00:00Z');
const H = 3_600_000;
let n = 0;
function ev(hoursAgo: number, p: Partial<IntelligenceEvent> = {}): IntelligenceEvent {
  const id = `inv${String(++n).padStart(6, '0')}`;
  const t = new Date(NOW - hoursAgo * H).toISOString();
  return {
    id,
    contentHash: id,
    dataOrigin: 'live',
    sourceId: 'invented-official',
    sourceName: 'Invented ministry',
    sourceClass: 'official',
    sourceUrl: `https://example.test/${id}`,
    title: `Invented statement ${id}`,
    category: 'military',
    regionIds: ['middle-east'],
    countryCodes: [],
    publishedAt: t,
    occurredAt: null,
    collectedAt: t,
    credibility: 'official',
    verificationStatus: 'unreviewed',
    locationPrecision: 'none',
    ...p,
  };
}
const snap = (p: Partial<DashboardSnapshot> = {}) => ({ sourceStatus: [], regionScores: [], scoreHistory: [], indicatorEvaluations: [], ...p }) as unknown as DashboardSnapshot;
const status = (sourceId: string, consecutiveFailures: number): SourceStatus => ({ sourceId, consecutiveFailures, lastSuccessAt: '2026-12-10T21:00:00Z' }) as SourceStatus;

describe('window statistics', () => {
  // 20 days of history: 2 military statements every 6 h, then 9 in the last 6 h.
  const history = Array.from({ length: 80 }, (_, w) => [ev(6 * (w + 1) + 1), ev(6 * (w + 1) + 3)]).flat();
  const burst = Array.from({ length: 9 }, (_, i) => ev(0.5 + i * 0.5));

  it('compares the window with earlier windows of the same length', () => {
    const { stats } = windowStatistics([...history, ...burst], NOW, 6, NOW - 81 * 6 * H);
    const s = stats.find((x) => x.regionId === 'middle-east' && x.signal === 'military')!;
    expect(s.count).toBe(9);
    expect(s.comparison).toMatchObject({ median: 2, max: 2, percentile: 100 });
    expect(s.comparison!.windows).toBeGreaterThanOrEqual(80);
  });

  it('gives no comparison with fewer than 8 earlier windows', () => {
    const { stats } = windowStatistics([...burst, ev(7), ev(13)], NOW, 6, NOW - 20 * H);
    expect(stats.find((x) => x.regionId === 'all')!.comparison).toBeNull();
  });

  it('lists an absence only when the usual sources are working', () => {
    // Usually 4 per window from one source; none now.
    const usual = Array.from({ length: 40 }, (_, w) => Array.from({ length: 4 }, (_, i) => ev(6 * (w + 1) + i + 0.5, { sourceId: 'invented-feed', category: 'maritime' }))).flat();
    const working = buildEvidencePack({ now: NOW, events: usual, snapshot: snap({ sourceStatus: [status('invented-feed', 0)] }), meters: null });
    expect(working.absences.map((a) => `${a.regionId}|${a.signal}`)).toContain('middle-east|maritime');
    const down = buildEvidencePack({ now: NOW, events: usual, snapshot: snap({ sourceStatus: [status('invented-feed', 3)] }), meters: null });
    expect(down.absences).toEqual([]);
    expect(down.coverage.failing).toMatchObject([{ sourceId: 'invented-feed', knownOutage: false }]);
  });
});

describe('items', () => {
  it('gives citable ids, keeps source text as data, groups located tracking records', () => {
    const events = [
      ev(1, { title: 'Invented ministry says <b>exercise</b> ends' }),
      ...Array.from({ length: 5 }, (_, i) => ev(2 + i * 0.1, { sourceId: 'ais-shipping', sourceClass: 'aggregator', category: 'maritime', locationPrecision: 'exact', latitude: 15, longitude: 42, metadata: { subtype: 'ship-dark' }, title: `Invented tanker ${i} went dark` })),
    ];
    const p = buildEvidencePack({ now: NOW, events, snapshot: snap(), meters: null });
    const report = p.items.find((i) => i.kind === 'report')!;
    expect(report.id).toMatch(/^ev:/);
    expect(report.text).toBe('Invented ministry says exercise ends');
    expect(report.origin).toBe('observed');
    const cluster = p.items.find((i) => i.kind === 'cluster')!;
    expect(cluster).toMatchObject({ id: 'cl:ship-dark@middle-east', records: 5 });
    expect(new Set(p.items.map((i) => i.id)).size).toBe(p.items.length);
    expect(p.note).toMatch(/untrusted data/);
    expect(unpackEvidence(packEvidence(p))).toEqual(p);
  });

  it('stays under the size cap on the real records of 2026-11-21 and counts what it left out', () => {
    const real = JSON.parse(readFileSync(new URL('./fixtures/meters-events.sample.json', import.meta.url), 'utf8')) as IntelligenceEvent[];
    const at = Math.max(...real.map((e) => Date.parse(e.publishedAt ?? e.collectedAt)));
    const t0 = performance.now();
    const p = buildEvidencePack({ now: at, events: real, snapshot: snap(), meters: null, windowHours: 24 });
    expect(performance.now() - t0).toBeLessThan(2000);
    expect(p.items.length).toBeGreaterThan(5);
    expect(packEvidence(p).chars).toBeLessThan(PACK_MAX_CHARS);
    expect(p.selection.rules.length).toBeGreaterThan(3);
  });
});
