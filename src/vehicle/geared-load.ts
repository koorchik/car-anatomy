// What every vehicle on the crank has in common (cars: vehicle-load.ts, automatic-load.ts, cvt-load.ts, hybrid-load.ts;
// the motorcycle: bike-load.ts). LoadedCrank integrates the crank with the engine's torque; the vehicle takes it through
// a damper spring alone, so inertia() is 0 and the crank is an outside angle of the drivetrain (anchorCrank), as the
// wheels are. One step:
//   1. the crank angle moves on with the crank speed of this step (symplectic, as the drivetrain's own angles);
//   2. move(): the vehicle's own controls, its drivetrain and what that turns;
//   3. the torque the damper passed to the crank goes back, with its slope c + k·dt for the semi-implicit crank.
// active() is always true: the pedal asks the engine for torque, as an electronic throttle does, so in neutral a floored
// pedal takes it to the limiter.
//
// A load adds its controls, its commands, its readings and its frame, and says what its state is (carry, shared/state.ts):
// from that come the snapshot and the way back. Everything comes in as plain data (the specs), so the audio thread derives
// nothing. No DOM and no text.

import type { DrivetrainCore } from '../drivetrain/core.ts';
import type { DrivetrainSolver } from '../drivetrain/solver.ts';
import type { AnyLoadReadings, CrankInput, CrankLoad, EngineRequest, Engagement, LoadCommand, LoadFrame, LoadSnapshot, LoadTorque } from '../engine/load.ts';
import { setState, stateOf, type Carried, type State } from '../shared/state.ts';
import { CrankNm, type CrankRadPerS, type KilogramSquareMetres, type Metres, type MetresPerS, NewtonMetreSecondsPerRad, type Radians, type Seconds, type WheelNm } from '../shared/units.ts';
import { LongitudinalChassis, type LongitudinalSpec } from './longitudinal.ts';
import { longitudinalOf, type Tyre } from './tyre.ts';
import { VehicleStep } from './vehicle-step.ts';
import { WHEELS } from './wheel-bus.ts';

/** The anchor slot of a car's crank: after the four wheels. */
export const CRANK_SLOT = WHEELS;

/** What every spec has. */
export interface GearedSpec<K extends string = string> {
  kind: K;
  /** The drivetrain with the crank outside it: its damper spring ends on the crank's slot, CRANK_SLOT in a car. */
  drivetrain: DrivetrainCore;
  /** Longest stable step, s: the drivetrain's stableStep, at most 1 ms. */
  maxStepS: Seconds;
}

/** And a car's. */
export interface CarSpec<K extends string = string> extends GearedSpec<K> {
  /** Each wheel's tyre, FL, FR, RL, RR. */
  tyres: Tyre[];
  /** Each wheel with its tyre, hub and brake disc, kg·m². */
  wheelInertia: KilogramSquareMetres[];
}

/** A car that only goes straight, as the pages of the automatic, the CVT and the hybrid have it. */
export interface StraightCarSpec<K extends string = string> extends CarSpec<K> {
  chassis: { kind: 'longitudinal'; core: LongitudinalSpec };
  /** The propshaft spring, whose torque reacts on the body; −1 or absent without one. */
  propshaft?: number;
}

/** The whole state as flat numbers: it crosses threads in every report. */
export interface GearedSnapshot<K extends string = string> {
  kind: K;
  values: Float64Array;
}

/** What every reading has. */
export interface GearedReadings<K extends string = string> {
  kind: K;
  /** Steps averaged into this reading, and the seconds they cover. */
  samples: number;
  seconds: Seconds;
  /** Road speed, m/s, and distance, m, at the end. */
  speed: MetresPerS;
  distance: Metres;
  /** Mean torque the vehicle took from the crank, N·m. */
  crankNm: CrankNm;
}

/** The commands every car on a road takes. */
export type CarCommand<K extends string> =
  | { kind: K; action: 'brake'; value: number }
  /** Grade along the road, rad, uphill positive, and each wheel's surface as a share of dry friction. */
  | { kind: K; action: 'road'; gradeRad: Radians; surfaceMu: [number, number, number, number] };

export const pedalShare = (value: number): number => Math.min(1, Math.max(0, value));

/** The road and the brake pedal of a car that only goes straight. */
export function carCommand(cmd: CarCommand<string>, control: { brake: number }, chassis: LongitudinalChassis): void {
  if (cmd.action === 'brake') control.brake = pedalShare(cmd.value);
  else {
    chassis.gradeRad = cmd.gradeRad;
    chassis.surfaceMu.set(cmd.surfaceMu);
  }
}

export function straightCar(spec: StraightCarSpec): { vehicle: VehicleStep; chassis: LongitudinalChassis } {
  const chassis = new LongitudinalChassis(spec.chassis.core);
  const { drivetrain: core, wheelInertia, propshaft = -1 } = spec;
  return { chassis, vehicle: new VehicleStep({ core, chassis, tyres: spec.tyres.map(longitudinalOf), wheelInertia, propshaft }) };
}

/** Where the engine's torque comes in: the spring on the crank and its slot, and what turns behind it. */
export interface CrankEnd {
  solver: DrivetrainSolver;
  slot: number;
  damper: number;
  /** The drive torque on each hub, for the reading's mean. */
  hubs: Float64Array;
}

/** A car's: its damper is the spring that ends on CRANK_SLOT. */
export function carCrankEnd({ solver, bus }: VehicleStep, kind: string): CrankEnd {
  const damper = solver.core.springs.anchor.indexOf(CRANK_SLOT);
  if (damper < 0) throw new Error(`${kind}: the drivetrain has no spring on the crank slot (anchorCrank)`);
  return { solver, slot: CRANK_SLOT, damper, hubs: bus.driveNm };
}

/** @source gearboxes/numerics */
export abstract class GearedLoad<S extends GearedSpec, R extends AnyLoadReadings> implements CrankLoad<R>, Carried {
  readonly spec: S;
  /** The crank as the drivetrain sees it: angle, rad, unwrapped, and speed, rad/s. */
  crankAngle = 0 as Radians;
  crankSpeed = 0 as CrankRadPerS;
  /** Seconds the vehicle has been on the crank, by the simulation's own clock: the dash times 0–100 km/h by it. */
  time = 0 as Seconds;
  protected readonly crank: CrankEnd;
  private readonly torque: LoadTorque = { torqueNm: CrankNm(0), dTorque: NewtonMetreSecondsPerRad(0) };
  private sum = { samples: 0, seconds: 0, crankNm: 0, wheelNm: 0 };

  protected constructor(spec: S, crank: CrankEnd) {
    this.spec = spec;
    this.crank = crank;
  }

  /** The vehicle's own part of a step; until it is over `crankSpeed` is still the one of the step before. */
  protected abstract move(input: CrankInput, dt: Seconds): void;
  abstract engineRequest(): EngineRequest | null;
  abstract command(cmd: LoadCommand): void;
  abstract readings(): R;
  frame?(into?: LoadFrame): LoadFrame;

  active(): boolean {
    return true;
  }

  inertia(): KilogramSquareMetres {
    return 0 as KilogramSquareMetres;
  }

  maxStepS(): Seconds {
    return this.spec.maxStepS;
  }

  /** The crank angle moves on every step, on the engine's free path too, so there is nothing to catch up. */
  engage(_state: Engagement): void {}

  step(input: CrankInput, dt: Seconds): LoadTorque {
    const t = this.torque;
    // A step of no time moves nothing: the solver divides by the step, and one NaN would stay in the car for good.
    if (!(dt > 0)) return t;
    const { solver: s, slot, damper, hubs } = this.crank;
    this.crankAngle = (this.crankAngle + dt * input.omega) as Radians;
    this.time = (this.time + dt) as Seconds;
    s.anchorAngle[slot] = this.crankAngle;
    s.anchorSpeed[slot] = input.omega;
    this.move(input, dt);
    this.crankSpeed = input.omega;
    const S = s.core.springs;
    // springApplied is what the damper passed to its anchor, the crank; braking the crank is positive here.
    t.torqueNm = (-s.springApplied[damper]!) as CrankNm;
    t.dTorque = (S.damping[damper]! + S.stiffness[damper]! * dt) as NewtonMetreSecondsPerRad;
    const { sum } = this;
    sum.samples += 1;
    sum.seconds += dt;
    sum.crankNm += t.torqueNm;
    for (let i = 0; i < hubs.length; i++) sum.wheelNm += hubs[i]!;
    return t;
  }

  /** The steps since the last reading, and the mean torques over them: from the crank, and on the driven hubs together, N·m. */
  protected mean(): { samples: number; seconds: Seconds; crankNm: CrankNm; wheelNm: WheelNm } {
    const { samples, seconds, crankNm, wheelNm } = this.sum;
    this.sum = { samples: 0, seconds: 0, crankNm: 0, wheelNm: 0 };
    const n = Math.max(1, samples);
    return { samples, seconds: seconds as Seconds, crankNm: (crankNm / n) as CrankNm, wheelNm: (wheelNm / n) as WheelNm };
  }

  carry(state: State): void {
    this.crankAngle = state.num(this.crankAngle);
    this.crankSpeed = state.num(this.crankSpeed);
    this.time = state.num(this.time);
  }

  snapshot(): LoadSnapshot & GearedSnapshot {
    return { kind: this.spec.kind, values: stateOf(this) } as LoadSnapshot & GearedSnapshot;
  }

  /** Takes a snapshot of a load built from the same spec; one of another car (another size) is ignored. */
  restore(snap: LoadSnapshot): void {
    if (snap.kind === this.spec.kind) setState(this, (snap as GearedSnapshot).values);
  }
}
