/**
 * # The performance budget (definition of done, G8)
 *
 * Costs a host pays on every redraw, each held to a budget:
 *
 * - **one graphic at street zoom**: every graphic, 20 km across, painted at 0.3 m/px with the view's
 *   extent; the slowest must stay under `SINGLE_PAINT_MS`;
 * - **a whole scene**: N graphics drawn from the whole catalog on a grid, all painted at the resolution
 *   that fits the scene on a 1600 px screen, as a renderer repaints on a view change; each size under
 *   its budget in `SCENE_MS`;
 * - **a METAR map**: 1,600 station plots, the case where a scene really is that large.
 *
 * The budgets were set from a measured baseline with headroom for a slower machine. Raising one is a
 * decision to accept a slower library, so it goes with a reason. The graphics the robustness envelope
 * lists as known failures are measured and reported but held to no single-paint budget until fixed.
 *
 * `npm run test:sweeps` runs it; `npm test` skips it.
 */
import {getMetocSpec, listMetocGraphics, metocFeature, paintMetocGraphic, type MetocFeature} from '../index';
import {placed, sampleProps, viewAround} from './sweepCases.testing';

const sweep = process.env.METOC_SWEEPS ? describe : describe.skip;

/*
 * Baseline (Windows workstation, Node 22, three runs): slowest single paint at 0.3 m/px
 * 2.8-3.0 ms (Beach); scenes of 200, 800 and 1,600 graphics 8-12, 56-60 and 111-118 ms; 1,600 station
 * plots 42-45 ms. The budgets are about four times that.
 */
/** Slowest single paint of any graphic at street zoom, in ms. */
const SINGLE_PAINT_MS = 12;
/** Whole-scene repaint, in ms, by number of graphics. */
const SCENE_MS: Record<number, number> = {200: 50, 800: 240, 1600: 480};
/** 1,600 station plots, in ms. */
const STATION_PLOTS_MS = 180;
/** Measured, not budgeted, until their marks are bounded by the view. @see robustnessEnvelope.sweep.test.ts */
const UNBOUNDED = new Set<string>(['DepthCurve', 'DepthContour']);

/** Median of `runs` timings of `fn`, in ms, after one warm-up. */
function timed(fn: () => void, runs = 3): number {
    fn();
    const times: number[] = [];
    for (let i = 0; i < runs; i++) {
        const t0 = performance.now();
        fn();
        times.push(performance.now() - t0);
    }
    return times.sort((a, b) => a - b)[Math.floor(times.length / 2)];
}

/** `count` features on a grid of 20 km cells around 50° N, each 15 km across. */
function scene(names: readonly string[], count: number): MetocFeature[] {
    const side = Math.ceil(Math.sqrt(count));
    const out: MetocFeature[] = [];
    for (let i = 0; i < count; i++) {
        const name = names[i % names.length] as ReturnType<typeof listMetocGraphics>[number];
        const dLon = ((i % side) * 20_000) / (111_320 * Math.cos((50 * Math.PI) / 180));
        const dLat = (Math.floor(i / side) * 20_000) / 111_320;
        const pts = placed(name, 15_000, 50 + dLat).map(([lon, lat]) => [lon + dLon, lat]);
        out.push(metocFeature(name, pts, sampleProps(name)));
    }
    return out;
}

function paintScene(features: MetocFeature[]): number {
    const all = features.flatMap((f) => (f.geometry.type === 'Point' ? [f.geometry.coordinates] : f.geometry.type === 'LineString' ? f.geometry.coordinates : f.geometry.coordinates[0]));
    const lons = all.map((p) => p[0]);
    const span = ((Math.max(...lons) - Math.min(...lons)) * 111_320) / Math.cos((50 * Math.PI) / 180);
    const context = viewAround(all, span / 1600);
    return timed(() => {
        for (const f of features) paintMetocGraphic(f, context);
    });
}

const report: string[] = [];
afterAll(() => {
    if (report.length) console.warn(`Performance budget:\n  ${report.join('\n  ')}`);
});

sweep('the performance budget', () => {
    it('paints any one graphic at street zoom within the single-paint budget', () => {
        let slowest = {name: '', ms: 0};
        const unbounded: string[] = [];
        for (const name of listMetocGraphics()) {
            const pts = placed(name, 20_000, 50);
            const feature = metocFeature(name, pts, sampleProps(name));
            const context = viewAround(pts, 0.3);
            const ms = timed(() => paintMetocGraphic(feature, context), 1);
            if (UNBOUNDED.has(name)) unbounded.push(`${name} ${ms.toFixed(1)} ms`);
            else if (ms > slowest.ms) slowest = {name, ms};
        }
        report.push(`slowest single paint at 0.3 m/px: ${slowest.name} ${slowest.ms.toFixed(1)} ms (budget ${SINGLE_PAINT_MS} ms)`);
        if (unbounded.length) report.push(`not budgeted (marks not bounded by the view): ${unbounded.join(', ')}`);
        expect(slowest.ms).toBeLessThanOrEqual(SINGLE_PAINT_MS);
    }, 600_000);

    it.each(Object.keys(SCENE_MS).map(Number))(
        'repaints a scene of %i graphics within budget',
        (count) => {
            const ms = paintScene(scene(listMetocGraphics(), count));
            report.push(`scene of ${count} graphics: ${ms.toFixed(0)} ms (budget ${SCENE_MS[count]} ms)`);
            expect(ms).toBeLessThanOrEqual(SCENE_MS[count]);
        },
        600_000,
    );

    it('repaints 1,600 station plots within budget', () => {
        const ms = paintScene(scene(['StationPlot'], 1600));
        report.push(`1,600 station plots: ${ms.toFixed(0)} ms (budget ${STATION_PLOTS_MS} ms)`);
        expect(getMetocSpec('StationPlot').geometry).toBe('point');
        expect(ms).toBeLessThanOrEqual(STATION_PLOTS_MS);
    }, 600_000);
});
