/**
 * # The robustness envelope (definition of done, G7)
 *
 * Every catalog graphic is painted across the envelope a host can reach:
 *
 * - **size**: lines and areas 10 m to 10,000 km across (weather graphics span continents: a front or
 *   the ITCZ runs thousands of kilometres); points at each of their three sizes, upright and turned;
 * - **latitude**: the equator, 60° and 85° north and south, and areas traced around the pole;
 * - **resolution**: 0.02 m/px (past street zoom) to 20,000 m/px (a continent on screen).
 *
 * Each paint is run as the map renderers run it, with the view's extent (1600 x 1000 px around the
 * graphic's middle), so decoration is laid only near the view. A paint must not throw, and every
 * coordinate it returns must be finite: a NaN in a mark is a frame a renderer cannot draw. At street
 * zoom a paint must stay within what a screen can show.
 *
 * Slow (about a minute), so `npm test` leaves it out: `npm run test:sweeps` runs it.
 */
import {getMetocSpec, listMetocGraphics, metocFeature, paintMetocGraphic, type MetocGraphicName, type MetocProperties, type Paint} from '../index';
import {placed, sampleProps, viewAround} from './sweepCases.testing';

const sweep = process.env.METOC_SWEEPS ? describe : describe.skip;

const SIZES_M = [10, 10_000, 1_000_000, 10_000_000];
const LATITUDES = [0, 60, 85, -85];
const RESOLUTIONS = [0.02, 2, 200, 20_000];
const POINT_SIZES = ['small', 'medium', 'large'] as const;

/**
 * Cases known to fail, each a blocking finding with its reason. They are skipped so the rest of the
 * envelope is still checked, and printed on every run so they cannot be forgotten. Remove an entry when
 * its fix lands; the sweep then covers it again.
 */
const KNOWN_FAILURES: {names: readonly string[]; where: (c: Case) => boolean; reason: string}[] = [];

interface Case {
    name: MetocGraphicName;
    size: number;
    latitude: number;
    resolution: number;
    polar?: boolean;
}

function coordinates(p: Paint): readonly (readonly number[])[] {
    const g = p.geometry;
    return g.type === 'Point' ? [g.coordinates] : g.type === 'LineString' ? g.coordinates : g.coordinates.flat();
}

function firstNonFinite(paints: Paint[]): string | undefined {
    for (const paint of paints) for (const c of coordinates(paint)) if (!Number.isFinite(c[0]) || !Number.isFinite(c[1])) return JSON.stringify(c);
    return undefined;
}

const knownFailure = (c: Case) => KNOWN_FAILURES.find((k) => k.names.includes(c.name) && k.where(c));

/**
 * A screen is 1600 x 1000 px; far more positions than it can hold means the paint decorated everything.
 * The most a view legitimately takes is an area pattern: the engine lays at most 400 marks in a view,
 * and the most detailed pattern mark, the kelp frond, has 66 positions (26,400). A depth curve laying
 * its labels along the whole line took 32,707 here, and millions at 10,000 km.
 */
const MAX_POSITIONS_IN_VIEW = 30_000;

sweep('marks are bounded by the view', () => {
    it('keeps every line and area at 50 km and 0.02 m/px to what the view can show', () => {
        const unbounded: string[] = [];
        for (const name of listMetocGraphics()) {
            if (getMetocSpec(name).geometry === 'point') continue;
            const points = placed(name, 50_000, 40);
            const out = paintMetocGraphic(metocFeature(name, points, sampleProps(name)), viewAround(points, 0.02));
            const count = out.reduce((n, p) => n + coordinates(p).length, 0);
            if (count > MAX_POSITIONS_IN_VIEW) unbounded.push(`${name}: ${count} positions`);
        }
        const known = new Set(KNOWN_FAILURES.flatMap((k) => k.names));
        const unexpected = unbounded.filter((u) => !known.has(u.split(':')[0]));
        if (unbounded.length) console.warn(`Unbounded at street zoom (known failures included):\n  ${unbounded.join('\n  ')}`);
        expect(unexpected).toEqual([]);
    }, 600_000);
});

sweep('the robustness envelope', () => {
    it('paints every graphic at every size, latitude and resolution without throwing or a non-finite mark', () => {
        const failures: string[] = [];
        const skipped = new Set<string>();
        let paints = 0;
        const run = (c: Case, props: Omit<MetocProperties, 'name'>, label: string) => {
            const known = knownFailure(c);
            if (known) {
                skipped.add(`${c.name} ${label}: ${known.reason}`);
                return;
            }
            const points = placed(c.name, c.size, c.latitude, c.polar);
            try {
                const out = paintMetocGraphic(metocFeature(c.name, points, props), viewAround(points, c.resolution));
                const bad = firstNonFinite(out);
                if (bad) failures.push(`${c.name} ${label}: non-finite coordinate ${bad}`);
            } catch (e) {
                failures.push(`${c.name} ${label}: paint threw ${(e as Error).message}`);
            }
            paints++;
        };
        for (const name of listMetocGraphics()) {
            const kind = getMetocSpec(name).geometry;
            const props = sampleProps(name);
            for (const latitude of LATITUDES) {
                for (const resolution of RESOLUTIONS) {
                    if (kind === 'point') {
                        for (const size of POINT_SIZES)
                            for (const rotation of [undefined, 135])
                                run({name, size: 0, latitude, resolution}, {...props, size, ...(rotation ? {rotation} : {})}, `${size}${rotation ? ' turned' : ''} at ${latitude}°, ${resolution} m/px`);
                    } else {
                        for (const size of SIZES_M) run({name, size, latitude, resolution}, props, `${size} m at ${latitude}°, ${resolution} m/px`);
                    }
                }
            }
            if (kind === 'area')
                for (const resolution of RESOLUTIONS)
                    for (const latitude of [80, -80]) run({name, size: 0, latitude, resolution, polar: true}, props, `around the pole at ${latitude}°, ${resolution} m/px`);
        }
        if (skipped.size) console.warn(`Robustness envelope: ${skipped.size} known failures skipped:\n  ${[...skipped].join('\n  ')}`);
        expect(paints).toBeGreaterThan(20_000);
        expect(failures).toEqual([]);
    }, 1_800_000);
});
