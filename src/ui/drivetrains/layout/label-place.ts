// Where a label over the stage may stand: clear of what the page has there, its title with the buttons and the cards of
// state, which cover it, and clear of the other labels. Rectangles are four numbers each, left, top, right, bottom, px.
//
// Pure: a page asks for every label every frame.

/** A label's height on the screen, px. */
export const LABEL_H = 21;
/** How far below its own place a label still reads as its shaft's, px. */
const FURTHEST = 60;
/** The gap to what it steps under, px. */
const GAP = 2;

/** The lowest bottom of the rectangles a label at `top` would touch; NaN: it touches none. */
function touched(rects: readonly number[], left: number, top: number, width: number): number {
  let bottom = Number.NaN;
  for (let k = 0; k < rects.length; k += 4) {
    if (left < rects[k + 2]! && left + width > rects[k]! && top < rects[k + 3]! && top + LABEL_H > rects[k + 1]!) bottom = Number.isNaN(bottom) ? rects[k + 3]! : Math.max(bottom, rects[k + 3]!);
  }
  return bottom;
}

/**
 * The top of a label `width` wide at `left`: the first of its own places that is clear, or else the nearest one under
 * what stands in the way. NaN when the page covers all of them: half a figure behind a card says nothing.
 */
export function labelTop(covers: readonly number[], labels: readonly number[], left: number, width: number, own: readonly number[]): number {
  const under = (top: number): number => {
    const [a, b] = [touched(covers, left, top, width), touched(labels, left, top, width)];
    return Number.isNaN(a) ? b : Number.isNaN(b) ? a : Math.max(a, b);
  };
  for (const top of own) if (Number.isNaN(under(top))) return top;
  const first = own[0]!;
  for (let top = first; top <= first + FURTHEST; ) {
    const bottom = under(top);
    if (Number.isNaN(bottom)) return top;
    top = bottom + GAP;
  }
  // Two labels over each other are both read still, and the next frame of a car that moves parts them.
  return Number.isNaN(touched(covers, left, first, width)) ? first : Number.NaN;
}
