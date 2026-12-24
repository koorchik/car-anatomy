// The driver of the K2 run up a ramp (drivetrains plan, the scene «Wheel on a ramp»; stage V8b): a walking pace onto a
// 20° ramp under one front wheel. Like the driver of the turns (turn-driver.ts) this one works from outside the load, as
// a visitor does: the pedals, the lever and the brakes of single wheels.
//
// He keeps his pace with the gas alone, the car's own auto clutch slipping, until a wheel turns faster than its road by
// SPIN_MS. From there on he does what anybody does with a wheel that has let go: the clutch comes up and the engine holds
// SPIN_RPM, so the wheel turns on in first gear and what reaches the road is what the driveline can give, no more and no
// less. If the car starts to roll back, the front brakes hold it, as a hill holder does, and let go as soon as the drive
// would push it on by itself (as awd-rig.ts has it): a car whose drive is too weak stands there with its wheel turning.
//
// The handbrake, if the run has one, comes once the car has stood a while. He pulls it bit by bit and no further than it
// takes for the car to go: a stronger pull would have a Torsen send the front axle more than its lighter wheel can hold,
// and that one would spin as well. It works on both rear wheels, for a lever knows no single wheel.
//
// No DOM, nothing allocated per step.

import type { EngineSim } from '../engine/sim.ts';
import { mapValue, type EngineTorqueMap } from '../engine/torque-map.ts';
import type { MetresPerS, Newtons, Radians, Seconds } from '../shared/units.ts';
import type { RoadChassis } from '../vehicle/road-chassis.ts';
import { roadLoadN } from '../vehicle/road-load.ts';
import type { VehicleLoad } from '../vehicle/vehicle-load.ts';
import { FL, FR, RL, RR, WHEELS } from '../vehicle/wheel-bus.ts';

/** The rim has run this far ahead of its road, m/s, when the driver sees the wheel spin [our choice]. */
const SPIN_MS = 1;
/** The engine speed he then holds, rpm, the gas opening fully this much below it, and the clutch's way up, s [our choice: a little over idle]. */
const SPIN_RPM = 1000;
/** @source drivetrains/ramp-driver */
const SPIN_BAND_RPM = 200;
/** @source drivetrains/ramp-driver */
const CLUTCH_UP_S = 0.3;
/** How fast the car picks up its pace, m/s², and the gains that keep it, 1/s and 1/s²: the creeping driver's (CreepDriver, suspension/driver.ts). @source drivetrains/ramp-driver */
const PICK_UP = 0.3;
/** @source drivetrains/ramp-driver */
const PACE_GAIN = 8;
/** @source drivetrains/ramp-driver */
const PACE_INTEGRAL = 25;
/** The car stands while it gets no further than this, m. @source drivetrains/numerics */
const STANDS_M = 0.01;
/** It no longer rocks on its springs once it has moved slower than this, m/s, for a while (quietS). @source drivetrains/numerics */
const QUIET_MS = 0.005;
/** The front brakes hold a car that has begun to roll back at this speed, m/s, at this share of their full torque. @source drivetrains/ramp-driver */
const HOLD_BACK_MS = 0.02;
/** @source drivetrains/ramp-driver */
const HOLD_SHARE = 0.6;
/** How fast the handbrake is pulled, N·m at each rear wheel a second, and the speed at which the car goes and the hand stops, m/s [our choice]. @source drivetrains/ramp-driver */
export const LEVER_NM_S = 80;
/** @source drivetrains/ramp-driver */
const GOES_MS = 0.02;

export class RampDriver {
  readonly speedMs: MetresPerS;
  /** Seconds since the car last got further, once it is up to its pace. */
  stoodS = 0 as Seconds;
  /** Seconds since it last moved at all, rocking in place included. */
  quietS = 0 as Seconds;
  /** A wheel has let go, and the clutch is up. */
  spinning = false;
  /** The front brakes hold the car from rolling back. */
  holding = false;
  private readonly load: VehicleLoad;
  private readonly map: EngineTorqueMap;
  /** Crank over wheel speed in first and what of the torque arrives. */
  private readonly ratio: number;
  private readonly efficiency: number;
  private readonly radius: number;
  private aim = 0;
  /** Drive that has turned out to keep the pace, N. */
  private pace = 0;
  private clutch = 0;
  private furthest = -Infinity;
  /** The handbrake now and the most the driver pulls it to, N·m at each rear wheel. */
  private lever = 0;
  private leverMost = 0;

  constructor(load: VehicleLoad, map: EngineTorqueMap, speedMs: MetresPerS) {
    const launch = load.spec.launch!;
    const first = launch.gears[0]!;
    const gear = load.control.spec.gears[first.index]!;
    this.load = load;
    this.map = map;
    this.speedMs = speedMs;
    this.ratio = Math.abs(gear.ratio) * launch.axleRatio;
    this.efficiency = first.efficiency;
    this.radius = this.road.spec.radius[launch.driven[0]!]!;
    load.command({ kind: 'vehicle', action: 'dctAuto', on: false });
    load.command({ kind: 'vehicle', action: 'gear', gear: gear.name });
  }

  private get road(): RoadChassis {
    return this.load.chassis as RoadChassis;
  }

  /** From now on he pulls the handbrake until the car goes, to `most` N·m at each rear wheel. */
  handbrake(most: number): void {
    this.leverMost = most;
  }

  private pull(dt: number): void {
    if (this.lever >= this.leverMost || this.road.car.u > GOES_MS) return;
    this.lever = Math.min(this.leverMost, this.lever + LEVER_NM_S * dt);
    const { brakeNm } = this.load.control.spec;
    for (const wheel of [RL, RR]) this.load.command({ kind: 'vehicle', action: 'wheelBrake', wheel, value: this.lever / brakeNm[wheel]! });
  }

  private hold(on: boolean): void {
    this.holding = on;
    for (const wheel of [FL, FR]) this.load.command({ kind: 'vehicle', action: 'wheelBrake', wheel, value: on ? HOLD_SHARE : 0 });
  }

  /** What the ramp pushes the car back with, N. */
  get slopeN(): Newtons {
    const { car } = this.road;
    const { fz } = this.load.vehicle.bus;
    let n = 0;
    for (let i = 0; i < WHEELS; i++) n += fz[i]! * car.tanSlope[i]!;
    return n as Newtons;
  }

  /** What the drive pushes the car on with, N, the front brakes left out: the front shafts' torque and the rear tyres' push. */
  get pullN(): Newtons {
    const { bus } = this.load.vehicle;
    return ((bus.driveNm[FL]! + bus.driveNm[FR]!) / this.radius + bus.fx[RL]! + bus.fx[RR]!) as Newtons;
  }

  /** How far the fastest rim runs ahead of its road, m/s. */
  private fastest(): number {
    const { bus } = this.load.vehicle;
    let most = 0;
    for (let i = 0; i < WHEELS; i++) most = Math.max(most, bus.omega[i]! * bus.rEff[i]! - bus.vx[i]!);
    return most;
  }

  /** Sets the pedals and the brakes for the coming step. */
  step(sim: EngineSim, dt: Seconds): void {
    const { car } = this.road;
    const { control } = this.load;
    if (car.x > this.furthest + STANDS_M) {
      this.furthest = car.x;
      this.stoodS = 0 as Seconds;
    } else if (this.aim >= this.speedMs) this.stoodS = (this.stoodS + dt) as Seconds;
    this.quietS = (Math.abs(car.u) > QUIET_MS ? 0 : this.quietS + dt) as Seconds;
    this.pull(dt);
    if (this.spinning) {
      if (this.clutch > 0) {
        this.clutch = Math.max(0, this.clutch - dt / CLUTCH_UP_S);
        this.load.command({ kind: 'vehicle', action: 'clutch', pedal: this.clutch });
      }
      sim.pedal = Math.min(1, Math.max(0, (SPIN_RPM - sim.rpm) / SPIN_BAND_RPM));
      if (this.holding ? this.pullN > this.slopeN : car.u < -HOLD_BACK_MS) this.hold(!this.holding);
      return;
    }
    if (control.sleeve !== control.target || (control.phase !== 'engaged' && control.phase !== 'launch')) {
      sim.pedal = 0;
      return;
    }
    if (this.fastest() > SPIN_MS) {
      this.spinning = true;
      // From where the auto clutch slips, nearly.
      this.clutch = 0.5;
      this.load.command({ kind: 'vehicle', action: 'clutch', pedal: this.clutch });
      this.load.command({ kind: 'vehicle', action: 'autoClutch', on: false });
      return;
    }
    this.aim = Math.min(this.speedMs, this.aim + PICK_UP * dt);
    const m = car.chassis.massKg;
    const behind = this.aim - car.u;
    this.pace += m * PACE_INTEGRAL * behind * dt;
    const force = m * PACE_GAIN * behind + this.pace + roadLoadN(car.chassis.spec.longitudinal.roadLoad, car.u as MetresPerS, 0 as Radians);
    const full = (mapValue(this.map, this.map.wotNm, sim.rpm) * this.ratio * this.efficiency) / this.radius;
    sim.pedal = Math.min(1, Math.max(0, force / Math.max(1, full)));
  }
}
