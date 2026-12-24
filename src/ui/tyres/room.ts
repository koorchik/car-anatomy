// Whether a window of a computer has room for both side panels of a page of tyres beside its bend or its wheel.

/** A low window has the bend beside the words, not under them (tyres.css asks for the same height), so both panels need a wider one, px. */
const LOW = { height: 800, bothPanels: 1600 } as const;
const BOTH_PANELS = 1200;

export const roomForBoth = (width = window.innerWidth, height = window.innerHeight): boolean => width >= (height <= LOW.height ? LOW.bothPanels : BOTH_PANELS);
