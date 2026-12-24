// The brakes of a car that heats them: the foot's force to pressures (hydraulics.ts), what the electronics make of them,
// pressures to torque by the friction of the pads as hot as they are now (friction.ts), and the work of that torque back
// into the heat of the four brakes (thermal.ts) and the vapour of their fluid (fluid.ts). One model for all: the scenes'
// runs, the live drive and the hot laps step this and nothing else.
//
// One step of whoever moves the car:
//   press(foot)                               the pressures the foot makes, with the vapour there is;
//   torques(pressure, omega, brakeNm)         the most each brake holds, WheelBrakes' part;
//   the car moves;
//   afterStep(torqueNm, omega, speed, dt)     what the brakes really took from the wheels, into the joule banks.
// The banks go into the heat every HEAT_STEP: the wave through a cheek needs no more, and a step of the live drive is
// thirty times shorter. A wheel that stands gives no joule, so a locked one heats no disc without a rule for it.
//
// The electronics stand between the foot's pressure and the wheels' (PressureUnit). Without them the wheels get the
// foot's pressure, to the bit.
//
// No DOM, no t(). press, torques and afterStep allocate nothing: the worklet calls them.

import { WHEELS } from '../vehicle/wheel-bus.ts';
import { boilingPoint, vapourInCircuits, vapourVolume } from './fluid.ts';
import { padMu, WheelFriction } from './friction.ts';
import { Hydraulics, newHydraulicState, noFaults, type HydraulicFaults, type HydraulicState } from './hydraulics.ts';
import { axleBrake, type BrakeSpec } from './spec.ts';
import { HeatedBrake, type HeatOptions } from './thermal.ts';
import type { Celsius, M3, Ms, N, Pa, RadS, S, W } from './units.ts';
import type { WheelBrakes } from './wheel-brakes.ts';

/** How often the banked joules go into the heat, s: the plan's 10 ms. @source brakes/heat-bank */
export const HEAT_STEP = 0.01 as S;

/** The electronics as the system sees them: the foot's pressure at each wheel in, the valves' out. */
export interface PressureUnit<Sensors> {
  step(foot: ArrayLike<number>, sensors: Readonly<Sensors>, dt: S): ArrayLike<number>;
  snapshotSize(): number;
  snapshot(out: Float64Array, offset: number): void;
  restore(from: Float64Array, offset: number): void;
}

export interface BrakeSystemOptions<Sensors> extends HeatOptions {
  /** Rolling radius of each wheel, m: how fast the air of a moving car goes past a wheel that turns slower than it. */
  radius: ArrayLike<number>;
  unit?: PressureUnit<Sensors>;
}

/** @source brakes/heat-bank */
export class BrakeSystem<Sensors = never> implements WheelBrakes {
  readonly spec: BrakeSpec;
  readonly hydraulics: Hydraulics;
  readonly wheels: readonly WheelFriction[];
  readonly heat: readonly HeatedBrake[];
  readonly unit: PressureUnit<Sensors> | null;
  /** What the foot makes of its force: pressures, pedal travel, whether it stands on the floor. */
  readonly foot: HydraulicState = newHydraulicState();
  /** What a visitor has broken; the fluid's vapour comes on top of its air by itself. */
  readonly faults: HydraulicFaults = noFaults();
  /** Pressure at each wheel, Pa, behind the electronics. */
  readonly pressure = new Float64Array(WHEELS);
  /** Friction of each wheel's pads at the last torques. */
  readonly mu = new Float64Array(WHEELS);
  /** Vapour in each calliper, m³ at the atmosphere's pressure. */
  readonly vapour = new Float64Array(WHEELS);
  /** What each brake has taken since the start, J. */
  readonly heatJ = new Float64Array(WHEELS);

  private readonly radius: Float64Array;
  private readonly slide: Float64Array;
  private waterShare = 0;
  private boils = 0 as Celsius;
  private pedalN = 0 as N;
  /** The visitor's faults with the vapour in their air. */
  private readonly seen: HydraulicFaults = noFaults();
  private readonly steam: [M3, M3] = [0 as M3, 0 as M3];
  private readonly fluidC = new Float64Array(WHEELS);
  /** Since the heat last stepped: joules of each brake, how far its wheel's wind has turned, rad, and the time. */
  private readonly bankJ = new Float64Array(WHEELS);
  private readonly bankTurn = new Float64Array(WHEELS);
  private bankS = 0;
  /** The heat of brakes nobody has used yet, for cool(). */
  private readonly start: ReadonlyArray<readonly number[]>;

  constructor(spec: BrakeSpec, options: BrakeSystemOptions<Sensors>) {
    this.spec = spec;
    this.hydraulics = new Hydraulics(spec);
    this.wheels = Array.from({ length: WHEELS }, (_, w) => new WheelFriction(axleBrake(spec, w)));
    this.heat = this.wheels.map(({ brake }) => new HeatedBrake(brake, options));
    this.start = this.heat.map((brake) => brake.snapshot());
    this.unit = options.unit ?? null;
    this.radius = Float64Array.from(options.radius);
    this.slide = Float64Array.from(this.wheels, (w) => w.radius);
    this.water = spec.fluid.water;
  }

  /** Water in the fluid, share of the mass. It may change while the car runs: a visitor puts old fluid in. */
  get water(): number {
    return this.waterShare;
  }

  set water(share: number) {
    this.waterShare = share;
    this.boils = boilingPoint({ kind: this.spec.fluid.kind, water: share });
    this.boil();
  }

  /** Where this fluid boils. */
  get boiling(): Celsius {
    return this.boils;
  }

  /** The foot's force into the pressure at each wheel. A system with electronics needs their sensors and the step. */
  press(foot: N, sensors?: Readonly<Sensors>, dt?: S): Float64Array {
    this.solveFoot(foot);
    if (this.unit) {
      if (sensors === undefined || dt === undefined) throw new Error('brakes with electronics need their sensors and the step');
      this.pressure.set(this.unit.step(this.foot.pressure, sensors, dt));
    } else this.pressure.set(this.foot.pressure);
    return this.pressure;
  }

  /** Friction of a wheel's pads now, its wheel turning so fast. */
  friction(wheel: number, omega: RadS): number {
    const { brake } = this.wheels[wheel]!;
    const slide = (Math.abs(omega) * this.slide[wheel]!) as Ms;
    const face = this.heat[wheel]!.surface;
    return brake.kind === 'disc' ? padMu(brake.pad, face, slide, brake.face, brake.material) : padMu(brake.lining, face, slide);
  }

  torques(pressure: ArrayLike<number>, omega: ArrayLike<number>, out: Float64Array): void {
    for (let w = 0; w < WHEELS; w++) {
      const mu = (this.mu[w] = this.friction(w, omega[w]! as RadS));
      out[w] = this.wheels[w]!.torque(pressure[w]! as Pa, mu, !(omega[w]! < 0));
    }
  }

  /**
   * After the car has moved: the torque each brake held its wheel with, N·m, the wheels' speeds over the step, rad/s,
   * and the car's. Everything that brakes a wheel by its pads counts, whoever asked for it.
   */
  afterStep(torqueNm: ArrayLike<number>, omega: ArrayLike<number>, speed: Ms, dt: S): void {
    for (let w = 0; w < WHEELS; w++) {
      const turning = Math.abs(omega[w]!);
      const work = torqueNm[w]! * turning * dt;
      this.bankJ[w]! += work;
      this.heatJ[w]! += work;
      this.bankTurn[w]! += Math.max(turning, Math.abs(speed) / this.radius[w]!) * dt;
    }
    this.bankS += dt;
    // A clock of thirtieths of the step comes to it with the rounding of its sums.
    if (this.bankS < HEAT_STEP - 1e-9) return;
    for (let w = 0; w < WHEELS; w++) {
      this.heat[w]!.step((this.bankJ[w]! / this.bankS) as W, (this.bankTurn[w]! / this.bankS) as RadS, this.bankS as S);
    }
    this.bankJ.fill(0);
    this.bankTurn.fill(0);
    this.bankS = 0;
    this.boil();
  }

  /** Every brake back at the temperature it started with, at once; what the electronics hold and a visitor has broken stay. */
  cool(): void {
    this.heat.forEach((brake, w) => brake.restore(this.start[w]!));
    this.bankJ.fill(0);
    this.bankTurn.fill(0);
    this.bankS = 0;
    this.boil();
  }

  private solveFoot(foot: N): void {
    this.pedalN = foot;
    const { seen, faults } = this;
    seen.boosterFailed = faults.boosterFailed;
    for (let c = 0; c < 2; c++) {
      seen.broken[c] = faults.broken[c]!;
      seen.airM3[c] = (faults.airM3[c]! + this.steam[c]!) as M3;
    }
    this.hydraulics.solve(foot, this.foot, seen);
  }

  /** The vapour follows the fluid's temperature: whoever sets the heat of a brake from outside asks for it. */
  boil(): void {
    for (let w = 0; w < WHEELS; w++) {
      const temp = (this.fluidC[w] = this.heat[w]!.fluid);
      this.vapour[w] = vapourVolume(temp, this.boils);
    }
    vapourInCircuits(this.fluidC, this.boils, this.spec.circuits, this.steam);
  }

  snapshotSize(): number {
    return SCALARS + 5 * WHEELS + this.heat.reduce((n, h) => n + h.snapshot().length, 0) + (this.unit?.snapshotSize() ?? 0);
  }

  /** Everything the next step depends on, a visitor's faults and water among it: commands are not told to a thread twice. */
  snapshot(out: Float64Array, offset: number): void {
    const { faults } = this;
    let at = offset;
    for (const x of [this.pedalN, this.waterShare, this.bankS, Number(faults.boosterFailed), Number(faults.broken[0]), Number(faults.broken[1]), ...faults.airM3]) out[at++] = x;
    for (const a of [this.pressure, this.mu, this.heatJ, this.bankJ, this.bankTurn, ...this.heat.map((h) => h.snapshot())]) {
      out.set(a, at);
      at += a.length;
    }
    this.unit?.snapshot(out, at);
  }

  restore(from: Float64Array, offset: number): void {
    const { faults } = this;
    faults.boosterFailed = from[offset + 3] === 1;
    faults.broken = [from[offset + 4] === 1, from[offset + 5] === 1];
    faults.airM3 = [from[offset + 6]! as M3, from[offset + 7]! as M3];
    this.bankS = from[offset + 2]!;
    let at = offset + SCALARS;
    for (const a of [this.pressure, this.mu, this.heatJ, this.bankJ, this.bankTurn]) {
      a.set(from.subarray(at, at + WHEELS));
      at += WHEELS;
    }
    for (const h of this.heat) {
      const size = h.snapshot().length;
      h.restore([...from.subarray(at, at + size)]);
      at += size;
    }
    // The vapour and what the foot feels follow from the rest.
    this.water = from[offset + 1]!;
    this.solveFoot(from[offset]! as N);
    this.unit?.restore(from, at);
  }
}

/** @source brakes/numerics */
const SCALARS = 8;
