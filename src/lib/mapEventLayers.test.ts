import { describe, expect, it } from 'vitest';
import type { IntelligenceEvent } from '@shared/domain/types';
import { mapEventsForLayers } from './mapEventLayers';

const ev = (id: string, sourceId: string) => ({ id, sourceId }) as IntelligenceEvent;
const events = [ev('a', 'ais-sanctioned-ships'), ev('b', 'ais-shipping'), ev('c', 'invented-news')];
const ids = (xs: IntelligenceEvent[]) => xs.map((e) => e.id);

describe('ship records on the map follow their layer', () => {
  it('hides ship records whose layer is off, keeps everything else', () => {
    expect(ids(mapEventsForLayers(events, { sanctionedShips: false, traffic: false }))).toEqual(['c']);
    expect(ids(mapEventsForLayers(events, { sanctionedShips: true, traffic: false }))).toEqual(['a', 'c']);
    expect(ids(mapEventsForLayers(events, { sanctionedShips: false, traffic: true }))).toEqual(['b', 'c']);
  });
  it('always draws the selected record', () => {
    expect(ids(mapEventsForLayers(events, { sanctionedShips: false, traffic: false }, 'b'))).toEqual(['b', 'c']);
  });
});
