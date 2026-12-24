// Where the shell's card of a demonstration (src/shell/demos.ts) stands, for a page that keeps its own labels clear of it.
// The model's room beside the card is the shell's to make (src/shell/demo-room.ts).

/** The shell's card on the screen; null when it is closed. */
export function demoCardRect(): DOMRect | null {
  const card = document.getElementById('demo-card');
  return card && !card.hidden ? card.getBoundingClientRect() : null;
}
