import type { IntelligenceEvent } from '@shared/domain/types';

/**
 * Ship-tracking records drawn as map markers follow their ship layer (v0.87.2): with the layer off the
 * map shows none of them, though they stay in the feed. Sanctioned-ship sightings and cable approaches
 * follow SANCTIONED; tankers and cargo ships going dark or reappearing follow SHIPS. A record selected
 * in the feed is always drawn.
 */
export const SHIP_RECORD_LAYER: Record<string, 'sanctionedShips' | 'traffic'> = {
  'ais-sanctioned-ships': 'sanctionedShips',
  'ais-shipping': 'traffic',
};

export function mapEventsForLayers(events: IntelligenceEvent[], layers: { sanctionedShips: boolean; traffic: boolean }, selectedId?: string | null): IntelligenceEvent[] {
  return events.filter((e) => {
    const layer = SHIP_RECORD_LAYER[e.sourceId];
    return !layer || layers[layer] || e.id === selectedId;
  });
}
