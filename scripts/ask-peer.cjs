// Windows, Node 20+. Pass the question on stdin so it stays out of process arguments.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { spawnSync } = require('node:child_process')
const home = os.homedir()
const target = process.argv[2]
if (!['claude', 'codex'].includes(target) || process.argv.length !== 3 || process.stdin.isTTY) {
  throw Error('Pipe a question to node ask-peer.cjs claude (or codex)')
}
const question = fs.readFileSync(0, 'utf8').trim()
if (!question || question.length > 24000) throw Error('Expected 1–24000 characters')
if (process.env.WATCHTOWER_PEER) throw Error('Nested requests are disabled')
function claudePath() {
  const installed = path.join(home, '.local/bin/claude.exe')
  if (fs.existsSync(installed)) return installed
  const root = path.join(home, 'AppData/Local/Claude-Data/claude_pzs8sxrjxfjjc/claude-code')
  for (const version of fs.readdirSync(root).filter(v => /^\d+\.\d+\.\d+$/.test(v))
    .sort((a,b) => b.localeCompare(a, 'en', {numeric:true}))) {
    for (const build of fs.readdirSync(path.join(root, version))) {
      const file = path.join(root, version, build, 'claude.exe')
      if (fs.existsSync(file)) return file
    }
  }
  throw Error('Claude Code executable missing')
}
const claude = target === 'claude'
const exe = claude ? claudePath() : process.execPath
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wt-peer-'))
const output = path.join(dir, 'reply.txt')
const args = claude
  ? ['-p','--tools','','--strict-mcp-config','--disable-slash-commands','--setting-sources','','--no-session-persistence']
  : [path.join(home,'AppData/Roaming/npm/node_modules/@openai/codex/bin/codex.js'),
     'exec','--ephemeral','--ignore-user-config','--skip-git-repo-check','--sandbox','read-only','-o',output,'-']
const env = {...process.env, WATCHTOWER_PEER:'1'}
for (const key of ['ANTHROPIC_API_KEY','ANTHROPIC_AUTH_TOKEN','OPENAI_API_KEY','CODEX_API_KEY','CLAUDECODE']) delete env[key]
try {
  const result = spawnSync(exe,args,{cwd:dir,env,windowsHide:true,encoding:'utf8',timeout:180000,
    input:'You are the second reviewer for Watchtower. Answer only from the supplied text. Do not use tools, call another assistant, or take actions.\n'+question+'\n'})
  if (result.error) throw result.error
  if (result.status !== 0) {
    console.error((result.stderr || result.stdout || 'Peer failed').slice(-1200))
    process.exitCode = 1
  } else {
    const reply = (claude ? result.stdout : fs.readFileSync(output,'utf8')).trim()
    if (!reply) throw Error('Empty reply')
    console.log(reply)
  }
} finally {
  if (fs.existsSync(output)) fs.unlinkSync(output)
  fs.rmdirSync(dir)
}
