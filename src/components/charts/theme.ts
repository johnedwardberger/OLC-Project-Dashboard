// Brand chart tones: navy is the primary series; the slate is the secondary one.
// Their lightness difference keeps them apart for color-blind readers; the slate
// is under 3:1 against white, so both charts carry a legend and a data table.
export const ACTUAL = '#1e2b45'
export const PLANNED = '#7f8ca6'
/** Primary and secondary series in any chart. */
export const SERIES_1 = ACTUAL
export const SERIES_2 = PLANNED
export const GRID = '#ece9e2'
export const AXIS_TEXT = '#5a5f69'

export type Fmt = (n: number) => string

/**
 * A fixed tick interval so Recharts shows about `maxTicks` labels without measuring each label
 * in the DOM (its automatic spacing does, which is slow on pages with several charts).
 */
export const tickInterval = (points: number, maxTicks = 6) => Math.max(0, Math.ceil(points / maxTicks) - 1)
