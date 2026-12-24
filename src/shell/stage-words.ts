// What the page writes over its stage on a computer, and how much of the stage that leaves the model: the title block's
// rows as wide as their words, whether the stage is tight (the title then takes fewer, smaller lines), and how far the
// tool row folds. The shell measures and passes the boxes to the stage (Stage.resize), which keeps the model clear of
// them. The choices are pure, for tests/stage-words.test.ts.

import type { ScreenBox } from '../scene/stage-room.ts';

/** The stage, between the panels, the top bar and the dash, px. */
interface StageSize {
  width: number;
  height: number;
}

/** A stage lower or narrower than this gives its title block fewer and smaller lines (body.stage-tight). */
const TIGHT: StageSize = { width: 700, height: 520 };

/** A stage lower than this keeps the title's name, buttons and chips small (body.stage-short): any over a dash but on a tall screen. */
const SHORT_PX = 700;

export const stageTight = ({ width, height }: StageSize): boolean => width < TIGHT.width || height < TIGHT.height;
export const stageShort = (size: StageSize): boolean => size.height < SHORT_PX || stageTight(size);

/** A window this large keeps the tool row spread out: the view and the speed are what visitors use most, and the model finds its room beside it. */
const DESKTOP: StageSize = { width: 1400, height: 840 };
/** How far the camera goes back for the words there at most: no model below 0.85 of the size its page frames it at. */
export const DESKTOP_BACK = 1.18;
/** The same for a page that keeps its model clear of the words (PanelSizes.clearOfWords). */
export const CLEAR_BACK = 1.4;
export const toolsUnfolded = (window: StageSize): boolean => window.width >= DESKTOP.width && window.height >= DESKTOP.height;

/** How far the tool row folds: spread out, the section's tools behind '⋯ Tools', all three groups behind their buttons. */
export const TOOL_FOLDS = ['none', 'more', 'all'] as const;
export type ToolFold = (typeof TOOL_FOLDS)[number];

/** Between the title block and a tool row of more than one line the model has at least this much of the stage, px. */
export const MODEL_ROOM = 320;

/**
 * The least fold that leaves the model its room. A row that keeps to one line gains nothing by folding. `measure` puts
 * the row into a fold and says how many lines it takes then and how high it is.
 */
export function chooseFold(between: number, measure: (fold: ToolFold) => { lines: number; height: number }): ToolFold {
  for (const fold of TOOL_FOLDS) {
    const { lines, height } = measure(fold);
    if (lines <= 1 || between - height >= MODEL_ROOM) return fold;
  }
  return 'all';
}

export const crosses = (a: ScreenBox, b: ScreenBox): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

const around = (boxes: readonly ScreenBox[]): ScreenBox | null => {
  const seen = boxes.filter((b) => b.right > b.left && b.bottom > b.top);
  if (!seen.length) return null;
  return {
    left: Math.min(...seen.map((b) => b.left)),
    top: Math.min(...seen.map((b) => b.top)),
    right: Math.max(...seen.map((b) => b.right)),
    bottom: Math.max(...seen.map((b) => b.bottom)),
  };
};

/** The words of an element as wide as they are, not as the row they stand in. */
function words(el: Element): ScreenBox {
  const range = el.ownerDocument.createRange();
  range.selectNodeContents(el);
  return range.getBoundingClientRect();
}

/**
 * The boxes of the title block's rows, as wide as what they hold. With `even` the name and the line under it count as no
 * narrower than the buttons under them: a page's neighbours, whose names are longer or shorter, then stand their models in
 * the same place, and two cars or two engines keep the scale they are compared by.
 */
export function titleRows(title: Element, even = false): ScreenBox[] {
  const rows = [...title.querySelectorAll(':scope > :not(.title-shared), :scope > .title-shared > *')].filter((row) => row.getClientRects().length > 0);
  const nav = even ? title.querySelector('.item-nav') : null;
  const buttons = nav ? around([...nav.querySelectorAll('a, button')].map((el) => el.getBoundingClientRect())) : null;
  return rows.flatMap((row) => {
    // A row of buttons is as wide as they are; its line of types takes the whole of it, whatever it says.
    const pieces = [...row.querySelectorAll('a, button, .chip-label, .item-types')];
    const own = around(pieces.length && !row.matches('.title-sub') ? pieces.map((el) => (el.matches('.item-types') ? words(el) : el.getBoundingClientRect())) : [words(row)]);
    if (!own) return [];
    const named = buttons !== null && row.matches('h1, .title-sub');
    return [named ? { ...own, right: Math.max(own.right, buttons.right) } : own];
  });
}

/** How far right the title block reaches between two heights of the window, px; 0 where nothing of it stands there. */
export const titleReach = (title: Element, top: number, bottom: number): number => Math.max(0, ...titleRows(title).filter((row) => row.top < bottom && row.bottom > top).map((row) => row.right));
