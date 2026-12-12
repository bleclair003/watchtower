import type { IntelligenceEvent } from '@shared/domain/types';

/**
 * Tracking records drawn as map markers follow their layer: with the layer off the map shows none of
 * them, though they stay in the feed. Sanctioned-ship sightings and cable approaches follow SANCTIONED;
 * tankers and cargo ships going dark or reappearing follow SHIPS (v0.87.2); military aircraft sightings
 * and flight patterns follow AIR (v0.87.3). Aircraft emergencies (ADS-B squawks) are few and are events
 * in their own right, so they always show. A record selected in the feed is always drawn.
 */
export type TrackingLayer = 'sanctionedShips' | 'traffic' | 'aircraft';
export const TRACKING_RECORD_LAYER: Record<string, TrackingLayer> = {
  'ais-sanctioned-ships': 'sanctionedShips',
  'ais-shipping': 'traffic',
  'adsb-military': 'aircraft',
};

export function mapEventsForLayers(events: IntelligenceEvent[], layers: Record<TrackingLayer, boolean>, selectedId?: string | null): IntelligenceEvent[] {
  return events.filter((e) => {
    const layer = TRACKING_RECORD_LAYER[e.sourceId];
    return !layer || layers[layer] || e.id === selectedId;
  });
}
