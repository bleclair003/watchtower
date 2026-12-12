import { useEffect, useMemo, useState } from 'react';
import { COLLECTIONS } from '@shared/domain/snapshot';
import type { EvidencePack } from '@shared/domain/analysis/evidencePack';
import { ANALYSIS_DOC_ID, checkReport, unpackReports, type AnalysisDoc, type StoredReport } from '@shared/domain/analysis/report';
import { CLAIMS_DOC_ID, unpackClaims, type Claim, type ClaimStep, type ClaimsDoc } from '@shared/domain/analysis/claims';
import { FORECASTS_DOC_ID, scoreLedger, unpackLedger, type ForecastDoc, type LedgerEntry, type Scorecard } from '@shared/domain/analysis/forecasts';
import { useData } from '../state/DataContext';

async function loadLive(): Promise<StoredReport[]> {
  const [{ doc, getDoc }, { getFirebase }] = await Promise.all([import('firebase/firestore'), import('./firebaseClient')]);
  const { db } = getFirebase();
  const snap = await getDoc(doc(db, COLLECTIONS.snapshots, ANALYSIS_DOC_ID));
  return snap.exists() ? unpackReports(snap.data() as AnalysisDoc) : [];
}

/** A simulated report over the demo pack, put through the same check as a real one. */
export function demoReport(pack: EvidencePack): StoredReport {
  const [a, b] = pack.items;
  const written = pack.generatedAt;
  const r = checkReport(
    'demo',
    {
      format: 1,
      writtenAt: written,
      packGeneratedAt: pack.generatedAt,
      model: 'simulated',
      promptVersion: '1',
      headline: '[SIMULATED] Activity is above its usual level in one region; nothing else stands out.',
      nothingToInfer: false,
      judgements: [
        a && b
          ? {
              claim: '[SIMULATED] Two independent signals point to heightened activity in the same area.',
              probability: 'likely',
              evidenceIds: [a.id, b.id],
              reasoning: '[SIMULATED] The items come from different origins and the count is above most comparable windows.',
              alternatives: ['[SIMULATED] A scheduled exercise'],
              weakenedBy: ['[SIMULATED] An exercise notice'],
              watch: ['[SIMULATED] Navigation warnings for the area'],
            }
          : null,
        { claim: '[SIMULATED] A claim citing an id that is not in the pack, dropped by the check.', probability: 'likely', evidenceIds: ['ev:invented'], reasoning: '[SIMULATED]' },
      ].filter(Boolean),
      forecasts: [],
      regions: [],
      gaps: ['[SIMULATED] Example gap: a source was down.'],
      continuity: '',
    },
    pack,
    written,
  );
  return { ...r, simulated: true };
}

/** v0.89.0: analyst reports (snapshots/analysis, 1 read per page visit); a simulated one in demo mode. */
export function useAnalysisReports(pack: EvidencePack | null): { reports: StoredReport[]; loading: boolean; error: string | null } {
  const data = useData();
  const demo = data.mode === 'demo';
  const [reports, setReports] = useState<StoredReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const demoReports = useMemo(() => (demo && pack ? [demoReport(pack)] : []), [demo, pack]);
  useEffect(() => {
    if (demo) return;
    let live = true;
    loadLive().then(
      (r) => {
        if (!live) return;
        setReports(r);
        setLoading(false);
      },
      (e: Error) => {
        if (!live) return;
        setLoading(false);
        setError(`Analyst reports unavailable: ${e.message}`);
      },
    );
    return () => {
      live = false;
    };
  }, [demo]);
  if (demo) return { reports: demoReports, loading: false, error: null };
  return { reports, loading, error };
}

/** A simulated ledger for demo mode: two resolved forecasts and one open. */
function demoLedger(now: number): LedgerEntry[] {
  const iso = (h: number) => new Date(now + h * 3_600_000).toISOString();
  const check = { kind: 'count' as const, regionId: 'red-sea', signal: 'maritime-incident', atLeast: 2 };
  return [
    { id: 'demo#2', reportId: 'demo', statement: '[SIMULATED] Two or more maritime incidents reported in the region within 48 hours.', probability: 0.6, check, writtenAt: iso(-6), deadline: iso(42), baseRate: 0.35, baseWindows: 60, status: 'open', observed: 1 },
    { id: 'demo#1', reportId: 'demo', statement: '[SIMULATED] A further incident is reported within 24 hours.', probability: 0.7, check: { ...check, atLeast: 1 }, writtenAt: iso(-60), deadline: iso(-36), baseRate: 0.5, baseWindows: 70, status: 'yes', observed: 2, resolvedAt: iso(-50) },
    { id: 'demo#0', reportId: 'demo', statement: '[SIMULATED] Five or more incidents within 24 hours.', probability: 0.2, check: { ...check, atLeast: 5 }, writtenAt: iso(-90), deadline: iso(-66), baseRate: 0.05, baseWindows: 70, status: 'no', observed: 1, resolvedAt: iso(-60) },
  ];
}

/** v0.90.0: the forecast ledger (snapshots/forecasts, 1 read per page visit). */
export function useForecastLedger(): { entries: LedgerEntry[]; card: Scorecard | null; simulated: boolean; error: string | null } {
  const data = useData();
  const demo = data.mode === 'demo';
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [demoEntries] = useState(() => (demo ? demoLedger(Date.now()) : []));
  useEffect(() => {
    if (demo) return;
    let live = true;
    (async () => {
      const [{ doc, getDoc }, { getFirebase }] = await Promise.all([import('firebase/firestore'), import('./firebaseClient')]);
      const snap = await getDoc(doc(getFirebase().db, COLLECTIONS.snapshots, FORECASTS_DOC_ID));
      return snap.exists() ? unpackLedger(snap.data() as ForecastDoc) : [];
    })().then(
      (e) => live && setEntries(e),
      (e: Error) => live && setError(`Forecast ledger unavailable: ${e.message}`),
    );
    return () => {
      live = false;
    };
  }, [demo]);
  const list = demo ? demoEntries : entries;
  const card = useMemo(() => (list.length ? scoreLedger(list) : null), [list]);
  return { entries: list, card, simulated: demo, error: demo ? null : error };
}

function demoClaims(now: number): Claim[] {
  const iso = (h: number) => new Date(now + h * 3_600_000).toISOString();
  const step = (h: number, action: ClaimStep['action'], probability: ClaimStep['probability'], extra: Partial<ClaimStep> = {}): ClaimStep => ({
    reportId: `demo${h}`,
    writtenAt: iso(h),
    action,
    probability,
    text: '[SIMULATED] claim',
    evidenceIds: ['ev:demo001'],
    flags: [],
    ...extra,
  });
  return [
    { id: 'demo-18#0', status: 'open', text: '[SIMULATED] Naval activity near the strait is above its usual level.', probability: 'very likely', firstAt: iso(-18), lastAt: iso(-6), evidenceIds: ['ev:demo001'], history: [step(-18, 'new', 'likely'), step(-12, 'maintained', 'likely'), step(-6, 'revised', 'very likely', { flags: ['Probability changed (likely → very likely) without new evidence.'] })] },
    { id: 'demo-12#1', status: 'withdrawn', text: '[SIMULATED] An outage was caused by a cable fault.', probability: 'likely', firstAt: iso(-12), lastAt: iso(-6), evidenceIds: ['ev:demo025'], history: [step(-12, 'new', 'likely'), step(-6, 'withdrawn', 'likely', { reason: '[SIMULATED] The operator reported a power failure.' })] },
  ];
}

/** v0.91.0: the claims ledger (snapshots/claims, 1 read per page visit). */
export function useClaims(): { claims: Claim[]; simulated: boolean; error: string | null } {
  const data = useData();
  const demo = data.mode === 'demo';
  const [claims, setClaims] = useState<Claim[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [demoList] = useState(() => (demo ? demoClaims(Date.now()) : []));
  useEffect(() => {
    if (demo) return;
    let live = true;
    (async () => {
      const [{ doc, getDoc }, { getFirebase }] = await Promise.all([import('firebase/firestore'), import('./firebaseClient')]);
      const snap = await getDoc(doc(getFirebase().db, COLLECTIONS.snapshots, CLAIMS_DOC_ID));
      return snap.exists() ? unpackClaims(snap.data() as ClaimsDoc) : [];
    })().then(
      (c) => live && setClaims(c),
      (e: Error) => live && setError(`Claims ledger unavailable: ${e.message}`),
    );
    return () => {
      live = false;
    };
  }, [demo]);
  return { claims: demo ? demoList : claims, simulated: demo, error: demo ? null : error };
}
