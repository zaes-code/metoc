/**
 * # What is wrong with a graphic
 *
 * Problems a renderer can still draw but an operator should hear about: an area whose outline
 * crosses itself (its inside is ambiguous, and a fill or a fitted label follows no rule anyone
 * meant), a wind barb with no direction (Table M-I: "winds with missing direction are not
 * displayed"), a wind faster than a barb draws, a station plot's implausible numbers, a latitude
 * beyond the pole, a longitude that is not a finite number. A finite longitude past ±180° is not a
 * problem: drawn points are read continuous across the antimeridian, folded by whole turns. The editor refuses to *finish* a self-crossing area; this is for everything
 * else — an edit that makes one, or a file or a feed that brings one in.
 */

import {getMetocSpec, minimumPoints} from './catalog.js';
import {ringSelfIntersects, toMercator} from '@zaes/symbology-engine';
import {drawnPoints, type MetocFeature} from './types.js';
import {MAX_DRAWN_WIND_KT} from '../symbology/pointPaints.js';

/**
 * Where a station plot's numbers stop being believable: beyond these they are drawn as given (the
 * pressure change capped at three digits), and reported. Temperatures may be °C or °F, so their
 * range covers both.
 */
const PLAUSIBLE = {
    pressure: [850, 1090],
    pressureChange: [-99.9, 99.9],
    temperature: [-130, 140],
    dewPoint: [-130, 140],
} as const;

const STATION_LABELS: Record<keyof typeof PLAUSIBLE, string> = {pressure: 'pressure', pressureChange: 'pressure change', temperature: 'temperature', dewPoint: 'dew point'};

export function validateMetocFeature(feature: MetocFeature): string[] {
    const problems: string[] = [];
    const spec = getMetocSpec(feature.properties.metoc.name);
    const points = drawnPoints(feature);
    if (points.length < minimumPoints(spec)) problems.push(`needs at least ${minimumPoints(spec)} points`);
    if (spec.geometry === 'area' && ringSelfIntersects(points.map(toMercator))) problems.push('the outline crosses itself');
    // A barb with no direction is "not displayed"; a station plot without a wind is still a station plot.
    const p = feature.properties.metoc;
    if (spec.directional && spec.name !== 'StationPlot' && p.windDirection === undefined) problems.push('no wind direction: Table M-I draws the plot circle only');
    if (p.windSpeed !== undefined && p.windSpeed > MAX_DRAWN_WIND_KT) problems.push(`a wind of ${p.windSpeed} kt: drawn as ${MAX_DRAWN_WIND_KT} kt`);
    if (spec.name === 'StationPlot') {
        for (const [k, [lo, hi]] of Object.entries(PLAUSIBLE) as [keyof typeof PLAUSIBLE, readonly [number, number]][]) {
            const v = p[k];
            if (v !== undefined && (v < lo || v > hi)) problems.push(`an implausible ${STATION_LABELS[k]}: ${v}`);
        }
        if (p.temperature !== undefined && p.dewPoint !== undefined && p.dewPoint > p.temperature) problems.push('the dew point is above the temperature');
    }
    if (points.some((q) => !(Math.abs(q[1]) <= 90))) problems.push('a point lies beyond 90° of latitude');
    if (points.some((q) => !Number.isFinite(q[0]))) problems.push('a point has no valid longitude');
    return problems;
}
