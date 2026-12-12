import { useEffect, useMemo, useState } from 'react';
import { Download, ExternalLink } from 'lucide-react';
import type { EvidenceItem, EvidenceKind, WindowStat } from '@shared/domain/analysis/evidencePack';
import { getRegion } from '@shared/domain/regions';
import { useEvidencePack } from '../data/useEvidencePack';
import { formatAge, formatUtc } from '../lib/time';
import { safeExternalUrl } from '../lib/sanitize';
import { Panel } from '../components/ui/Panel';
import { Tag } from '../components/ui/Tag';

const KIND_LABEL: Record<EvidenceKind, string> = {
  story: 'Stories (two or more outlets)',
  report: 'Reports',
  cluster: 'Tracking records, grouped',
  indicator: 'Indicators',
  rai: 'Regional activity index',
  meter: 'Meters at level 3 or higher',
  hotspot: 'Convergence hotspots',
  'country-hotspot': 'Country convergence',
  infrastructure: 'Infrastructure',
};
const KIND_ORDER: EvidenceKind[] = ['story', 'report', 'cluster', 'indicator', 'meter', 'rai', 'hotspot', 'country-hotspot', 'infrastructure'];
const regionName = (id: string) => (id === 'all' ? 'All regions' : (getRegion(id)?.name ?? id));

function StatRow({ s }: { s: WindowStat }) {
  const c = s.comparison;
  return (
    <tr className="border-t border-wt-line/60">
      <td className="px-1">{regionName(s.regionId)}</td>
      <td className="px-1">{s.signal}</td>
      <td className="px-1 text-right tabular-nums">{s.count}</td>
      <td className="px-1 text-right tabular-nums text-wt-fg-muted">{c ? c.median : '—'}</td>
      <td className="px-1 text-right tabular-nums text-wt-fg-muted">{c ? c.p90 : '—'}</td>
      <td className="px-1 text-right tabular-nums">{c ? `${c.percentile}%` : '—'}</td>
      <td className="px-1 text-right tabular-nums text-wt-fg-dim">{c ? c.windows : 'too few'}</td>
    </tr>
  );
}

function Item({ it, now }: { it: EvidenceItem; now: number }) {
  const url = it.url ? safeExternalUrl(it.url) : null;
  return (
    <li className="border-t border-wt-line/60 py-0.5">
      <div className="flex items-start gap-1.5">
        <code className="shrink-0 text-wt-fg-dim">{it.id}</code>
        <span className="min-w-0 flex-1">
          {it.text}
          {url && (
            <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="ml-1 inline-flex items-center text-wt-info" aria-label="Open the source">
              <ExternalLink size={9} aria-hidden />
            </a>
          )}
        </span>
        <Tag tone={it.origin === 'observed' ? 'info' : 'muted'}>{it.origin}</Tag>
        {it.independentOrigins !== undefined && <Tag tone="muted" title={it.sharedOrigins?.length ? `Merged: ${it.sharedOrigins.join(', ')}` : undefined}>{`${it.independentOrigins} origins`}</Tag>}
        <span className="shrink-0 tabular-nums text-wt-fg-dim">{formatAge(it.at, now)}</span>
      </div>
      {it.detail && <p className="pl-1 text-wt-fg-muted">{it.detail}</p>}
    </li>
  );
}

/** Analysis (v0.88.0): the evidence pack the scheduled analyst report will reason over. */
export default function AnalysisPage() {
  const { pack, simulated, loading, error } = useEvidencePack();
  const [now] = useState(() => Date.now());
  useEffect(() => {
    document.title = 'WATCHTOWER // ANALYSIS';
  }, []);
  const byKind = useMemo(() => {
    const m = new Map<EvidenceKind, EvidenceItem[]>();
    for (const it of pack?.items ?? []) m.set(it.kind, [...(m.get(it.kind) ?? []), it]);
    return m;
  }, [pack]);
  const download = () => {
    if (!pack) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(pack, null, 1)], { type: 'application/json' }));
    a.download = `watchtower-evidence-${pack.generatedAt.slice(0, 16).replace(/[:T]/g, '')}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const omitted = Object.entries(pack?.selection.omitted ?? {}).filter(([, n]) => n);

  return (
    <div className="grid min-h-0 flex-1 auto-rows-min gap-2 overflow-y-auto p-2 text-xs">
      <Panel
        title="Analysis — evidence pack"
        designator="AN"
        actions={
          <>
            {simulated && <Tag tone="warn">SIMULATED</Tag>}
            {pack && (
              <button type="button" onClick={download} className="inline-flex items-center gap-1 border border-wt-line-strong px-1 text-2xs hover:bg-wt-line/40">
                <Download size={10} aria-hidden /> JSON
              </button>
            )}
          </>
        }
        bodyClassName="p-2 space-y-1"
      >
        {loading && <p className="text-wt-fg-dim">Loading…</p>}
        {error && <p className="text-wt-warn">{error}</p>}
        {pack && (
          <>
            <p>
              Window {formatUtc(pack.window.from)} to {formatUtc(pack.window.to)} ({pack.window.hours} h) · built {formatAge(pack.generatedAt, now)} ago · {pack.historyDays} days of history for comparison · {pack.items.length} items
            </p>
            <p className="text-wt-fg-muted">
              This is what the scheduled analyst report will reason over: the records, indicators, meters and hotspots of the window, each with a citable id, plus counts against comparable earlier windows and what the
              sources could not see. The analyst report itself is not set up yet. {pack.note}
            </p>
            <details>
              <summary className="cursor-pointer text-wt-fg-dim">How items were chosen{omitted.length ? ` (left out by the per-kind limits or the size cap: ${omitted.map(([k, n]) => `${n} ${k}`).join(', ')})` : ''}</summary>
              <ul className="list-disc pl-4 text-wt-fg-muted">
                {pack.selection.rules.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </details>
          </>
        )}
      </Panel>

      {pack && (
        <>
          <Panel title="Coverage — what the sources could not see" designator="AN1" bodyClassName="p-2 space-y-1">
            {pack.coverage.failing.length ? (
              <ul>
                {pack.coverage.failing.map((f) => (
                  <li key={f.sourceId}>
                    <Tag tone={f.knownOutage ? 'muted' : 'warn'}>{f.knownOutage ? 'known outage' : 'failing'}</Tag> {f.name}
                    {f.since ? ` — last success ${formatAge(f.since, now)} ago` : ''}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-wt-fg-dim">No source failing.</p>
            )}
            {pack.coverage.quiet.length > 0 && (
              <p className="text-wt-fg-muted">
                Quiet (nothing new for longer than usual): {pack.coverage.quiet.map((q) => `${q.name} (${Math.round(q.hoursSinceNew)} h)`).join('; ')}
              </p>
            )}
            {pack.coverage.regions.length > 0 && (
              <p className="text-wt-fg-muted">Indicator coverage: {pack.coverage.regions.map((r) => `${regionName(r.regionId)} ${Math.round(r.indicatorCoverage * 100)}%`).join(' · ')}</p>
            )}
          </Panel>

          <Panel title="Counts against comparable windows" designator="AN2" bodyClassName="p-2">
            <p className="mb-1 text-wt-fg-muted">
              Records per region and signal in the window, against every earlier {pack.window.hours}-hour window since history starts. Percentile = share of earlier windows with fewer. Most unusual first. A count with too few
              earlier windows is not compared.
            </p>
            <table className="w-full text-2xs" aria-label="Counts against comparable windows">
              <thead className="text-wt-fg-dim">
                <tr>
                  <th className="px-1 text-left">REGION</th>
                  <th className="px-1 text-left">SIGNAL</th>
                  <th className="px-1 text-right">NOW</th>
                  <th className="px-1 text-right">USUAL</th>
                  <th className="px-1 text-right">P90</th>
                  <th className="px-1 text-right">PCTL</th>
                  <th className="px-1 text-right">WINDOWS</th>
                </tr>
              </thead>
              <tbody>
                {pack.windowStats.map((s) => (
                  <StatRow key={`${s.regionId}|${s.signal}`} s={s} />
                ))}
              </tbody>
            </table>
            <h3 className="mt-2 text-wt-fg-dim">USUALLY REPORTED, MISSING NOW</h3>
            {pack.absences.length ? (
              <ul>
                {pack.absences.map((a) => (
                  <li key={`${a.regionId}|${a.signal}`}>
                    {regionName(a.regionId)} · {a.signal}: {a.count} now, usually {a.comparison?.median} (sources working: {a.usualSources.join(', ')})
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-wt-fg-dim">None: nothing that is usually reported here is missing while its sources work.</p>
            )}
          </Panel>

          <Panel title="Evidence items" designator="AN3" bodyClassName="p-2 space-y-2">
            {KIND_ORDER.filter((k) => byKind.get(k)?.length).map((k) => (
              <section key={k} aria-label={KIND_LABEL[k]}>
                <h3 className="text-wt-fg-dim">
                  {KIND_LABEL[k].toUpperCase()} ({byKind.get(k)!.length})
                </h3>
                <ul>
                  {byKind.get(k)!.map((it) => (
                    <Item key={it.id} it={it} now={now} />
                  ))}
                </ul>
              </section>
            ))}
            {!pack.items.length && <p className="text-wt-fg-dim">No items in this window.</p>}
          </Panel>
        </>
      )}
    </div>
  );
}
