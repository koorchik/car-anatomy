// The quasi-static braking of the heat runs: at every moment the car's loads, tyres, brakes and foot are in balance, and
// only the speed and the temperatures have a memory. A stop of three seconds and a descent of twenty minutes go
// through the same step.
//
// The driver wants a deceleration a. The tyres must then hold the car back with
//   B = m·(a − g·sin θ) − drag                 (θ uphill positive: a descent asks for more),
// the engine gives its part of B in the gear it is in, as far as the tyres it turns hold it, and the brakes the rest, N.
//
// What the tyres have at the loads of that very state is axleGripLimit's (src/suspension/lap.ts), less what the turn
// takes of them. The loads move with the deceleration, so the force that holds the car is the root of an equation. With an
// anti-lock its unit also shares the force between the axles: the rear one never uses more of its tyres than the
// front (axleUsage gives that split). Without one the driver stays just under the pedal at which the first axle locks.
//
// Then the foot: it presses as hard as it must for N with the friction the pads have now, up to PEDAL_MAX. So a hot pad
// first costs force on the pedal, and only a foot that has none left costs deceleration. How much is missing then is
// recorded.
//
// A tyre that holds a force slides by the slip its Magic Formula has there. The brake turns the wheel's part of the work
// to heat, F·v·(1 − s), and the tyre the rest. The two wheels of an axle count as one twice, in a turn as well. The
// turning masses are left out: their few per cent of the energy are not the car's.
//
// No DOM, no t().

import { axleUsage, newAxleUsage, type GripChassis } from '../../suspension/lap.ts';
import { peakSlip } from '../../suspension/brake-turn.ts';
import { G } from '../../vehicle/constants.ts';
import { roadLoadN } from '../../vehicle/road-load.ts';
import { lateralPeakN, longitudinalPeakN, mfEval, newMfForces, type Tyre } from '../../vehicle/tyre.ts';
import { RL, WHEELS } from '../../vehicle/wheel-bus.ts';
import { PEDAL_MAX } from '../pedal.ts';
import type { BrakeSystem } from '../system.ts';
import type { Kg, M, Ms, Ms2, N, RadS, S, W } from '../units.ts';
import { heldGear, type Overrun } from './overrun.ts';

export { PEDAL_MAX };

/** The car of a heat run, besides its brakes. */
export interface HeatCar {
  /** Masses, axles, road load and the tyre with its surface in it. */
  grip: GripChassis;
  /** Rolling radius of the front and the rear wheels. */
  radius: readonly [M, M];
  /** Null for a car whose engine cannot hold it: one with motors. */
  overrun: Overrun | null;
  /** The most its drive pulls with at a speed, N, whatever the tyres say. */
  pull(v: Ms): N;
}

const slippery = (tyre: Tyre, share: number): Tyre => ({ ...tyre, set: { ...tyre.set, LMUX: tyre.set.LMUX * share, LMUY: tyre.set.LMUY * share } });

/** The same tyres on a road with a share of dry friction (SURFACE_MU), as every peak of the shared model takes it. */
export const onSurface = (grip: GripChassis, share: number): GripChassis => ({
  ...grip,
  tyres: [slippery(grip.tyres[0], share), slippery(grip.tyres[1], share)],
});

/**
 * The car with a load over its rear axle, as withRearLoad of balance.ts has it: at the height of its own centre of mass,
 * so what grows is the mass, the rear share and with the mass what goes over to the outer wheels. Its tyres stay.
 */
export function withLoad(car: HeatCar, load: Kg): HeatCar {
  const { grip } = car;
  const more = (grip.massKg + load) / grip.massKg;
  return { ...car, grip: { ...grip, massKg: grip.massKg + load, frontShare: grip.frontShare / more, transferPerAy: [grip.transferPerAy[0] * more, grip.transferPerAy[1] * more] } };
}

/** What a step asks: the state the car is in and what the driver wants of it. */
export interface BrakingAsk {
  v: Ms;
  /** Wanted along the road, braking positive. */
  decel: Ms2;
  /** Across the road, and the road's pressure on the car over its mass: g on the level. */
  ay: Ms2;
  normal: Ms2;
  /** Sine of the slope, uphill positive. */
  slope: number;
  /** 0-based; null with the clutch open. */
  gear: number | null;
}

/** Points of the table of a tyre's slip over the share of its peak it uses. @source brakes/numerics */
const TABLE_POINTS = 64;
/** Rounds of the loads. @source brakes/numerics */
const MAX_ROUNDS = 40;
/** The state stands still when a round moves the brake force by less than this share. @source brakes/numerics */
const SETTLED = 1e-7;
/** Halvings of the foot's force: 500 N down to some micronewtons. @source brakes/numerics */
const HALVINGS = 26;

/** @source brakes/quasi-balance */
export class QuasiBraking {
  readonly car: HeatCar;
  readonly system: BrakeSystem;

  // Of the last step.
  /** Deceleration along the road, m/s², and what of the wanted one the brakes failed to give. */
  decel = 0 as Ms2;
  missing = 0 as Ms2;
  pedal = 0 as N;
  /** The engine's hold, no more than its tyres have, and the gear it goes through; −1 with the clutch open. */
  engineN = 0 as N;
  gear = -1;
  /** Drag and rolling, N, and the force of the brakes at the road of each axle. */
  dragN = 0 as N;
  readonly brakeN = new Float64Array(2);
  /** Slip of each axle's tyres. */
  readonly slip = new Float64Array(2);
  readonly torqueNm = new Float64Array(WHEELS);

  /** What held the car in the last braking, engine and brakes, N. */
  private gave = Infinity;
  /** The engine's part of it at each axle. */
  private readonly engine = new Float64Array(2);
  private readonly omega = new Float64Array(WHEELS);
  private readonly usage = newAxleUsage();
  /** Force each axle's tyres still have for the brakes, N; what the turn leaves of their peak; force per pascal, N/Pa. */
  private readonly cap = new Float64Array(2);
  private readonly peak = new Float64Array(2);
  private readonly perPa = new Float64Array(2);
  /** Pressures of each axle with the foot as hard as it goes, Pa. */
  private readonly most = new Float64Array(2);
  /** Each axle's tyre: the slip of its peak, and the share of the peak force it uses at each step of slip up to it. */
  private readonly useAt: readonly [Float64Array, Float64Array];
  private readonly peakAt: readonly [number, number];

  constructor(car: HeatCar, system: BrakeSystem) {
    this.car = car;
    this.system = system;
    const [front, rear] = car.grip.tyres;
    this.peakAt = [peakSlip(front, front.wheelLoadN), peakSlip(rear, rear.wheelLoadN)];
    this.useAt = [slipTable(front, this.peakAt[0]), slipTable(rear, this.peakAt[1])];
  }

  /** The balance of a moment and the pressures and torques of its brakes. The heat comes with after(). */
  balance(ask: Readonly<BrakingAsk>): void {
    const { grip, radius, overrun } = this.car;
    const { system, cap, peak, perPa, most } = this;
    const m = grip.massKg;
    const drag = (this.dragN = roadLoadN(grip.roadLoad, ask.v, 0) as N);
    for (let w = 0; w < WHEELS; w++) this.omega[w] = ask.v / radius[w < RL ? 0 : 1];

    this.gear = -1;
    let hold = 0;
    if (overrun && ask.gear !== null) {
      const gear = heldGear(overrun, ask.gear, ask.v);
      hold = overrun.force(gear, ask.v);
      if (hold > 0) this.gear = gear;
    }
    const wanted = m * (ask.decel - G * ask.slope) - drag;
    if (wanted <= 0 || (wanted <= hold && this.engineAlone(ask, wanted))) {
      // The engine alone holds the car, or the driver has a foot on the gas for the rest.
      this.rest(ask, wanted);
      return;
    }

    for (let k = 0; k < 2; k++) {
      const w = k * RL;
      const { wheels } = system;
      const wheel = wheels[w]!;
      perPa[k] = (2 * wheel.cStar(system.friction(w, this.omega[w]! as RadS), true) * wheel.area * wheel.radius) / radius[k]!;
    }
    system.press(PEDAL_MAX);
    most[0] = system.pressure[0]!;
    most[1] = system.pressure[RL]!;

    // What holds the car comes out of the loads it makes itself. More of it loads the front axle and lifts the rear, so
    // what engine and brakes give over what was put in falls all the way, and there is one such force: a secant between
    // bounds. It moves little from one step to the next, so the last one is where to start.
    const { engine } = this;
    let lo = 0;
    let hi = wanted;
    let holds = Math.min(wanted, this.gave);
    let tyres = wanted;
    let foot = wanted;
    let before = NaN;
    let beforeOff = NaN;
    for (let round = 0; round < MAX_ROUNDS; round++) {
      this.limits(ask, -(holds + drag) / m, hold);
      const engines = engine[0]! + engine[1]!;
      tyres = Math.min(wanted, engines + this.tyresGive());
      foot = engines + this.footGives();
      const gives = Math.min(tyres, foot);
      const off = gives - holds;
      if (Math.abs(off) <= SETTLED * wanted) {
        holds = gives;
        break;
      }
      if (off > 0) lo = holds;
      else hi = holds;
      const next = round === 0 ? gives : holds - (off * (holds - before)) / (off - beforeOff);
      before = holds;
      beforeOff = off;
      holds = next > lo && next < hi ? next : (lo + hi) / 2;
    }
    this.gave = holds;
    this.engineN = (engine[0]! + engine[1]!) as N;
    this.missing = (Math.max(0, tyres - foot) / m) as Ms2;
    // A driver who gets less than the road has presses as hard as a leg can.
    this.pedal = this.missing > 0 ? PEDAL_MAX : this.footFor(Math.max(0, holds - this.engineN));

    system.press(this.pedal);
    for (let k = 0; k < 2; k++) {
      // The valves hold a wheel at what its tyre takes.
      const p = system.spec.abs ? Math.min(system.pressure[k * RL]!, cap[k]! / perPa[k]!) : system.pressure[k * RL]!;
      system.pressure[k * RL] = system.pressure[k * RL + 1] = p;
    }
    system.torques(system.pressure, this.omega, this.torqueNm);
    let held: number = this.engineN;
    for (let k = 0; k < 2; k++) {
      this.brakeN[k] = (2 * this.torqueNm[k * RL]!) / radius[k]!;
      held += this.brakeN[k]!;
      const force = this.brakeN[k]! + engine[k]!;
      this.slip[k] = force > 0 ? this.slipOf(k, force / peak[k]!) : 0;
    }
    this.decel = ((held + drag) / m + G * ask.slope) as Ms2;
  }

  /** The brakes are off and the car's speed is somebody else's: the engine's, or the lap's. */
  release(): void {
    this.pedal = 0 as N;
    this.gear = -1;
    this.engineN = 0 as N;
    this.engine.fill(0);
    this.missing = 0 as Ms2;
    this.system.press(0 as N);
    this.torqueNm.fill(0);
    this.brakeN.fill(0);
    this.slip.fill(0);
  }

  /** The step of the brakes' heat: the car went at a mean speed `v` for `dt`. */
  after(v: Ms, dt: S): void {
    for (let w = 0; w < WHEELS; w++) this.omega[w] = this.omegaAt(w, v);
    this.system.afterStep(this.torqueNm, this.omega, v, dt);
  }

  /** What the tyres turned to heat at a mean speed over the step, W: the slip of the brakes' and the engine's force. */
  tyreHeat(v: Ms): number {
    let sum = 0;
    for (let k = 0; k < 2; k++) sum += this.slip[k]! * (this.brakeN[k]! + this.engine[k]!);
    return sum * v;
  }

  /** What the engine took at a mean speed over the step, W. */
  engineHeat(v: Ms): number {
    // A foot on the gas gives instead.
    if (this.engineN < 0) return this.engineN * v;
    return (this.engine[0]! * (1 - this.slip[0]!) + this.engine[1]! * (1 - this.slip[1]!)) * v;
  }

  /** Power of a wheel's brake at a speed of the car, W. */
  powerAt(wheel: number, v: Ms): W {
    return (this.torqueNm[wheel]! * this.omegaAt(wheel, v)) as W;
  }

  /** How fast a wheel turns at a speed of the car, slipping as it does. */
  omegaAt(wheel: number, v: Ms): RadS {
    const k = wheel < RL ? 0 : 1;
    return ((v / this.car.radius[k]!) * (1 - this.slip[k]!)) as RadS;
  }

  /** Whether the tyres that the engine turns hold a force of its alone. Leaves its part of each axle in `engine`. */
  private engineAlone(ask: Readonly<BrakingAsk>, force: number): boolean {
    this.limits(ask, -(force + this.dragN) / this.car.grip.massKg, force);
    return this.engine[0]! + this.engine[1]! >= force * (1 - SETTLED);
  }

  /** No brakes, the foot is off the pedal: the engine has the car, as engineAlone left it, or drives it. */
  private rest(ask: Readonly<BrakingAsk>, force: number): void {
    const { system, engine, slip } = this;
    this.engineN = force as N;
    this.missing = 0 as Ms2;
    this.pedal = 0 as N;
    system.press(0 as N);
    this.torqueNm.fill(0);
    this.brakeN.fill(0);
    if (force <= 0) engine.fill(0);
    for (let k = 0; k < 2; k++) slip[k] = engine[k]! > 0 ? this.slipOf(k, engine[k]! / this.peak[k]!) : 0;
    this.decel = ask.decel;
  }

  /**
   * What each axle's tyres have of the engine's hold, and what they leave for the brakes, while the car goes at `ax` with
   * the slope counted in: gravity along the road acts at the centre of mass as inertia does, and moves the loads alike.
   */
  private limits(ask: Readonly<BrakingAsk>, ax: number, hold: number): void {
    const { grip, overrun } = this.car;
    const { usage, peak, cap, engine } = this;
    axleUsage(grip, ask.v, ax, ask.ay, ask.normal, usage);
    for (let k = 0; k < 2; k++) {
      const { set } = grip.tyres[k as 0 | 1];
      const near = usage.fz[2 * k]!;
      const far = usage.fz[2 * k + 1]!;
      // An axle that the braking has lifted holds nothing and is asked for nothing.
      const across = near + far > 0 ? usage.fy[k]! / (lateralPeakN(set, near) + lateralPeakN(set, far)) : 0;
      peak[k] = (longitudinalPeakN(set, near) + longitudinalPeakN(set, far)) * Math.sqrt(Math.max(0, 1 - across * across));
      // On ice a low gear asks more of its tyres than they have; the rest of the hold is lost in their sliding.
      engine[k] = Math.min(peak[k]!, hold * (overrun?.shares[k] ?? 0));
      cap[k] = peak[k]! - engine[k]!;
    }
    if (this.system.spec.abs) cap[1] = Math.min(cap[1]!, Math.max(0, -usage.fx[1] - engine[1]!));
  }

  /** The most the tyres let the brakes have, N. */
  private tyresGive(): number {
    const { cap, perPa, most } = this;
    if (this.system.spec.abs) return cap[0]! + cap[1]!;
    // One axle locks first, with the pedal where it is then; the other gives what it gets there.
    const front = most[0]! * perPa[0]!;
    const rear = most[1]! * perPa[1]!;
    if (front <= cap[0]! && rear <= cap[1]!) {
      // The foot is what ends it, so say what the tyres would give at the same split.
      return (front + rear) * Math.min(cap[0]! / Math.max(front, 1e-9), cap[1]! / Math.max(rear, 1e-9));
    }
    const pedal = this.halve((p) => p[0]! * perPa[0]! >= cap[0]! || p[RL]! * perPa[1]! >= cap[1]!);
    const p = this.system.press(pedal);
    return p[0]! * perPa[0]! + p[RL]! * perPa[1]!;
  }

  /** The most the brakes make with the foot as hard as it goes, their tyres letting them. */
  private footGives(): number {
    const { cap, perPa, most } = this;
    const front = most[0]! * perPa[0]!;
    const rear = most[1]! * perPa[1]!;
    return this.system.spec.abs ? Math.min(front, cap[0]!) + Math.min(rear, cap[1]!) : front + rear;
  }

  /** The least force on the pedal that makes a brake force, N. */
  private footFor(force: number): N {
    const { cap, perPa } = this;
    const held = this.system.spec.abs;
    return this.halve((p) => {
      const front = p[0]! * perPa[0]!;
      const rear = p[RL]! * perPa[1]!;
      return (held ? Math.min(front, cap[0]!) + Math.min(rear, cap[1]!) : front + rear) >= force * (1 - SETTLED);
    });
  }

  /** The least force on the pedal at which the pressures do something. */
  private halve(done: (pressure: Float64Array) => boolean): N {
    let lo = 0;
    let hi: number = PEDAL_MAX;
    for (let i = 0; i < HALVINGS; i++) {
      const mid = (lo + hi) / 2;
      if (done(this.system.press(mid as N))) hi = mid;
      else lo = mid;
    }
    return hi as N;
  }

  /** Slip at which an axle's tyres use a share of their peak force. */
  private slipOf(k: number, use: number): number {
    const useAt = this.useAt[k as 0 | 1];
    const peakAt = this.peakAt[k as 0 | 1];
    if (!(use < 1)) return peakAt;
    let i = 1;
    while (i < TABLE_POINTS && useAt[i]! < use) i++;
    const from = useAt[i - 1]!;
    return (peakAt * (i - 1 + Math.min(1, (use - from) / (useAt[i]! - from)))) / TABLE_POINTS;
  }
}

/** The share of its peak that the tyre uses at each of TABLE_POINTS + 1 slips up to it, under its own load. */
function slipTable(tyre: Tyre, peak: number): Float64Array {
  const o = newMfForces();
  const out = new Float64Array(TABLE_POINTS + 1);
  for (let i = 1; i <= TABLE_POINTS; i++) {
    mfEval(tyre.set, (-peak * i) / TABLE_POINTS, 0, 0, tyre.wheelLoadN, 1, o);
    out[i] = -o.fx;
  }
  const most = out[TABLE_POINTS]!;
  for (let i = 1; i <= TABLE_POINTS; i++) out[i]! /= most;
  return out;
}
