// The slow turn of the camera around a model nobody touches. A section allows it or not (Stage.setOrbit); whether it
// turns then also depends on the visitor: a camera taken by hand or sent to a view holds, and with
// prefers-reduced-motion nothing turns by itself, whatever the page asks. The rule lives here and not in the sections,
// so that no page can forget it.

/** How long the visitor leaves the camera alone before the orbit picks itself back up, ms. */
export const ORBIT_IDLE_MS = 12000;

/** What it turns: the camera controls' own switch. */
export interface Turning {
  autoRotate: boolean;
}

export class SlowOrbit {
  /** Whether the page allows the orbit. */
  allowed = true;
  private reduced: boolean;
  private held = false;
  /** When the visitor or a camera move let go of the camera; 0 while neither has since the orbit last turned. */
  private idleSince = 0;
  private readonly turning: Turning;

  constructor(turning: Turning, reduced: boolean) {
    this.turning = turning;
    this.reduced = reduced;
    this.apply();
  }

  /** The page allows the orbit, or forbids it. */
  allow(on: boolean): void {
    this.allowed = on;
    if (!this.held) this.apply();
  }

  /** The visitor's prefers-reduced-motion, as the page opens and whenever it changes. */
  reduce(on: boolean): void {
    this.reduced = on;
    if (!this.held) this.apply();
  }

  /** The visitor takes the camera: it stays where they put it until it has been let go for a while. */
  grab(): void {
    this.turning.autoRotate = false;
    this.idleSince = 0;
  }

  /** The visitor, or a move of the camera, has let go at `now`. */
  letGo(now: number): void {
    this.idleSince = now;
  }

  /** Each frame: picks the orbit back up after the camera has been left alone for a while. */
  step(now: number): void {
    if (this.held || !this.allowed || this.idleSince <= 0 || now - this.idleSince <= ORBIT_IDLE_MS) return;
    this.idleSince = 0;
    this.apply();
  }

  /** Held for a snapshot, turning or not exactly as it asks; null lets go. */
  hold(orbit: boolean | null): void {
    this.held = orbit !== null;
    if (orbit === null) this.apply();
    else this.turning.autoRotate = orbit;
  }

  private apply(): void {
    this.turning.autoRotate = this.allowed && !this.reduced;
  }
}
