import {getMetocSpec, listMetocGraphics} from './catalog';
import {metocFeature} from './types';
import {paintMetocGraphic} from './render';
import {toMercator, type Paint, type PaintContext} from '@zaes/symbology-engine';

/**
 * Decoration is screen-sized, so painted whole a long graphic at a close zoom is hundreds of
 * thousands of marks, nearly all off screen. Given the view, a painter lays only what is near it:
 * what is on screen is the same, and the rest is left out.
 */

const res = 20;
/** A 1,000 by 700 pixel view, centred on the graphic's middle. */
const viewAt = (centre: number[]): [number, number, number, number] => {
    const [x, y] = toMercator(centre);
    return [x - 500 * res, y - 350 * res, x + 500 * res, y + 350 * res];
};
const inView = (c: readonly number[], e: readonly number[]) => c[0] >= e[0] && c[0] <= e[2] && c[1] >= e[1] && c[1] <= e[3];
const vertices = (paints: Paint[]): number[][] =>
    paints.flatMap((p) => (p.geometry.type === 'Point' ? [p.geometry.coordinates] : p.geometry.type === 'LineString' ? p.geometry.coordinates : p.geometry.coordinates.flat()));

/** A 1,000 km line, or a ring 9° by 7° whose south side runs through the view. */
const shape = (kind: 'line' | 'area'): {points: number[][]; middle: number[]} => {
    if (kind === 'line') {
        const points = Array.from({length: 10}, (_, i) => [-100 + i, 40 + 0.3 * Math.sin(i)]);
        return {points, middle: [-95.5, 40 + 0.3 * Math.sin(4.5)]};
    }
    const points = Array.from({length: 24}, (_, i) => [-100 + 4.5 * Math.cos((i / 24) * 2 * Math.PI), 40 + 3.5 * Math.sin((i / 24) * 2 * Math.PI)]);
    return {points, middle: [-100, 36.5]};
};

describe('painting for a view', () => {
    const names = listMetocGraphics().filter((n) => getMetocSpec(n).geometry !== 'point');

    it.each(names)('%s: the same on screen, much less off it', (name) => {
        const {points, middle} = shape(getMetocSpec(name).geometry as 'line' | 'area');
        const feature = metocFeature(name, points, {value: '50'});
        const extent = viewAt(middle);
        const whole = paintMetocGraphic(feature, {resolution: res});
        const shown = paintMetocGraphic(feature, {resolution: res, extent} as PaintContext);
        // On screen: the same vertices (a run cut at the view's edge may gain one at the cut).
        const key = (c: number[]) => `${c[0].toFixed(3)},${c[1].toFixed(3)}`;
        const shownKeys = new Set(vertices(shown).filter((c) => inView(c, extent)).map(key));
        const area = getMetocSpec(name).areaStyle;
        if (area?.pattern || area?.dots) {
            // A pattern or dot grid capped at a few hundred marks spreads out over a large area; laid
            // over the view alone it keeps its own spacing, so the view holds at least as many.
            expect(shownKeys.size).toBeGreaterThanOrEqual(new Set(vertices(whole).filter((c) => inView(c, extent)).map(key)).size);
            return;
        }
        const missing = vertices(whole).filter((c) => inView(c, extent) && !shownKeys.has(key(c)));
        expect(missing.length, `${missing.length} vertices on screen missing`).toBe(0);
        // Off screen: decoration that grows as the map zooms in is mostly left out. (A pattern is
        // capped at a few hundred marks whatever the zoom, so it has nothing to leave.)
        const [nw, ns] = [vertices(whole).length, vertices(shown).length];
        const grows = nw > 2 * vertices(paintMetocGraphic(feature, {resolution: res * 4})).length;
        if (nw > 5_000 && grows) expect(ns, `${ns} of ${nw} vertices`).toBeLessThan(nw / 3);
        expect(ns).toBeLessThanOrEqual(nw);
    });
});
