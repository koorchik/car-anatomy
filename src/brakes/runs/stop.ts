// A straight stop from any speed on the free car (src/suspension/free-car.ts): the driver sees, reacts, presses, and the
// brakes, the electronics and the tyres do the rest. The pattern is brakingDistance (src/suspension/brake-turn.ts), which
// stays the ideal: there an anti-lock that knows the true slip and the road scales the torque smoothly, here pressures go through
// valves and a controller that knows only what a unit knows.
//
// One step: the foot's force gives a pressure at every wheel (Hydraulics), the unit's controllers and modulator make
// theirs of it (BrakeUnit), the brakes a torque each (any WheelBrakes: cold ones, a chosen split, or a BrakeSystem that
// heats), and the free car moves with its own tyres. Nobody steers, the wheels stay straight whatever the car does, unless
// the run is given hands (mu-split.ts).
//
// Without electronics the wheels really lock, and the tyre's combined slip leaves a locked wheel no side force to speak
// of. A straight car has nothing to turn it then, so a run may start with a small yaw rate, the disturbance any road
// gives.
//
// The distance counts from the foot's first touch, as road tests count it; the driver's reaction comes before it at a
// held speed. The clutch is out: the engine neither pushes nor brakes. The run works in portions (advance) and any split
// of them gives the same numbers, bit for bit: a portion ends only between samples, and the clock counts steps.
//
// Heat: a brake takes its torque times the wheel's speed, so a locked wheel heats no disc by itself; a tyre takes its
// force times the speed at which it slides over the road. No DOM.

import { AntiLock } from '../../suspension/brake-turn.ts';
import { BRAKE_RAMP_S } from '../../suspension/braking-peak.ts';
import { ROLLOVER_RAD } from '../../suspension/chassis-sim.ts';
import type { Chassis } from '../../suspension/chassis.ts';
import { FreeCar } from '../../suspension/free-car.ts';
import { G } from '../../vehicle/constants.ts';
import { roadLoadN } from '../../vehicle/road-load.ts';
import { inclinationOf, lateralPeakN, longitudinalPeakN, type Tyre } from '../../vehicle/tyre.ts';
import { RL, WHEELS } from '../../vehicle/wheel-bus.ts';
import { wheelEnergy } from '../../vehicle/wheel.ts';
import { BrakeUnit, newSensorReadings, VALVE, type BrakeController, type UnitCar } from '../control.ts';
import { newHydraulicState, type Hydraulics } from '../hydraulics.ts';
import { PEDAL_MAX } from '../pedal.ts';
import type { J, M, Ms, N, Rad, RadS, S } from '../units.ts';
import type { WheelBrakes } from '../wheel-brakes.ts';
import { readSensors, unitCarOf } from './free-car-unit.ts';
import type { WheelPlaces } from './mu-split.ts';
import { surfacesUnder, type SplitRoad } from './split-road.ts';
import { STOP_CAR, STOP_STRIDE, STOP_WHEEL, type StopEnd, type StopRecord, type StopResult } from './stop-record.ts';

/** The step of the run: short enough for the tyre's slip under a valve that opens and shuts, s. @source brakes/numerics */
export const STOP_STEP_S = 1 / 3000;
/** Steps between two samples of the record: 5 ms. @source brakes/numerics */
const STEPS_PER_SAMPLE = 15;
export { PEDAL_MAX };
/** The car has stopped below this speed, m/s. @source brakes/numerics */
const STOPPED_MS = 0.05;
/** Slip and cycles are counted above this speed, m/s: slower, a slip says little. @source brakes/numerics */
const COUNT_ABOVE_MS = 3;
/** The body's pitch among the chassis's positions (ChassisSim.pos). @source brakes/numerics */
const PITCH = 2;
/** Slower than this a recorded slip is read at it, m/s. @source brakes/numerics */
const SLOWEST_MS = 0.5;

/** Who turns the steering wheel: the front wheels' steer for this step, positive to the left, from what the car does. */
export interface StopHands {
  steer(car: FreeCar, dt: S): Rad;
}

/** Whose foot is on the pedal: the force now, from what the car does, `since` the foot touched it. */
export interface StopFoot {
  force(car: FreeCar, since: S): N;
}

export interface StopSetup {
  chassis: Chassis;
  /** The tyre; the chassis's own by default. */
  tyre?: Tyre;
  /** What the foot's force makes at the wheels: the car's lines, or those of a BrakeSystem with vapour in them. */
  hydraulics: Pick<Hydraulics, 'solve'>;
  brakes: WheelBrakes;
  /** The electronics for this car; none by default. */
  electronics?: (car: UnitCar) => readonly BrakeController[];
  fromMs: Ms;
  /** Each wheel's surface as a share of dry friction (roadShare); dry by default. */
  surfaceMu?: ArrayLike<number>;
  /** What each wheel ploughs up on a loose surface when it slides (SURFACE_PLOUGH); nothing by default. */
  plough?: ArrayLike<number>;
  /** A road whose sides differ by its place, in place of `surfaceMu`: a wheel that crosses the line changes surface. */
  road?: SplitRoad;
  /** Between seeing and pressing; 0 by default. */
  reactionS?: S;
  /** The foot's force, PEDAL_MAX by default, and how long it takes to get there. */
  pedal?: N;
  pedalRampS?: S;
  /** A foot of its own in place of both. */
  foot?: StopFoot;
  /** The disturbance: a yaw rate the car has as the foot comes down. */
  yawRate?: RadS;
  /** Who steers this car; held straight without. */
  hands?: (car: FreeCar) => StopHands;
  stepS?: S;
  /** The longest a run may take. */
  maxS?: S;
}

/** @source brakes/stop-energy */
export class StopRun {
  readonly car: FreeCar;
  readonly unit: BrakeUnit;
  private readonly setup: StopSetup;
  private readonly dt: number;
  private readonly hands: StopHands | null;
  private readonly places: WheelPlaces;
  private readonly foot = newHydraulicState();
  private readonly sensors = newSensorReadings();
  private readonly brakeStep: number;
  private readonly lastStep: number;
  private readonly brakeJ = new Float64Array(WHEELS);
  private readonly tyreJ = new Float64Array(WHEELS);
  private readonly before = new Float64Array(WHEELS);
  /** What brakes that heat are told after a step: the torques they held and the wheels' mean speeds. */
  private readonly held = new Float64Array(WHEELS);
  private readonly turned = new Float64Array(WHEELS);
  /** Cycles: releases of each wheel, whether pressure came back since the last, and when the first and the last were. */
  private readonly releases = new Uint32Array(WHEELS);
  private readonly built = new Uint8Array(WHEELS).fill(1);
  private readonly firstRelease = new Float64Array(WHEELS).fill(Number.NaN);
  private readonly lastRelease = new Float64Array(WHEELS).fill(Number.NaN);
  private readonly slipSum = new Float64Array(WHEELS);
  private readonly slipSteps = new Uint32Array(WHEELS);
  private data = new Float32Array(STOP_STRIDE * 1024);
  private samples = 0;
  private steps = 0;
  private pedal = 0;
  private roadLoadJ = 0;
  private kineticJ = 0;
  private brakeX = 0;
  private maxYaw = 0;
  private ended: StopEnd | null = null;
  private made: StopRecord | null = null;

  constructor(setup: StopSetup) {
    this.setup = setup;
    this.dt = setup.stepS ?? STOP_STEP_S;
    const car = (this.car = new FreeCar(setup.chassis, { tyre: setup.tyre }));
    this.hands = setup.hands?.(car) ?? null;
    if (setup.surfaceMu) car.sim.surfaceMu.set(setup.surfaceMu);
    if (setup.plough) car.plough.set(setup.plough);
    const unitCar = unitCarOf(car);
    this.places = unitCar;
    this.lay();
    this.unit = new BrakeUnit(unitCar, setup.electronics?.(unitCar));
    this.brakeStep = Math.round((setup.reactionS ?? 0) / this.dt);
    this.lastStep = this.brakeStep + Math.round((setup.maxS ?? 120) / this.dt);
    car.place(0, 0, 0, setup.fromMs, 0);
    this.unit.reset(readSensors(car, this.sensors));
    if (this.brakeStep === 0) this.touch();
    this.sample();
  }

  get done(): boolean {
    return this.ended !== null;
  }

  /** Works for about so many milliseconds; true once the car stands. */
  advance(budgetMs: number): boolean {
    const until = performance.now() + budgetMs;
    while (!this.ended) {
      this.portion();
      if (performance.now() >= until) break;
    }
    return this.done;
  }

  finish(): StopRecord {
    while (!this.ended) this.portion();
    return this.record()!;
  }

  /** The steps between two samples. */
  private portion(): void {
    for (let k = 0; k < STEPS_PER_SAMPLE && !this.ended; k++) this.step();
    this.sample();
  }

  /** The foot touches the pedal. */
  private touch(): void {
    const { car } = this;
    car.setDrive(0);
    car.r += this.setup.yawRate ?? 0;
    this.brakeX = car.x;
    this.kineticJ = 0.5 * car.chassis.massKg * (car.u ** 2 + car.v ** 2) + wheelEnergy(car.bus, car.wheelInertia);
  }

  /** The road under the wheels where the car now is. */
  private lay(): void {
    const { road } = this.setup;
    if (!road) return;
    const { car, places } = this;
    surfacesUnder(road, places, car.y as M, car.yaw as Rad, car.sim.surfaceMu);
    if (road.plough) surfacesUnder(road.plough, places, car.y as M, car.yaw as Rad, car.plough);
  }

  private step(): void {
    const { car, dt, setup } = this;
    const { bus } = car;
    const load = car.chassis.spec.longitudinal.roadLoad;
    this.lay();
    if (this.hands) car.steer = this.hands.steer(car, dt as S);
    if (this.steps < this.brakeStep) {
      // The driver still holds the speed: as much drive as the air and the rolling take.
      car.setDrive(roadLoadN(load, car.u, 0) / car.chassis.massKg);
      this.unit.step(this.foot.pressure, readSensors(car, this.sensors), dt as S);
      car.step(dt);
      this.steps++;
      if (this.steps === this.brakeStep) this.touch();
      return;
    }
    const since = (this.steps - this.brakeStep) * dt;
    const force = setup.foot ? setup.foot.force(car, since as S) : (setup.pedal ?? PEDAL_MAX) * Math.min(1, since / (setup.pedalRampS ?? BRAKE_RAMP_S));
    if (force !== this.pedal || since === 0) {
      this.pedal = force;
      setup.hydraulics.solve(force as N, this.foot);
    }
    const pressure = this.unit.step(this.foot.pressure, readSensors(car, this.sensors), dt as S);
    setup.brakes.torques(pressure, bus.omega, bus.brakeNm);
    this.before.set(bus.omega);
    const u = car.u;
    car.step(dt);
    this.steps++;
    this.roadLoadJ += Math.abs(roadLoadN(load, u, 0) * u) * dt;
    this.account(since + dt);
    this.maxYaw = Math.max(this.maxYaw, Math.abs(car.yaw));
    // The chassis stops itself past this roll only; a short tall car on sticky tyres goes over its nose.
    if (car.sim.rolledOver || Math.abs(car.sim.pos[PITCH]!) > ROLLOVER_RAD) this.ended = 'rollover';
    else if (Math.hypot(car.u, car.v) < STOPPED_MS) this.ended = 'stopped';
    else if (this.steps >= this.lastStep) this.ended = 'time';
  }

  /** What the step cost each brake and tyre, and what the valves did. */
  private account(t: number): void {
    const { bus } = this.car;
    const { valve } = this.unit.modulator;
    for (let w = 0; w < WHEELS; w++) {
      const omega = (this.before[w]! + bus.omega[w]!) / 2;
      this.held[w] = this.torque(w);
      this.turned[w] = omega;
      this.brakeJ[w]! += this.held[w]! * Math.abs(omega) * this.dt;
      this.tyreJ[w]! += (bus.fx[w]! * (omega * bus.rEff[w]! - bus.vx[w]!) - bus.fy[w]! * bus.vy[w]!) * this.dt;
      if (!(bus.vx[w]! > COUNT_ABOVE_MS)) continue;
      if (valve[w] === VALVE.build) this.built[w] = 1;
      else if (valve[w] === VALVE.dump && this.built[w]) {
        this.built[w] = 0;
        if (this.releases[w]!++ === 0) this.firstRelease[w] = t;
        this.lastRelease[w] = t;
      }
      if (this.releases[w]! > 0 && valve[w] !== VALVE.open) {
        this.slipSum[w]! += 1 - (bus.omega[w]! * bus.rEff[w]!) / bus.vx[w]!;
        this.slipSteps[w]!++;
      }
    }
    this.setup.brakes.afterStep?.(this.held, this.turned, this.car.u as Ms, this.dt as S);
  }

  /** Torque the brake of a wheel holds it with: all it can while the wheel turns, what the road asks once it stands. */
  private torque(w: number): number {
    const { bus } = this.car;
    const most = bus.brakeNm[w]!;
    return bus.omega[w] !== 0 ? most : Math.min(most, Math.abs(bus.fx[w]! * bus.rEff[w]!));
  }

  private sample(): void {
    const at = this.samples * STOP_STRIDE;
    if (at + STOP_STRIDE > this.data.length) {
      const more = new Float32Array(2 * this.data.length);
      more.set(this.data);
      this.data = more;
    }
    const { car, unit } = this;
    const { bus } = car;
    const o = car.sim.out;
    const own: Record<(typeof STOP_CAR)[number], number> = {
      u: car.u, v: car.v, x: car.x, y: car.y, yaw: car.yaw, yawRate: car.r, ax: car.ax, ay: car.ay,
      heave: o.z, roll: o.roll, pitch: o.pitch, steer: car.steer, sensedSpeed: unit.controllers.length > 0 ? unit.sense.speed : 0, pedalN: this.pedal,
    };
    STOP_CAR.forEach((c, k) => (this.data[at + k] = own[c]));
    for (let w = 0; w < WHEELS; w++) {
      const side = car.chassis.corners[w]!.side;
      const { set } = car.tyres[w < RL ? 0 : 1];
      const fz = bus.fz[w]!;
      const gamma = inclinationOf(side, bus.camber[w]!);
      const mu = bus.surfaceMu[w]!;
      const vx = bus.vx[w]!;
      const wheel: Record<(typeof STOP_WHEEL)[number], number> = {
        pressure: unit.modulator.pressure[w]!, driver: this.foot.pressure[w]!, valve: unit.modulator.valve[w]!,
        fz, fx: bus.fx[w]!, fy: bus.fy[w]!,
        use: fz > 0 ? Math.hypot(bus.fx[w]! / longitudinalPeakN(set, fz, gamma, mu), bus.fy[w]! / lateralPeakN(set, fz, gamma, mu)) : 0,
        slip: (bus.omega[w]! * bus.rEff[w]! - vx) / Math.max(SLOWEST_MS, Math.abs(vx)), alpha: car.alpha[w]!,
        torqueNm: this.torque(w), omega: bus.omega[w]!, angle: bus.angle[w]!, travel: o.travel[w]!,
        brakeJ: this.brakeJ[w]!, tyreJ: this.tyreJ[w]!,
      };
      STOP_WHEEL.forEach((c, k) => (this.data[at + STOP_CAR.length + k * WHEELS + w] = wheel[c]));
    }
    this.samples++;
  }

  /** The record once the run is over. */
  record(): StopRecord | null {
    if (!this.ended) return null;
    return (this.made ??= {
      sampleS: STEPS_PER_SAMPLE * this.dt,
      samples: this.samples,
      data: this.data.slice(0, this.samples * STOP_STRIDE),
      brakeAtS: (this.brakeStep * this.dt) as S,
      fromMs: this.setup.fromMs,
      result: this.result(this.ended),
    });
  }

  private result(end: StopEnd): StopResult {
    const sum = (a: Float64Array): J => a.reduce((s, x) => s + x, 0) as J;
    const first = Math.min(...[...this.firstRelease].filter((t) => !Number.isNaN(t)));
    return {
      end,
      reactionM: this.brakeX as M,
      brakingM: (this.car.x - this.brakeX) as M,
      brakingS: ((this.steps - this.brakeStep) * this.dt) as S,
      yaw: this.car.yaw as Rad,
      maxYaw: this.maxYaw as Rad,
      releasedAtS: Number.isFinite(first) ? ((this.brakeStep * this.dt + first) as S) : null,
      cyclesPerS: Float64Array.from(this.releases, (n, w) => (n > 1 ? (n - 1) / (this.lastRelease[w]! - this.firstRelease[w]!) : 0)),
      meanSlip: Float64Array.from(this.slipSum, (s, w) => s / Math.max(1, this.slipSteps[w]!)),
      brakeJ: sum(this.brakeJ),
      tyreJ: sum(this.tyreJ),
      roadLoadJ: this.roadLoadJ as J,
      kineticJ: this.kineticJ as J,
    };
  }
}

/**
 * The same stop with the ideal anti-lock of the suspension section, which knows the true slip and the slip each tyre
 * holds the most at on this road, and works without valves: brakingDistance on any surface. A yardstick and no lower
 * bound: it steers the torque smoothly, and the E30's rear axle hops under it on a dry road, so a real unit stops that
 * car shorter. Null for a car that goes over its nose, which nothing here holds down: the short, tall LuAZ on a dry road.
 * @source brakes/ideal-stop
 */
export function idealStopM(setup: Pick<StopSetup, 'chassis' | 'tyre' | 'fromMs' | 'surfaceMu' | 'plough'>, stepS = STOP_STEP_S as S): M | null {
  const car = new FreeCar(setup.chassis, { tyre: setup.tyre });
  if (setup.surfaceMu) car.sim.surfaceMu.set(setup.surfaceMu);
  if (setup.plough) car.plough.set(setup.plough);
  const abs = new AntiLock(car);
  car.place(0, 0, 0, setup.fromMs, 0);
  while (car.u > STOPPED_MS && car.t < 120) {
    car.setDrive(-1.5 * G * Math.min(1, car.t / BRAKE_RAMP_S));
    abs.apply(car, stepS);
    car.step(stepS);
    if (car.sim.rolledOver) return null;
  }
  return car.x as M;
}
