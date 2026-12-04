import {MetocGraphicName as N} from '../core/catalog';
import {metocFeature} from '../core/types';
import {paintMetocGraphic} from '../core/render';
import {minMax, pushAll} from '../core/arrays';
import {bandAxis} from './areaPaints';

/**
 * A large graphic painted at street zoom makes hundreds of thousands of marks. Spreading them as
 * call arguments (`push(...marks)`, `Math.min(...xs)`) overflowed the stack, and a renderer whose
 * paint threw drew nothing at all, the graphics in view included.
 */

/** An ellipse 20° by 15° across (about 2,200 by 1,700 km at 40° N). */
const ellipse = (): number[][] => {
    const pts: number[][] = [];
    for (let i = 0; i < 16; i++) {
        const a = (i / 16) * 2 * Math.PI;
        pts.push([-100 + 10 * Math.cos(a), 40 + 7.5 * Math.sin(a)]);
    }
    return pts;
};

describe('a large graphic at street zoom', () => {
    // The area styles METOC paints itself, at 3 m/px: over 150,000 marks each, past what a spread takes.
    it.each([N.Icing, N.Turbulence, N.MarginalVisualFlightRule, N.TropicalStormWindArea])('%s paints without overflowing the stack', (name) => {
        const marks = paintMetocGraphic(metocFeature(name, ellipse(), {value: '50'}), {resolution: 3});
        expect(marks.length).toBeGreaterThan(name === N.Icing || name === N.Turbulence ? 150_000 : 0);
    });

    it('the ITCZ band finds its axis on a ring of 200,000 points', () => {
        const ring: [number, number][] = [];
        for (let i = 0; i <= 200_000; i++) {
            const a = (i / 200_000) * 2 * Math.PI;
            ring.push([1000 * Math.cos(a), 200 * Math.sin(a)]);
        }
        const {from, to} = bandAxis(ring);
        expect(to - from).toBeCloseTo(2000, 3);
    });
});

describe('array helpers', () => {
    it('pushAll appends more items than a call can take as arguments', () => {
        const big = new Array<number>(500_000).fill(1);
        expect(pushAll([0], big)).toHaveLength(500_001);
    });

    it('minMax reads any number of values, and none', () => {
        const big = Array.from({length: 500_000}, (_, i) => i - 7);
        expect(minMax(big)).toEqual([-7, 499_992]);
        expect(minMax([])).toEqual([Infinity, -Infinity]);
    });
});
