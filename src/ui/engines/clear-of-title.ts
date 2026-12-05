// A box that stands over the stage at a fixed place (the oil page's summary at the top right) and the page's name at
// the top left meet where the free area is narrow: a small laptop beside the open panel, or a phone once the link
// back to the car pushes the name down. The box then steps down under the name instead of covering it.

/** Gap under the page's name, px. */
const GAP = 8;

/** Puts `box` back where its styles place it and, if it covers `title` there, moves it down just under `title`. */
export function keepClearOfTitle(box: HTMLElement, title: HTMLElement): void {
  box.style.top = '';
  if (box.hidden) return;
  const a = box.getBoundingClientRect();
  const b = title.getBoundingClientRect();
  if (a.width === 0 || b.width === 0) return;
  const overlaps = a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  if (overlaps) box.style.top = `${box.offsetTop + Math.ceil(b.bottom - a.top) + GAP}px`;
}
