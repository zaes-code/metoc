import {MetocGraphicName as N} from './catalog';
import {metocFeature} from './types';
import {validateMetocFeature} from './validation';
import {paintMetocGraphic} from './render';
import {MAX_DRAWN_WIND_KT, barbCounts} from '../symbology/pointPaints';

describe('validateMetocFeature', () => {
    it('reports a wind faster than a barb draws, and the barb is drawn at the cap', () => {
        const feed = metocFeature(N.WindBarb, [[0, 40]], {windDirection: 270, windSpeed: 99999});
        expect(validateMetocFeature(feed)).toEqual([`a wind of 99999 kt: drawn as ${MAX_DRAWN_WIND_KT} kt`]);
        expect(barbCounts(99999)).toEqual(barbCounts(MAX_DRAWN_WIND_KT));
        expect(barbCounts(MAX_DRAWN_WIND_KT)).toEqual({pennants: 6, barbs: 0, halves: 0});
        const capped = paintMetocGraphic(metocFeature(N.WindBarb, [[0, 40]], {windDirection: 270, windSpeed: MAX_DRAWN_WIND_KT}), {resolution: 100});
        expect(paintMetocGraphic(feed, {resolution: 100})).toHaveLength(capped.length);
        expect(validateMetocFeature(metocFeature(N.WindBarb, [[0, 40]], {windDirection: 270, windSpeed: 180}))).toEqual([]);
    });

    it('reports a station plot whose numbers cannot be right', () => {
        const plot = metocFeature(N.StationPlot, [[0, 40]], {pressure: -5, pressureChange: 1e9, temperature: 12, dewPoint: 15});
        expect(validateMetocFeature(plot)).toEqual(['an implausible pressure: -5', 'an implausible pressure change: 1000000000', 'the dew point is above the temperature']);
        const good = metocFeature(N.StationPlot, [[0, 40]], {pressure: 1013.2, pressureChange: -1.9, temperature: 24, dewPoint: 18});
        expect(validateMetocFeature(good)).toEqual([]);
    });

    it('reports a point beyond the pole', () => {
        expect(validateMetocFeature(metocFeature(N.ColdFront, [[0, 0], [1, 95]]))).toEqual(['a point lies beyond 90° of latitude']);
        expect(validateMetocFeature(metocFeature(N.ColdFront, [[0, 0], [1, 90]]))).toEqual([]);
    });

    it('reports a longitude that is not a finite number, and wraps one past 180°', () => {
        for (const lon of [NaN, Infinity, -Infinity]) {
            expect(validateMetocFeature(metocFeature(N.ColdFront, [[0, 0], [lon, 10]]))).toEqual(['a point has no valid longitude']);
        }
        expect(validateMetocFeature(metocFeature(N.ColdFront, [[NaN, NaN], [1, 1]]))).toEqual(['a point lies beyond 90° of latitude', 'a point has no valid longitude']);
        // Continuous across the antimeridian, or a file's longitude a whole turn off: drawn, not reported.
        expect(validateMetocFeature(metocFeature(N.ColdFront, [[179, 0], [185, 1]]))).toEqual([]);
        expect(validateMetocFeature(metocFeature(N.ColdFront, [[370, 0], [-345, 1]]))).toEqual([]);
    });
});
