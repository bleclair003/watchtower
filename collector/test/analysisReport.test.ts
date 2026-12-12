// @vitest-environment node
/** Analyst reports (v0.89.0): traceability checks, forecasts, storage, and the repository exchange. Invented text only. */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { EvidencePack } from '../../shared/domain/analysis/evidencePack.ts';
import { checkReport, mergeReports, unpackReports, REPORTS_KEPT } from '../../shared/domain/analysis/report.ts';
import { gitAnalysisExchange, stampOf } from '../lib/analysisRepo.ts';

const pack = {
  version: 1,
  generatedAt: '2026-12-12T18:00:41.000Z',
  items: [
    { id: 'st:aaaa', kind: 'story', at: '2026-12-12T17:00:00Z', text: 'Invented navy reports 14 vessels near an invented strait', sourceIds: ['x'], regionIds: ['red-sea'], origin: 'observed', url: 'https://example.test/a' },
    { id: 'm:gnss.red-sea', kind: 'meter', at: '2026-12-12T17:30:00Z', text: 'Invented GPS interference meter: HIGH', sourceIds: [], regionIds: ['red-sea'], origin: 'derived' },
  ],
} as unknown as EvidencePack;

const report = (p: Record<string, unknown> = {}) => ({
  format: 1,
  writtenAt: '2026-12-12T18:50:00Z',
  packGeneratedAt: pack.generatedAt,
  model: 'invented-model',
  promptVersion: '1',
  headline: 'Invented headline',
  nothingToInfer: false,
  judgements: [
    { claim: 'Naval activity near the invented strait is above normal, with 14 vessels', probability: 'likely', evidenceIds: ['st:aaaa', 'm:gnss.red-sea'], reasoning: 'Two independent signals.', alternatives: ['A scheduled exercise'], weakenedBy: ['An exercise notice'], watch: ['NAVWARNs'] },
    { claim: 'Something with 300 aircraft', probability: 'very likely', evidenceIds: ['st:aaaa'], reasoning: 'r' },
    { claim: 'Invented claim with a made-up id', probability: 'likely', evidenceIds: ['st:aaaa', 'ev:nope'], reasoning: 'r' },
    { claim: 'Uncited claim', probability: 'perhaps', evidenceIds: [], reasoning: 'r' },
  ],
  forecasts: [
    { statement: 'An invented exercise notice is published', probability: 0.6, outcome: 'A NAVWARN naming the strait', deadline: '2026-12-15T00:00:00Z', resolution: 'Any NAVWARN in the pack by the deadline', evidenceIds: ['m:gnss.red-sea'] },
    { statement: 'No deadline', probability: 0.5, outcome: 'x', resolution: 'y' },
    { statement: 'Too far out', probability: 0.5, outcome: 'x', deadline: '2027-03-01T00:00:00Z', resolution: 'y' },
  ],
  regions: [{ regionId: 'red-sea', status: 'Busier than usual at sea.' }],
  gaps: ['Invented source down'],
  ...p,
});

describe('report checks', () => {
  it('keeps traceable judgements, drops uncited or invented ids, flags unmatched numbers', () => {
    const r = checkReport('2026-12-12T1850Z', report(), pack, '2026-12-12T19:00:00Z');
    expect(r.judgements.map((j) => j.status)).toEqual(['kept', 'kept', 'dropped', 'dropped']);
    expect(r.judgements[0].flags).toEqual([]); // 14 is in the cited story
    expect(r.judgements[1].flags.join(' ')).toMatch(/300 not found/);
    expect(r.judgements[2].flags.join(' ')).toMatch(/ev:nope/);
    expect(r.judgements[3].flags.join(' ')).toMatch(/not on the scale.*Cites no evidence|Cites no evidence/s);
    expect(r.judgements[3].probability).toBeNull();
    expect(Object.keys(r.cited).sort()).toEqual(['m:gnss.red-sea', 'st:aaaa']);
    expect(r.cited['st:aaaa'].url).toBe('https://example.test/a');
    expect(r.problems.join(' ')).toMatch(/2 judgement\(s\) dropped/);
  });

  it('keeps only forecasts with a probability, outcome, rule and a deadline within 30 days', () => {
    const r = checkReport('x', report(), pack, '2026-12-12T19:00:00Z');
    expect(r.forecasts).toHaveLength(1);
    expect(r.forecasts[0]).toMatchObject({ probability: 0.6, evidenceIds: ['m:gnss.red-sea'] });
    expect(r.problems.filter((p) => p.startsWith('Forecast dropped'))).toHaveLength(2);
  });

  it('drops every judgement when the pack is missing, and refuses non-reports', () => {
    const r = checkReport('x', report(), null, '2026-12-12T19:00:00Z');
    expect(r.judgements.every((j) => j.status === 'dropped')).toBe(true);
    expect(r.problems[0]).toMatch(/pack .* not found/);
    expect(() => checkReport('x', { format: 9 }, pack, 'z')).toThrow(/unknown format/);
    expect(() => checkReport('x', 'text', pack, 'z')).toThrow(/not a JSON object/);
  });

  it('caps lengths and keeps an allowed "nothing to infer" report', () => {
    const r = checkReport('x', report({ headline: 'h'.repeat(1000), nothingToInfer: true, judgements: [] }), pack, 'z');
    expect(r.headline).toHaveLength(300);
    expect(r.nothingToInfer).toBe(true);
    expect(r.problems).not.toContain(expect.stringMatching(/dropped for missing/));
  });

  it('stores newest first, capped, and remembers imported ids', () => {
    let doc = null;
    for (let i = 0; i < REPORTS_KEPT + 3; i++) doc = mergeReports(doc, [checkReport(`r${i}`, report({ writtenAt: new Date(Date.UTC(2026, 11, 1, i)).toISOString() }), pack, 'z')], 'now');
    const all = unpackReports(doc);
    expect(all).toHaveLength(REPORTS_KEPT);
    expect(all[0].id).toBe(`r${REPORTS_KEPT + 2}`);
    expect(doc!.imported).toHaveLength(REPORTS_KEPT + 3);
  });
});

describe('analysis repository exchange', () => {
  const git = (cwd: string, ...a: string[]) => execFileSync('git', ['-C', cwd, ...a], { stdio: 'pipe', encoding: 'utf8' });
  function repos() {
    const root = mkdtempSync(join(tmpdir(), 'wt-anl-'));
    const origin = join(root, 'origin.git');
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin]);
    const seed = join(root, 'seed');
    execFileSync('git', ['clone', '-q', origin, seed], { stdio: 'pipe' });
    git(seed, 'config', 'user.email', 't@example.test');
    git(seed, 'config', 'user.name', 't');
    writeFileSync(join(seed, 'PROMPT.md'), 'invented');
    git(seed, 'add', '-A');
    git(seed, 'commit', '-q', '-m', 'seed');
    git(seed, 'push', '-q', 'origin', 'main');
    return { root, origin, seed };
  }

  it('publishes packs only in the publishing hours, keeps 7 days, and reads reports from main and other branches', () => {
    const { root, origin, seed } = repos();
    // A session pushes a report to its own branch.
    git(seed, 'checkout', '-q', '-b', 'claude/invented');
    mkdirSync(join(seed, 'reports'), { recursive: true });
    writeFileSync(join(seed, 'reports', '2026-12-12T1850Z.json'), JSON.stringify(report()));
    git(seed, 'add', '-A');
    git(seed, 'commit', '-q', '-m', 'report');
    git(seed, 'push', '-q', 'origin', 'claude/invented');

    const work = join(root, 'work');
    execFileSync('git', ['clone', '-q', '--no-single-branch', '--depth', '1', `file://${origin.replace(/\\/g, '/')}`, work], { stdio: 'pipe' });
    mkdirSync(join(work, 'evidence'), { recursive: true });
    writeFileSync(join(work, 'evidence', '2026-12-01T0000Z.json'), '{}'); // older than 7 days

    const off = gitAnalysisExchange(work, { now: Date.parse('2026-12-12T19:00:00Z') });
    expect(off.publishPack(pack)).toBeNull(); // 19 UTC is not a publishing hour
    const on = gitAnalysisExchange(work, { now: Date.parse('2026-12-12T18:00:41Z') });
    expect(on.publishPack(pack)).toBe(stampOf(pack.generatedAt));
    expect(existsSync(join(work, 'evidence', '2026-12-12T1800Z.json'))).toBe(true);
    expect(existsSync(join(work, 'evidence', 'latest.json'))).toBe(true);
    expect(existsSync(join(work, 'evidence', '2026-12-01T0000Z.json'))).toBe(false);

    const inbox = on.inbox(new Set());
    expect(inbox.map((r) => r.id)).toEqual(['2026-12-12T1850Z']);
    expect(inbox[0].pack?.generatedAt).toBe(pack.generatedAt);
    // Copied to the default branch, and the branch listed for deletion.
    expect(existsSync(join(work, 'reports', '2026-12-12T1850Z.json'))).toBe(true);
    expect(readFileSync(join(work, '.git', 'watchtower-cleanup'), 'utf8')).toBe('claude/invented');
    // Already imported → nothing.
    expect(on.inbox(new Set(['2026-12-12T1850Z']))).toEqual([]);
  });
});
