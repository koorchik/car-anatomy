// A figure under the page's name that leads to where it comes from: TitleFigure.opens names a block of 'Performance',
// and a press opens that panel, brings the block to its top and marks it for a moment, since on a desktop the panel may
// be open and the block in sight already. The same for the title block and for the line over a phone's sheet of
// parameters, which draw the figures alike (figuresHtml).

/** How long the block stays marked, ms: as long as the animation in regions.css. */
const MARK_MS = 1600;

const marks = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();

/** Where `panel` scrolls to for `block`: its heading comes along, when one stands right over it. */
function bringUp(block: HTMLElement): void {
  const scroller = block.closest<HTMLElement>('.panel-scroll');
  if (!scroller) return;
  const over = block.previousElementSibling;
  const top = over && /^H[2-4]$/.test(over.tagName) ? over : block;
  // By scrollTop and not scrollIntoView, which would also scroll the page sideways after a panel still sliding in.
  scroller.scrollTop += top.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 12;
}

/** Follows a press on a figure of the title: `reveal` opens the results panel. False when the press was elsewhere. */
export function followFigure(target: Element, results: HTMLElement, reveal: () => void): boolean {
  const opens = target.closest<HTMLElement>('[data-figure-opens]')?.dataset.figureOpens;
  if (!opens) return false;
  reveal();
  // A section keeps the pages it has shown in the panel, hidden: the block is the one that is laid out.
  const block = [...results.querySelectorAll<HTMLElement>(opens)].find((el) => el.getClientRects().length > 0);
  if (!block) return true;
  bringUp(block);
  block.tabIndex = -1;
  block.focus({ preventScroll: true });
  clearTimeout(marks.get(block));
  block.classList.remove('figure-shown');
  // Read between the two, or a second press would not start the animation again.
  void block.offsetWidth;
  block.classList.add('figure-shown');
  marks.set(block, setTimeout(() => block.classList.remove('figure-shown'), MARK_MS));
  return true;
}
