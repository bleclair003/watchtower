import { describe, expect, it } from 'vitest';
import type { IntelligenceEvent } from '@shared/domain/types';
import { mapEventsForLayers } from './mapEventLayers';

const ev = (id: string, sourceId: string) => ({ id, sourceId }) as IntelligenceEvent;
const events = [ev('a', 'ais-sanctioned-ships'), ev('b', 'ais-shipping'), ev('c', 'invented-news'), ev('d', 'adsb-military'), ev('e', 'adsb-emergencies')];
const ids = (xs: IntelligenceEvent[]) => xs.map((e) => e.id);

describe('tracking records on the map follow their layer', () => {
  it('hides ship records whose layer is off, keeps everything else', () => {
    const off = { sanctionedShips: false, traffic: false, aircraft: false };
    expect(ids(mapEventsForLayers(events, off))).toEqual(['c', 'e']);
    expect(ids(mapEventsForLayers(events, { ...off, sanctionedShips: true }))).toEqual(['a', 'c', 'e']);
    expect(ids(mapEventsForLayers(events, { ...off, traffic: true }))).toEqual(['b', 'c', 'e']);
    expect(ids(mapEventsForLayers(events, { ...off, aircraft: true }))).toEqual(['c', 'd', 'e']);
  });
  it('always draws the selected record', () => {
    expect(ids(mapEventsForLayers(events, { sanctionedShips: false, traffic: false, aircraft: false }, 'd'))).toEqual(['c', 'd', 'e']);
  });
});
