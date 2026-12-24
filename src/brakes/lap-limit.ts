// What hot brakes take from a lap. The site's lap (simulateLap) brakes as hard as the tyres let it; brakes that have lost
// their friction, with the foot already at its limit, let less. withBrakeLimit lays that over any grip model of the lap,
// and WorstBrakes finds out how much a lap's heat has left: the runs of laps (runs/laps.ts) plan the next lap by it.
//
// The limit is the foot's alone. While the tyres are what ends the braking, on a straight and level road, it is infinite
// and the lap is the canonical one to the bit. No DOM, no t().

import { setState, stateOf } from '../shared/state.ts';
import { G, type MetresPerS, type MetresPerS2 } from '../shared/units.ts';
import type { GripLimit, GripModel } from '../vehicle/lap.ts';
import { WHEELS } from '../vehicle/wheel-bus.ts';
import { PEDAL_MAX } from './pedal.ts';
import { QuasiBraking, type BrakingAsk, type HeatCar } from './runs/quasi.ts';
import { BrakeSystem } from './system.ts';
import type { Ms, Ms2 } from './units.ts';

/** The most deceleration that the brakes make at a speed, whatever the tyres have, the drag not in it. */
export type BrakeLimit = (v: Ms) => Ms2;

/**
 * A grip model of the lap whose braking is no more than the brakes have. It only ever lowers `brakeMax`: what the tyres
 * hold across the road and what they let the engine push with stay as they are.
 * @source brakes/lap-limit
 */
export function withBrakeLimit<T extends GripModel>(grip: T, decelAt: BrakeLimit): T {
  return {
    ...grip,
    limit(v: number, ax: number, ay: number, n: number, out: GripLimit): void {
      grip.limit(v as MetresPerS, ax as MetresPerS2, ay as MetresPerS2, n as MetresPerS2, out);
      const most = decelAt(v as Ms);
      if (most < out.brakeMax) out.brakeMax = most;
    },
  };
}

/** The speeds the limit is worked out at: every so many m/s, and the last of them. @source brakes/numerics */
const EVERY = 2.5;
/** @source brakes/numerics */
const TOP = 100;
/** Where the strength of the brakes is compared between two moments: their order is the same at every speed. @source brakes/numerics */
const AT = 30 as Ms;
/** A deceleration no tyre here has: the driver asks for all there is. @source brakes/numerics */
const ALL = 40 as Ms2;

/** The weakest the brakes have been so far, and what they can still do then. */
export class WorstBrakes {
  private readonly car: HeatCar;
  /** Brakes of their own, put at the heat of another moment: asking them moves nothing in the run's. */
  private readonly probe: BrakeSystem;
  private readonly braking: QuasiBraking;
  private readonly omega: Float64Array;
  private readonly torque = new Float64Array(WHEELS);
  private weakest = Infinity;
  private heat: Float64Array[] = [];
  /** The limit at every EVERY m/s, never higher than it was: a driver who has had to brake earlier does not go back. */
  private readonly table = new Float64Array(TOP / EVERY + 1).fill(Infinity);

  constructor(car: HeatCar, system: BrakeSystem) {
    this.car = car;
    const [front, rear] = car.radius;
    const radius = [front, front, rear, rear];
    this.probe = new BrakeSystem(system.spec, { radius });
    this.probe.water = system.water;
    this.braking = new QuasiBraking(car, this.probe);
    this.omega = Float64Array.from(radius, (r) => AT / r);
  }

  /** The brakes of the run at a moment: remembered when their full force is the least so far. */
  look(system: BrakeSystem): void {
    const heat = system.heat.map((h) => stateOf(h));
    this.put(heat);
    const { probe, omega, torque } = this;
    probe.torques(probe.press(PEDAL_MAX), omega, torque);
    let force = 0;
    for (let w = 0; w < WHEELS; w++) force += torque[w]! * omega[w]!;
    if (force >= this.weakest) return;
    this.weakest = force;
    this.heat = heat;
  }

  /**
   * What is left of the braking at the weakest moment, with the engine's hold in the gear `gearAt` a speed. The same
   * balance as the run's own steps (QuasiBraking), so a lap planned by it asks for just what those brakes give. Null
   * while the tyres end the braking at every speed.
   */
  limit(gearAt: (v: Ms) => number | null): BrakeLimit | null {
    const { table, braking, car } = this;
    if (this.heat.length) {
      this.put(this.heat);
      const ask: BrakingAsk = { v: 0 as Ms, decel: ALL, ay: 0 as Ms2, normal: G, slope: 0, gear: null };
      for (let k = 1; k < table.length; k++) {
        ask.v = (k * EVERY) as Ms;
        ask.gear = gearAt(ask.v);
        braking.balance(ask);
        // Nothing missing: the tyres had no more.
        if (braking.missing > 0) table[k] = Math.min(table[k]!, braking.decel - braking.dragN / car.grip.massKg);
      }
      table[0] = table[1]!;
    }
    if (table.every((a) => a === Infinity)) return null;
    const now = table.slice();
    return (v) => {
      const at = Math.min(now.length - 1, Math.max(0, v / EVERY));
      const i = Math.min(now.length - 2, Math.floor(at));
      const [a, b] = [now[i]!, now[i + 1]!];
      // Beside a speed at which the tyres end it, the brakes are as good as there.
      return (a === Infinity || b === Infinity ? Infinity : a + (b - a) * (at - i)) as Ms2;
    };
  }

  private put(heat: readonly Float64Array[]): void {
    this.probe.heat.forEach((h, w) => setState(h, heat[w]!));
    this.probe.boil();
  }
}
