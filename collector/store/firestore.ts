import type { MetersSnapshot } from '../../shared/domain/meters/types.ts';
import { initializeApp, applicationDefault, getApps, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import type { CollectionRun, IntelligenceEvent, SourceStatus } from '../../shared/domain/types.ts';
import type { RadioGuide } from '../../shared/domain/shortwave.ts';
import { SHIPS_DOC_ID, type ShipTrafficDoc } from '../../shared/domain/shipTraffic.ts';
import { SATELLITES_DOC_ID, type SatellitesSnapshot } from '../../shared/domain/satellites.ts';
import { EVIDENCE_DOC_ID, type EvidenceDoc } from '../../shared/domain/analysis/evidencePack.ts';
import { ANALYSIS_DOC_ID, type AnalysisDoc } from '../../shared/domain/analysis/report.ts';
import { FORECASTS_DOC_ID, type ForecastDoc } from '../../shared/domain/analysis/forecasts.ts';
import { CLAIMS_DOC_ID, type ClaimsDoc } from '../../shared/domain/analysis/claims.ts';
import { RADIO_GUIDE_DOC_ID, METERS_DOC_ID, COLLECTIONS, LAYERS_DOC_ID, SNAPSHOT_DOC_ID, joinSnapshot, splitSnapshot, type DashboardSnapshot, type LayersSnapshot } from '../../shared/domain/snapshot.ts';
import type { IndicatorTransition, ScoreHistoryPoint } from '../../shared/domain/indicators/types.ts';
import type { AlertRecord } from '../../shared/domain/alerts/types.ts';
import type { AlertingState, CollectorStore } from './types.ts';
import { BUCKET_SCHEMA_VERSION, BUCKET_WINDOW_DAYS, BucketCache, windowStartDate, type DayBucketDoc } from './dayBuckets.ts';

const BUCKET_MARKER = 'eventDays';

/**
 * Firestore-backed store using the Admin SDK.
 *
 * Credentials: Application Default Credentials. In GitHub Actions these come
 * from google-github-actions/auth (service-account JSON or Workload Identity
 * Federation). Locally against the emulator, set FIRESTORE_EMULATOR_HOST and
 * no credentials are needed. Credentials are never read from this repository.
 */
export class FirestoreStore implements CollectorStore {
  private readonly db: Firestore;
  private cache: BucketCache | null = null;
  private cacheLoading: Promise<BucketCache> | null = null;
  /** Documents read by this store instance (Firestore bills per document read). */
  readCount = 0;
  /** How the bucket cache was obtained this run, for the run log. */
  cacheInfo = '';

  constructor(projectId: string) {
    const emulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
    // Tell Google client libraries the project explicitly so they don't probe the GCE metadata server.
    process.env.GOOGLE_CLOUD_PROJECT ??= projectId;
    const app: App =
      getApps()[0] ?? initializeApp(emulator ? { projectId } : { projectId, credential: applicationDefault() });
    this.db = getFirestore(app);
    this.db.settings({ ignoreUndefinedProperties: true });
  }

  async getSourceState<S>(id: string) {
    const snap = await this.db.collection(COLLECTIONS.sourceState).doc(id).get();
    this.readCount++;
    if (!snap.exists) return null;
    const d = snap.data();
    // v0.79.1: state is stored as one JSON string; older documents hold it as a map.
    if (typeof d?.stateJson === 'string') return JSON.parse(d.stateJson) as S;
    return (d?.state ?? null) as S | null;
  }
  async putSourceState(id: string, state: unknown) {
    // One JSON string, not a map: Firestore indexes every field of a map, and large states (the ship
    // tracker keeps thousands of keyed entries) hit its 40,000 index entries per document limit.
    await this.db.collection(COLLECTIONS.sourceState).doc(id).set({ stateJson: JSON.stringify(state ?? null), updatedAt: new Date().toISOString() });
  }
  async getSourceStatus(id: string) {
    const snap = await this.db.collection(COLLECTIONS.sourceStatus).doc(id).get();
    this.readCount++;
    return snap.exists ? (snap.data() as SourceStatus) : null;
  }
  async putSourceStatus(s: SourceStatus) {
    await this.db.collection(COLLECTIONS.sourceStatus).doc(s.sourceId).set(s);
  }
  /**
   * Loads the day-bucket cache once per run. First use ever (no marker): builds the buckets
   * from the `events` collection, a one-time cost of one read per recent event.
   */
  private async buckets(): Promise<BucketCache> {
    if (this.cache) return this.cache;
    this.cacheLoading ??= (async () => {
      const cache = new BucketCache(windowStartDate(Date.now()));
      const marker = await this.db.collection(COLLECTIONS.collectorState).doc(BUCKET_MARKER).get();
      this.readCount++;
      if (marker.exists && marker.data()?.version === BUCKET_SCHEMA_VERSION) {
        const snap = await this.db.collection(COLLECTIONS.eventDays).where('date', '>=', cache.windowStart).get();
        this.readCount += Math.max(1, snap.size);
        for (const d of snap.docs) {
          const b = d.data() as DayBucketDoc;
          cache.upsert(b.events ?? []);
          cache.storedParts.set(b.date, Math.max(cache.storedParts.get(b.date) ?? 0, (b.part ?? 0) + 1));
        }
        this.cacheInfo = `day buckets: ${snap.size} docs, ${cache.size} events`;
      } else {
        const snap = await this.db.collection(COLLECTIONS.events).where('collectedAt', '>=', `${cache.windowStart}T00:00:00.000Z`).get();
        this.readCount += Math.max(1, snap.size);
        const days = cache.upsert(snap.docs.map((d) => d.data() as IntelligenceEvent));
        const { set } = cache.docsFor(days, new Date().toISOString());
        for (let i = 0; i < set.length; i += 400) {
          const batch = this.db.batch();
          for (const s of set.slice(i, i + 400)) batch.set(this.db.collection(COLLECTIONS.eventDays).doc(s.id), s.doc);
          await batch.commit();
        }
        await this.db.collection(COLLECTIONS.collectorState).doc(BUCKET_MARKER).set({
          version: BUCKET_SCHEMA_VERSION,
          windowDays: BUCKET_WINDOW_DAYS,
          builtAt: new Date().toISOString(),
          builtFromEvents: snap.size,
        });
        this.cacheInfo = `day buckets built from ${snap.size} events (one-time)`;
      }
      this.cache = cache;
      return cache;
    })();
    return this.cacheLoading;
  }

  async filterNewEventIds(ids: string[]) {
    const cache = await this.buckets();
    const fresh = new Set<string>();
    // Ids in the cache are known; only ids outside it (older than the window) cost a read each.
    const unknown = ids.filter((id) => !cache.has(id));
    for (let i = 0; i < unknown.length; i += 100) {
      const refs = unknown.slice(i, i + 100).map((id) => this.db.collection(COLLECTIONS.events).doc(id));
      const snaps = await this.db.getAll(...refs);
      this.readCount += refs.length;
      snaps.forEach((s) => !s.exists && fresh.add(s.id));
    }
    return fresh;
  }
  async getEvents(ids: string[]) {
    const cache = await this.buckets();
    const cached = cache.collectedSince('').filter((e) => ids.includes(e.id));
    const missing = ids.filter((id) => !cache.has(id));
    const out: IntelligenceEvent[] = [...cached];
    for (let i = 0; i < missing.length; i += 100) {
      const refs = missing.slice(i, i + 100).map((id) => this.db.collection(COLLECTIONS.events).doc(id));
      const snaps = await this.db.getAll(...refs);
      this.readCount += refs.length;
      for (const s of snaps) if (s.exists) out.push(s.data() as IntelligenceEvent);
    }
    return out;
  }
  /** Writes events and their day buckets in the same batch, so the cache cannot drift from the archive. */
  private async writeWithBuckets(events: IntelligenceEvent[], mode: 'create' | 'set') {
    const cache = await this.buckets();
    for (let i = 0; i < events.length; i += 300) {
      const chunk = events.slice(i, i + 300);
      const batch = this.db.batch();
      for (const e of chunk) {
        const ref = this.db.collection(COLLECTIONS.events).doc(e.id);
        // create() fails if the doc exists: a second guard against duplicate ingestion.
        if (mode === 'create') batch.create(ref, e);
        else batch.set(ref, e);
      }
      const inWindow = chunk.filter((e) => cache.covers(e.collectedAt));
      const { set, remove } = cache.docsFor(cache.upsert(inWindow), new Date().toISOString());
      for (const s of set) batch.set(this.db.collection(COLLECTIONS.eventDays).doc(s.id), s.doc);
      for (const id of remove) batch.delete(this.db.collection(COLLECTIONS.eventDays).doc(id));
      await batch.commit();
    }
  }
  async replaceEvents(events: IntelligenceEvent[]) {
    await this.writeWithBuckets(events, 'set');
  }
  async putEvents(events: IntelligenceEvent[]) {
    await this.writeWithBuckets(events, 'create');
  }
  async putRun(run: CollectionRun) {
    await this.db.collection(COLLECTIONS.collectionRuns).doc(run.id).set(run);
  }
  async eventsCollectedSince(sinceIso: string, limit: number) {
    const cache = await this.buckets();
    if (cache.covers(sinceIso)) return cache.collectedSince(sinceIso);
    // Older than the bucket window: fall back to a (capped) query.
    // Single-field range + order on collectedAt: served by Firestore's automatic index.
    const snap = await this.db
      .collection(COLLECTIONS.events)
      .where('collectedAt', '>=', sinceIso)
      .orderBy('collectedAt', 'desc')
      .limit(limit)
      .get();
    this.readCount += Math.max(1, snap.size);
    return snap.docs.map((d) => d.data() as IntelligenceEvent);
  }
  async countEvents() {
    const agg = await this.db.collection(COLLECTIONS.events).count().get();
    this.readCount += Math.max(1, Math.ceil(agg.data().count / 1000));
    return agg.data().count;
  }
  async getSnapshot() {
    const [snap, layers] = await Promise.all([
      this.db.collection(COLLECTIONS.snapshots).doc(SNAPSHOT_DOC_ID).get(),
      this.db.collection(COLLECTIONS.snapshots).doc(LAYERS_DOC_ID).get(),
    ]);
    this.readCount += 2;
    return snap.exists ? joinSnapshot(snap.data() as DashboardSnapshot, layers.exists ? (layers.data() as LayersSnapshot) : null) : null;
  }
  async putRaiPoint(p: ScoreHistoryPoint) {
    await this.db.collection(COLLECTIONS.raiHistory).doc(p.at.replace(/[:.]/g, '-')).set(p);
  }
  async putIndicatorTransitions(transitions: IndicatorTransition[]) {
    for (let i = 0; i < transitions.length; i += 400) {
      const batch = this.db.batch();
      for (const t of transitions.slice(i, i + 400)) {
        batch.set(this.db.collection(COLLECTIONS.indicatorHistory).doc(`${t.at.replace(/[:.]/g, '-')}_${t.indicatorId}`), t);
      }
      await batch.commit();
    }
  }
  async listAlertRules() {
    const snap = await this.db.collection(COLLECTIONS.alertRules).limit(200).get();
    this.readCount += Math.max(1, snap.size);
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  }
  async listWatchlists() {
    const snap = await this.db.collection(COLLECTIONS.watchlists).limit(50).get();
    this.readCount += Math.max(1, snap.size);
    return snap.docs.map((d) => ({ uid: d.id, data: d.data() }));
  }
  async listWatchAreas() {
    const snap = await this.db.collection(COLLECTIONS.watchAreas).limit(100).get();
    this.readCount += Math.max(1, snap.size);
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  }
  async listMembers() {
    const snap = await this.db.collection(COLLECTIONS.members).limit(500).get();
    this.readCount += Math.max(1, snap.size);
    return snap.docs.map((d) => d.data());
  }
  async filterNewAlertIds(ids: string[]) {
    const fresh = new Set<string>();
    for (let i = 0; i < ids.length; i += 100) {
      const refs = ids.slice(i, i + 100).map((id) => this.db.collection(COLLECTIONS.alerts).doc(id));
      if (!refs.length) continue;
      (await this.db.getAll(...refs)).forEach((s) => !s.exists && fresh.add(s.id));
      this.readCount += refs.length;
    }
    return fresh;
  }
  async putAlerts(alerts: AlertRecord[]) {
    for (let i = 0; i < alerts.length; i += 400) {
      const batch = this.db.batch();
      for (const a of alerts.slice(i, i + 400)) batch.create(this.db.collection(COLLECTIONS.alerts).doc(a.id), a);
      await batch.commit();
    }
  }
  async updateAlertCorroboration(id: string, corroboration: NonNullable<AlertRecord['corroboration']>) {
    await this.db.collection(COLLECTIONS.alerts).doc(id).update({ corroboration });
  }
  async updateAlertDelivery(ids: string[], delivery: AlertRecord['delivery']) {
    for (let i = 0; i < ids.length; i += 400) {
      const batch = this.db.batch();
      for (const id of ids.slice(i, i + 400)) batch.update(this.db.collection(COLLECTIONS.alerts).doc(id), { delivery });
      await batch.commit();
    }
  }
  async getCollectorState<T>(key: string) {
    const snap = await this.db.collection(COLLECTIONS.collectorState).doc(key).get();
    this.readCount++;
    return snap.exists ? (snap.data() as T) : null;
  }
  async putCollectorState(key: string, value: unknown) {
    await this.db.collection(COLLECTIONS.collectorState).doc(key).set(value as Record<string, unknown>);
  }
  async getMetersSnapshot() {
    const snap = await this.db.collection(COLLECTIONS.snapshots).doc(METERS_DOC_ID).get();
    this.readCount++;
    return snap.exists ? (snap.data() as MetersSnapshot) : null;
  }
  async putMetersSnapshot(m: MetersSnapshot) {
    await this.db.collection(COLLECTIONS.snapshots).doc(METERS_DOC_ID).set(m);
  }
  async putShipTraffic(d: ShipTrafficDoc) {
    await this.db.collection(COLLECTIONS.snapshots).doc(SHIPS_DOC_ID).set(d);
  }
  async putSatellites(d: SatellitesSnapshot) {
    await this.db.collection(COLLECTIONS.snapshots).doc(SATELLITES_DOC_ID).set(d);
  }
  async putEvidence(d: EvidenceDoc) {
    await this.db.collection(COLLECTIONS.snapshots).doc(EVIDENCE_DOC_ID).set(d);
  }
  async getAnalysis() {
    const snap = await this.db.collection(COLLECTIONS.snapshots).doc(ANALYSIS_DOC_ID).get();
    this.readCount++;
    return snap.exists ? (snap.data() as AnalysisDoc) : null;
  }
  async putAnalysis(d: AnalysisDoc) {
    await this.db.collection(COLLECTIONS.snapshots).doc(ANALYSIS_DOC_ID).set(d);
  }
  async getForecasts() {
    const snap = await this.db.collection(COLLECTIONS.snapshots).doc(FORECASTS_DOC_ID).get();
    this.readCount++;
    return snap.exists ? (snap.data() as ForecastDoc) : null;
  }
  async putForecasts(d: ForecastDoc) {
    await this.db.collection(COLLECTIONS.snapshots).doc(FORECASTS_DOC_ID).set(d);
  }
  async getClaims() {
    const snap = await this.db.collection(COLLECTIONS.snapshots).doc(CLAIMS_DOC_ID).get();
    this.readCount++;
    return snap.exists ? (snap.data() as ClaimsDoc) : null;
  }
  async putClaims(d: ClaimsDoc) {
    await this.db.collection(COLLECTIONS.snapshots).doc(CLAIMS_DOC_ID).set(d);
  }
  async getRadioGuide() {
    const snap = await this.db.collection(COLLECTIONS.snapshots).doc(RADIO_GUIDE_DOC_ID).get();
    this.readCount++;
    return snap.exists ? (snap.data() as RadioGuide) : null;
  }
  async putRadioGuide(g: RadioGuide) {
    await this.db.collection(COLLECTIONS.snapshots).doc(RADIO_GUIDE_DOC_ID).set(g);
  }
  async getAlertingState() {
    const snap = await this.db.collection(COLLECTIONS.collectorState).doc('alerting').get();
    this.readCount++;
    return snap.exists ? (snap.data() as AlertingState) : null;
  }
  async putAlertingState(s: AlertingState) {
    await this.db.collection(COLLECTIONS.collectorState).doc('alerting').set(s);
  }
  async putSnapshot(s: DashboardSnapshot) {
    // Layers first: a page that reads both never sees new layers missing behind an old dashboard for long.
    const { main, layers } = splitSnapshot(s);
    await this.db.collection(COLLECTIONS.snapshots).doc(LAYERS_DOC_ID).set(layers);
    await this.db.collection(COLLECTIONS.snapshots).doc(SNAPSHOT_DOC_ID).set(main);
  }
}
