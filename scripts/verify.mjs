#!/usr/bin/env node
/**
 * One command for every check, with short output (harness, 2026-12-12).
 *
 *   npm run verify            all steps: typecheck, unit, lint, build, e2e, rules
 *   npm run verify -- --quick typecheck, unit, lint
 *   npm run verify -- --only unit,lint
 *   npm run verify -- --keep-going   run every step even after a failure
 *
 * Prints one line per step. Full output of each step goes to .verify/<step>.log (git-ignored), and a
 * failing step also prints the lines most likely to name the cause plus the end of its log. The exit
 * code is non-zero when any step fails. .verify/last.json records the commit, the time and each result.
 */
import { spawn, execSync } from 'node:child_process';
import { mkdirSync, writeFileSync, createWriteStream } from 'node:fs';
import { join } from 'node:path';

const STEPS = [
  { id: 'typecheck', cmd: 'npx tsc -b', summary: null },
  { id: 'unit', cmd: 'npx vitest run', summary: /Tests\s+(.+)$/m },
  {
    id: 'lint',
    cmd: 'npx oxlint',
    summary: (t) => `${(t.match(/^\S+:\d+:\d+: warning /gm) ?? []).length} warnings, ${(t.match(/^\S+:\d+:\d+: error /gm) ?? []).length} errors`,
  },
  // tsc -b already ran above: the build step only bundles.
  { id: 'build', cmd: 'npx vite build', summary: /built in ([\d.]+\s*m?s)/ },
  { id: 'e2e', cmd: 'npx playwright test', summary: /^\s*(\d+ passed.*)$/m },
  { id: 'rules', cmd: 'npm run test:rules', summary: /Tests\s+(.+)$/m },
];
const QUICK = ['typecheck', 'unit', 'lint'];
// Lines worth showing first when a step fails.
// Lines reporting a passing test, whatever their names contain.
const PASSED_LINE = /^\s*(ok\s+\d+|✓|√)\s/;
const CAUSE = /(error|fail|✗|×|expected|received|timeout|TS\d{4}|cannot|unable|not found)/i;

const args = process.argv.slice(2);
const only = args.find((a) => a.startsWith('--only'))?.split('=')[1] ?? (args.includes('--only') ? args[args.indexOf('--only') + 1] : null);
const wanted = only ? only.split(',') : args.includes('--quick') ? QUICK : STEPS.map((s) => s.id);
const unknown = wanted.filter((w) => !STEPS.some((s) => s.id === w));
if (unknown.length) {
  console.error(`Unknown step(s): ${unknown.join(', ')}. Steps: ${STEPS.map((s) => s.id).join(', ')}`);
  process.exit(2);
}
const keepGoing = args.includes('--keep-going');
const dir = '.verify';
mkdirSync(dir, { recursive: true });

const strip = (s) => s.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
let commit = 'unknown';
let dirty = false;
try {
  commit = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
  dirty = execSync('git status --porcelain', { encoding: 'utf8' }).trim().length > 0;
} catch {}

function run(step) {
  return new Promise((resolve) => {
    const file = join(dir, `${step.id}.log`);
    const out = createWriteStream(file);
    let text = '';
    const started = Date.now();
    const child = spawn(step.cmd, { shell: true, env: { ...process.env, FORCE_COLOR: '0', CI: process.env.CI ?? '' } });
    const take = (b) => {
      out.write(b);
      text += b.toString();
    };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('close', (code) => {
      out.end();
      resolve({ id: step.id, ok: code === 0, code, seconds: (Date.now() - started) / 1000, text: strip(text), file });
    });
  });
}

const results = [];
const t0 = Date.now();
console.log(`verify @ ${commit}${dirty ? ' (uncommitted changes)' : ''}: ${wanted.join(', ')}`);
for (const step of STEPS.filter((s) => wanted.includes(s.id))) {
  const r = await run(step);
  results.push(r);
  const m = typeof step.summary === 'function' ? [null, step.summary(r.text)] : step.summary ? r.text.match(step.summary) : null;
  const detail = m ? m[1].trim() : '';
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${step.id.padEnd(9)} ${r.seconds.toFixed(1).padStart(6)}s  ${detail}`);
  if (!r.ok) {
    const lines = r.text.split(/\r?\n/).filter((l) => l.trim());
    const causes = [...new Set(lines.filter((l) => CAUSE.test(l) && !PASSED_LINE.test(l)))].slice(0, 25);
    console.log(`      exit ${r.code}; full log: ${r.file}`);
    if (causes.length) console.log(`      --- likely cause ---\n${causes.map((l) => `      ${l.slice(0, 300)}`).join('\n')}`);
    console.log(`      --- end of log ---\n${lines.slice(-20).map((l) => `      ${l.slice(0, 300)}`).join('\n')}`);
    if (!keepGoing) break;
  }
}
const failed = results.filter((r) => !r.ok);
const skipped = wanted.filter((w) => !results.some((r) => r.id === w));
writeFileSync(
  join(dir, 'last.json'),
  JSON.stringify({ commit, dirty, at: new Date().toISOString(), steps: results.map(({ id, ok, code, seconds }) => ({ id, ok, code, seconds })), skipped }, null, 2),
);
console.log(
  `${failed.length ? 'FAILED' : 'ALL PASSED'} in ${((Date.now() - t0) / 1000).toFixed(0)}s` +
    (failed.length ? ` (${failed.map((f) => f.id).join(', ')})` : '') +
    (skipped.length ? `; not run: ${skipped.join(', ')}` : ''),
);
process.exit(failed.length ? 1 : 0);
