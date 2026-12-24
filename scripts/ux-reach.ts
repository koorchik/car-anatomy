// What a finger can and cannot reach on a page as it stands: the controls that lie under something else or outside the
// screen, and the ones too small for a finger. scripts/ux-walk.ts asks it on every screen it opens. A control that a
// scroll of its own row, sheet or panel brings into sight is reachable; one behind another region is not, and no other
// check of the layout sees it.

/** One control and what is wrong with it. */
export interface Reach {
  /** What the control is: its id or its words. */
  name: string;
  /** Left, top, right and bottom on the screen, px. */
  box: [number, number, number, number];
  /** What a tap in the middle of it meets instead, or 'off screen'. */
  under?: string;
}

export interface ReachReport {
  covered: Reach[];
  /** Under the size a finger needs: 40 px, or 44 for a page's main action. */
  small: Reach[];
}

/** A finger's target, px, and the main action's (the plan of one layout, «Телефон»). */
export const TARGET = 40;
export const MAIN_TARGET = 44;

/** Read in the page: a ReachReport. */
export const REACH_PROBE = `(() => {
  const shown = (el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  const name = (el) => (el.id ? '#' + el.id + ' ' : '') + '«' + (el.getAttribute('aria-label') || el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 32) + '»';
  const what = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : el.classList.length ? '.' + [...el.classList].slice(0, 2).join('.') : '');
  const box = (b) => [b.left, b.top, b.right, b.bottom].map(Math.round);
  /** The ancestors that scroll on an axis, with something to scroll: a row may scroll sideways inside a sheet. */
  const scrollers = (el) => {
    const list = [];
    for (let p = el.parentElement; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      if ((/auto|scroll/.test(s.overflowY) && p.scrollHeight > p.clientHeight + 1) || (/auto|scroll/.test(s.overflowX) && p.scrollWidth > p.clientWidth + 1)) list.push(p);
    }
    return list;
  };
  const covered = [];
  const small = [];
  for (const el of document.querySelectorAll('a[href], button, input:not([type="hidden"]), select, summary, [role="slider"], [role="button"]')) {
    if (!shown(el) || el.closest('[inert], .sr-only')) continue;
    // A link broken over two lines is its longest piece: the middle of the whole is a word of the sentence around it.
    const pieces = [...el.getClientRects()];
    const b = pieces.length > 1 ? pieces.reduce((a, c) => (c.width > a.width ? c : a)) : el.getBoundingClientRect();
    // A control drawn for the screen reader alone, or a check mark whose label is what one taps.
    if (b.width <= 2 || b.height <= 2) continue;
    const label = el.closest('label');
    const x = (b.left + b.right) / 2;
    const y = (b.top + b.bottom) / 2;
    const s = scrollers(el);
    if (s.some((p) => { const r = p.getBoundingClientRect(); return x < r.left || x > r.right || y < r.top || y > r.bottom; })) continue;
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) {
      if (!s.length) covered.push({ name: name(el), box: box(b), under: 'off screen' });
      continue;
    }
    const hit = document.elementFromPoint(x, y);
    if (!hit || !(el.contains(hit) || (label && label.contains(hit)))) {
      // Inside a scroller of its own another of its elements (a foot that sticks) gives way to a scroll, and so does what
      // lies under the button at the dash's edge that scrolls it (dash-edges.ts).
      if (!(hit && s.length && hit.closest('.dash-edge')) && !(hit && s.some((p) => p !== hit && p.contains(hit)))) covered.push({ name: name(el), box: box(b), under: hit ? what(hit) : 'nothing' });
      continue;
    }
    // A link in the middle of a sentence is a word of it.
    if (el.tagName === 'A' && getComputedStyle(el).display === 'inline') continue;
    const min = el.matches('.action-primary, .btn.primary') ? ${MAIN_TARGET} : ${TARGET};
    const target = label ? label.getBoundingClientRect() : b;
    // What a tap this far from the middle still gives to the control: a wider touch area drawn by a pseudo-element
    // (base.css). Where two controls stand closer than that, the gap between them is one's or the other's: 3 px of it.
    const takes = (dx, dy) => { const h = document.elementFromPoint(x + dx, y + dy); return !!h && (el.contains(h) || (label && label.contains(h))); };
    const tall = target.height >= min - 0.5 || (takes(0, min / 2 - 3) && takes(0, 3 - min / 2));
    const wide = target.width >= min - 0.5 || (takes(min / 2 - 3, 0) && takes(3 - min / 2, 0));
    if (!tall || !wide) small.push({ name: name(el), box: box(b) });
  }
  return { covered, small };
})()`;

/** The controls in one line: 'name [l t r b] under what'. */
export const reachLine = (list: readonly Reach[]): string => list.map((r) => `${r.name} [${r.box.join(' ')}]${r.under ? ` under ${r.under}` : ''}`).join('; ');
