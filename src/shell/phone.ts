// When the page is laid out for a phone, in one place: a narrow screen, or a low one, which is a phone held sideways
// (up to 932 px wide and 360–430 px high) and has no more room for panels at the sides than an upright one. The CSS asks
// the same through `@media (max-width: 860px), (max-height: 500px)` and its opposite `(min-width: 861px) and
// (min-height: 501px)`; tests/phone-layout.test.ts holds the two together.

/** The widest and the lowest-high screens laid out as a phone's, px. */
export const PHONE_WIDTH = 860;
export const PHONE_HEIGHT = 500;

/** A phone held sideways is at least this wide, px: an upright one behind its on-screen keyboard is low, but not this. */
export const LOW_WIDTH = 560;

/** The query of the CSS, for matchMedia. */
export const PHONE_QUERY = `(max-width: ${PHONE_WIDTH}px), (max-height: ${PHONE_HEIGHT}px)`;

/** Whether a page of this size, the window's by default, is laid out for a phone. */
export const phoneLayout = (width = window.innerWidth, height = window.innerHeight): boolean => width <= PHONE_WIDTH || height <= PHONE_HEIGHT;

/** Whether it is a phone held sideways: `@media (max-height: 500px) and (min-width: 560px)`. */
export const lowLayout = (width = window.innerWidth, height = window.innerHeight): boolean => height <= PHONE_HEIGHT && width >= LOW_WIDTH;

/**
 * Whether the stage is narrower than it is high, so that a long model meets its sides first and is framed from farther
 * away: an upright phone. One held sideways has a wide, low strip, where the usual framing of a desktop fits.
 */
export const narrowStage = (width = window.innerWidth, height = window.innerHeight): boolean => phoneLayout(width, height) && !lowLayout(width, height);

/** A computer's window narrower than this has room for one side panel beside the model, px: the left one gives way. */
export const BOTH_PANELS = 1200;

export const onePanel = (width = window.innerWidth, height = window.innerHeight): boolean => !phoneLayout(width, height) && width < BOTH_PANELS;

/** A phone too low for a stage over 360 px of dash: a small one, or any held sideways. The stand folds into tabs (short-dash.css). */
export const SHORT_PHONE_QUERY = `(max-width: ${PHONE_WIDTH}px) and (max-height: 760px), (max-height: ${PHONE_HEIGHT}px)`;
