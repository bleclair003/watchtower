#!/usr/bin/env node
/**
 * Secret scan (harness, 2026-12-12). The repository is public: nothing secret may be committed.
 *
 *   node scripts/secret-scan.mjs            scan lines added in the staged changes (the pre-commit hook)
 *   node scripts/secret-scan.mjs --all      scan every tracked file (an audit)
 *   node scripts/secret-scan.mjs --range A..B   scan lines added between two commits (e.g. before a push)
 *
 * Exits 1 on a finding. Findings show the file, line and kind of secret, never the value itself.
 * Obvious test values (123456789012345678, abcdefghij…, EXAMPLE, xxxx) are ignored. A line that must
 * contain a match on purpose can carry the marker `secret-scan: allow` with a reason.
 */
import { execFileSync } from 'node:child_process';

const RULES = [
  ['private key block', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['service-account private_key field', /"private_key"\s*:\s*"-----BEGIN/],
  ['Google API key', /AIza[0-9A-Za-z_-]{35}/],
  ['Google OAuth client secret', /GOCSPX-[0-9A-Za-z_-]{20,}/],
  ['Discord webhook URL', /discord(?:app)?\.com\/api\/webhooks\/\d{15,}\/[\w-]{30,}/],
  ['Slack webhook URL', /hooks\.slack\.com\/services\/[\w/]{20,}/],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b/],
  ['Anthropic API key', /\bsk-ant-[A-Za-z0-9_-]{30,}/],
  ['OpenAI API key', /\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}/],
  ['AWS access key id', /\bAKIA[0-9A-Z]{16}\b/],
  ['Cloudflare / bearer token assignment', /\b(?:CLOUDFLARE_RADAR_TOKEN|FIRMS_MAP_KEY|BARENTSWATCH_CLIENT_SECRET|DISCORD_WEBHOOK_URL)\s*[=:]\s*['"]?[A-Za-z0-9_\-:/.]{20,}/],
  ['generic secret assignment', /\b(?:api[_-]?key|client[_-]?secret|password|passwd|secret[_-]?key|access[_-]?token)\b\s*[=:]\s*['"][^'"\s]{16,}['"]/i],
];
// Files that must never be committed, whatever they contain.
const FORBIDDEN_FILES = [/(^|\/)\.env(\.[^/]*)?$/, /\.env\.(local|prod|production|secret)$/i, /service-account[^/]*\.json$/i, /-adminsdk-[^/]*\.json$/i, /\.(pem|p12|pfx|key)$/i];
const ALLOWED_ENV_FILES = new Set(['.env.example', '.env.emulator', '.env.e2e']);
const FAKE = /(123456789012|abcdefghij|0123456789ab|EXAMPLE|example|x{6,}|X{6,}|<[^>]*>|your[-_]?(key|token|secret)|REDACTED|\.\.\.)/;
const ALLOW_MARK = /secret-scan:\s*allow/;
const SKIP = [/^package-lock\.json$/, /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|pdf|zip)$/i];

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
const args = process.argv.slice(2);

/** [{file, line, text}] for the lines to scan. */
function addedLines(diffArgs) {
  const out = [];
  let file = null;
  let line = 0;
  for (const l of git('diff', '--no-color', '--no-ext-diff', '-U0', ...diffArgs).split('\n')) {
    if (l.startsWith('+++ ')) file = l.startsWith('+++ b/') ? l.slice(6) : null;
    else if (l.startsWith('@@')) line = Number(/\+(\d+)/.exec(l)?.[1] ?? 0) - 1;
    else if (file && l.startsWith('+')) out.push({ file, line: ++line, text: l.slice(1) });
  }
  return out;
}
function changedFiles(diffArgs) {
  return git('diff', '--name-only', '--diff-filter=ACMR', ...diffArgs).split('\n').filter(Boolean);
}
function allLines() {
  const out = [];
  for (const file of git('ls-files').split('\n').filter(Boolean)) {
    if (SKIP.some((r) => r.test(file))) continue;
    let text;
    try {
      text = git('show', `HEAD:${file}`);
    } catch {
      continue;
    }
    text.split('\n').forEach((t, i) => out.push({ file, line: i + 1, text: t }));
  }
  return out;
}

let lines;
let files;
if (args.includes('--all')) {
  files = git('ls-files').split('\n').filter(Boolean);
  lines = allLines();
} else if (args.includes('--range')) {
  const range = args[args.indexOf('--range') + 1];
  if (!range) throw new Error('--range needs A..B');
  files = changedFiles([range]);
  lines = addedLines([range]);
} else {
  files = changedFiles(['--cached']);
  lines = addedLines(['--cached']);
}

const findings = [];
for (const f of files) {
  const base = f.split('/').pop();
  if (ALLOWED_ENV_FILES.has(base)) continue;
  if (FORBIDDEN_FILES.some((r) => r.test(f))) findings.push(`${f}: file type that must never be committed`);
}
for (const { file, line, text } of lines) {
  if (SKIP.some((r) => r.test(file)) || ALLOW_MARK.test(text)) continue;
  for (const [kind, re] of RULES) {
    const m = re.exec(text);
    if (m && !FAKE.test(m[0])) {
      findings.push(`${file}:${line}: possible ${kind} (${m[0].slice(0, 4)}…, ${m[0].length} chars)`);
      break;
    }
  }
}

if (findings.length) {
  console.error(`secret-scan: ${findings.length} finding(s).${args.length ? '' : ' Nothing was committed.'}`);
  for (const f of findings) console.error(`  ${f}`);
  console.error('Remove the value (use an environment variable or GitHub secret). If it is a deliberate test value, add `secret-scan: allow` with a reason on that line.');
  process.exit(1);
}
console.log(`secret-scan: clean (${lines.length} lines in ${files.length} files)`);
