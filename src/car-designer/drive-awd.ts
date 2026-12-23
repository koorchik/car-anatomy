// A ready car with both axles driven on the road (stage V3a1): the drive of its factory build. The car builder does not
// take such a car as a donor yet (DONORS in build.ts), so it has no evaluation, and this module puts the same figures
// together from the models the site already has for the car:
//
// - the drivetrain is the car's Driveline (buildAwdLineDrive: its AwdCar through drivelineOfAwdCar) with its catalogue
//   engine and gearbox, and the load carries the control of what sits between the axles (VehicleLoadSpec.driveline),
//   with the clutch of the driver's levels on a car that has them (src/data/centre-levels.ts);
// - the straight's driver is launchSpecOf's, as for every other car and for the K2 runs;
// - the engine, its sump and its oil are the catalogue's, as the builder has them for a donor (engineParts);
// - the chassis is the suspension catalogue's design of the car;
// - 0–100 km/h is the gearbox section's run of a four-wheel-drive car (awd-runs.ts): one figure per car on the site;
// - the lap is the canonical one (lapFor), the oil page's to the bit.
//
// Generators, like the builder's evaluation: a page spreads the work over frames (driveSteps). Main thread only.

import { buildAwdLineDrive } from '../data/car-drive.ts';
import { centreLevelOptions } from '../data/centre-levels.ts';
import { awdRunSteps } from '../drivetrain/awd-runs.ts';
import type { AwdDrive } from '../drivetrain/awd.ts';
import { vehicleLoadSpec } from '../drivetrain/car-load.ts';
import { launchSpecOf } from '../drivetrain/launch-spec.ts';
import { peakTorque } from '../engine/torque-map.ts';
import { lapFor } from '../lubrication/scenario.ts';
import { catalogueChassis, catalogueEntry } from '../suspension-designer/catalogue.ts';
import { chassisCore } from '../suspension/chassis-core.ts';
import { buildChassis } from '../suspension/chassis.ts';
import { drivingMassKg, vehicleSpec, type CarRecord } from '../vehicle/car.ts';
import { chassisSizes } from '../suspension/chassis-tyres.ts';
import { onChassis } from '../vehicle/car-tyre.ts';
import type { VehicleLoadSpec } from '../vehicle/vehicle-load.ts';
import type { CarBuild } from './build.ts';
import type { DriveBuild, DrivePerformance } from './drive.ts';
import { enginePerf, engineParts } from './evaluate.ts';
import { engineDesignOf } from './resolve.ts';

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
    chassis: { kind: 'road', core: { chassis: chassisCore(chassis), tyre: onChassis(cd.tyre, chassisSizes(chassis.spec)), radius: Array.from(cd.radius) } },
    launch: launchSpecOf(cd, base0),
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
