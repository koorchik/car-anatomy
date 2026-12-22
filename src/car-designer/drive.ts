// A build as the drive drives it (stage C6a, the owner's amendment of 2026-11-13: the drive takes any build, a ready car
// being the build with only its donor). Everything comes from the car builder's evaluation of the build, so the drive
// and the builder's figures see one car: the engine with the build's sump and oil, the gearbox design rebased into the
// car (its gears, final drive, differential, clutch), the tyres, the mass and the road load. The drivetrain is the
// gearbox designer's full core of that design (designCarDrive), the chassis the suspension's model of the build's
// chassis design under the car's mass (buildChassis), handed to the audio thread as plain data (chassisCore) on the
// whole chassis (road-chassis.ts). The engine's torque under load is the same map the gearbox model ran the build's
// 0–100 km/h with. A ready car with both axles driven is no donor of the builder yet, so its factory build goes its own
// way (drive-awd.ts). Main thread only: it derives.

import { torqueMapFor } from '../designer/torque-map.ts';
import { vehicleLoadSpec } from '../drivetrain/car-load.ts';
import type { AwdDrive } from '../drivetrain/awd.ts';
import { isDualClutch, type CarDrive } from '../drivetrain/car-model.ts';
import type { Engine } from '../engine/kinematics.ts';
import type { EngineTorqueMap } from '../engine/torque-map.ts';
import { launchOmega, runMasses, slipFor } from '../drivetrain/runs.ts';
import { drivingMassKg } from '../vehicle/car.ts';
import { G } from '../vehicle/constants.ts';
import { designCarDrive } from '../gearbox-designer/drive-run.ts';
import type { DesignEngine } from '../gearbox-designer/vehicle.ts';
import { catalogueChassis } from '../suspension-designer/catalogue.ts';
import { buildChassis } from '../suspension/chassis.ts';
import { chassisCore } from '../suspension/chassis-core.ts';
import type { VehicleLoadSpec } from '../vehicle/vehicle-load.ts';
import { factoryBuild, isFactory, readyAwdCar, type CarBuild } from './build.ts';
import { awdDriveSteps } from './drive-awd.ts';
import { driveProblem } from './routes.ts';
import { evaluateSteps, type BuildEngineParts, type CarPerformance } from './evaluate.ts';

/** What the drive reads of a car: the builder's evaluation of a build has it all, a ready four-wheel-drive car this much. */
export type DrivePerformance = Pick<CarPerformance, 'build' | 'donor' | 'car' | 'vehicle' | 'massKg' | 'frontShare' | 'zeroTo100S' | 'lap' | 'lapTimeS' | 'chassisDesign'> & {
  engine: BuildEngineParts & Pick<CarPerformance['engine'], 'peakNm'>;
};

/** A build on the road: by default whichever axles it drives (`'awd' in cd`); the builder's own evaluation drives one. */
export interface DriveBuild<P extends DrivePerformance = CarPerformance | DrivePerformance, D extends CarDrive | AwdDrive = CarDrive | AwdDrive> {
  build: CarBuild;
  perf: P;
  /** The engine the Drive runs and the 3D shows, and its torque map under load. */
  engine: Engine;
  map: EngineTorqueMap;
  cd: D;
  /** The car on the crank, on the whole chassis, as plain data for createLoad on either thread. */
  spec: VehicleLoadSpec;
}

/** The engine of the engine designer as the gearbox model takes it, as evaluate.ts builds it for the build. */
function designEngineOf(p: CarPerformance): DesignEngine | undefined {
  const e = p.engine;
  if (e.catalogueId) return undefined;
  const d = e.design;
  return { key: JSON.stringify(d), map: torqueMapFor(d, e.perf, d.factory?.published ?? null), firingPerRev: (e.engine.cylinders.length * 360) / e.engine.cycle };
}

/** The drive of an evaluated build. Throws when the drive cannot take it (driveProblem: the donor, the chassis or the box). */
export function driveOfPerformance(perf: CarPerformance): DriveBuild<CarPerformance, CarDrive> {
  const problem = driveProblem(perf);
  if (problem) throw new Error(`drive: the build on ${perf.donor.id} cannot be driven (${problem})`);
  const cd = designCarDrive(perf.gearboxDesign, designEngineOf(perf));
  if (!perf.chassisDesign) throw new Error(`drive: the build on ${perf.donor.id} has no chassis model`);
  const base = catalogueChassis(perf.chassisDesign);
  // The chassis pushes against the build's road load and turns a live axle by the build's final drive.
  const chassis = buildChassis({ ...base, longitudinal: { ...base.longitudinal, roadLoad: perf.vehicle.roadLoad, finalDrive: cd.drive.finalDrive.ratio } });
  const base0 = vehicleLoadSpec(cd);
  // The quasi-static model's upshifts and pauses, so the straight's run is the protocol of the builder's 0–100 km/h.
  const shifts = perf.gearbox.shifts;
  const masses = runMasses(cd);
  const share = cd.car.drive === 'fwd' ? cd.car.body.frontShare : 1 - cd.car.body.frontShare;
  const staticLoad = (drivingMassKg(cd.car) * G * share) / 2;
  const gears = cd.gears.map((g, k) => ({
    index: base0.control.gears.findIndex((x) => x.name === g.name),
    efficiency: g.efficiency,
    shiftOmega: ((shifts[k]?.rpmBefore ?? cd.map.limitRpm) * Math.PI) / 30,
    pauseS: shifts[k]?.pauseS ?? 0,
    rotatingKg: masses.locked[k]! - masses.body,
    downKg: masses.down[k]! - masses.body,
  }));
  const spec: VehicleLoadSpec = {
    ...base0,
    chassis: { kind: 'road', core: { chassis: chassisCore(chassis), tyre: cd.tyre, radius: Array.from(cd.radius) } },
    launch: {
      driven: [cd.driven[0], cd.driven[1]], axleRatio: cd.axle.ratio, gears, launchOmega: launchOmega(cd), peakSlip: slipFor(cd, Number.POSITIVE_INFINITY, staticLoad),
      ...(isDualClutch(cd.box) ? { powerShift: true } : {}),
    },
  };
  return { build: perf.build, perf, engine: perf.engine.engine, map: cd.map, cd, spec };
}

/**
 * The drive of a build, in portions: the builder's evaluation yields between its heavy parts, so a page spreads it over
 * frames (evaluateSteps).
 */
export function* driveSteps(build: CarBuild): Generator<void, DriveBuild, void> {
  const ready = readyAwdCar(build.donor);
  if (ready && isFactory(build)) return yield* awdDriveSteps(ready, build);
  const steps = evaluateSteps(build);
  for (;;) {
    const r = steps.next();
    if (r.done) {
      yield;
      return driveOfPerformance(r.value);
    }
    yield;
  }
}

/** The drive of a build in one go (tests and scripts). */
export function driveOf(build: CarBuild = factoryBuild('civic-type-r-fk8')): DriveBuild {
  const steps = driveSteps(build);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}
