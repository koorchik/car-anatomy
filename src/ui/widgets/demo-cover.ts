// Where a page frames its stage beside the shell's card of a demonstration (src/shell/demos.ts): the gearbox pages and
// the layout pages of the drives share it.

/** The shell's card on the screen, for a page that frames its stage beside it; null when it is closed. */
export function demoCardRect(): DOMRect | null {
  const card = document.getElementById('demo-card');
  return card && !card.hidden ? card.getBoundingClientRect() : null;
}

/**
 * Where the stage's model is framed beside the open card on a desktop: the card stands at the left of the stage, 18 px
 * right of the left panel (tools.css, .demo-card). `leftW` is the left panel's width as the page is laid out, which the
 * shell sets only after the page's layout(). None on a phone, where the card is a sheet over the dash.
 */
export function demoCardCover(leftW: number, small: boolean): { cover: { left: number } } | Record<string, never> {
  const card = small ? null : demoCardRect();
  return card && card.width > 0 ? { cover: { left: Math.round(leftW + 18 + card.width + 8) } } : {};
}

/** The title's last row on a phone holds only the short button of the demonstrations: the model may stand beside it. */
const DEMO_ROW_PX = 40;
/** The least of the stage left between the title and a phone's sheet, px: a model framed in less is a speck. */
const SHEET_MODEL_MIN_PX = 140;

/**
 * Where the model is framed over the open sheet of a phone: under the rows of the page's title and above the sheet, as tall as its
 * step makes it. For a page whose step shows something on the model itself; it lays out anew after each step.
 */
export function demoSheetCover(titleBottom: number, height: number): { top: number; bottom: number } | null {
  const sheet = demoCardRect();
  if (!sheet || sheet.height === 0) return null;
  const top = Math.max(0, Math.ceil(titleBottom) - DEMO_ROW_PX);
  return { top, bottom: Math.min(Math.ceil(height - sheet.top) + 6, Math.max(0, height - top - SHEET_MODEL_MIN_PX)) };
}
