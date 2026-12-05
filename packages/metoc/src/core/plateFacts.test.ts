/**
 * # Plate facts (definition of done, G5): the colour each Appendix M row prints
 *
 * `plateFacts.json` holds, for every graphic with a Table M-II/M-III row, the row's colour line as the
 * standard prints it and every RGB in it, read from the PDF (MIL-STD-2525E Change 1, the page is the
 * PDF page). Each graphic, painted with every field filled, must use:
 *
 * - every printed RGB exactly, where the row prints one;
 * - a colour of the family the row names first (Black, Red, Blue, Green, Magenta, Gray, Brown, Yellow,
 *   Orange, Purple), where it prints only a name.
 *
 * Rows the standard misprints follow the name and the drawing (rulings register R-002), listed in
 * `NAME_OVER_RGB`. A fact the library does not draw yet is a pending defect in `PENDING`, expected to fail
 * until it is fixed, so the list cannot go stale.
 */
import {getMetocSpec, listMetocGraphics, metocFeature, paintMetocGraphic, type MetocGraphicName} from '../index';
import {placed, sampleProps, viewAround} from './sweepCases.testing';
import facts from './plateFacts.json';

interface Fact {
    page: number;
    color: string;
    rgb: number[][];
}
const FACTS = facts as Record<string, Fact>;

/** The two rows whose printed RGB contradicts their colour name and drawing (R-002). */
const NAME_OVER_RGB = new Set(['MiwRoughnessRough', 'MiwClutterLow']);
/** Rows whose colour name contradicts their drawing, drawn as drawn (R-002): Isotach is named Purple and drawn magenta. */
const DRAWING_OVER_NAME = new Set(['Isotach']);
/** Facts the library does not draw yet, each a known defect: name -> reason. */
const PENDING: Record<string, string> = {};

const parse = (c: string): number[] | undefined => {
    const m = c.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/) ?? c.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
    if (!m) return undefined;
    return c.startsWith('#') ? m.slice(1, 4).map((h) => parseInt(h, 16)) : m.slice(1, 4).map(Number);
};

/** The colours a graphic paints, with every field filled, as RGB. */
function painted(name: MetocGraphicName): number[][] {
    const pts = placed(name, 50_000, 40);
    const out = new Map<string, number[]>();
    for (const p of paintMetocGraphic(metocFeature(name, pts, sampleProps(name)), viewAround(pts, 50))) {
        for (const c of [p.stroke?.color, p.fill?.color, p.text?.color]) {
            const rgb = c && parse(c);
            if (rgb) out.set(rgb.join(','), rgb);
        }
    }
    return [...out.values()];
}

/** The colour family of an RGB, by hue, lightness and saturation. */
function family([r, g, b]: number[]): string {
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max < 70) return 'black';
    if (max - min < 40) return min > 235 ? 'white' : 'gray';
    let h = max === r ? ((g - b) / (max - min)) % 6 : max === g ? (b - r) / (max - min) + 2 : (r - g) / (max - min) + 4;
    h *= 60;
    if (h < 0) h += 360;
    if (h < 15 || h >= 345) return max < 170 && min > 0 ? 'brown' : 'red';
    if (h < 45) return max < 200 ? 'brown' : 'orange';
    if (h < 70) return max < 200 ? 'brown' : 'yellow';
    if (h < 165) return 'green';
    if (h < 260) return 'blue';
    if (h < 300) return 'purple';
    return 'magenta';
}

/** The family the row names first, as printed ("Black/Blue", "Gray Thin Solid Line"); none for "Operator Defined". */
function namedFamily(color: string): string | undefined {
    // "Yellow-Green" is a green, whatever dash the PDF sets it with.
    const word = color
        .replace(/yellow\W?green/i, 'yellowgreen')
        .match(/\b(YellowGreen|Black|Red|Blue|Green|Magenta|Gr[ae]y|Brown|Yellow|Orange|Purple|White|Pink|Beige|Gold)\b/i)?.[1]
        .toLowerCase();
    const alias: Record<string, string> = {grey: 'gray', pink: 'magenta', beige: 'brown', gold: 'yellow', yellowgreen: 'green'};
    return word && (alias[word] ?? word);
}

const coded = listMetocGraphics().filter((n) => getMetocSpec(n).entityCode);

describe('plate facts: the colour each row prints', () => {
    it('has a fact for every graphic with an entity code, and none for anything else', () => {
        expect(Object.keys(FACTS).sort()).toEqual([...coded].sort());
    });

    const check = (name: MetocGraphicName) => {
        const fact = FACTS[name];
        const colors = painted(name);
        const has = (rgb: number[]) => colors.some((c) => c.every((v, i) => Math.abs(v - rgb[i]) <= 1));
        if (!NAME_OVER_RGB.has(name)) for (const rgb of fact.rgb) expect(has(rgb), `${name} (p${fact.page}) paints RGB ${rgb.join(',')} ("${fact.color}")`).toBe(true);
        const want = namedFamily(fact.color);
        // A light brown (tan, beige) reads as orange by hue: either is the brown the row names.
        const families = colors.map(family).flatMap((f) => (f === 'orange' ? ['orange', 'brown'] : [f]));
        if (want && !fact.rgb.length && !DRAWING_OVER_NAME.has(name)) expect(families, `${name} (p${fact.page}) paints a ${want} colour ("${fact.color}")`).toContain(want);
    };

    for (const name of coded) {
        if (PENDING[name]) it.fails(`${name}: pending defect, ${PENDING[name]}`, () => check(name));
        else it(`${name} paints the colour its row prints`, () => check(name));
    }
});
