// What the lap's driver learns of brakes that heat (brakes plan, stage B7a): only what a driver can feel, how hard the
// foot presses and how much the car slows for it. No temperature reaches this file.
//
// The driver knows the pedal of cold brakes. When less comes than that pedal would give, the foot presses harder and
// remembers by how many times (the effort). The comparison waits SETTLE_S after the foot came down, and says nothing
// while the tyres hold less than the brakes do: the pedal trembles then, and the brakes have shown enough.
//
// A light touch says little of the whole pedal: the air and the engine slow the car as much as the brakes do then. So the
// driver learns in proportion to how hard the foot presses, and the last touch before a corner does not undo what the
// braking for it has shown.
//
// The same number says what is left: a driver who has to press three times as hard for a stop knows that the whole pedal
// gives a third of what it did. While that is more than the plan of the lap asks for, nothing changes but the foot; once
// it is less, the driver counts on that much and brakes earlier (LapDriver.replan). Brakes that cool give it back.
//
// The gains are ours, not a measured driver's. No DOM, nothing allocated per step.

/** The feeling of a deceleration behind the pedal, s. @source vehicle/brake-feel */
const FEEL_S = 0.1;
/** After the foot comes down, s: the tyres and the body take up their slip and their lean first. @source vehicle/brake-feel */
const SETTLE_S = 0.3;
/** How fast the effort follows what the car shows with the foot all the way down, 1/s, and how much harder than on cold brakes it gets at most.
 * @source vehicle/brake-feel */
const EFFORT_RATE = 3;
/** @source vehicle/brake-feel */
const EFFORT_MAX = 8;
/** The driver counts on a little less than the whole pedal would give. @source vehicle/brake-feel */
const TRUST = 0.95;
/** A change of what the driver counts on smaller than this share is not worth a new plan. @source vehicle/brake-feel */
const NOTICED = 0.03;
/** A car that slows by less than this, m/s², tells the foot nothing more. @source vehicle/brake-feel */
const LEAST = 0.5;

export class BrakeFeel {
  /** How many times harder than on cold brakes the driver presses. */
  effort = 1;
  /** The deceleration the driver counts on, m/s²; Infinity while the whole pedal gives more than any plan asks. */
  give = Number.POSITIVE_INFINITY;
  private felt = 0;
  /** Since the foot came down, s. */
  private pressed = 0;

  /** At the start: brakes whose whole pedal, cold, gives less than the plan asks for are no secret to the driver. */
  know(whole: number, asked: number): void {
    this.give = TRUST * whole < asked ? TRUST * whole : Number.POSITIVE_INFINITY;
  }

  /**
   * A step with the foot on the brake: `cold`, m/s², what this pedal gives with the brakes cold, `whole` what the whole
   * one would, `decel` what the car does, `trembles` while the tyres' limit and not the pedal sets the force.
   */
  press(cold: number, whole: number, decel: number, trembles: boolean, dt: number): void {
    this.feelDecel(decel, dt);
    this.pressed += dt;
    if (this.pressed < SETTLE_S || trembles) return;
    const seen = Math.min(EFFORT_MAX, Math.max(1, cold / Math.max(LEAST, this.felt)));
    this.effort += Math.min(1, (EFFORT_RATE * cold * dt) / Math.max(LEAST, whole)) * (seen - this.effort);
  }

  /**
   * A step with the foot off it: `whole`, m/s², what the whole pedal gives with the brakes cold, `asked` the most the plan
   * asks of brakes that give it all. True when the driver now counts on something else.
   */
  release(whole: number, asked: number, decel: number, dt: number): boolean {
    this.feelDecel(decel, dt);
    if (this.pressed === 0) return false;
    this.pressed = 0;
    const left = (TRUST * whole) / this.effort;
    const give = left < asked ? left : Number.POSITIVE_INFINITY;
    if (give === this.give || Math.abs(give / this.give - 1) < NOTICED) return false;
    this.give = give;
    return true;
  }

  private feelDecel(decel: number, dt: number): void {
    this.felt += (1 - Math.exp(-dt / FEEL_S)) * (decel - this.felt);
  }

  static readonly SNAPSHOT = 4;

  snapshot(out: Float64Array, o: number): void {
    out[o] = this.effort;
    out[o + 1] = this.give;
    out[o + 2] = this.felt;
    out[o + 3] = this.pressed;
  }

  restore(from: Float64Array, o: number): void {
    this.effort = from[o]!;
    this.give = from[o + 1]!;
    this.felt = from[o + 2]!;
    this.pressed = from[o + 3]!;
  }
}
