/**
 * # Painters for graphics drawn from data
 *
 * A catalog entry with a {@link GlyphDef}, {@link LineStyleDef} or {@link AreaStyleDef} needs no
 * painter of its own: these three draw it. The line and area painters are the engine's
 * (`paintLineStyle`, `paintAreaStyle`); this decides what METOC decides about a graphic — its main
 * colour (the operator's where the standard allows one), an operator's Area2 fill and dash, its
 * value written in the middle — and hands the engine METOC's palette, line width and label style.
 */

import {evenSlots, GLYPH_PX, offset, parsePath, paintAreaStyle, paintLineStyle, type Paint, type StyleContext, visibleSlots} from '@zaes/symbology-engine';
import {getMetocConfig, lineWidth} from '../core/config.js';
import type {AreaStyleDef, GlyphDef, LineDecoration, LineStyleDef} from '../core/specTypes.js';
import {metocGlyphColors, paintGlyph, resolveGlyphColor} from './glyph.js';
import type {Painter, PainterInput} from './paints.js';
import {fitValueBox} from './values.js';

/** The graphic's main colour, honouring an operator's choice where the standard allows one. */
function mainColorOf(input: PainterInput): string {
    const {spec, props} = input;
    if (spec.operatorColor && props.color) return props.color;
    return resolveGlyphColor(spec.colors[0], '') ?? 'black';
}

/** What the engine's style painters draw with, for one METOC graphic. */
function styleContext(input: PainterInput): StyleContext {
    const cfg = getMetocConfig();
    return {walker: input.walker, resolution: input.resolution, main: mainColorOf(input), colors: metocGlyphColors(), lineWidth: lineWidth(), label: {size: cfg.labelSize, halo: cfg.labelHalo}, extent: input.extent};
}

/** A point drawn as its icon, a boxed value's box widened to hold it. */
export const glyphPainter: Painter = (input) => {
    const glyph = input.spec.glyph;
    if (!glyph) return [];
    const value = input.props.value;
    return paintGlyph(fitValueBox(glyph, value), {at: input.walker.path[0], resolution: input.resolution, main: mainColorOf(input), value});
};

/**
 * A sounding, as a chart writes one: the whole metres, and a decimal set smaller and lower after
 * them (6.3 is a 6 with a small 3 at its foot). A value with no decimal is written as it is.
 */
export const soundingPainter: Painter = (input) => {
    const glyph = input.spec.glyph;
    const parts = input.props.value?.trim().match(/^(\d+)[.,](\d+)$/);
    if (!glyph || !parts) return glyphPainter(input);
    const [, whole, decimal] = parts;
    const [size, small] = [13, 9];
    // Figures are about 0.55 em wide: the pair is centred on the glyph's middle, as one value is.
    const [w1, w2] = [whole.length * size * 0.55, decimal.length * small * 0.55];
    const left = 12 - (w1 + w2) / 2;
    const sounding: GlyphDef = {
        ...glyph,
        parts: [
            {text: whole, x: left + w1 / 2, y: 12.5, size, italic: true, weight: 400},
            {text: decimal, x: left + w1 + w2 / 2, y: 16, size: small, italic: true, weight: 400},
        ],
    };
    return paintGlyph(sounding, {at: input.walker.path[0], resolution: input.resolution, main: mainColorOf(input)});
};

/** A plain line, with its decorations; an arrow's feathers drawn as Table M-III draws a current's. */
export const lineStylePainter: Painter = (input) => {
    const style = input.spec.lineStyle as LineStyleDef;
    const ctx = styleContext(input);
    const arrow = style.decorations?.find((d): d is Extract<LineDecoration, {kind: 'arrow'}> => d.kind === 'arrow' && (d.feathers ?? 0) > 0);
    if (!arrow) return paintLineStyle(style, ctx);
    const bare = {...style, decorations: style.decorations!.map((d) => (d === arrow ? {...arrow, feathers: 0} : d))};
    return [...paintLineStyle(bare, ctx), ...feathers(arrow, style.widthPx ?? ctx.lineWidth, ctx)];
};

/** Half how wide a glyph is drawn, in CSS pixels: its paths' horizontal extent, not its box. */
function glyphHalfPx(g: GlyphDef): number {
    let lo = Infinity;
    let hi = -Infinity;
    for (const part of g.parts) {
        if (!('d' in part) || !part.d) continue;
        for (const sub of parsePath(part.d)) for (const [x] of sub.points) [lo, hi] = [Math.min(lo, x), Math.max(hi, x)];
    }
    const width = hi > lo ? hi - lo : (g.box ?? 24);
    return (width * GLYPH_PX * (g.scale ?? 1)) / 2;
}

/**
 * A chain of marks with one glyph standing in the middle of it, the marks left out where that glyph
 * stands: the anchorage line's anchor sits between its dash-and-half-disc marks, never over one
 * (Table M-III, 120305).
 */
export const middleGlyphLinePainter: Painter = (input) => {
    const style = input.spec.lineStyle as LineStyleDef;
    const ctx = styleContext(input);
    type GlyphDeco = Extract<LineDecoration, {kind: 'glyph'}>;
    const glyphs = (style.decorations ?? []).filter((d): d is GlyphDeco => d.kind === 'glyph');
    const middle = glyphs.find((d) => d.at === 'middle');
    const repeat = glyphs.find((d) => (d.at ?? 'repeat') === 'repeat');
    if (!middle || !repeat) return paintLineStyle(style, ctx);
    const paints = paintLineStyle({...style, decorations: style.decorations!.filter((d) => d !== repeat)}, ctx);
    const {walker: w, resolution: res} = ctx;
    const slots = evenSlots(w.length, repeat.spacingPx * res);
    const clear = (glyphHalfPx(middle.glyph) + glyphHalfPx(repeat.glyph)) * res;
    for (const [lo, hi] of visibleSlots(input.spans ?? null, slots.count, slots.spacing)) for (let i = lo; i <= hi; i++) {
        const d = (i + 0.5) * slots.spacing;
        if (Math.abs(d - w.length / 2) < clear) continue;
        const {point, dir} = w.at(d);
        for (const p of paintGlyph(repeat.glyph, {at: point, resolution: res, main: ctx.main, rotation: Math.atan2(dir[1], dir[0])})) paints.push(p);
    }
    return paints;
};

/**
 * A current's feathers at the tail of its arrow: each feather a pair of parallel strokes on the
 * right of the flow, slanting back from the shaft to the tail, the last stroke ending level with
 * the tail, as Table M-III draws the flood current ("arrow with one feather"). Sized from the
 * arrowhead, so they keep the drawing's proportions.
 */
function feathers(arrow: Extract<LineDecoration, {kind: 'arrow'}>, widthPx: number, ctx: StyleContext): Paint[] {
    const {walker: w, resolution: res, main} = ctx;
    const size = (arrow.sizePx ?? 10) * res;
    const out: Paint[] = [];
    for (let k = 0; k < (arrow.feathers ?? 0); k++) {
        for (const start of [0.6, 1.3]) {
            const d = (start + k * 1.6) * size;
            if (d > w.length) continue;
            const {point, dir} = w.at(d);
            out.push({role: 'decoration', geometry: {type: 'LineString', coordinates: [point, offset(point, dir, -size * 0.6, -size * 0.65)]}, stroke: {color: main, widthPx}});
        }
    }
    return out;
}

/** A plain area: fill, outline, pattern, dots, outline glyphs and centred text. */
export const areaStylePainter: Painter = (input) => paintArea(input, input.spec.areaStyle as AreaStyleDef);

/**
 * An area whose centre glyph stands on the bottom of its outline, upright and straddling it, rather
 * than in the middle: the anchorage area's anchor, as Table M-III draws it (120306).
 */
export const glyphOnBottomPainter: Painter = (input) => {
    const style = input.spec.areaStyle as AreaStyleDef;
    const glyph = style.centerGlyph;
    const paints = paintArea(input, {...style, centerGlyph: undefined});
    if (!glyph) return paints;
    const ring = input.walker.path;
    if (ring.length === 0) return paints;
    let bottom = ring[0];
    for (const p of ring) if (p[1] < bottom[1]) bottom = p;
    return [...paints, ...paintGlyph(glyph, {at: bottom, resolution: input.resolution, main: mainColorOf(input)})];
};

function paintArea(input: PainterInput, style: AreaStyleDef): Paint[] {
    const {spec, props} = input;
    const filled = !!props.filled && spec.drawRule === 'Area2';
    // Area2's filled form has no outer boundary line: a ring of marks standing for the line goes too.
    const shown = filled && style.outlineGlyph ? {...style, outlineGlyph: undefined} : style;
    return paintAreaStyle(shown, styleContext(input), {
        // Area2: colour-filled with no outer boundary line, when the operator asks for it. A row the
        // standard already draws as a solid fill (an island, the foreshore) keeps its own fill.
        filled: filled ? {opacity: style.fill ? (style.fill.opacity ?? 1) : getMetocConfig().areaFillOpacity} : undefined,
        dash: props.dashed && spec.operatorDash ? [10, 6] : undefined,
        text: spec.valueField ? props.value?.trim() : undefined,
    });
}
