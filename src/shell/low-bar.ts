// A phone held sideways has no height for the page's name over the stage, so the name stands in the top bar, in the
// room between ☰ and the buttons at the bar's end (phone.css). How wide that room is depends on the page's buttons and
// on the language, so it is measured: it is the bar's own stretching gap.

/** Publishes where the bar's free room begins and ends (--bar-from, --bar-to), now and whenever its buttons change. */
export function watchBar(bar: HTMLElement, root: CSSStyleDeclaration = document.documentElement.style): void {
  const room = bar.querySelector<HTMLElement>('.grow');
  if (!room) return;
  new ResizeObserver(() => {
    const { left, right } = room.getBoundingClientRect();
    root.setProperty('--bar-from', `${Math.round(left)}px`);
    root.setProperty('--bar-to', `${Math.round(right)}px`);
  }).observe(room);
}
