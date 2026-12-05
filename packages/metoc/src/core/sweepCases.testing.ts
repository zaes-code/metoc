/**
 * The cases the sweeps (`*.sweep.test.ts`) paint: where a graphic is placed, what it carries and the
 * view it is painted in. Test support only; the build leaves `*.testing.ts` out.
 */
import type {Position} from 'geojson';
import {fromMercator, getMetocSpec, toMercator, type MetocGraphicName, type MetocProperties, type PaintContext} from '../index';

/** The screen a view stands for, in pixels. */
const VIEW_PX = {width: 1600, height: 1000};

/** Every field the graphic offers, filled in, as the reference renders fill them. */
export function sampleProps(name: MetocGraphicName): Omit<MetocProperties, 'name'> {
    const s = getMetocSpec(name);
    const props: Omit<MetocProperties, 'name'> = {};
    if (s.valueField) props.value = s.valueField.placeholder;
    if (s.dateTimeLabel) props.dtg = '221800ZOCT26';
    if (s.directional) Object.assign(props, {windDirection: 290, windSpeed: 65});
    if (name === 'StationPlot')
        Object.assign(props, {
            windDirection: 290,
            windSpeed: 25,
            cloudCover: 'CloudScattered',
            temperature: 24,
            dewPoint: 18,
            pressure: 1013.2,
            pressureChange: 1.9,
            pressureTendency: 'PressureRiseThenSteady',
            weather: 'RainContinuousModerate',
        });
    return props;
}

/**
 * The drawn points of a graphic `size` meters across, centred on a latitude: a line on a gentle curve,
 * an area a seven-point ring, laid out in Web Mercator meters scaled for the latitude so the size holds
 * on the ground. A polar area is a ring around the pole at the latitude, run continuously past 180°.
 */
export function placed(name: MetocGraphicName, size: number, latitude: number, polar = false): Position[] {
    const kind = getMetocSpec(name).geometry;
    if (kind === 'point') return [[10, latitude]];
    if (polar) return [0, 60, 120, 180, 240, 300].map((lon) => [lon - 170, latitude]);
    const [cx, cy] = toMercator([10, latitude]);
    // Mercator stretches distance by 1/cos(latitude); the size is meant on the ground.
    const k = size / Math.cos((latitude * Math.PI) / 180);
    const shape =
        kind === 'area'
            ? [
                  [-0.36, 0],
                  [-0.22, 0.34],
                  [0.16, 0.38],
                  [0.38, 0.04],
                  [0.2, -0.36],
                  [0, -0.16],
                  [-0.2, -0.34],
              ]
            : [
                  [0.5, 0.05],
                  [0.16, -0.1],
                  [-0.16, -0.1],
                  [-0.5, 0.05],
              ];
    return shape.map(([x, y]) => {
        const [lon, lat] = fromMercator([cx + x * k, cy + y * k]);
        // Past ±85° Mercator has no room; keep the shape inside the map.
        return [lon, Math.max(-89.9, Math.min(89.9, lat))];
    });
}

/** The view a renderer passes: a screen around the graphic's middle, in projected meters. */
export function viewAround(points: Position[], resolution: number): PaintContext {
    const ms = points.map((p) => toMercator(p));
    const xs = ms.map((p) => p[0]);
    const ys = ms.map((p) => p[1]);
    const mx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const my = (Math.min(...ys) + Math.max(...ys)) / 2;
    const hw = (VIEW_PX.width / 2) * resolution;
    const hh = (VIEW_PX.height / 2) * resolution;
    return {resolution, extent: [mx - hw, my - hh, mx + hw, my + hh]};
}
