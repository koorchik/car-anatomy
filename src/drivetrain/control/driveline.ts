// What the car itself does with its four-wheel drive while it drives (stage V2a; drivetrains plan, the control): one
// control for everything between the gearbox and the axles that the rigs set by hand, so that the car on the crank
// (VehicleLoad) has it on either thread:
//   - the Haldex-type coupling (coupling.ts), fed with the throttle, the brake pedal and the road speed, with the dog on a
//     halfshaft of its axle, if the car can cut that axle off;
//   - the hump of a viscous coupling (viscous-hump.ts), a thermal state of its own;
//   - the transfer case's range (setRange in awd.ts does the same on a rig);
//   - the driver's centre lock (setCentreLock) and the set centre clutch's level, the DCCD's dial (setCentreClutch);
//   - the part-time dog that ties the second axle to the driven one, with the freewheeling hubs (setPartTime);
//   - the brakes that work for the driveline (brakes.ts, stage V2b), which a car with one driven axle may have as well;
//   - the clutch of each wheel on an axle that vectors its torque (vectoring.ts, stage V8c), on one driven axle or both.
// Every one is an element of the core and this control writes its command on every step; a car has any of them or none
// (DrivelineControlSpec), and a command for one it has not does nothing.
//
// A dog in the core locks at whatever slip it meets, with the impact that costs. A driver does not do that to a
// transfer case, so two of them wait for their moment:
//   - the range changes only with the car standing (RANGE_STAND) and the gear of the range asked for turning nearly
//     with the case (DOG_IN_SLIP): then one dog comes out and the other goes in on the next step, with the transfer case
//     in neutral between them. The slip is asked for before the first dog comes out and not again after it: in neutral
//     nothing would bring the gears to the case, since the engine turns them in a gear and nothing slows them out of one;
//   - the part-time dog goes in once the two axles' shafts turn nearly alike (DOG_IN_SLIP), which they do on the move
//     straight ahead. It comes out at once: a real one can hang on a wound-up driveline, which the model leaves out.
//     Freewheeling hubs go in and out with it, so on a car that has them all three wait for each other: let go, the axle's
//     shafts stand still while its wheels roll, and so the dogs go in only with the car next to standing.
// The centre lock closes at once, as on the four-wheel drives' rig (awd-rig.ts): on the WRX STI it stands for the
// top level of the DCCD, a clutch that pulls the axles together whatever their slip.
//
// It steps on the audio thread inside VehicleLoad: plain numbers, no allocation, no text. The spec is built on the main
// thread (car-load.ts), since the ids live beside the gearbox derivation; snapshot() carries the whole state.

import { LOCKED, type DrivetrainSolver } from '../solver.ts';
import type { ViscousHumpDef } from '../spec.ts';
import type { Range } from '../awd.ts';
import { FL, RL, WHEELS, type WheelBus } from '../../vehicle/wheel-bus.ts';
import { BrakeControl, type BrakeControlFrame, type BrakeControlSpec } from './brakes.ts';
import { CouplingControl, type CouplingDef, type CouplingIds } from './coupling.ts';
import { directSpin, VectoringControl, type VectoringBody, type VectoringInput, type VectoringSplit } from './vectoring.ts';
import type { VectoringUnit } from '../vectoring-axle.ts';
import { ViscousHumpControl } from './viscous-hump.ts';

/** The range changes below this road speed, m/s [estimate: makers ask for a standing car or a walking pace]. @source drivetrains/dog-window */
export const RANGE_STAND = 0.5;
/** A dog goes in with less slip than this, rad/s [estimate: no more than the teeth of a chamfered sleeve take]. @source drivetrains/dog-window */
export const DOG_IN_SLIP = 5;

/** Plain data for either thread: element and spring indices of the load's core, −1 or null for what the car has not. */
export interface DrivelineControlSpec {
  coupling: { def: CouplingDef; ids: CouplingIds } | null;
  /** The hump of a viscous coupling between the axles. */
  hump: { def: { nmPerRadS: number; hump: ViscousHumpDef }; ids: { element: string; front: string; rear: string } } | null;
  /** The transfer case's two range dogs. */
  range: { high: number; low: number } | null;
  /** The driver's centre lock, a dog, and the set centre clutch, whose command is its level 0–1. */
  lock: number;
  clutch: number;
  /** The part-time dog with the dogs of the freewheeling hubs, if any, and whether the car starts with them in. */
  dog: number;
  hubs: readonly number[];
  dogEngaged: boolean;
  /** The shafts to the front and the rear axle, springs, for the torque each takes; −1 with one driven axle. */
  shafts: [number, number];
  /** The brakes' traction control and vectoring; absent: the car has neither. */
  brake?: BrakeControlSpec;
  /** The axles with a clutch for each wheel; absent: none. */
  vectoring?: VectoringAxleSpec[];
}

/** One axle whose wheels have a clutch each, as the load steps its control. */
export interface VectoringAxleSpec {
  unit: VectoringUnit;
  body: VectoringBody;
  /** The axle's prefix in the core (awd.ts), '' for a car's one driven axle. */
  prefix: string;
  /** Turns of the pinion per turn of the wheels at each of `shafts`: what their torque is worth at the wheels. */
  ratios: [number, number];
}

/** Nothing between the axles: a car with one driven axle, whose only control is its brakes'. */
export const NOTHING_BETWEEN: Readonly<DrivelineControlSpec> = Object.freeze({
  coupling: null, hump: null, range: null, lock: -1, clutch: -1, dog: -1, hubs: [], dogEngaged: false, shafts: [-1, -1] as [number, number],
});

/** What a page shows of the four-wheel drive (VehicleFrame.driveline). */
export interface DrivelineFrame {
  /** The range asked for, and the one whose dog is in: 'none' on the one step the transfer case is in neutral. */
  range: Range;
  rangeIn: Range | 'none';
  /** The centre lock and the part-time dog: asked for, and holding. */
  lock: boolean;
  lockHeld: boolean;
  dog: boolean;
  dogHeld: boolean;
  /** The set centre clutch's level, 0–1, whether it holds the outputs together, and the coupling's capacity now, N·m. */
  clutchLevel: number;
  clutchHeld: boolean;
  couplingNm: number;
  /** The axle behind the coupling is cut off, on a car that can (AwdAxle.decoupler). */
  apart?: boolean;
  /** Torque in the shaft to each axle, N·m, positive driving the car forward. */
  frontNm: number;
  rearNm: number;
  /** What the brakes do for the driveline, on a car that has it (brakes.ts). */
  brake?: BrakeControlFrame;
  /** Capacity of each wheel's own clutch now, N·m, FL, FR, RL, RR, on a car that has them (vectoring.ts); 0 on the other axle. */
  sideNm?: Float64Array;
}

const RANGES = ['high', 'low'] as const;

/** @source drivetrains/dog-window */
export class DrivelineControl {
  readonly spec: DrivelineControlSpec;
  readonly coupling: CouplingControl | null;
  readonly hump: ViscousHumpControl | null;
  readonly brakes: BrakeControl | null;
  /** The control of each axle with a clutch for each wheel, and what its shafts bring to the wheels, N·m, by the last step. */
  readonly vectoring: readonly VectoringControl[];
  private driveNm = 0;
  /** How far the wheels of the axle driven directly spun in the last step, on a car with both axles driven. */
  private spin = 0;
  private readonly turn: VectoringInput = { v: 0, ax: 0, ay: 0, steerRad: 0, driveNm: 0, spin: 0, throttle: 0 };
  /** What the driver asks for. */
  range: Range = 'high';
  lock = false;
  /** The set centre clutch's level, 0 open to 1 at its capacity. */
  clutchLevel = 0;
  dog: boolean;
  /** The range whose dog is in, and whether the part-time dog is. */
  rangeIn: Range | 'none' = 'high';
  dogIn: boolean;

  constructor(solver: DrivetrainSolver, spec: DrivelineControlSpec) {
    this.spec = spec;
    this.coupling = spec.coupling ? new CouplingControl(solver, spec.coupling.def, spec.coupling.ids) : null;
    this.hump = spec.hump ? new ViscousHumpControl(solver, spec.hump.def, spec.hump.ids) : null;
    this.brakes = spec.brake ? new BrakeControl(spec.brake) : null;
    this.vectoring = (spec.vectoring ?? []).map((v) => new VectoringControl(solver, v.unit, v.body, v.prefix));
    this.dog = this.dogIn = spec.dog >= 0 && spec.dogEngaged;
  }

  /** The driver's requests; each is ignored on a car without the part. */
  setRange(range: Range): void {
    if (this.spec.range) this.range = range;
  }

  setLock(locked: boolean): void {
    if (this.spec.lock >= 0) this.lock = locked;
  }

  setClutchLevel(level: number): void {
    if (this.spec.clutch >= 0) this.clutchLevel = Math.min(1, Math.max(0, level));
  }

  setDog(engaged: boolean): void {
    if (this.spec.dog >= 0) this.dog = engaged;
  }

  /** The brakes' two controls, each on or off. */
  setBrakes(edl: boolean, vectoring: boolean): void {
    if (!this.brakes) return;
    this.brakes.edl = edl;
    this.brakes.vectoring = vectoring;
  }

  /** A twin clutch's split set from outside, null for the control's own law; a car without one has nothing to set. */
  setSplit(split: VectoringSplit | null): void {
    for (const c of this.vectoring) c.split = split && { ...split };
  }

  /**
   * Sets the commands for the coming step of dt: `throttle` and `brake` are the driver's pedals (or those of the driver
   * in the load), 0–1, and `v` the road speed, m/s. The brakes' controls raise what the pedal has already put on `bus`,
   * past the limit a driver in the load keeps to; `steerRad` is the front wheels' angle, positive to the left, 0 on a
   * chassis that only goes straight, `ax` and `ay` the acceleration of the last step along and to the left, m/s².
   */
  step(s: DrivetrainSolver, throttle: number, brake: number, v: number, dt: number, bus: WheelBus, steerRad = 0, ax = 0, ay = 0): void {
    const sp = this.spec;
    this.brakes?.step(bus, dt, v, steerRad, brake);
    this.coupling?.step(s, dt, throttle, brake, v, steerRad);
    this.hump?.step(s, dt);
    if (this.vectoring.length) {
      const { turn } = this;
      turn.v = v;
      turn.ax = ax;
      turn.ay = ay;
      turn.steerRad = steerRad;
      turn.driveNm = this.driveNm;
      turn.spin = this.spin;
      turn.throttle = throttle;
      for (const c of this.vectoring) c.step(s, dt, turn);
    }
    if (sp.range) {
      if (this.rangeIn === 'none') this.rangeIn = this.range;
      else if (this.rangeIn !== this.range && Math.abs(v) < RANGE_STAND && Math.abs(s.slip[sp.range[this.range]]!) < DOG_IN_SLIP) this.rangeIn = 'none';
      s.command[sp.range.high] = this.rangeIn === 'high' ? 1 : 0;
      s.command[sp.range.low] = this.rangeIn === 'low' ? 1 : 0;
    }
    if (sp.lock >= 0) s.command[sp.lock] = this.lock ? 1 : 0;
    if (sp.clutch >= 0) s.command[sp.clutch] = this.clutchLevel;
    if (sp.dog >= 0) {
      if (!this.dog) this.dogIn = false;
      else if (!this.dogIn && this.dogsAlike(s)) this.dogIn = true;
      s.command[sp.dog] = this.dogIn ? 1 : 0;
      for (const hub of sp.hubs) s.command[hub] = this.dogIn ? 1 : 0;
    }
  }

  /** After the car's step: the heat the brakes took in it, and what the shafts to the axles brought to the wheels. */
  afterStep(s: DrivetrainSolver, bus: WheelBus, dt: number): void {
    this.brakes?.afterStep(bus, dt);
    const [axle] = this.spec.vectoring ?? [];
    if (!axle) return;
    this.driveNm = 0;
    this.spin = this.spec.shafts[0] >= 0 ? directSpin(bus, axle.body.axle === 'rear' ? FL : RL) : 0;
    for (const k of [0, 1] as const) {
      const spring = this.spec.shafts[k];
      if (spring >= 0) this.driveNm += s.springApplied[spring]! * axle.ratios[k];
    }
  }

  /** Whether the part-time dog and the hubs' dogs all turn nearly alike with what they join. */
  private dogsAlike(s: DrivetrainSolver): boolean {
    for (const hub of this.spec.hubs) if (Math.abs(s.slip[hub]!) >= DOG_IN_SLIP) return false;
    return Math.abs(s.slip[this.spec.dog]!) < DOG_IN_SLIP;
  }

  /** The dash's figures, new or into `into`. */
  frame(s: DrivetrainSolver, into?: DrivelineFrame): DrivelineFrame {
    const sp = this.spec;
    const f: DrivelineFrame = into ?? {
      range: 'high', rangeIn: 'high', lock: false, lockHeld: false, dog: false, dogHeld: false, clutchLevel: 0, clutchHeld: false, couplingNm: 0, frontNm: 0, rearNm: 0,
    };
    f.range = this.range;
    f.rangeIn = this.rangeIn;
    f.lock = this.lock;
    f.lockHeld = sp.lock >= 0 && s.state[sp.lock] === LOCKED;
    f.dog = this.dog;
    f.dogHeld = sp.dog >= 0 && s.state[sp.dog] === LOCKED;
    f.clutchLevel = this.clutchLevel;
    f.clutchHeld = sp.clutch >= 0 && s.state[sp.clutch] === LOCKED;
    f.couplingNm = this.coupling?.capacity ?? 0;
    if (this.coupling?.cuts) f.apart = this.coupling.apart;
    f.frontNm = sp.shafts[0] >= 0 ? s.springApplied[sp.shafts[0]]! : 0;
    f.rearNm = sp.shafts[1] >= 0 ? s.springApplied[sp.shafts[1]]! : 0;
    if (this.brakes) f.brake = this.brakes.frame(f.brake);
    if (this.vectoring.length) {
      f.sideNm ??= new Float64Array(WHEELS);
      for (const { body, left, right } of this.vectoring) {
        const at = body.axle === 'front' ? FL : RL;
        f.sideNm[at] = left;
        f.sideNm[at + 1] = right;
      }
    }
    return f;
  }

  /** Numbers in a snapshot without the brakes' own, the cut halfshaft's and the wheels' clutches', and with them, in that order. */
  static readonly SNAPSHOT = 10;

  /** Of the wheels' clutches: the drive torque they share and the other axle's spin, then each axle's two capacities and its split from outside. */
  private get vectoringSize(): number {
    return this.vectoring.length ? 2 + 5 * this.vectoring.length : 0;
  }

  private cutAt(): number {
    return DrivelineControl.SNAPSHOT + (this.brakes ? BrakeControl.SNAPSHOT : 0);
  }

  private get vectoringAt(): number {
    return this.cutAt() + (this.coupling?.snapshotSize() ?? 0);
  }

  snapshotSize(): number {
    return this.vectoringAt + this.vectoringSize;
  }

  snapshot(out: Float64Array, o: number): void {
    out[o] = this.coupling?.capacity ?? 0;
    out[o + 1] = RANGES.indexOf(this.range);
    out[o + 2] = this.rangeIn === 'none' ? -1 : RANGES.indexOf(this.rangeIn);
    out[o + 3] = this.lock ? 1 : 0;
    out[o + 4] = this.clutchLevel;
    out[o + 5] = this.dog ? 1 : 0;
    out[o + 6] = this.dogIn ? 1 : 0;
    this.hump?.snapshot(out, o + 7);
    this.brakes?.snapshot(out, o + DrivelineControl.SNAPSHOT);
    this.coupling?.snapshot(out, o + this.cutAt());
    if (!this.vectoring.length) return;
    let at = o + this.vectoringAt;
    out[at++] = this.driveNm;
    out[at++] = this.spin;
    for (const c of this.vectoring) {
      c.snapshot(out, at);
      out[at + 2] = c.split ? c.split.share : -1;
      out[at + 3] = c.split?.outer ?? 0;
      out[at + 4] = c.split?.hold ? 1 : 0;
      at += 5;
    }
  }

  restore(from: Float64Array, o: number): void {
    if (this.coupling) this.coupling.capacity = from[o]!;
    this.range = RANGES[from[o + 1]!] ?? 'high';
    this.rangeIn = RANGES[from[o + 2]!] ?? 'none';
    this.lock = from[o + 3] !== 0;
    this.clutchLevel = from[o + 4]!;
    this.dog = from[o + 5] !== 0;
    this.dogIn = from[o + 6] !== 0;
    this.hump?.restore(from, o + 7);
    this.brakes?.restore(from, o + DrivelineControl.SNAPSHOT);
    this.coupling?.restore(from, o + this.cutAt());
    if (!this.vectoring.length) return;
    let at = o + this.vectoringAt;
    this.driveNm = from[at++]!;
    this.spin = from[at++]!;
    for (const c of this.vectoring) {
      c.restore(from, at);
      c.split = from[at + 2]! < 0 ? null : { share: from[at + 2]!, outer: from[at + 3]!, hold: from[at + 4] !== 0 };
      at += 5;
    }
  }
}
