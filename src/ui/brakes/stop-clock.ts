// The clock of a recorded stop on the page: standing at a moment that tells something, playing at the pace of the time
// buttons, held, or done. A visitor who asked the system for less motion gets steps instead: the button goes on to the
// next moment worth a look and stands there. Pure.

export type StopClockState = 'ready' | 'playing' | 'held' | 'done';

export class StopClock {
  /** Seconds of the record. */
  t = 0;
  state: StopClockState = 'ready';
  private from = 0;
  private still = 0;
  private end = 0;

  /** A record from `from` to `end` that shows itself at `still` until it is played. One that is playing starts over. */
  load(from: number, still: number, end: number): void {
    Object.assign(this, { from, still, end });
    if (this.state === 'playing') this.t = from;
    else this.stand();
  }

  /** The end grows when the other car of the picture needs longer to stop. */
  extend(end: number): void {
    this.end = Math.max(this.end, end);
    if (this.state === 'done' && this.t < this.end) this.state = 'held';
  }

  /** The button: plays from the start, holds, goes on. */
  toggle(): void {
    if (this.state === 'playing') this.state = 'held';
    else {
      if (this.state !== 'held') this.t = this.from;
      this.state = 'playing';
    }
  }

  /** From the start, whatever it did. */
  replay(): void {
    this.t = this.from;
    this.state = 'playing';
  }

  /** To a moment, and stands there. Past the end is the end. */
  hold(at: number | null): void {
    this.t = at === null ? this.end : Math.min(this.end, Math.max(this.from, at));
    this.state = this.t >= this.end ? 'done' : 'held';
  }

  /** Back to the picture before the first press. */
  stand(): void {
    this.t = this.still;
    this.state = 'ready';
  }

  /** A frame: `dt` seconds of the screen at a pace. */
  frame(dt: number, pace: number): void {
    if (this.state !== 'playing') return;
    this.t = Math.min(this.end, this.t + dt * pace);
    if (this.t >= this.end) this.state = 'done';
  }
}
