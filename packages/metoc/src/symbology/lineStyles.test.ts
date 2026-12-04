import {MetocGraphicName as N} from '../core/catalog';
import {type Paint, type ProjectedPosition as P} from '@zaes/symbology-engine';
import {paintMetocPath, paintedPath} from '../core/render';

const res = 10;
/** A straight line `px` pixels long, drawn right to left as Table M-III draws them (its first point on the right). */
const westward = (px: number): P[] => [
    [px * res, 0],
    [0, 0],
];
const eastward = (px: number): P[] => westward(px).reverse() as P[];
const coordsOf = (p: Paint): P[] => (p.geometry.type === 'Polygon' ? p.geometry.coordinates[0] : p.geometry.type === 'LineString' ? p.geometry.coordinates : [p.geometry.coordinates]);
const ys = (paints: Paint[]) => paints.flatMap(coordsOf).map((c) => c[1]);

describe('marks left of the drawn direction (below a line drawn right to left)', () => {
    it.each([N.LimitsUndercast, N.RestrictedArea])('%s', (name) => {
        // The marks reach furthest on the left: an undercast cup's bowl, a T's stem.
        const below = ys(paintMetocPath({name}, westward(400), {resolution: res}));
        expect(-Math.min(...below)).toBeGreaterThan(Math.max(...below) + 0.5 * res);
        // Reversed, they move to the other side, as a front's pips do.
        const above = ys(paintMetocPath({name}, eastward(400), {resolution: res}));
        expect(Math.max(...above)).toBeGreaterThan(-Math.min(...above) + 0.5 * res);
    });

    it('hangs an anchorage line’s half discs left of it, and keeps its anchor upright whichever way it runs', () => {
        for (const [points, cupsBelow] of [
            [westward(400), true],
            [eastward(400), false],
        ] as const) {
            const paints = paintMetocPath({name: N.AnchorageLine}, points, {resolution: res});
            const discs = paints.filter((p) => p.geometry.type === 'LineString' && coordsOf(p).length > 6 && Math.abs(coordsOf(p)[0][0] - 200 * res) > 20 * res);
            expect(discs.length).toBeGreaterThan(4);
            for (const d of discs) {
                const y = coordsOf(d).map((c) => c[1]);
                if (cupsBelow) expect(Math.min(...y)).toBeLessThan(-res);
                else expect(Math.max(...y)).toBeGreaterThan(res);
            }
            // The anchor's stock (its crossbar) is above its crown (the curved arms) on the page, either way.
            const anchor = paints.filter((p) => p.geometry.type === 'LineString' && coordsOf(p).every((c) => Math.abs(c[0] - 200 * res) < 16 * res));
            const stock = anchor.map(coordsOf).find((c) => c.length === 2 && Math.abs(c[0][1] - c[1][1]) < 1e-6)!;
            const crown = anchor.map(coordsOf).find((c) => c.length > 6)!;
            expect(stock[0][1]).toBeGreaterThan(Math.max(...crown.map((c) => c[1])));
        }
    });
});

describe('Current Flow - Flood (Table M-III): one feather, two strokes on the right of the flow', () => {
    it('draws two parallel strokes at the tail, right of the flow, slanting back', () => {
        // Flowing north: the tail at the south end.
        const paints = paintMetocPath({name: N.CurrentFlowFlood}, [[0, 0], [0, 400 * res]], {resolution: res});
        const strokes = paints.filter((p) => p.role === 'decoration' && p.geometry.type === 'LineString' && coordsOf(p).length === 2).map(coordsOf);
        expect(strokes).toHaveLength(2);
        for (const [onShaft, tip] of strokes) {
            expect(Math.abs(onShaft[0])).toBeLessThan(1e-6);
            expect(tip[0]).toBeGreaterThan(0);
            expect(tip[1]).toBeLessThan(onShaft[1]);
        }
        const slope = ([a, b]: P[]) => (b[1] - a[1]) / (b[0] - a[0]);
        expect(slope(strokes[0])).toBeCloseTo(slope(strokes[1]), 6);
    });

    it('draws no feather on the ebb', () => {
        const paints = paintMetocPath({name: N.CurrentFlowEbb}, [[0, 0], [0, 400 * res]], {resolution: res});
        expect(paints.filter((p) => p.role === 'decoration' && coordsOf(p).length === 2)).toHaveLength(0);
    });
});

describe('Pipelines (Table M-III): dash and circle in step', () => {
    it('keeps every circle the same distance from the dash before it, along the whole line', () => {
        for (const px of [137, 400, 1001]) {
            const paints = paintMetocPath({name: N.Pipeline}, eastward(px), {resolution: res});
            const circles = paints.filter((p) => p.geometry.type === 'Polygon' && p.fill).map((p) => Math.min(...coordsOf(p).map((c) => c[0])));
            const dashes = paints.filter((p) => p.geometry.type === 'LineString').map((p) => Math.max(...coordsOf(p).map((c) => c[0])));
            expect(circles.length).toBeGreaterThan(3);
            expect(dashes).toHaveLength(circles.length);
            for (let i = 0; i < circles.length; i++) expect(Math.abs(circles[i] - dashes[i]) / res).toBeLessThan(0.5);
        }
    });
});

describe('Anchorage (Table M-III, 120305 and 120306): dash-and-half-disc marks with nothing between them', () => {
    const longest = (paints: Paint[]) => Math.max(...paints.filter((p) => p.geometry.type === 'LineString').map((p) => {
        const c = coordsOf(p);
        return Math.hypot(c[c.length - 1][0] - c[0][0], c[c.length - 1][1] - c[0][1]);
    }));

    it('a line: no stroke runs from one mark to the next, and the anchor stands between marks', () => {
        const paints = paintMetocPath({name: N.AnchorageLine}, westward(400), {resolution: res});
        // The longest stroke is the anchor's 21 px shank; a line under the marks would be 400 px.
        expect(longest(paints)).toBeLessThan(25 * res);
        // The marks' bars (the 2-point strokes on the line) keep clear of the anchor in the middle.
        const bars = paints.map(coordsOf).filter((c) => c.length === 2 && Math.abs(c[0][1]) < 1e-6 && Math.abs(c[1][1]) < 1e-6);
        expect(bars.length).toBeGreaterThan(10);
        for (const b of bars) expect(Math.abs((b[0][0] + b[1][0]) / 2 - 200 * res)).toBeGreaterThan(16 * res);
    });

    it('an area: no outline under the marks, and the anchor on the bottom of the ring', () => {
        const ring: P[] = [[0, 0], [300 * res, 0], [300 * res, 200 * res], [0, 200 * res]];
        const paints = paintMetocPath({name: N.AnchorageArea}, ring, {resolution: res});
        expect(longest(paints)).toBeLessThan(40 * res);
        // The anchor's shank: a vertical stroke, standing across the bottom of the ring as painted.
        const bottom = Math.min(...paintedPath(ring, true).map((p) => p[1]));
        const shank = paints.map(coordsOf).find((c) => c.length === 2 && Math.abs(c[0][0] - c[1][0]) < 1e-6 && Math.abs(c[0][1] - c[1][1]) > 15 * res)!;
        expect(shank).toBeDefined();
        expect(Math.min(shank[0][1], shank[1][1])).toBeLessThan(bottom);
        expect(Math.max(shank[0][1], shank[1][1])).toBeGreaterThan(bottom);
    });
});

describe('Reef (Table M-III, 120512): a jagged line, each tooth a notched rise and a steep drop', () => {
    it('draws asymmetric teeth on the left of the drawn direction, with no line under them', () => {
        const paints = paintMetocPath({name: N.Reef}, eastward(400), {resolution: res});
        const teeth = paints.map(coordsOf).filter((c) => c.length === 5);
        expect(teeth.length).toBeGreaterThan(20);
        for (const t of teeth) {
            // Drawn eastward, left is north: the peak is above the line, nearer the tooth's end than its start.
            const peak = t.reduce((a, b) => (b[1] > a[1] ? b : a));
            expect(peak[1]).toBeGreaterThan(5 * res);
            expect(peak[0] - t[0][0]).toBeGreaterThan(0.6 * (t[4][0] - t[0][0]));
            // The notch: the rise dips once before the peak.
            expect(t[2][1]).toBeLessThan(t[1][1]);
        }
    });
});
