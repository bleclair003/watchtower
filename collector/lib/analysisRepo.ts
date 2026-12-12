import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { EvidencePack } from '../../shared/domain/analysis/evidencePack.ts';

/**
 * Exchange with the private analysis repository (v0.89.0). The workflow clones it into a folder before
 * the run and commits and pushes whatever changed afterwards; this module only reads and writes files.
 *
 *   evidence/latest.json, evidence/<stamp>.json   packs written here (kept 7 days)
 *   reports/<stamp>.json                           reports written by the scheduled Claude session
 *   forecasts/ledger.json                          scored forecasts and the scorecard (v0.90.0)
 *   claims/ledger.json                             open claims and recently closed ones (v0.91.0)
 *
 * Reports are read from the default branch and from any other branch the session pushed to; a report
 * found on another branch is copied to the default branch and that branch is listed for deletion.
 * Nothing from the repository is ever printed: only counts.
 */

export interface InboxReport {
  id: string;
  raw: unknown;
  /** The pack the report names, or null when it is not in the repository. */
  pack: EvidencePack | null;
  error?: string;
}

export interface AnalysisExchange {
  /** Writes the pack when this run should publish one; returns its stamp, or null. */
  publishPack(pack: EvidencePack): string | null;
  /** Reports not yet imported. */
  inbox(imported: Set<string>): InboxReport[];
  /** v0.90.0: the forecast ledger and scorecard, so the analyst can see its own track record. */
  publishLedger(ledger: unknown): void;
  /** v0.91.0: the claims ledger, so the analyst can continue or withdraw earlier claims by id. */
  publishClaims(claims: unknown): void;
}

/** "2026-12-12T18:00:41.123Z" → "2026-12-12T1800Z". */
export const stampOf = (iso: string) => `${iso.slice(0, 10)}T${iso.slice(11, 13)}${iso.slice(14, 16)}Z`;
const STAMP_FILE = /^\d{4}-\d{2}-\d{2}T\d{4}Z\.json$/;
const PACK_KEEP_MS = 7 * 86_400_000;

export function gitAnalysisExchange(dir: string, opts: { now: number; publishEveryHours?: number; always?: boolean }): AnalysisExchange {
  const git = (...args: string[]) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 32 * 1024 * 1024 });
  const every = opts.publishEveryHours ?? 6;
  const readPack = (stamp: string): EvidencePack | null => {
    const p = join(dir, 'evidence', `${stamp}.json`);
    try {
      return existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as EvidencePack) : null;
    } catch {
      return null;
    }
  };
  return {
    publishPack(pack) {
      if (!opts.always && new Date(opts.now).getUTCHours() % every !== 0) return null;
      const evDir = join(dir, 'evidence');
      mkdirSync(evDir, { recursive: true });
      const stamp = stampOf(pack.generatedAt);
      const text = JSON.stringify(pack, null, 1);
      writeFileSync(join(evDir, `${stamp}.json`), text);
      writeFileSync(join(evDir, 'latest.json'), text);
      for (const f of readdirSync(evDir)) {
        if (!STAMP_FILE.test(f)) continue;
        const t = Date.parse(`${f.slice(0, 13)}:${f.slice(13, 15)}:00Z`);
        if (Number.isFinite(t) && opts.now - t > PACK_KEEP_MS) unlinkSync(join(evDir, f));
      }
      return stamp;
    },
    publishLedger(ledger) {
      mkdirSync(join(dir, 'forecasts'), { recursive: true });
      writeFileSync(join(dir, 'forecasts', 'ledger.json'), JSON.stringify(ledger, null, 1));
    },
    publishClaims(claims) {
      mkdirSync(join(dir, 'claims'), { recursive: true });
      writeFileSync(join(dir, 'claims', 'ledger.json'), JSON.stringify(claims, null, 1));
    },
    inbox(imported) {
      const out: InboxReport[] = [];
      const seen = new Set<string>();
      const take = (id: string, read: () => string) => {
        if (imported.has(id) || seen.has(id)) return;
        seen.add(id);
        let raw: unknown;
        try {
          raw = JSON.parse(read());
        } catch (e) {
          out.push({ id, raw: null, pack: null, error: `not valid JSON (${(e as Error).message.slice(0, 80)})` });
          return;
        }
        const packAt = typeof (raw as { packGeneratedAt?: unknown })?.packGeneratedAt === 'string' ? (raw as { packGeneratedAt: string }).packGeneratedAt : '';
        out.push({ id, raw, pack: packAt ? readPack(stampOf(packAt)) : null });
      };
      // Default branch (the working tree).
      const repDir = join(dir, 'reports');
      if (existsSync(repDir)) for (const f of readdirSync(repDir).filter((x) => STAMP_FILE.test(x)).sort()) take(f.slice(0, -5), () => readFileSync(join(repDir, f), 'utf8'));
      // Other branches the session may have pushed to.
      let branches: string[] = [];
      try {
        const head = git('rev-parse', '--abbrev-ref', 'origin/HEAD').trim();
        branches = git('for-each-ref', '--format=%(refname:short)', 'refs/remotes/origin')
          .split('\n')
          .map((b) => b.trim())
          .filter((b) => b && b !== head && b !== 'origin/HEAD' && b !== 'origin');
      } catch {
        branches = [];
      }
      const cleanup: string[] = [];
      for (const b of branches) {
        let files: string[] = [];
        try {
          files = git('ls-tree', '--name-only', `${b}:reports`).split('\n').filter((f) => STAMP_FILE.test(f.trim()));
        } catch {
          continue;
        }
        for (const f of files) {
          const id = f.slice(0, -5);
          const before = out.length;
          take(id, () => git('show', `${b}:reports/${f}`));
          // Keep a copy on the default branch so the report survives the branch's deletion.
          if (out.length > before && !out[out.length - 1].error) {
            mkdirSync(repDir, { recursive: true });
            writeFileSync(join(repDir, f), JSON.stringify(out[out.length - 1].raw, null, 1));
          }
        }
        cleanup.push(b.replace(/^origin\//, ''));
      }
      // Branches to delete after the push step (inside .git, never committed).
      if (cleanup.length) writeFileSync(join(dir, '.git', 'watchtower-cleanup'), cleanup.join('\n'));
      return out;
    },
  };
}
