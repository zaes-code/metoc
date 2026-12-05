/**
 * S-412 Marine Weather Warnings (WMO, on IHO S-100): the warning areas a national weather service
 * issues for wind, waves, ice accretion, restricted visibility and thunderstorms.
 *
 * Every warning is a surface. Its colour is its threshold, as the S-412 portrayal catalogue draws
 * it: a 0.64 mm solid outline and a colour fill at the catalogue's transparency, the colours its
 * day palette gives each token. The specification is still a draft (feature catalogue 1.1.0); where
 * its portrayal lags its feature catalogue, the entry says so in `note`.
 */

import {MetocCategory, metocSpec, type AreaStyleDef} from '../core/specTypes.js';

const W = MetocCategory.MarineWarnings;

/** CSS pixels per millimetre on screen (96 per inch): S-100 portrayal sizes are millimetres. */
export const S100_PX_PER_MM = 96 / 25.4;

/** The S-412 day palette, by its colour tokens (portrayal catalogue colorProfile.xml). */
const S412_COLORS = {
    WXGRN: '#00ff00',
    WXYLW: '#ffff00',
    WXORG: '#ffa500',
    WXRED: '#ff0000',
    WXBLU: '#0000ff',
    WXVLB: '#d2ebf5',
    WXLBL: '#add8e6',
    WXSKB: '#87ceeb',
    WXSTB: '#4682b4',
    WXDSB: '#00008b',
    WXNAV: '#000080',
    WXLPN: '#f0c0f0',
    WXHPK: '#f000f0',
    WXBRN: '#965a28',
    WXGRY: '#787864',
} as const;

type Token = keyof typeof S412_COLORS;

/**
 * Colours the S-412 sources give beside the day palette's first entries: colorProfile.xml's second
 * WXLBL and WXSTB (labelled there for the 6 to 9 m and 9 to 14 m wave heights), and the outlines of the
 * specification's thunderstorm and restricted-visibility samples (Annex A, page 3).
 */
const S412_SAMPLE = {
    waveLight: '#b4d2eb',
    waveSteel: '#789bcd',
    thunderstorm: '#a61c00',
    restrictedVisibility: '#434343',
} as const;

/**
 * An S-412 warning area: the outline in the graphic's main colour (its first, the rule's line
 * token), the fill in the rule's fill token at `1 - transparency`.
 */
function warning(fill: Token | `#${string}`, transparency: number): {areaStyle: AreaStyleDef} {
    return {
        areaStyle: {
            fill: {color: (fill.startsWith('#') ? fill : S412_COLORS[fill as Token]) as `#${string}`, opacity: 1 - transparency},
            outline: {color: 'main', widthPx: 0.64 * S100_PX_PER_MM},
        },
    };
}

const s412 = (feature: string, attribute?: string, code?: number) => ({source: 'S-412' as const, s100: {feature, ...(attribute ? {attribute, codes: [code!]} : {})}});

export const S412_SPECS = [
    // WindWarning, windWarningThreshold 1-4.
    metocSpec('S412WindWarningNearGale', 'Wind Warning - Near Gale Force', W, 45, null, 'Area1', [S412_COLORS.WXGRN], {
        ...warning('WXGRN', 0.5),
        ...s412('WindWarning', 'windWarningThreshold', 1),
    }),
    metocSpec('S412WindWarningGale', 'Wind Warning - Gale Force', W, 45, null, 'Area1', [S412_COLORS.WXYLW], {
        ...warning('WXYLW', 0.5),
        ...s412('WindWarning', 'windWarningThreshold', 2),
    }),
    metocSpec('S412WindWarningStorm', 'Wind Warning - Storm Force', W, 45, null, 'Area1', [S412_COLORS.WXORG], {
        ...warning('WXORG', 0.5),
        ...s412('WindWarning', 'windWarningThreshold', 3),
    }),
    metocSpec('S412WindWarningHurricane', 'Wind Warning - Hurricane Force', W, 45, null, 'Area1', [S412_COLORS.WXRED], {
        ...warning('WXRED', 0.5),
        ...s412('WindWarning', 'windWarningThreshold', 4),
    }),

    // SignificantWaveHeightWarning, significantWaveHeightWarningThreshold 1-5.
    metocSpec('S412WaveWarning2To4m', 'Significant Wave Height Warning - 2.5 to 4 m', W, 46, null, 'Area1', [S412_COLORS.WXBLU], {
        ...warning('WXVLB', 0.4),
        ...s412('SignificantWaveHeightWarning', 'significantWaveHeightWarningThreshold', 1),
        note: 'The draft portrayal catalogue has no rule for this threshold: its wave rules predate it and stop at four levels, from 4 to 6 m. Drawn in the palette\'s very light blue (WXVLB, defined there and used by no rule), lighter than the 4 to 6 m warning, with the same outline.',
    }),
    metocSpec('S412WaveWarning4To6m', 'Significant Wave Height Warning - 4 to 6 m', W, 46, null, 'Area1', [S412_COLORS.WXBLU], {
        ...warning(S412_SAMPLE.waveLight, 0.4),
        ...s412('SignificantWaveHeightWarning', 'significantWaveHeightWarningThreshold', 2),
        note: 'The portrayal catalogue\'s first wave level, which its draft portrayals sheet names "four to six metres"; the feature catalogue has since put 2.5 to 4 m first. The rule fills this level with WXLBL, drawn with the second WXLBL entry of colorProfile.xml (#b4d2eb), although the profile labels that entry for 6 to 9 m: the 6 to 9 m rule fills with WXSKB, and taking the label instead would draw 4 to 6 m and 6 to 9 m in nearly the same blue.',
    }),
    metocSpec('S412WaveWarning6To9m', 'Significant Wave Height Warning - 6 to 9 m', W, 46, null, 'Area1', [S412_COLORS.WXBLU], {
        ...warning('WXSKB', 0.4),
        ...s412('SignificantWaveHeightWarning', 'significantWaveHeightWarningThreshold', 3),
    }),
    metocSpec('S412WaveWarning9To14m', 'Significant Wave Height Warning - 9 to 14 m', W, 46, null, 'Area1', [S412_COLORS.WXDSB], {
        ...warning(S412_SAMPLE.waveSteel, 0.5),
        ...s412('SignificantWaveHeightWarning', 'significantWaveHeightWarningThreshold', 4),
        note: 'Filled with the second WXSTB entry of colorProfile.xml (#789bcd), which the profile labels for 9 to 14 m; the rule fills this level with WXSTB.',
    }),
    metocSpec('S412WaveWarningOver14m', 'Significant Wave Height Warning - Over 14 m', W, 46, null, 'Area1', [S412_COLORS.WXNAV], {
        ...warning('WXNAV', 0.6),
        ...s412('SignificantWaveHeightWarning', 'significantWaveHeightWarningThreshold', 5),
    }),

    // IceAccretionWarning, iceAccretionRate 1-2.
    metocSpec('S412IceAccretionModerate', 'Ice Accretion Warning - Moderate Icing', W, 46, null, 'Area1', [S412_COLORS.WXLPN], {
        ...warning('WXLPN', 0.5),
        ...s412('IceAccretionWarning', 'iceAccretionRate', 1),
    }),
    metocSpec('S412IceAccretionSevere', 'Ice Accretion Warning - Severe Icing', W, 46, null, 'Area1', [S412_COLORS.WXHPK], {
        ...warning('WXHPK', 0.5),
        ...s412('IceAccretionWarning', 'iceAccretionRate', 2),
    }),

    metocSpec('S412RestrictedVisibility', 'Restricted Visibility Warning', W, 45, null, 'Area1', [S412_SAMPLE.restrictedVisibility], {
        ...warning(S412_SAMPLE.restrictedVisibility, 0.5),
        ...s412('RestrictedVisibilityWarning'),
        note: 'Drawn as the sample in the specification draws it: a dark grey outline over the same grey at half opacity. Its draft rule (WXGRY, 0.7 transparency) is lighter and greener.',
    }),
    metocSpec('S412Thunderstorm', 'Thunderstorm Warning', W, 45, null, 'Area1', [S412_SAMPLE.thunderstorm], {
        ...warning(S412_SAMPLE.thunderstorm, 0.5),
        ...s412('ThunderstormWarning'),
        note: 'Drawn as the sample in the specification draws it: a dark red outline over the same red at half opacity. Its draft rule (WXBRN, brown) is not followed.',
    }),
] as const;
