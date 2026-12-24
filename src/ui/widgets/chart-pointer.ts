// Reading a chart's value under the pointer, the same with a mouse and with a finger. A mouse reads by moving over the
// chart, a stylus by hovering over it, and the value goes as it leaves. A finger has no hover: a tap reads, a sideways
// drag reads along (the canvas gives the browser only the up-and-down scroll of the panel), and the value stays when the
// finger is lifted, until a tap anywhere else.

/** `read` gets the place on the canvas, CSS px from its left and top, and the event, or null when nothing is read any more. */
export function bindChartPointer(canvas: HTMLElement, read: (at: { x: number; y: number } | null, event?: PointerEvent) => void): void {
  canvas.style.touchAction = 'pan-y';
  let held = false;
  const at = (e: PointerEvent): void => {
    const rect = canvas.getBoundingClientRect();
    read({ x: e.clientX - rect.left, y: e.clientY - rect.top }, e);
  };
  const elsewhere = (e: Event): void => {
    if (e.target !== canvas) letGo();
  };
  const letGo = (): void => {
    if (held) window.removeEventListener('pointerdown', elsewhere, true);
    held = false;
    read(null);
  };
  canvas.addEventListener('pointerdown', (e) => {
    at(e);
    if (e.pointerType === 'mouse' || held) return;
    held = true;
    window.addEventListener('pointerdown', elsewhere, true);
  });
  canvas.addEventListener('pointermove', at);
  canvas.addEventListener('pointerleave', (e) => {
    // A stylus that only hovered was never down, so no tap elsewhere would come to let its value go.
    if (e.pointerType === 'mouse' || !held) letGo();
  });
}
