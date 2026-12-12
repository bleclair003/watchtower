import { useMemo, useState } from 'react';
import type { IntelligenceEvent } from '@shared/domain/types';
import { SAT_CREDIT, SAT_READS_PAUSED, epochAgeHours } from '@shared/domain/satellites';
import { overflights, toSatrec } from '../../lib/orbits';
import { formatUtc } from '../../lib/time';
import { useSatellites } from '../../data/useSatellites';

/** Hours either side of the event time. */
const OVERPASS_WINDOW_HOURS = 6;
/** Ground distance kept: large commercial imagers can point a few hundred km to the side of their track. */
const OVERPASS_MAX_KM = 500;
/** Elements further than this from the event time are not used: positions would be too far off. */
const MAX_ELEMENT_GAP_HOURS = 7 * 24;
const ROUGH_ELEMENT_GAP_HOURS = 3 * 24;
const MAX_ROWS = 12;
const GROUP_TAG = { military: 'MIL', resource: 'IMG' } as const;

function offsetText(ms: number): string {
  const m = Math.round(Math.abs(ms) / 60_000);
  const text = m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
  return m === 0 ? 'at the event time' : `${text} ${ms < 0 ? 'before' : 'after'}`;
}

/**
 * v0.85.0: which imaging and military satellites' ground tracks passed near a located record around its time.
 * Computed in the browser on request from the stored CelesTrak elements. Shown only for records located exactly
 * or to a city; never implies that anything was imaged.
 */
export function SatelliteOverpasses({ event: e }: { event: IntelligenceEvent }) {
  const located = typeof e.latitude === 'number' && typeof e.longitude === 'number' && (e.locationPrecision === 'exact' || e.locationPrecision === 'city');
  const [shown, setShown] = useState(false);
  const { data, error } = useSatellites(shown && located);
  const timeIso = e.occurredAt ?? e.publishedAt ?? e.collectedAt;
  const timeBasis = e.occurredAt ? 'occurred' : e.publishedAt ? 'published (occurred time not stated)' : 'collected (no other time given)';
  const t = Date.parse(timeIso);

  const result = useMemo(() => {
    if (!shown || !data || !located || Number.isNaN(t)) return null;
    const usable = data.sats.filter((s) => Math.abs(epochAgeHours(s.el, t)) <= MAX_ELEMENT_GAP_HOURS);
    const tooOld = data.sats.length - usable.length;
    const rows = usable.flatMap((s) => {
      const gap = Math.abs(epochAgeHours(s.el, t));
      const rec = toSatrec(s.el);
      if (!rec) return [];
      const window = OVERPASS_WINDOW_HOURS * 3_600_000;
      return overflights(rec, e.latitude!, e.longitude!, t - window, t + window, OVERPASS_MAX_KM).map((o) => ({ s, o, rough: gap > ROUGH_ELEMENT_GAP_HOURS }));
    });
    rows.sort((a, b) => Math.abs(a.o.at - t) - Math.abs(b.o.at - t));
    return { rows, tooOld, total: data.sats.length };
  }, [shown, data, located, t, e.latitude, e.longitude]);

  if (!located || Number.isNaN(t)) return null;
  return (
    <>
      <dt className="text-wt-fg-dim">OVERPASSES</dt>
      <dd>
        {!shown ? (
          <button className="text-wt-info hover:underline" onClick={() => setShown(true)}>
            [CHECK SATELLITE OVERPASSES ±{OVERPASS_WINDOW_HOURS} H]
          </button>
        ) : !data ? (
          <span className="text-wt-fg-dim">{error ?? 'Loading satellite elements…'}</span>
        ) : result && result.tooOld === result.total ? (
          <span className="text-wt-fg-dim">The record is too far from the stored orbital elements in time (over 7 days) to place the satellites honestly.</span>
        ) : (
          <div aria-label="Satellite overpasses" className="space-y-0.5">
            {data.simulated && <span className="text-wt-warn">SIMULATED ORBITS · </span>}
            <span className="text-wt-fg-dim">
              Ground tracks within {OVERPASS_MAX_KM} km of the point, {OVERPASS_WINDOW_HOURS} h either side of the {timeBasis} time ({formatUtc(timeIso)})
              {e.locationPrecision === 'city' ? '; the record is placed at a city, so distances are approximate' : ''}:
            </span>
            {result && result.rows.length === 0 ? (
              <p className="text-wt-fg-muted">No tracked imaging or military satellite passed within {OVERPASS_MAX_KM} km.</p>
            ) : (
              <ul>
                {result?.rows.slice(0, MAX_ROWS).map(({ s, o, rough }) => (
                  <li key={`${s.el.NORAD_CAT_ID}-${o.at}`} className="tabular-nums">
                    <span className="text-wt-fg-dim">{GROUP_TAG[s.g]}</span> {s.el.OBJECT_NAME} · {offsetText(o.at - t)} · {Math.round(o.distKm)} km from the point ·{' '}
                    {Math.round(o.altKm)} km up{rough && <span className="text-wt-warn"> · elements over 3 days from the event: position rough</span>}
                  </li>
                ))}
              </ul>
            )}
            {result && result.rows.length > MAX_ROWS && <p className="text-wt-fg-dim">+{result.rows.length - MAX_ROWS} more, further from the event time.</p>}
            <p className="text-wt-fg-dim">
              A pass is not an image: whether a satellite collected anything depends on its tasking, pointing, swath and cloud, none of which is public. Wide-swath imagers
              such as Sentinel-2 see about 145 km either side of their track. Classified satellites are missing from the public catalogue. {SAT_CREDIT}.{SAT_READS_PAUSED ? ` ${SAT_READS_PAUSED}` : ''}
              {result && result.tooOld > 0 ? ` ${result.tooOld} satellites skipped: their elements are over 7 days from the event.` : ''}
            </p>
          </div>
        )}
      </dd>
    </>
  );
}
