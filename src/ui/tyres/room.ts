// Whether a window of a computer has room for both side panels of a page of tyres beside its bend or its wheel.

/** Up to this height the bend stands beside the words, not under them (tyres.css asks for the same height), so both panels need a wider window, px. */
export const LOW = { height: 860, bothPanels: 1600 } as const;
/** Between both panels of a narrower window the tool row takes two lines and the words three: the bend is left a strip. */
const BOTH_PANELS = 1440;

export const roomForBoth = (width = window.innerWidth, height = window.innerHeight): boolean => width >= (height <= LOW.height ? LOW.bothPanels : BOTH_PANELS);
