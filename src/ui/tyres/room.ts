// Whether a window of a computer has room for both side panels of a page of tyres beside its bend or its wheel, and what the title leaves the wheel.

import type { Viewport } from '../../shell/section.ts';

/** Up to this height the bend stands beside the words, not under them (tyres.css asks for the same height), so both panels need a wider window, px. */
export const LOW = { height: 860, bothPanels: 1600 } as const;
/** Between both panels of a narrower window the tool row takes two lines and the words three: the bend is left a strip. */
const BOTH_PANELS = 1440;

export const roomForBoth = (width = window.innerWidth, height = window.innerHeight): boolean => width >= (height <= LOW.height ? LOW.bothPanels : BOTH_PANELS);

/** The width of the title block with its rows of buttons, and the least of the stage that shows a model beside it, px. */
const TITLE_PX = 470;
const LEAST_BESIDE = 340;

/**
 * What the page keeps of the stage's left side, from the window's edge, 0 for the shell's own framing: in a low window the
 * title's rows of buttons reach down to the tools, so a tyre framed under them would hide its patch. It stands beside them.
 */
export function titleRoom({ width, height, small }: Viewport, left: number, right: number): number {
  if (small || height > LOW.height || width - left - right - TITLE_PX < LEAST_BESIDE) return 0;
  return left + TITLE_PX;
}
