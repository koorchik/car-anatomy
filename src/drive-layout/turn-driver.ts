// The feet and the lever of the K2 runs in a turn (drivetrains plan, stage V2c2): the steady circle with its step of gas
// and the tight turn. The hands are the site's PathFollower on the car's circle (RoadSpec.circle, road-chassis.ts). This
// driver works from outside the load, as a visitor does: the gas pedal of EngineSim, the lever and nothing else, so the
// auto clutch or the dual-clutch box pulls the car away and shifts it as it does on the gearbox pages.
//
// The car starts from rest with its wheels turned and gathers speed gently (GATHER_G of the slipperiest wheel's surface)
// to the run's own. The speed controller (suspension/driver.ts) asks for an acceleration; the pedal is the share of the
// engine's full load in the gear that gives it with the road load, near enough for the controller to trim the rest. While
// the driven wheels slip past the tyres' peak the foot eases off, as the launch's driver does (launch-driver.ts). There
// is no brake: a tied driveline and the scrubbing tyres slow the car by themselves. No DOM, nothing allocated per step.

import type { EngineSim } from '../engine/sim.ts';
import { chargeFor, mapValue, type EngineTorqueMap } from '../engine/torque-map.ts';
import type { CrankNm, CrankRpm, MetresPerS, Newtons, Radians, Seconds } from '../shared/units.ts';
import { DEFAULT_DRIVER, SpeedController, type DriverParams } from '../suspension/driver.ts';
import { G } from '../vehicle/constants.ts';
import type { LaunchSpec } from '../vehicle/launch-driver.ts';
import type { RoadChassis } from '../vehicle/road-chassis.ts';
import { roadLoadN } from '../vehicle/road-load.ts';
import { LOW_SPEED_MS } from '../vehicle/tyre.ts';
import type { VehicleLoad } from '../vehicle/vehicle-load.ts';

/**
 * The hands on the circle [our choice]: the scenes' driver looking 0.7 s ahead and hardly pulling back to the line. With the
 * scenes' own pull the Civic and the Cayman weave about the circle, half a degree of steer either way every 3.7 s, and the
 * record would begin at any point of that; these settle in a second, 0.2 m outside the line.
 * @source drivetrains/circle-driver
 */
export const CIRCLE_DRIVER: DriverParams = Object.freeze({ ...DEFAULT_DRIVER, previewS: 0.7, pathIntegral: 0.02 });

/**
 * The hands in a tight turn [our choice]: they look 2 m ahead, less than the radius of any car's full lock, and may turn
 * the road wheels to 40°, past what a car on tied axles needs on its smallest circle.
 * @source drivetrains/circle-driver
 */
export const TIGHT_DRIVER: DriverParams = Object.freeze({ ...CIRCLE_DRIVER, previewS: 0.5, previewMinM: 2, maxSteerRad: (40 * Math.PI) / 180 });

/** Acceleration the run-up asks for on a dry road, g; on a slippery one as much less as its friction [our choice: far from any axle's limit]. @source drivetrains/circle-driver */
const GATHER_G = 0.25;
/** The run's gear is the lowest that turns the engine at no more than this share of its shift speed at the run's speed, and
 *  the way there leaves each gear at the second one [our choice: the step of gas finds the engine in its middle range]. @source drivetrains/circle-driver */
const GEAR_SHARE = 0.6;
/** @source drivetrains/circle-driver */
const UP_SHARE = 0.5;
/** The car goes round steadily once its speed has been this near to the run's, as a share, its rear axle this near to the
 *  circle, m, and its steering has moved no faster than this, rad/s, all for this long, s. @source drivetrains/circle-driver */
const HELD_SHARE = 0.01;
const HELD_OFFSET_M = 1;
/** @source drivetrains/circle-driver */
const HELD_STEER = (0.2 * Math.PI) / 180;
/** @source drivetrains/circle-driver */
const HELD_S = 1.5;
/** So far outside its circle, m, the car has lost it: no steering brings it back at that speed. @source drivetrains/circle-driver */
const LOST_M = 3;

export class TurnDriver {
  readonly speedMs: MetresPerS;
  /** Seconds the car has gone round steadily without a break. */
  heldS = 0 as Seconds;
  /** What the foot does instead of holding the speed: a pedal, 0…1; null while it holds it. */
  foot: number | null = null;
  private readonly load: VehicleLoad;
  private readonly map: EngineTorqueMap;
  private readonly gears: LaunchSpec['gears'];
  private readonly axleRatio: number;
  /** The driven wheels, and one of them. */
  private readonly driven: readonly number[];
  private readonly wheel: number;
  /** The driven tyres' peak slip on this surface. */
  private readonly peakSlip: number;
  private readonly speed = new SpeedController();
  private readonly gather: number;
  /** The gear the car is in or on its way to, and the run's, indices into `gears`. */
  private gear = 0;
  private readonly goal: number;
  private aim = 0;
  private steer = 0;

  constructor(load: VehicleLoad, map: EngineTorqueMap, speedMs: MetresPerS, anyGear: boolean) {
    const launch = load.spec.launch!;
    this.load = load;
    this.map = map;
    this.speedMs = speedMs;
    this.gears = launch.gears;
    this.axleRatio = launch.axleRatio;
    this.driven = launch.driven;
    this.wheel = launch.driven[0]!;
    const slippery = Math.min(...this.road.surfaceMu);
    this.gather = GATHER_G * G * slippery;
    this.peakSlip = launch.peakSlip * slippery;
    let goal = 0;
    const turns = speedMs / this.road.spec.radius[this.wheel]!;
    while (anyGear && goal < this.gears.length - 1 && turns * this.ratio(goal) > GEAR_SHARE * this.gears[goal]!.shiftOmega) goal++;
    this.goal = goal;
    // A dual-clutch box keeps the gear it is given instead of its own map's.
    load.command({ kind: 'vehicle', action: 'dctAuto', on: false });
    this.lever(0);
  }

  private get road(): RoadChassis {
    return this.load.chassis as RoadChassis;
  }

  /** Crank over wheel speed in a gear of the run, by size. */
  private ratio(k: number): number {
    return Math.abs(this.load.control.spec.gears[this.gears[k]!.index]!.ratio) * this.axleRatio;
  }

  private lever(k: number): void {
    this.gear = k;
    this.load.command({ kind: 'vehicle', action: 'gear', gear: this.load.control.spec.gears[this.gears[k]!.index]!.name });
  }

  /** The car goes round steadily at the run's speed in the run's gear. */
  get settled(): boolean {
    return this.heldS >= HELD_S;
  }

  /** The car has left its circle: the tyres do not hold the speed on it. */
  get lost(): boolean {
    return Math.abs(this.road.driver.offset) > LOST_M;
  }

  /** Lets the car roll: the lever out, the foot off. */
  coast(): void {
    this.foot = 0;
    this.load.command({ kind: 'vehicle', action: 'gear', gear: 'N' });
  }

  /** Share of the asked pedal the driven tyres leave: 1 up to their peak slip, 0 at twice that. */
  private grip(): number {
    const { bus } = this.load.vehicle;
    let slip = 0;
    let way = 0;
    for (const i of this.driven) {
      slip += bus.omega[i]! * bus.rEff[i]! - bus.vx[i]!;
      way += Math.max(LOW_SPEED_MS, bus.vx[i]!);
    }
    return Math.min(1, Math.max(0, 2 - slip / (this.peakSlip * way)));
  }

  /**
   * The pedal at which the driven wheels push the car with `forceN` together, in its gear at `rpm`. Nothing corrects this
   * one afterwards, as the speed's controller does the one below, so it counts what light gas goes to first: the
   * engine's own losses, and the flywheel, which in a low gear takes as much as a tenth of it.
   */
  pedalForThrust(forceN: Newtons, rpm: CrankRpm): number {
    const { map } = this;
    const { car, spec } = this.road;
    const radius = spec.radius[this.wheel]!;
    const ratio = this.ratio(this.gear);
    const accel = Math.max(0, forceN - roadLoadN(car.chassis.spec.longitudinal.roadLoad, car.u as MetresPerS, 0 as Radians)) / car.chassis.massKg;
    const nm = (forceN * radius) / (ratio * this.gears[this.gear]!.efficiency) + (map.inertia * ratio * accel) / radius;
    // The pedal asks for a share of the full charge, boost and all (LoadedCrank).
    return Math.min(1, chargeFor(map, rpm, nm as CrankNm) / (map.boostKind === 'none' ? 1 : Math.max(1, mapValue(map, map.pressureRatio, rpm))));
  }

  /** The pedal for this acceleration, m/s², in its gear at `rpm`, with the road load on top, as a share of full load. */
  private pedalFor(accel: number, rpm: number): number {
    const { car } = this.road;
    const force = car.chassis.massKg * accel + roadLoadN(car.chassis.spec.longitudinal.roadLoad, car.u as MetresPerS, 0 as Radians);
    const k = this.gear;
    const full = (mapValue(this.map, this.map.wotNm, rpm as CrankRpm) * this.ratio(k) * this.gears[k]!.efficiency) / this.road.spec.radius[this.wheel]!;
    return Math.min(1, Math.max(0, force / Math.max(1, full)));
  }

  /** Sets the pedal and the lever for the coming step. */
  step(sim: EngineSim, dt: Seconds): void {
    if (this.foot !== null) {
      sim.pedal = this.foot;
      return;
    }
    const { control } = this.load;
    const car = this.road.car;
    const v = car.u;
    const omega = (sim.rpm * Math.PI) / 30;
    const inGear = control.sleeve === control.target && (control.phase === 'engaged' || control.phase === 'launch');
    if (inGear && control.phase === 'engaged' && this.gear < this.goal && omega >= UP_SHARE * this.gears[this.gear]!.shiftOmega) this.lever(this.gear + 1);
    // The aim waits for the lever: on the way to a gear nothing drives the car.
    const rate = inGear && this.aim < this.speedMs ? this.gather : 0;
    this.aim = Math.min(this.speedMs, this.aim + rate * dt);
    const asked = this.speed.accel(this.aim, rate, v, dt);
    sim.pedal = inGear ? this.grip() * this.pedalFor(asked, sim.rpm) : 0;
    const still = Math.abs(car.steer - this.steer) <= HELD_STEER * dt && Math.abs(this.road.driver.offset) <= HELD_OFFSET_M;
    this.steer = car.steer;
    const held = still && inGear && this.gear === this.goal && Math.abs(v - this.speedMs) <= HELD_SHARE * this.speedMs;
    this.heldS = (held ? this.heldS + dt : 0) as Seconds;
  }
}
