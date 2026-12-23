// The code of a page that is still on its way, which may be more than one piece at once: the oil page and the oil layer,
// the lift and the engine's systems. What the visitor is told covers them all: a failure stays until they try again,
// whatever else arrives meanwhile, and 'Loading…' stays until the last piece is here. Trying again asks for every piece
// that failed. Free of the DOM; the shell shows what it is told (LoadingControl in section.ts).

export interface WayState {
  failed: boolean;
  /** Only parts of the page are missing: the page and its title stay. */
  part: boolean;
}

interface Piece extends WayState {
  retry: () => void;
  /** On its way for longer than a moment. */
  late: boolean;
}

export class CodeOnTheWay {
  private pieces = new Set<Piece>();
  private readonly show: (state: WayState | null) => void;
  private readonly delayMs: number;
  private said = 'null';

  constructor(show: (state: WayState | null) => void, delayMs: number) {
    this.show = show;
    this.delayMs = delayMs;
  }

  /** Another address: what was on its way for the one before says nothing any more. The caller clears what is shown. */
  forget(): void {
    this.pieces = new Set();
    this.said = 'null';
  }

  follow(code: Promise<unknown>, part: boolean, retry: () => void): void {
    const mine = this.pieces;
    // The same thing asked for once more by its own switch: the failure told before is over, as with the retry button.
    for (const old of mine) if (old.failed && old.retry === retry) mine.delete(old);
    const piece: Piece = { part, retry, failed: false, late: false };
    mine.add(piece);
    this.tell();
    const change = (what: () => void): void => {
      if (mine !== this.pieces || !mine.has(piece)) return;
      what();
      this.tell();
    };
    setTimeout(() => change(() => (piece.late = true)), this.delayMs);
    code.then(
      () => change(() => mine.delete(piece)),
      (error: unknown) => {
        console.error(error);
        change(() => (piece.failed = true));
      },
    );
  }

  /** The visitor asks again: every piece that did not come. */
  retry(): void {
    const failed = [...this.pieces].filter((p) => p.failed);
    for (const piece of failed) this.pieces.delete(piece);
    this.tell();
    for (const again of new Set(failed.map((p) => p.retry))) again();
  }

  private tell(): void {
    const all = [...this.pieces];
    const failed = all.filter((p) => p.failed);
    const told = failed.length ? failed : all.filter((p) => p.late);
    const state = told.length ? { failed: failed.length > 0, part: told.every((p) => p.part) } : null;
    const said = JSON.stringify(state);
    if (said === this.said) return;
    this.said = said;
    this.show(state);
  }
}
