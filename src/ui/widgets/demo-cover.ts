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

/**
 * The same on a phone, for a page whose steps speak of what the stage shows: the card is a sheet over the dash there, as
 * tall as its step's words, and the model is framed in the band between the page's title and the sheet.
 */
export function demoSheetCover(): { cover: { top: number; bottom: number } } | Record<string, never> {
  const card = demoCardRect();
  const title = document.querySelector('.engine-name')?.getBoundingClientRect();
  return card && card.height > 0 ? { cover: { top: Math.round(title?.bottom ?? 0), bottom: Math.round(window.innerHeight - card.top) } } : {};
}
