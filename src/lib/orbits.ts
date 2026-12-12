import { degreesLat, degreesLong, eciToGeodetic, gstime, json2satrec, propagate, type SatRec } from 'satellite.js';
import type { SatElement } from '@shared/domain/satellites';
import type { BBox } from '@shared/domain/types';

/**
 * SGP4 positions and passes in the browser (v0.84.0), from CelesTrak elements. Positions are approximate
 * (a few km near the epoch, worse as elements age).
 */

export function toSatrec(el: SatElement): SatRec | null {
  const orbital = [el.MEAN_MOTION, el.ECCENTRICITY, el.INCLINATION, el.RA_OF_ASC_NODE, el.ARG_OF_PERICENTER, el.MEAN_ANOMALY];
  if (!orbital.every(Number.isFinite) || el.MEAN_MOTION <= 0 || Number.isNaN(Date.parse(`${el.EPOCH}Z`))) return null;
  try {
    const r = json2satrec(el as never);
    return r && !r.error ? r : null;
  } catch {
    return null;
  }
}

export interface SubPoint {
  lat: number;
  lon: number;
  altKm: number;
}

export function subPoint(rec: SatRec, at: Date): SubPoint | null {
  try {
    const pv = propagate(rec, at);
    if (!pv || typeof pv.position !== 'object' || !pv.position) return null;
    const g = eciToGeodetic(pv.position, gstime(at));
    const lat = degreesLat(g.latitude);
    const lon = degreesLong(g.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(g.height)) return null;
    return { lat, lon, altKm: g.height };
  } catch {
    return null;
  }
}

/** Ground track from `from` over `minutes`, one point every `stepSec`, split where it crosses the antimeridian. */
export function groundTrack(rec: SatRec, from: number, minutes: number, stepSec = 60): [number, number][][] {
  const segs: [number, number][][] = [[]];
  let prevLon: number | null = null;
  for (let t = 0; t <= minutes * 60; t += stepSec) {
    const p = subPoint(rec, new Date(from + t * 1000));
    if (!p) continue;
    if (prevLon !== null && Math.abs(p.lon - prevLon) > 180) segs.push([]);
    segs[segs.length - 1].push([p.lon, p.lat]);
    prevLon = p.lon;
  }
  return segs.filter((s) => s.length > 1);
}

export interface Pass {
  start: number;
  end: number;
  /** Sub-satellite point nearest the box centre during the pass. */
  closest: SubPoint;
}

const inBox = (p: SubPoint, [w, s, e, n]: BBox, padDeg: number) => p.lat >= s - padDeg && p.lat <= n + padDeg && p.lon >= w - padDeg && p.lon <= e + padDeg;

/** Windows when the ground track is inside `box` (padded), from `from` over `hours`, sampled every `stepSec`. */
export function passesOver(rec: SatRec, box: BBox, from: number, hours: number, stepSec = 60, padDeg = 1): Pass[] {
  const out: Pass[] = [];
  const cx = (box[0] + box[2]) / 2;
  const cy = (box[1] + box[3]) / 2;
  let cur: Pass | null = null;
  let best = Infinity;
  for (let t = 0; t <= hours * 3600; t += stepSec) {
    const at = from + t * 1000;
    const p = subPoint(rec, new Date(at));
    if (p && inBox(p, box, padDeg)) {
      const d = (p.lat - cy) ** 2 + (p.lon - cx) ** 2;
      if (!cur) {
        cur = { start: at, end: at, closest: p };
        best = d;
      } else {
        cur.end = at;
        if (d < best) {
          best = d;
          cur.closest = p;
        }
      }
    } else if (cur) {
      out.push(cur);
      cur = null;
    }
  }
  if (cur) out.push(cur);
  return out;
}

export interface Overflight {
  /** Time of closest approach (ms). */
  at: number;
  /** Ground distance from the point to the sub-satellite point at that time (km). */
  distKm: number;
  altKm: number;
}

const groundKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const rad = (d: number) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
};

/**
 * v0.85.0: closest approaches of the ground track to a point between `from` and `to`, kept when within `maxKm`.
 * Sampled every `stepSec` (30 s ≈ 220 km of track in low orbit), then each local minimum is refined to the second.
 */
export function overflights(rec: SatRec, lat: number, lon: number, from: number, to: number, maxKm: number, stepSec = 30): Overflight[] {
  const dist = (t: number) => {
    const p = subPoint(rec, new Date(t));
    return p ? { d: groundKm(lat, lon, p.lat, p.lon), alt: p.altKm } : null;
  };
  const out: Overflight[] = [];
  let prev: number | null = null;
  let prevPrev: number | null = null;
  for (let t = from; t <= to + stepSec * 1000; t += stepSec * 1000) {
    const cur = dist(Math.min(t, to))?.d ?? null;
    // prev is a local minimum when both neighbours are farther; refine around it.
    if (prev !== null && cur !== null && prevPrev !== null && prev <= prevPrev && prev <= cur && prev <= maxKm + 400) {
      const centre = t - stepSec * 1000;
      let best = { at: centre, d: prev, alt: 0 };
      for (let s = centre - stepSec * 1000; s <= centre + stepSec * 1000; s += 1000) {
        if (s < from || s > to) continue;
        const r = dist(s);
        if (r && (best.alt === 0 || r.d < best.d)) best = { at: s, d: r.d, alt: r.alt };
      }
      if (best.d <= maxKm && best.alt > 0 && !out.some((o) => Math.abs(o.at - best.at) < 5 * 60_000)) out.push({ at: best.at, distKm: best.d, altKm: best.alt });
    }
    prevPrev = prev;
    prev = cur;
    if (t >= to) break;
  }
  return out;
}
