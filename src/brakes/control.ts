// The brakes' electronics as a list of controllers over one modulator (brakes plan, the controllers over the modulator).
//
// Every controller sees the same BrakeSense, which holds only what a real unit has: the wheels' speeds, the steering
// angle, the yaw rate, the accelerations, the pressure of the driver's foot, the pressures the unit's own model gives its
// wheels, and an estimate of the car's speed (speed.ts). The true slip, the road's friction and the body's side slip are not
// there, so no controller can lean on what no car knows.
//
// Every controller answers in the same BrakeDemand. For each wheel it may lift `raise` (at least so much, by the pump,
// with no foot on the pedal) or lower `cap` (no more than so much); it never undoes what another one asked. The
// modulator then makes
//   p = min(max(driver, raise), cap)
// so a cap always beats a raise: whatever asks a wheel for more, the anti-lock keeps it from locking. The unit steps the
// controllers in the order raise, limit, anti-lock, pair (BrakeController.place), whatever order the list has, so the
// anti-lock also sees what the others have asked for, and those that set one wheel of an axle by the other (split.ts) see
// what the anti-lock has just given each.
//
// The modulator is four pairs of valves and a return pump. With nothing asked of a wheel its inlet valve stands open and
// the foot's pressure passes through it untouched, to the bit: an empty list is the brakes without electronics. Once
// asked, the wheel's pressure follows the demand behind the valves' lag, no faster than the fluid gets through:
//   inlet    from the foot's circuit, up to the foot's pressure;
//   outlet   to the return pump, which gives the fluid back to the circuit (that is the tremble of the pedal);
//   pump     above the foot's pressure, for a raise.
// A foot that eases takes the pressure back at once through the check valve beside the inlet.
//
// No DOM, no t(); a step allocates nothing.

import { WHEELS } from '../vehicle/wheel-bus.ts';
import { SpeedEstimator } from './speed.ts';
import { PA_PER_BAR, type M, type Ms, type Ms2, type Nm, type Pa, type Rad, type RadS, type S } from './units.ts';

/** What the unit knows of the car it is built for: plain geometry and the slip its tyres were tuned at. */
export interface UnitCar {
  /** Rolling radius of each wheel, m, and where it stands from the centre of mass: x forward, y left, m. */
  radius: Float64Array;
  x: Float64Array;
  y: Float64Array;
  /** Slip of the peak of the braking force of each wheel's tyre on a dry road at its static load (peakSlip). */
  peakSlip: Float64Array;
  /** What those tyres hold the car back with on a dry road, all four at their static loads, m/s². */
  dryGrip: Ms2;
  /** The way each wheel's tyre rolls while it takes up a new slip, m: its relaxation length at that load. */
  relaxM: Float64Array;
  wheelbaseM: M;
}

/** The unit's inputs, as the sensors give them at the start of a step. */
export interface SensorReadings {
  /** Speed of each wheel, rad/s, never negative: the sensors count teeth and cannot tell which way they go. */
  omega: Float64Array;
  /** Torque of the engine or motors on each wheel, N·m: what the engine's unit says it gives. */
  driveNm: Float64Array;
  /** What the engine gives at the crank now, by its own unit; 0 where the car has no engine to ask. */
  engineNm: Nm;
  /** What of it the crank passes on: less what speeds the engine up, by its own unit, which knows its speed and inertia. */
  passedNm: Nm;
  /** Steer of the front wheels, positive to the left. */
  steer: Rad;
  yawRate: RadS;
  /** What the accelerometers read along and across the body: they lean with it, so gravity comes in. */
  ax: Ms2;
  ay: Ms2;
}

export const newSensorReadings = (): SensorReadings => ({
  omega: new Float64Array(WHEELS), driveNm: new Float64Array(WHEELS), engineNm: 0 as Nm, passedNm: 0 as Nm, steer: 0 as Rad, yawRate: 0 as RadS, ax: 0 as Ms2, ay: 0 as Ms2,
});

/** What every controller sees. Arrays in the order of wheel-bus.ts. */
export interface BrakeSense {
  /** Speed of each wheel's tread, m/s: ω·r. */
  wheel: Float64Array;
  /** Its filtered acceleration, m/s². */
  accel: Float64Array;
  /** Speed of the road under each wheel along its heading, m/s, by the estimated speed, the yaw rate and the steer. */
  ground: Float64Array;
  steer: Rad;
  yawRate: RadS;
  ax: Ms2;
  ay: Ms2;
  /** The engine's torque now, at the crank. */
  engineNm: Nm;
  /** What the crank passes on to the wheels, N·m: more than the engine gives while the flywheel slows down. */
  passedNm: Nm;
  /** Pressure of the foot at each wheel, Pa: what the hydraulics give with the electronics asleep. */
  driver: Float64Array;
  /** Pressure at each wheel, Pa, by the unit's own model of its valves. */
  pressure: Float64Array;
  /** The car's estimated speed, m/s. */
  speed: Ms;
}

export interface BrakeDemand {
  /** Per wheel, Pa: at least this much, 0 for nothing asked, and no more than this, Infinity for no bound. */
  raise: Float64Array;
  cap: Float64Array;
  /** The most the engine may give, N·m at the crank; Infinity for no bound. */
  engineNm: Nm;
}

export const newBrakeDemand = (): BrakeDemand => ({ raise: new Float64Array(WHEELS), cap: new Float64Array(WHEELS).fill(Infinity), engineNm: Infinity as Nm });

/**
 * Where a controller stands in the order. Raise: those that put pressure on a wheel (stability, traction). Limit: those
 * that hold it back (the axles' split). Anti-lock: after them, for a cap beats every raise. Pair: those that hold one wheel
 * of an axle back by what the anti-lock leaves the other (select-low, the yaw build-up delay); they only lower its caps.
 */
export type ControllerPlace = 'raise' | 'limit' | 'anti-lock' | 'pair';
const PLACES: readonly ControllerPlace[] = ['raise', 'limit', 'anti-lock', 'pair'];

export interface BrakeController {
  readonly place: ControllerPlace;
  /** Lifts raise or lowers cap of the wheels it minds, and leaves the others alone. Allocates nothing. */
  step(sense: Readonly<BrakeSense>, demand: BrakeDemand, dt: S): void;
  reset(): void;
  /** Flat state for the hand-over between threads, as FreeCar has it. */
  snapshotSize(): number;
  snapshot(out: Float64Array, offset: number): void;
  restore(from: Float64Array, offset: number): void;
}

/** Asks a wheel for at least a pressure. */
export function askAtLeast(demand: BrakeDemand, wheel: number, pressure: Pa): void {
  if (pressure > demand.raise[wheel]!) demand.raise[wheel] = pressure;
}

/** Bounds a wheel's pressure from above. */
export function askAtMost(demand: BrakeDemand, wheel: number, pressure: Pa): void {
  if (pressure < demand.cap[wheel]!) demand.cap[wheel] = Math.max(0, pressure);
}

/** How long the valves take to follow the demand, s [estimate, the plan's]. @source brakes/valve-rates */
export const VALVE_LAG_S = 0.01;
/** The fastest the pressure of a wheel moves, Pa/s [estimates; the outlet's is the research prototype's]. @source brakes/valve-rates */
export const INLET_PA_S = 500 * PA_PER_BAR;
/** @source brakes/valve-rates */
export const OUTLET_PA_S = 700 * PA_PER_BAR;
/** @source brakes/valve-rates */
export const PUMP_PA_S = 200 * PA_PER_BAR;
/** This close to the foot's pressure a wheel with nothing asked of it any more gets its inlet open again, Pa. @source brakes/valve-rates */
const REJOIN_PA = 0.5 * PA_PER_BAR;
/** Slower than this the pressure counts as held, Pa/s: both valves shut. @source brakes/valve-rates */
const HELD_PA_S = 10 * PA_PER_BAR;

/** What a wheel's valves are doing. */
export const VALVE = {
  /** Nothing asked: the inlet stands open, the foot has the wheel. */
  open: 0,
  /** Both shut. */
  hold: 1,
  /** The outlet lets fluid out and the pump carries it back. */
  dump: 2,
  /** The inlet lets the foot's fluid in, a little at a time. */
  build: 3,
  /** The pump presses more than the foot does. */
  pump: 4,
} as const;
export type ValveState = (typeof VALVE)[keyof typeof VALVE];

/** Where a wheel's fluid comes from. @source brakes/numerics */
const FOOT = 0;
/** @source brakes/numerics */
const THROTTLED = 1;
/** @source brakes/numerics */
const PUMPED = 2;

/** @source brakes/valves */
export class Modulator {
  /** Pressure at each wheel, Pa. */
  readonly pressure = new Float64Array(WHEELS);
  /** VALVE of each wheel in the last step. */
  readonly valve = new Uint8Array(WHEELS);
  /** What the valves work towards, Pa: the demand behind their lag. */
  private readonly command = new Float64Array(WHEELS);
  private readonly source = new Uint8Array(WHEELS);

  reset(): void {
    this.pressure.fill(0);
    this.command.fill(0);
    this.valve.fill(VALVE.open);
    this.source.fill(FOOT);
  }

  step(driver: ArrayLike<number>, demand: Readonly<BrakeDemand>, dt: S): void {
    const lag = 1 - Math.exp(-dt / VALVE_LAG_S);
    for (let w = 0; w < WHEELS; w++) {
      const foot = driver[w]!;
      const target = Math.min(Math.max(foot, demand.raise[w]!), demand.cap[w]!);
      if (this.source[w] === FOOT && target === foot) {
        this.pressure[w] = this.command[w] = foot;
        this.valve[w] = VALVE.open;
        continue;
      }
      const was = this.pressure[w]!;
      if (this.source[w] === FOOT) this.source[w] = THROTTLED;
      const command = (this.command[w]! += lag * (target - this.command[w]!));
      let p = was;
      if (command < was) p = Math.max(command, was - OUTLET_PA_S * dt);
      else if (was < foot) p = Math.min(command, was + INLET_PA_S * dt);
      else if (demand.raise[w]! > foot) p = Math.min(command, was + PUMP_PA_S * dt);
      if (p > foot && demand.raise[w]! > foot) this.source[w] = PUMPED;
      if (p <= foot) this.source[w] = THROTTLED;
      // Fluid that came from the foot goes back with it at once, through the check valve.
      else if (this.source[w] === THROTTLED) p = foot;
      if (target === foot && Math.abs(p - foot) <= REJOIN_PA) {
        this.source[w] = FOOT;
        this.command[w] = p = foot;
      }
      this.pressure[w] = p;
      const rate = (p - was) / dt;
      this.valve[w] = rate < -HELD_PA_S ? VALVE.dump : rate <= HELD_PA_S ? VALVE.hold : p > foot ? VALVE.pump : VALVE.build;
    }
  }

  snapshotSize(): number {
    return 4 * WHEELS;
  }

  snapshot(out: Float64Array, offset: number): void {
    out.set(this.pressure, offset);
    out.set(this.command, offset + WHEELS);
    out.set(this.valve, offset + 2 * WHEELS);
    out.set(this.source, offset + 3 * WHEELS);
  }

  restore(from: Float64Array, offset: number): void {
    const part = (k: number): Float64Array => from.subarray(offset + k * WHEELS, offset + (k + 1) * WHEELS);
    this.pressure.set(part(0));
    this.command.set(part(1));
    this.valve.set(part(2));
    this.source.set(part(3));
  }
}

/** The brakes' unit: sensors in, the controllers over them, the modulator behind, a pressure for every wheel out. */
export class BrakeUnit {
  readonly car: UnitCar;
  readonly controllers: readonly BrakeController[];
  readonly modulator = new Modulator();
  readonly estimator: SpeedEstimator;
  readonly demand: BrakeDemand = newBrakeDemand();
  readonly sense: BrakeSense;

  constructor(car: UnitCar, controllers: readonly BrakeController[] = []) {
    this.car = car;
    this.controllers = PLACES.flatMap((place) => controllers.filter((c) => c.place === place));
    this.estimator = new SpeedEstimator(car);
    this.sense = {
      wheel: this.estimator.wheel, accel: this.estimator.accel, ground: this.estimator.ground, steer: 0 as Rad, yawRate: 0 as RadS, ax: 0 as Ms2, ay: 0 as Ms2, engineNm: 0 as Nm, passedNm: 0 as Nm,
      driver: new Float64Array(WHEELS), pressure: this.modulator.pressure, speed: 0 as Ms,
    };
  }

  /** Starts anew with the brakes off, the wheels rolling with the car. */
  reset(sensors: Readonly<SensorReadings>): void {
    this.modulator.reset();
    this.estimator.reset(sensors);
    this.sense.speed = this.estimator.speed;
    for (const c of this.controllers) c.reset();
  }

  /** One step: the foot's pressure at each wheel, Pa, in, the modulator's out (Modulator.pressure). */
  step(driver: ArrayLike<number>, sensors: Readonly<SensorReadings>, dt: S): Float64Array {
    const { sense, demand, modulator, controllers } = this;
    // With no controller there is nobody to read the senses.
    if (controllers.length > 0) {
      this.estimator.step(sensors, modulator.pressure, dt);
      sense.speed = this.estimator.speed;
      sense.steer = sensors.steer;
      sense.yawRate = sensors.yawRate;
      sense.ax = sensors.ax;
      sense.ay = sensors.ay;
      sense.engineNm = sensors.engineNm;
      sense.passedNm = sensors.passedNm;
      for (let w = 0; w < WHEELS; w++) sense.driver[w] = driver[w]!;
      demand.raise.fill(0);
      demand.cap.fill(Infinity);
      demand.engineNm = Infinity as Nm;
      for (const c of controllers) c.step(sense, demand, dt);
    }
    modulator.step(driver, demand, dt);
    return modulator.pressure;
  }

  snapshotSize(): number {
    return this.controllers.reduce((n, c) => n + c.snapshotSize(), this.modulator.snapshotSize() + this.estimator.snapshotSize());
  }

  snapshot(out: Float64Array, offset: number): void {
    let at = offset;
    for (const part of [this.modulator, this.estimator, ...this.controllers]) {
      part.snapshot(out, at);
      at += part.snapshotSize();
    }
  }

  restore(from: Float64Array, offset: number): void {
    let at = offset;
    for (const part of [this.modulator, this.estimator, ...this.controllers]) {
      part.restore(from, at);
      at += part.snapshotSize();
    }
  }
}
