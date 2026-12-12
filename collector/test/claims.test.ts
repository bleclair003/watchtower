// @vitest-environment node
/** Claims ledger (v0.91.0): continue, revise, withdraw, lapse, and the new-evidence rule. Invented text only. */
import { describe, expect, it } from 'vitest';
import { applyReport, drift, packClaims, unpackClaims, type Claim } from '../../shared/domain/analysis/claims.ts';
import { checkReport } from '../../shared/domain/analysis/report.ts';
import type { EvidencePack } from '../../shared/domain/analysis/evidencePack.ts';

const pack = {
  generatedAt: '2026-12-12T18:30:00Z',
  items: ['st:a', 'st:b', 'st:c', 'ev:d'].map((id) => ({ id, kind: 'story', at: '2026-12-12T18:00:00Z', text: `Invented item ${id}`, sourceIds: [], regionIds: [], origin: 'observed' })),
} as unknown as EvidencePack;
const report = (id: string, at: string, judgements: unknown[], withdrawn: unknown[] = []) =>
  checkReport(id, { format: 1, writtenAt: at, packGeneratedAt: pack.generatedAt, judgements, withdrawn }, pack, at);
const j = (claim: string, probability: string, evidenceIds: string[], continues?: string) => ({ claim, probability, evidenceIds, reasoning: 'r', ...(continues ? { continues } : {}) });

describe('claims ledger', () => {
  it('opens claims, then maintains, revises with new evidence, flags a revision without it, and lapses the rest', () => {
    const claims: Claim[] = [];
    const r1 = report('r1', '2026-12-12T06:40:00Z', [j('Invented claim one', 'likely', ['st:a']), j('Invented claim two', 'unlikely', ['st:b']), j('Invented claim three', 'likely', ['st:c'])]);
    expect(applyReport(claims, r1)).toMatchObject({ added: 3 });
    expect(r1.judgements.map((x) => x.claimId)).toEqual(['r1#0', 'r1#1', 'r1#2']);

    const r2 = report('r2', '2026-12-12T12:40:00Z', [
      j('Invented claim one, restated', 'likely', ['st:a'], 'r1#0'),
      j('Invented claim two', 'likely', ['st:b', 'ev:d'], 'r1#1'), // revised with new evidence ev:d
      j('Invented claim three', 'very likely', ['st:c'], 'r1#2'), // revised, no new evidence
    ]);
    expect(applyReport(claims, r2)).toEqual({ added: 0, maintained: 1, revised: 2, withdrawn: 0, lapsed: 0, flagged: 1 });
    expect(r2.judgements[2].flags.join(' ')).toMatch(/likely → very likely\) without new evidence/);
    expect(r2.judgements[1].flags).toEqual([]);
    expect(claims[0].text).toBe('Invented claim one, restated');
    expect(drift(claims[1])).toBe(2); // unlikely → likely

    // r3 continues claim one only: two and three lapse.
    const r3 = report('r3', '2026-12-12T18:40:00Z', [j('Invented claim one', 'likely', ['st:a'], 'r1#0')]);
    expect(applyReport(claims, r3)).toMatchObject({ maintained: 1, lapsed: 2 });
    expect(claims.map((c) => c.status)).toEqual(['open', 'lapsed', 'lapsed']);
    expect(claims[0].history.map((h) => h.action)).toEqual(['new', 'maintained', 'maintained']);
  });

  it('withdraws with reason and evidence, flags a bare withdrawal, and treats unknown or closed ids as new claims', () => {
    const claims: Claim[] = [];
    applyReport(claims, report('r1', '2026-12-12T06:40:00Z', [j('A', 'likely', ['st:a']), j('B', 'likely', ['st:b'])]));
    const r2 = report('r2', '2026-12-12T12:40:00Z', [j('C', 'unlikely', ['st:c'], 'r9#0')], [
      { claimId: 'r1#0', reason: 'Invented reason', evidenceIds: ['ev:d'] },
      { claimId: 'r1#1', reason: '', evidenceIds: ['ev:nope'] },
    ]);
    const out = applyReport(claims, r2);
    expect(out).toMatchObject({ added: 1, withdrawn: 2, flagged: 1 });
    expect(r2.judgements[0].flags.join(' ')).toMatch(/r9#0, which is not in the claims ledger/);
    expect(claims[1].history.at(-1)?.flags).toEqual(['Withdrawn without a reason.', 'Withdrawn without citing evidence from the current pack.']);
    // Continuing a withdrawn claim starts a new one.
    const r3 = report('r3', '2026-12-12T18:40:00Z', [j('A again', 'likely', ['st:a'], 'r1#0')]);
    expect(applyReport(claims, r3)).toMatchObject({ added: 1, lapsed: 1 });
    expect(r3.judgements[0].flags.join(' ')).toMatch(/r1#0, which is withdrawn/);
  });

  it('lets a dropped judgement lapse its claim and packs open claims first', () => {
    const claims: Claim[] = [];
    applyReport(claims, report('r1', '2026-12-12T06:40:00Z', [j('A', 'likely', ['st:a']), j('B', 'likely', ['st:b'])]));
    const r2 = report('r2', '2026-12-12T12:40:00Z', [j('A', 'likely', ['ev:invented'], 'r1#0'), j('B', 'likely', ['st:b'], 'r1#1')]);
    applyReport(claims, r2);
    expect(r2.judgements[0].flags.join(' ')).toMatch(/was dropped, so that claim lapses/);
    expect(unpackClaims(packClaims(claims, 'now')).map((c) => `${c.id}:${c.status}`)).toEqual(['r1#1:open', 'r1#0:lapsed']);
  });
});
