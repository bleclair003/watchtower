import { useEffect, useState } from 'react';
import { COLLECTIONS, type DashboardSnapshot } from '@shared/domain/snapshot';
import { buildEvidencePack, EVIDENCE_DOC_ID, unpackEvidence, type EvidenceDoc, type EvidencePack } from '@shared/domain/analysis/evidencePack';
import { useData } from '../state/DataContext';

async function loadLive(): Promise<EvidencePack | null> {
  const [{ doc, getDoc }, { getFirebase }] = await Promise.all([import('firebase/firestore'), import('./firebaseClient')]);
  const { db } = getFirebase();
  const snap = await getDoc(doc(db, COLLECTIONS.snapshots, EVIDENCE_DOC_ID));
  return snap.exists() ? unpackEvidence(snap.data() as EvidenceDoc) : null;
}

/**
 * v0.88.0: the evidence pack (snapshots/evidence, 1 read per page visit). In demo mode it is built in the
 * browser from the simulated records, and marked simulated.
 */
export function useEvidencePack(): { pack: EvidencePack | null; simulated: boolean; loading: boolean; error: string | null } {
  const data = useData();
  const demo = data.mode === 'demo';
  const [pack, setPack] = useState<EvidencePack | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    if (demo) {
      const snapshot = {
        sourceStatus: data.sourceStatus,
        regionScores: data.regionScores,
        scoreHistory: data.scoreHistory,
        indicatorEvaluations: data.indicatorEvaluations,
        infrastructure: data.infrastructure ?? undefined,
        convergence: data.convergence ?? undefined,
      } as unknown as DashboardSnapshot;
      setPack(buildEvidencePack({ now: Date.now(), events: data.events, snapshot, meters: data.meters, windowHours: 72 }));
      setLoading(false);
      return;
    }
    loadLive().then(
      (p) => {
        if (!live) return;
        setPack(p);
        setLoading(false);
        if (!p) setError('No evidence pack yet: it is written by the next collection run.');
      },
      (e: Error) => {
        if (!live) return;
        setLoading(false);
        setError(`Evidence pack unavailable: ${e.message}`);
      },
    );
    return () => {
      live = false;
    };
    // Demo data is fixed for the session; live mode loads once per visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo]);
  return { pack, simulated: demo, loading, error };
}
