// The overlays that stand over the whole page (role="dialog" aria-modal="true": the table 'All …', the sheet of sections,
// the help of the keys, the card about the models, the dyno's help) and the browser's own <dialog>. While one is open the
// page under it takes no keys (ShellKeys, `blocked`) and Tab goes round inside it. An overlay needs nothing but its
// markup and the `hidden` attribute for both.

const MODAL = '[aria-modal="true"]:not([hidden])';
const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]';

/** The overlay on top: the last one open that is seen. */
function topModal(doc: Document): HTMLElement | null {
  return [...doc.querySelectorAll<HTMLElement>(MODAL)].filter((el) => el.closest('[hidden]') === null).at(-1) ?? null;
}

/** Whether an overlay or a <dialog> covers the page. */
export function modalOpen(doc: Document = document): boolean {
  return doc.querySelector('dialog[open]') !== null || topModal(doc) !== null;
}

/**
 * Where Tab goes among an overlay's `stops` from the one in focus (`at`, -1 when focus is elsewhere): the first or the
 * last one, or null where the browser's own next step stays inside.
 */
export function tabStep(at: number, count: number, back: boolean): number | null {
  if (count === 0) return null;
  if (at < 0) return back ? count - 1 : 0;
  if (back) return at === 0 ? count - 1 : null;
  return at === count - 1 ? 0 : null;
}

const kept = new WeakSet<Document>();

/** Keeps Tab and Shift+Tab inside whatever overlay is open; the menus of the shell and of the home page both ask, whichever comes first. */
export function keepFocusInModals(doc: Document = document): void {
  if (kept.has(doc)) return;
  kept.add(doc);
  doc.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab' || event.defaultPrevented) return;
    const modal = topModal(doc);
    if (!modal) return;
    const stops = [...modal.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
    const to = tabStep(stops.indexOf(doc.activeElement as HTMLElement), stops.length, event.shiftKey);
    if (to === null) return;
    event.preventDefault();
    stops[to]!.focus();
  });
}
