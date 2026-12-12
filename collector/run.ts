/**
 * WATCHTOWER collector CLI.
 *
 *   node collector/run.ts                      # write to Firestore (ADC credentials)
 *   node collector/run.ts --dry-run            # fetch + process, print results, write nothing
 *   node collector/run.ts --sources cisa-kev   # subset of sources
 *   node collector/run.ts --evaluate-only      # re-evaluate indicators on stored data; fetch nothing
 *
 * Environment:
 *   WATCHTOWER_PROJECT_ID     Firebase project id (required unless --dry-run)
 *   FIRESTORE_EMULATOR_HOST   e.g. 127.0.0.1:8080 to target the local emulator
 *   COLLECTOR_TRIGGER         schedule | manual | local (default: local)
 *   DISCORD_WEBHOOK_URL       optional Discord webhook for alert notifications (secret; never logged)
 *   WATCHTOWER_APP_URL        optional public dashboard URL for notification links
 *
 * Exit codes: 0 = all sources OK · 2 = completed but ≥1 source failed · 1 = fatal error.
 */
import { existsSync } from 'node:fs';
import { gitAnalysisExchange, type AnalysisExchange } from './lib/analysisRepo.ts';
import { parseArgs } from 'node:util';
import { ADAPTERS } from './adapters/index.ts';
import { runCollection } from './pipeline.ts';
import { MemoryStore } from './store/memory.ts';
import { isDiscordWebhookUrl } from './alerts/discord.ts';
import { AIS_SOURCE_ID, primeAisListening } from './adapters/aisSanctioned.ts';
import type { CollectorStore } from './store/types.ts';
import type { CollectionRun } from '../shared/domain/types.ts';
import { splitSnapshot } from '../shared/domain/snapshot.ts';
import { getSource } from '../shared/domain/sources.ts';

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      'dry-run': { type: 'boolean', default: false },
      'evaluate-only': { type: 'boolean', default: false },
      sources: { type: 'string' },
    },
  });

  const wanted = values.sources?.split(',').map((s) => s.trim()).filter(Boolean);
  const requested = wanted ? ADAPTERS.filter((a) => wanted.includes(a.sourceId)) : ADAPTERS;
  // Free-key sources without their key are NOT CONFIGURED: skipped, never reported as failures.
  const configured = (a: (typeof ADAPTERS)[number]) => (a.requiredEnv ?? []).every((v) => !!process.env[v]?.trim());
  const adapters = requested.filter(configured);
  for (const a of requested.filter((x) => !configured(x))) console.log(`SKIP ${a.sourceId.padEnd(26)} not configured (set ${a.requiredEnv!.join(', ')})`);
  if (wanted && requested.length !== wanted.length) {
    const known = ADAPTERS.map((a) => a.sourceId).join(', ');
    console.error(`Unknown source in --sources. Available: ${known}`);
    return 1;
  }

  let store: CollectorStore;
  if (values['dry-run']) {
    store = new MemoryStore();
  } else {
    const projectId = process.env.WATCHTOWER_PROJECT_ID?.trim();
    if (!projectId) {
      console.error('WATCHTOWER_PROJECT_ID is not set (use --dry-run to test without a database).');
      return 1;
    }
    const { FirestoreStore } = await import('./store/firestore.ts');
    store = new FirestoreStore(projectId);
    console.log(`Target: ${process.env.FIRESTORE_EMULATOR_HOST ? `emulator ${process.env.FIRESTORE_EMULATOR_HOST}` : 'Firestore'} · project ${projectId}`);
  }

  // The AIS window listens while the other sources are collected (no added run time).
  if (!values['evaluate-only'] && adapters.some((a) => a.sourceId === AIS_SOURCE_ID)) primeAisListening();

  const trigger = (process.env.COLLECTOR_TRIGGER ?? 'local') as CollectionRun['trigger'];
  console.log(`WATCHTOWER collection run · trigger=${trigger} · ${adapters.length} source(s)${values['dry-run'] ? ' · DRY RUN' : ''}`);

  const evaluateOnly = values['evaluate-only'];
  const webhook = process.env.DISCORD_WEBHOOK_URL?.trim() || null;
  let discordWebhookUrl: string | null = null;
  if (webhook && values['dry-run']) console.log('Discord: disabled for dry runs');
  else if (webhook && isDiscordWebhookUrl(webhook)) discordWebhookUrl = webhook;
  else if (webhook) console.error('DISCORD_WEBHOOK_URL is set but is not a Discord webhook URL — notifications disabled.');
  console.log(`Discord notifications: ${discordWebhookUrl ? 'configured' : 'not configured'}`);
  // v0.89.0: the private analysis repository, cloned by the workflow (ANALYSIS_DIR). Absent → no exchange.
  const analysisDir = process.env.ANALYSIS_DIR?.trim();
  let analysis: AnalysisExchange | undefined;
  if (analysisDir && !values['dry-run'] && existsSync(`${analysisDir}/.git`)) {
    analysis = gitAnalysisExchange(analysisDir, { now: Date.now(), always: process.env.ANALYSIS_PUBLISH === 'always' });
  }
  console.log(`Analysis repository: ${analysis ? 'connected' : 'not connected'}`);
  const { run, reports, snapshot } = await runCollection(evaluateOnly ? [] : adapters, store, {
    trigger,
    mode: evaluateOnly ? 'evaluate-only' : 'collect',
    trackedSourceIds: ADAPTERS.filter(configured).map((a) => a.sourceId),
    discordWebhookUrl,
    appUrl: process.env.WATCHTOWER_APP_URL?.trim() || undefined,
    brief: {
      hourUtc: Number.isInteger(Number(process.env.BRIEF_HOUR_UTC)) && process.env.BRIEF_HOUR_UTC?.trim() ? Number(process.env.BRIEF_HOUR_UTC) : undefined,
      force: process.env.FORCE_DAILY_BRIEF === '1',
    },
    analysis,
    log: (m) => console.log(m),
  });

  console.log(
    `Run ${run.id}: fetched ${run.recordsFetched} · imported ${run.recordsImported} · duplicates ${run.duplicatesSuppressed} · rejected ${run.recordsRejected} · alerts ${run.alertsCreated ?? 0} · notified ${run.notificationsSent ?? 0} · errors ${run.errors.length}`,
  );
  const parts = splitSnapshot(snapshot);
  const layersBytes = Buffer.byteLength(JSON.stringify(parts.layers));
  console.log(`Snapshot: ${snapshot.events.length} events, ${Buffer.byteLength(JSON.stringify(parts.main))} bytes; layers ${layersBytes} bytes`);
  // Firestore caps a document at 1 MiB; warn well before the layers document reaches it.
  if (layersBytes > 900_000) console.log(`WARN layers document is ${layersBytes} bytes, near Firestore's 1 MiB document limit: move a large layer to its own document`);
  if (values['dry-run']) {
    const { buildBrief } = await import('../shared/domain/brief/brief.ts');
    const { briefToText } = await import('./brief/dailyBrief.ts');
    console.log(`\n${briefToText(buildBrief(snapshot, Date.now()))}\n`);
  }
  if ('readCount' in store) {
    const fs = store as unknown as { readCount: number; cacheInfo: string };
    console.log(`Firestore: ~${fs.readCount} document reads this run (${fs.cacheInfo || 'no event cache used'})`);
  }
  if (values['dry-run']) {
    for (const e of snapshot.events.slice(0, 12)) console.log(`  · [${e.sourceId}] ${e.publishedAt?.slice(0, 10) ?? '----------'} ${e.title}`);
  }
  for (const s of snapshot.regionScores ?? []) {
    console.log(`  RAI ${s.regionId.padEnd(18)} ${s.score === null ? 'N/E' : String(s.score).padStart(3)} ${s.band ?? ''} · coverage ${Math.round(s.coverage * 100)}%`);
  }
  // A source with a known outage (shared/domain/sources.ts knownOutage) still shows as failing in its
  // health but does not fail the run, so a red run always means something new went wrong.
  const tolerated = (id: string) => !!getSource(id)?.knownOutage;
  for (const r of reports.filter((x) => !x.ok && tolerated(x.sourceId))) console.log(`NOTE ${r.sourceId}: known outage — ${getSource(r.sourceId)?.knownOutage}`);
  return reports.every((r) => r.ok || tolerated(r.sourceId)) && run.errors.every((e) => tolerated(e.sourceId)) ? 0 : 2;
}

main().then(
  (code) => process.exit(code),
  (err) => {
    console.error('FATAL:', err instanceof Error ? err.message : err);
    process.exit(1);
  },
);
