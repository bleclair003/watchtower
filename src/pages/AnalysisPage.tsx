import { useEffect, useMemo, useState } from 'react';
import { Download, ExternalLink } from 'lucide-react';
import type { EvidenceItem, EvidenceKind, WindowStat } from '@shared/domain/analysis/evidencePack';
import { getRegion } from '@shared/domain/regions';
import { useEvidencePack } from '../data/useEvidencePack';
import { useAnalysisReports, useClaims, useForecastLedger } from '../data/useAnalysisReports';
import { drift, type Claim } from '@shared/domain/analysis/claims';
import type { LedgerEntry } from '@shared/domain/analysis/forecasts';
import { PROBABILITY_SCALE, type StoredReport } from '@shared/domain/analysis/report';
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

function Report({ r, now }: { r: StoredReport; now: number }) {
  const kept = r.judgements.filter((j) => j.status === 'kept');
  const dropped = r.judgements.filter((j) => j.status === 'dropped');
  const cite = (ids: string[]) =>
    ids.map((id) => {
      const c = r.cited[id];
      const url = c?.url ? safeExternalUrl(c.url) : null;
      return (
        <li key={id} className="text-wt-fg-muted">
          <code className="text-wt-fg-dim">{id}</code> {c ? c.text : '(not in the pack)'}
          {url && (
            <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="ml-1 inline-flex items-center text-wt-info" aria-label="Open the source">
              <ExternalLink size={9} aria-hidden />
            </a>
          )}
        </li>
      );
    });
  return (
    <article className="space-y-1" aria-label={`Analyst report ${r.id}`}>
      <p className="font-semibold">{r.headline || '(no headline)'}</p>
      <p className="text-2xs text-wt-fg-dim">
        Written {formatAge(r.writtenAt, now)} ago ({formatUtc(r.writtenAt)}) · evidence pack of {r.packGeneratedAt ? formatUtc(r.packGeneratedAt) : 'unknown time'} · {r.model} · prompt v{r.promptVersion}
      </p>
      {r.nothingToInfer && <p className="text-wt-fg-muted">The analyst found nothing to infer beyond what the evidence items already say.</p>}
      {kept.map((j, i) => (
        <section key={i} className="border-l-2 border-wt-line-strong pl-2">
          <p>
            {j.probability && <Tag tone="info">{j.probability}</Tag>} {j.claim}{' '}
            {j.claimId && (
              <Tag tone="muted" title={j.claimId === j.continues ? 'Continues an earlier claim' : 'New claim'}>
                {j.claimId === j.continues ? `continues ${j.claimId}` : `claim ${j.claimId}`}
              </Tag>
            )}
          </p>
          {j.reasoning && <p className="text-wt-fg-muted">{j.reasoning}</p>}
          {j.flags.length > 0 && <p className="text-wt-warn">{j.flags.join(' ')}</p>}
          <details>
            <summary className="cursor-pointer text-wt-fg-dim">Evidence ({j.evidenceIds.length}), alternatives and what to watch</summary>
            <ul>{cite(j.evidenceIds)}</ul>
            {j.alternatives.length > 0 && <p className="text-wt-fg-muted">Other explanations: {j.alternatives.join('; ')}</p>}
            {j.weakenedBy.length > 0 && <p className="text-wt-fg-muted">Weakened by: {j.weakenedBy.join('; ')}</p>}
            {j.watch.length > 0 && <p className="text-wt-fg-muted">Watch: {j.watch.join('; ')}</p>}
          </details>
        </section>
      ))}
      {r.forecasts.length > 0 && (
        <section>
          <h3 className="text-wt-fg-dim">FORECASTS</h3>
          <ul>
            {r.forecasts.map((f, i) => (
              <li key={i}>
                <span className="tabular-nums">{Math.round(f.probability * 100)}%</span> {f.statement} — by {formatUtc(f.deadline)}. <span className="text-wt-fg-muted">Resolves yes if: {f.resolution}</span>{' '}
                <Tag tone={f.check ? 'info' : 'muted'} title={f.check ? `At least ${f.check.atLeast} × ${f.check.signal} in ${regionName(f.check.regionId)}` : 'No machine-checkable condition'}>
                  {f.check ? 'scored' : 'not scored'}
                </Tag>
              </li>
            ))}
          </ul>
        </section>
      )}
      {r.regions.length > 0 && (
        <p className="text-wt-fg-muted">
          {r.regions.map((x) => `${regionName(x.regionId)}: ${x.status}`).join(' · ')}
        </p>
      )}
      {r.gaps.length > 0 && <p className="text-wt-fg-muted">Gaps: {r.gaps.join('; ')}</p>}
      {r.withdrawn.length > 0 && (
        <p className="text-wt-fg-muted">
          Withdrawn: {r.withdrawn.map((w) => `${w.claimId}${w.reason ? ` (${w.reason})` : ''}`).join('; ')}
        </p>
      )}
      {r.continuity && <p className="text-wt-fg-muted">Since the last report: {r.continuity}</p>}
      {(dropped.length > 0 || r.problems.length > 0) && (
        <details>
          <summary className="cursor-pointer text-wt-warn">Removed by the check ({dropped.length} judgement(s), {r.problems.length} note(s))</summary>
          <ul className="text-wt-fg-muted">
            {r.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
            {dropped.map((j, i) => (
              <li key={i}>
                Dropped: {j.claim} — {j.flags.join(' ')}
              </li>
            ))}
          </ul>
        </details>
      )}
    </article>
  );
}

const CLAIM_TONE = { open: 'info', withdrawn: 'warn', lapsed: 'muted' } as const;

function ClaimRow({ c, now }: { c: Claim; now: number }) {
  const d = drift(c);
  const flags = c.history.flatMap((h) => h.flags);
  const last = c.history[c.history.length - 1];
  return (
    <li className="border-t border-wt-line/60 py-0.5">
      <div className="flex items-start gap-1.5">
        <Tag tone={CLAIM_TONE[c.status]}>{c.status}</Tag>
        <span className="min-w-0 flex-1">
          {c.text} <span className="text-wt-fg-dim">({c.probability ?? 'no probability'})</span>
        </span>
        <span className="shrink-0 tabular-nums text-wt-fg-dim" title={`First made ${formatUtc(c.firstAt)}`}>
          {c.history.filter((h) => h.action !== 'lapsed' && h.action !== 'withdrawn').length} report(s) · since {formatAge(c.firstAt, now)}
        </span>
      </div>
      <p className="pl-1 text-wt-fg-muted">
        <code className="text-wt-fg-dim">{c.id}</code> · {c.history.map((h) => (h.action === 'new' || h.action === 'lapsed' || h.action === 'withdrawn' ? h.action : `${h.action} (${h.probability ?? '—'})`)).join(' → ')}
        {d !== 0 && ` · ${d > 0 ? '+' : ''}${d} step(s) on the probability scale since first made`}
        {last.action === 'withdrawn' && last.reason && ` · reason: ${last.reason}`}
      </p>
      {flags.length > 0 && <p className="pl-1 text-wt-warn">{flags.join(' ')}</p>}
    </li>
  );
}

const pct = (p: number | null) => (p === null ? '—' : `${Math.round(p * 100)}%`);
const STATUS_TONE = { open: 'muted', yes: 'info', no: 'warn' } as const;

function ForecastRow({ e }: { e: LedgerEntry }) {
  return (
    <tr className="border-t border-wt-line/60 align-top">
      <td className="px-1">{e.statement}</td>
      <td className="px-1 text-right tabular-nums">{pct(e.probability)}</td>
      <td className="px-1 text-right tabular-nums text-wt-fg-muted" title={e.baseRate === null ? `Only ${e.baseWindows} comparable periods` : `${e.baseWindows} comparable periods`}>
        {pct(e.baseRate)}
      </td>
      <td className="px-1 whitespace-nowrap">
        ≥{e.check.atLeast} {e.check.signal} · {regionName(e.check.regionId)}
      </td>
      <td className="px-1 text-right tabular-nums">{e.observed}</td>
      <td className="px-1 whitespace-nowrap">{formatUtc(e.deadline)}</td>
      <td className="px-1">
        <Tag tone={STATUS_TONE[e.status]}>{e.status}</Tag>
      </td>
    </tr>
  );
}

/** Analysis (v0.88.0): the evidence pack; v0.89.0: the scheduled analyst's reports, checked against it; v0.90.0: forecast scores. */
export default function AnalysisPage() {
  const { pack, simulated, loading, error } = useEvidencePack();
  const reports = useAnalysisReports(pack);
  const ledger = useForecastLedger();
  const claims = useClaims();
  const [shown, setShown] = useState(0);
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
      <Panel title="Analyst report" designator="AN0" actions={reports.reports[shown]?.simulated ? <Tag tone="warn">SIMULATED</Tag> : <Tag tone="muted">MACHINE INFERENCE</Tag>} bodyClassName="p-2 space-y-1">
        {reports.loading && <p className="text-wt-fg-dim">Loading…</p>}
        {reports.error && <p className="text-wt-warn">{reports.error}</p>}
        {!reports.loading && !reports.error && !reports.reports.length && (
          <p className="text-wt-fg-dim">No analyst report yet. A scheduled Claude session writes one every 6 hours from the evidence pack below; the next collection run imports it.</p>
        )}
        {reports.reports.length > 1 && (
          <label className="flex items-center gap-1 text-2xs text-wt-fg-dim">
            Report
            <select value={shown} onChange={(e) => setShown(Number(e.target.value))} className="border border-wt-line-strong bg-transparent px-1">
              {reports.reports.map((r, i) => (
                <option key={r.id} value={i}>
                  {formatUtc(r.writtenAt)}
                </option>
              ))}
            </select>
          </label>
        )}
        {reports.reports[shown] && <Report r={reports.reports[shown]} now={now} />}
        <details>
          <summary className="cursor-pointer text-2xs text-wt-fg-dim">How to read this</summary>
          <p className="text-wt-fg-muted">
            Written by an AI model from the evidence pack alone, then checked by WATCHTOWER: a judgement that cites no evidence, or an id that is not in the pack, is removed; a number not found in the cited items is flagged. The check
            proves each claim points at real evidence, not that the claim is right. Probability words: {PROBABILITY_SCALE.map((p) => `${p.word} ${p.range}`).join(', ')}.
          </p>
        </details>
      </Panel>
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
              sources could not see. {pack.note}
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

      <Panel title="Claims over time" designator="AN0C" actions={claims.simulated ? <Tag tone="warn">SIMULATED</Tag> : undefined} bodyClassName="p-2 space-y-1">
        {claims.error && <p className="text-wt-warn">{claims.error}</p>}
        {!claims.error && !claims.claims.length && <p className="text-wt-fg-dim">No claims yet. Each judgement in an analyst report becomes a claim that later reports continue, revise, withdraw or let lapse.</p>}
        {claims.claims.length > 0 && (
          <ul aria-label="Claims">
            {claims.claims.slice(0, 30).map((c) => (
              <ClaimRow key={c.id} c={c} now={now} />
            ))}
          </ul>
        )}
        <details>
          <summary className="cursor-pointer text-2xs text-wt-fg-dim">How continuity is checked</summary>
          <p className="text-wt-fg-muted">
            The analyst assesses each pack fresh, then looks at the open claims. A claim it still supports is continued; a change of probability must cite evidence the claim has not cited before, or it is flagged. A claim contradicted
            by new evidence is withdrawn with a reason; one with no current support lapses. Flags do not remove anything: they show where continuity was not backed by evidence.
          </p>
        </details>
      </Panel>

      <Panel title="Forecast track record" designator="AN0F" actions={ledger.simulated ? <Tag tone="warn">SIMULATED</Tag> : undefined} bodyClassName="p-2 space-y-1">
        {ledger.error && <p className="text-wt-warn">{ledger.error}</p>}
        {!ledger.error && !ledger.entries.length && <p className="text-wt-fg-dim">No scored forecasts yet. Forecasts with a machine-checkable condition are resolved from the records and scored here.</p>}
        {ledger.card && (
          <p>
            {ledger.card.resolved} resolved ({ledger.card.yes} yes) · {ledger.card.open} open
            {ledger.card.brierAnalyst !== null && (
              <>
                {' '}
                · Brier score {ledger.card.brierAnalyst} against {ledger.card.brierBaseline} for the baseline over {ledger.card.withBaseline}
                {ledger.card.skill !== null && <> · skill {ledger.card.skill > 0 ? '+' : ''}{ledger.card.skill}</>}
              </>
            )}
            {ledger.card.resolved > 0 && ledger.card.resolved < 20 && <span className="text-wt-warn"> · too few resolved forecasts for a reliable score</span>}
          </p>
        )}
        {ledger.entries.length > 0 && (
          <table className="w-full text-2xs" aria-label="Forecast ledger">
            <thead className="text-wt-fg-dim">
              <tr>
                <th className="px-1 text-left">FORECAST</th>
                <th className="px-1 text-right">P</th>
                <th className="px-1 text-right">BASELINE</th>
                <th className="px-1 text-left">CONDITION</th>
                <th className="px-1 text-right">SEEN</th>
                <th className="px-1 text-left">DEADLINE</th>
                <th className="px-1 text-left">OUTCOME</th>
              </tr>
            </thead>
            <tbody>
              {ledger.entries.map((e) => (
                <ForecastRow key={e.id} e={e} />
              ))}
            </tbody>
          </table>
        )}
        <details>
          <summary className="cursor-pointer text-2xs text-wt-fg-dim">How scoring works</summary>
          <p className="text-wt-fg-muted">
            A scored forecast names a condition WATCHTOWER can check: at least N records of one signal in one region between the report and the deadline (within 7 days). It resolves yes as soon as the count is reached, and no 6 hours
            after the deadline. The baseline is how often the same condition held in earlier periods of the same length. The Brier score is the average squared error of the probabilities (0 is perfect; always saying 50% scores 0.25).
            Skill above 0 means the analyst beat the baseline. The condition counts records, so a gap in a source can decide a forecast.
          </p>
        </details>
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
