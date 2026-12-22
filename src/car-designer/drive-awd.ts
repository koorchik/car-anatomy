// A ready car with both axles driven on the road (stage V3a1): the drive of its factory build. The car builder does not
// take such a car as a donor yet (DONORS in build.ts), so it has no evaluation, and this module puts the same figures
// together from the models the site already has for the car:
//
// - the drivetrain is the car's Driveline (buildAwdLineDrive: its AwdCar through drivelineOfAwdCar) with its catalogue
//   engine and gearbox, and the load carries the control of what sits between the axles (VehicleLoadSpec.driveline),
//   with the clutch of the driver's levels on a car that has them (src/data/centre-levels.ts);
// - the engine, its sump and its oil are the catalogue's, as the builder has them for a donor (engineParts);
// - the chassis is the suspension catalogue's design of the car;
// - 0–100 km/h is the gearbox section's run of a four-wheel-drive car (awd-runs.ts): one figure per car on the site;
// - the lap is the canonical one (lapFor), the oil page's to the bit.
//
// Generators, like the builder's evaluation: a page spreads the work over frames (driveSteps). Main thread only.

import { buildAwdLineDrive } from '../data/car-drive.ts';
import { centreLevelOptions } from '../data/centre-levels.ts';
import { awdRunSteps } from '../drivetrain/awd-runs.ts';
import { CENTRE_LOCK, overallRatio, RANGE_HIGH, type AwdDrive } from '../drivetrain/awd.ts';
import { vehicleLoadSpec } from '../drivetrain/car-load.ts';
import { CRANK, gearHeld, rigidMass, WHEEL_LEFT } from '../drivetrain/car-model.ts';
import type { ManualSpec } from '../drivetrain/control/manual.ts';
import { buildCore, type CoreDraft } from '../drivetrain/core.ts';
import { launchOmega, RUN, slipFor } from '../drivetrain/runs.ts';
import { peakTorque } from '../engine/torque-map.ts';
import { lapFor } from '../lubrication/scenario.ts';
import { catalogueChassis, catalogueEntry } from '../suspension-designer/catalogue.ts';
import { chassisCore } from '../suspension/chassis-core.ts';
import { buildChassis } from '../suspension/chassis.ts';
import { drivingMassKg, vehicleSpec, type CarRecord } from '../vehicle/car.ts';
import { G } from '../vehicle/constants.ts';
import type { LaunchSpec } from '../vehicle/launch-driver.ts';
import type { VehicleLoadSpec } from '../vehicle/vehicle-load.ts';
import { FL, FR, RL, RR, WHEELS } from '../vehicle/wheel-bus.ts';
import type { CarBuild } from './build.ts';
import type { DriveBuild, DrivePerformance } from './drive.ts';
import { enginePerf, engineParts } from './evaluate.ts';
import { engineDesignOf } from './resolve.ts';

/**
 * The mass at the tyres of everything that turns with the car in each gear, kg, over the body: with the engine
 * (`locked`) and without it while the clutch slips (`down`). The road ties the four wheels together, so whatever sits
 * between the axles turns with them.
 */
function turningMasses(ad: AwdDrive): { locked: number[]; down: number[] } {
  const body = drivingMassKg(ad.car);
  const wheel = (slot: number): string => (slot === FL ? WHEEL_LEFT : `wheel-${slot}`);
  const slots = [FL, FR, RL, RR];
  const r0 = ad.radius[FL]!;
  const draft: CoreDraft = {
    ...ad.draft,
    members: [...ad.draft.members, ...slots.map((i) => ({ id: wheel(i), inertia: ad.wheelInertia[i]! + (i === FL ? body * r0 * r0 : 0) }))],
    links: [...ad.draft.links, ...slots.slice(1).map((i): CoreDraft['links'][number] => [[wheel(FL), r0], [wheel(i), -ad.radius[i]!]])],
    springs: ad.draft.springs.map((s) => (s.anchor === undefined || s.anchor >= WHEELS ? s : { id: s.id, a: s.a, b: wheel(s.anchor), stiffness: s.stiffness, damping: s.damping })),
  };
  const core = buildCore(draft);
  const between = [RANGE_HIGH, CENTRE_LOCK].filter((id) => (id === RANGE_HIGH || ad.centre.partTime) && core.elements.ids.includes(id));
  const mass = (k: number, clutch: boolean): number =>
    rigidMass({ radius: ad.radius, driven: slots }, core, [...gearHeld(ad, k, clutch), ...between], clutch ? [] : [CRANK]) - body;
  return { locked: ad.gears.map((_, k) => mass(k, true)), down: ad.gears.map((_, k) => mass(k, false)) };
}

/** The straight's driver of the car (launch-driver.ts), on the protocol of awd-runs.ts: its launch speed, shifts and pauses. */
function launchSpec(ad: AwdDrive, control: ManualSpec): LaunchSpec {
  const masses = turningMasses(ad);
  const s = ad.centre.device.kind === 'coupling' ? 0.5 : ad.centre.frontShare;
  const axles = s * ad.front.efficiency + (1 - s) * ad.rear.efficiency;
  return {
    driven: [RL, RR, FL, FR],
    axleRatio: overallRatio(ad, ad.gears[0]!.name) / ad.gears[0]!.ratio,
    gears: ad.gears.map((g, k) => ({
      index: control.gears.findIndex((x) => x.name === g.name),
      efficiency: g.efficiency * axles,
      shiftOmega: ((ad.map.limitRpm - RUN.shiftMarginRpm) * Math.PI) / 30,
      pauseS: RUN.shiftS,
      rotatingKg: masses.locked[k]!,
      downKg: masses.down[k]!,
    })),
    launchOmega: launchOmega(ad),
    peakSlip: slipFor(ad, Number.POSITIVE_INFINITY, (drivingMassKg(ad.car) * G) / 4),
  };
}

/** The drive of a ready four-wheel-drive car as made, a heavy part between yields. */
export function* awdDriveSteps(car: CarRecord, build: CarBuild): Generator<void, DriveBuild<DrivePerformance, AwdDrive>, void> {
  const design = engineDesignOf(build.engine);
  const engine = engineParts(build, design, enginePerf(design));
  yield;
  const cd = buildAwdLineDrive(car.id, centreLevelOptions(car.id));
  yield;
  const run = yield* awdRunSteps(cd);
  const vehicle = vehicleSpec(car);
  const lap = lapFor(design, engine.publishedHp, vehicle, car.tyre.id);
  yield;
  const chassisDesign = catalogueEntry(car.id)?.design;
  if (!chassisDesign) throw new Error(`drive: ${car.id} has no chassis model`);
  const base = catalogueChassis(chassisDesign);
  const chassis = buildChassis({ ...base, longitudinal: { ...base.longitudinal, roadLoad: vehicle.roadLoad, finalDrive: cd.awd.rear.finalDrive.ratio } });
  yield;
  const base0 = vehicleLoadSpec(cd);
  const spec: VehicleLoadSpec = {
    ...base0,
    chassis: { kind: 'road', core: { chassis: chassisCore(chassis), tyre: cd.tyre, radius: Array.from(cd.radius) } },
    launch: launchSpec(cd, base0.control),
  };
  const perf: DrivePerformance = {
    build,
    donor: car,
    car,
    vehicle,
    massKg: drivingMassKg(car),
    frontShare: car.body.frontShare,
    zeroTo100S: run.zeroTo100S,
    lap,
    lapTimeS: lap.lapTime,
    chassisDesign,
    engine: { ...engine, peakNm: peakTorque(cd.map).nm },
  };
  return { build, perf, engine: engine.engine, map: cd.map, cd, spec };
}
