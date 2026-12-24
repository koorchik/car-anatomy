// The drive's status card on the move: its words and its buttons fold to one line that says what goes on, so the lap's map
// and the live oil stand whole under it on a laptop. A tap on the line opens the card, and so does the car standing still.
// A phone folds every card into its own strip (status-cards.ts), so the line is not shown there (card-fold.css).

import './card-fold.css';

/** The car is on its way above the first speed, and stands under the second, m/s: between them the card stays as it was. */
const GOING = 1;
const STILL = 0.15;

/** Whether the car counts as on its way, given whether it did. */
export const onTheWay = (was: boolean, speed: number): boolean => Math.abs(speed) > (was ? STILL : GOING);

/** The line, for the top of what the card holds. */
export const foldLineHtml = (id: string): string => `<button class="card-fold-line" id="${id}" type="button" aria-expanded="false" hidden><span></span><i aria-hidden="true"></i></button>`;

export class CardFold {
  private readonly body: HTMLElement;
  private readonly line: HTMLButtonElement;
  private readonly words: HTMLElement;
  private moving = false;
  /** The visitor opened it on the move: it stays open until the car stands. */
  private opened = false;
  private said = '';

  constructor(body: HTMLElement, line: HTMLButtonElement) {
    this.body = body;
    this.line = line;
    this.words = line.querySelector('span')!;
    line.addEventListener('click', () => {
      this.opened = !this.opened;
      this.draw();
    });
  }

  /** Another car or road: open, as for a car that stands. */
  reset(): void {
    this.moving = false;
    this.opened = false;
    this.draw();
  }

  frame(speed: number, says: string): void {
    if (says !== this.said) {
      this.said = says;
      this.words.textContent = says;
    }
    const moving = onTheWay(this.moving, speed);
    if (moving === this.moving) return;
    this.moving = moving;
    if (!moving) this.opened = false;
    this.draw();
  }

  private draw(): void {
    this.line.hidden = !this.moving;
    this.line.setAttribute('aria-expanded', String(this.opened));
    this.body.classList.toggle('folded', this.moving && !this.opened);
  }
}
