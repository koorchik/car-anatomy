// When a scene builds its model of the brakes anew. A slider of the page's panel changes something drawn at every step, and
// a car with its brakes takes longer to build than a frame: the figures follow the slider, and the model comes once it rests.

/** The model is built this long after the last change under a slider, ms. */
const REBUILD_AFTER_MS = 180;

export class Rebuild {
  /** What the model on the stage was built for; '' for none. */
  private built = '';
  private timer: number | undefined;

  /** Whether a model stands. */
  get standing(): boolean {
    return this.built !== '';
  }

  /**
   * The model for `key` is wanted: `build` runs at once, or in a moment, and not at all when that model stands already.
   * Whatever waited was for the setup before this one, so it is dropped even then. `build` reads the setup as it is when it runs.
   */
  want(key: string, build: () => void, atOnce: boolean): void {
    window.clearTimeout(this.timer);
    if (key === this.built) return;
    const run = (): void => {
      this.built = key;
      build();
    };
    if (atOnce || !this.standing) run();
    else this.timer = window.setTimeout(run, REBUILD_AFTER_MS);
  }

  /** The model has gone, and nothing waits. */
  forget(): void {
    window.clearTimeout(this.timer);
    this.built = '';
  }
}
