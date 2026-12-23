// One engine in one car on the test circuit: the lap, the oil model's setup, and the run. Shared by the page, the
// comparison table, the designer's track widget, the tests and scripts/sump-table.ts, so all of them agree.
// The lap is the site's canonical one (CANONICAL_LAP_LEVEL, L2 from stage C3a): weight transfer from the car's record
// (src/suspension/lap.ts). The generic car (an engine from the catalogue outside the page's cars, or from the
// designer) has no record to transfer weight with and laps as a point mass (L1); the page says which.

import { lapAwdDrive, lapCarDrive } from '../data/car-drive.ts';
import { CARS } from '../data/cars.ts';
import type { Design, PublishedFigures } from '../designer/design.ts';
import { awdSteadyTopSpeed } from '../drivetrain/awd-figures.ts';
import { awdPowertrain, drivetrainPowertrain } from '../drivetrain/powertrain.ts';
import { quasiStaticRun, steadyTopSpeed } from '../drivetrain/runs.ts';
import type { CarDrive } from '../drivetrain/car-model.ts';
import { evaluate, type Performance } from '../designer/physics.ts';
import type { Engine } from '../engine/kinematics.ts';
import type { SumpKind, SystemsSpec } from '../engine/systems-spec.ts';
import { Litres } from '../shared/units.ts';
import type { WellPlace } from '../systems/sump.ts';
import { gripChassisFor, transferLap } from '../suspension/lap.ts';
import { CANONICAL_LAP_LEVEL, simulateLap, type LapLevel, type LapTrace } from '../vehicle/lap.ts';
import { idealGearbox, topSpeed, type DriveSample, type Powertrain } from '../vehicle/powertrain.ts';
import { buildTrack, TEST_CIRCUIT, type Track } from '../vehicle/track.ts';
import { dragForce, TYRES, type TyreId, type VehicleSpec } from '../vehicle/vehicle.ts';
import { LubeRunner, runLubrication, type LubeRun } from './run.ts';
import { lubeSetup, type LubeSetup } from './setup.ts';
import { lapTorqueCurve } from '../designer/lap-torque.ts';

/** Driveline efficiency, gear count and spread of the stand-in gearbox (estimates for six-speed boxes). @source lubrication/stand-in-gearbox */
export const DRIVELINE = { efficiency: 0.85, gears: 6, spread: 4.3 };

let track: Track | null = null;
export const testTrack = (): Track => (track ??= buildTrack(TEST_CIRCUIT, 1));

const laps = new Map<string, LapTrace>();

/**
 * The powertrain of this engine in this car: the one the oil page's lap drives, and the lap with weight transfer. A car
 * whose record the gearbox section can drive (lapCarDrive, or lapAwdDrive with both axles driven) laps on its real
 * gearbox (stage K7, lap level L1); every
 * other car on the stand-in box. `perf` saves a caller that already ran the model the second run: only its points are
 * read, and they do not depend on the factory calibration.
 * @source lubrication/stand-in-gearbox
 */
export function lapPowertrain(design: Design, published: PublishedFigures | null, car: VehicleSpec, perf: Pick<Performance, 'points'> = evaluate({ ...design, factory: null })): Powertrain {
  const torque = lapTorqueCurve(perf.points, published);
  const idleRpm = Math.max(600, design.factory?.idleRpm ?? 800);
  const drive = car.carId ? lapCarDrive(car.carId) : null;
  const own = { torqueAt: torque.at, idleRpm, redlineRpm: design.rpmLimit, tyreRadiusM: car.tyreRadiusM };
  if (drive) return drivetrainPowertrain(drive, own);
  const four = car.carId ? lapAwdDrive(car.carId) : null;
  if (four) return awdPowertrain(four, own);
  return idealGearbox({
    torqueAt: torque.at,
    idleRpm,
    redlineRpm: design.rpmLimit,
    gears: DRIVELINE.gears,
    spread: DRIVELINE.spread,
    topSpeedMs: topSpeed(car, torque.peakPowerW, DRIVELINE.efficiency),
    tyreRadiusM: car.tyreRadiusM,
    efficiency: DRIVELINE.efficiency,
  });
}

/**
 * The level of the lap this car gets: the canonical one for a car with a record, the point lap (L1) for the generic car
 * (an engine outside the page's cars), which has no centre of mass, wheelbase or tracks to transfer weight with.
 */
export const lapLevelOf = (car: VehicleSpec): LapLevel => (car.carId && CARS[car.carId] ? CANONICAL_LAP_LEVEL : 'L1');

/** @source lubrication/numerics */
function cachedLap(level: LapLevel, design: Design, published: PublishedFigures | null, car: VehicleSpec, tyre: TyreId): LapTrace {
  const figures = published && [published.powerHp, published.powerRpm, published.torqueNm, published.torqueRpm];
  const key = JSON.stringify([level, design, figures, car, tyre]);
  const hit = laps.get(key);
  if (hit) return hit;
  const pt = lapPowertrain(design, published, car);
  const record = level === 'L2' && car.carId ? CARS[car.carId] : undefined;
  const lap = record ? transferLap(testTrack(), car, TYRES[tyre], pt, gripChassisFor(record, TYRES[tyre])) : simulateLap(testTrack(), car, TYRES[tyre], pt);
  if (laps.size > 24) laps.clear();
  laps.set(key, lap);
  return lap;
}

/** The lap of this car with this engine on these tyres, at its level (lapLevelOf). Cached: the oil runs share it. */
export function lapFor(design: Design, published: PublishedFigures | null, car: VehicleSpec, tyre: TyreId): LapTrace {
  return cachedLap(lapLevelOf(car), design, published, car, tyre);
}

/** The same car's point lap (L1), with no weight transfer: the lesson of the suspensions' lap scene. */
export function pointLapFor(design: Design, published: PublishedFigures | null, car: VehicleSpec, tyre: TyreId): LapTrace {
  return cachedLap('L1', design, published, car, tyre);
}

/** The gearbox the lap drives, as the oil page names it. */
export interface LapGearbox {
  /** Record id of the car's real gearbox (page or page/variant); null on the stand-in box. */
  gearbox: string | null;
  /** The maker's name of the real gearbox; null on the stand-in box. */
  name: string | null;
  gears: number;
  /**
   * Top speed on the level, km/h, and its gear. With a real gearbox it is the gearbox section's (runs.ts
   * steadyTopSpeed), the figure its pages and the car builder give, so one car has one top speed on the site; the lap's
   * own drive meets the road load within 1 % of it (it has no tyre slip, tests/vehicle-consistency.test.ts). On the
   * stand-in box, where its drive meets the road load.
   */
  vmaxKmh: number;
  vmaxGear: number;
  /**
   * The maker's top speed and 0–100 km/h from the car's record, for a car on its real gearbox; null otherwise.
   * `vmaxChecked` is false when the record lists the speed among its unverified figures, and the page must say so.
   */
  published: { vmaxKmh: number; vmaxChecked: boolean; zeroTo100S: number | null } | null;
}

/** Top speed of this powertrain in this car on the level: where its best drive meets the road load, m/s. @source lubrication/top-speed */
export function lapTopSpeed(car: VehicleSpec, pt: Powertrain): { v: number; gear: number } {
  const out: DriveSample = { forceN: 0, rpm: 0, gear: 1 };
  const surplus = (v: number): number => {
    pt.maxDrive(v, out);
    return out.forceN - dragForce(car, v);
  };
  let lo = 5;
  let hi = 150;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (surplus(mid) > 0) lo = mid;
    else hi = mid;
  }
  pt.maxDrive(lo, out);
  return { v: lo, gear: out.gear };
}

/**
 * Which gearbox the lap of this engine in this car drives, and its top speed. A car on its real gearbox is the car of
 * its record, engine included (the oil page's catalogue cars), so its top speed is the gearbox section's.
 */
export function lapGearbox(design: Design, published: PublishedFigures | null, car: VehicleSpec): LapGearbox {
  const four = car.carId ? lapAwdDrive(car.carId) : null;
  if (four) {
    const top = awdSteadyTopSpeed(four, car.roadLoad);
    return ownBox(four, top);
  }
  const drive = car.carId ? lapCarDrive(car.carId) : null;
  if (!drive) {
    const top = lapTopSpeed(car, lapPowertrain(design, published, car));
    return { gearbox: null, name: null, gears: DRIVELINE.gears, vmaxKmh: top.v * 3.6, vmaxGear: top.gear, published: null };
  }
  return ownBox(drive, steadyTopSpeed(drive, car.roadLoad));
}

/** The figures of a car on its own gearbox. */
function ownBox(drive: Pick<CarDrive, 'car' | 'gearbox' | 'gears'>, top: { v: number; gear: string }): LapGearbox {
  const p = drive.car.published;
  return {
    gearbox: drive.gearbox.id,
    name: drive.gearbox.name,
    gears: drive.gears.length,
    vmaxKmh: top.v * 3.6,
    vmaxGear: drive.gears.findIndex((g) => g.name === top.gear) + 1,
    published: { vmaxKmh: p.vmaxKmh, vmaxChecked: !drive.car.unverified.includes('published.vmaxKmh'), zeroTo100S: p.zeroTo100S },
  };
}

const standingStarts = new Map<string, number | null>();

/**
 * 0–100 km/h of a car with a real gearbox: the gearbox section's standing start (runs.ts quasiStaticRun, its shifts
 * taking their time, which the lap's do not), so the oil page gives the gearbox page's figure. A car with both axles
 * driven has it from data/site-time.ts. Null for that car and for one on the stand-in box. Cached: the run takes a few
 * hundred milliseconds.
 */
export function lapZeroTo100(car: VehicleSpec): number | null {
  const id = car.carId;
  if (!id) return null;
  const hit = standingStarts.get(id);
  if (hit !== undefined) return hit;
  const drive = lapCarDrive(id);
  const s = drive ? quasiStaticRun(drive).zeroTo100S : null;
  standingStarts.set(id, s);
  return s;
}

export interface OilChoice {
  kind: SumpKind;
  /** Litres over the full mark: 0, -1 (about the dipstick's minimum) or -2 (a litre under it). */
  oilDeltaL: number;
  accumulator: boolean;
  place: WellPlace;
}

/** The engine's systems with the visitor's sump and well. */
export const systemsWith = (systems: SystemsSpec, choice: OilChoice, car: VehicleSpec): SystemsSpec => ({
  ...systems,
  sump: choice.kind,
  well: { place: choice.place, front: car.mount.front },
});

export function setupFor(engine: Engine, systems: SystemsSpec, car: VehicleSpec, choice: OilChoice): LubeSetup {
  return lubeSetup(engine, systemsWith(systems, choice, car), car.mount, { oilDeltaL: Litres(choice.oilDeltaL), accumulator: choice.accumulator, place: choice.place });
}

export function oilRun(engine: Engine, systems: SystemsSpec, car: VehicleSpec, trace: LapTrace, choice: OilChoice): LubeRun {
  return runLubrication(setupFor(engine, systems, car, choice), trace, choice.accumulator);
}

export function oilRunner(engine: Engine, systems: SystemsSpec, car: VehicleSpec, trace: LapTrace, choice: OilChoice): LubeRunner {
  return new LubeRunner(setupFor(engine, systems, car, choice), trace, choice.accumulator);
}
