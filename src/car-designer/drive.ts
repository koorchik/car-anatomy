// A build as the drive drives it (stage C6a, the owner's amendment of 2026-11-13: the drive takes any build, a ready car
// being the build with only its donor). Everything comes from the car builder's evaluation of the build, so the drive
// and the builder's figures see one car: the engine with the build's sump and oil, the gearbox design rebased into the
// car (its gears, final drive, differential, clutch), the tyres, the mass and the road load. The drivetrain is the
// gearbox designer's full core of that design (designCarDrive), the chassis the suspension's model of the build's
// chassis design under the car's mass (buildChassis), handed to the audio thread as plain data (chassisCore) on the
// whole chassis (road-chassis.ts). The engine's torque under load is the same map the gearbox model ran the build's
// 0–100 km/h with. A build that drives both axles, or another one than its donor's, takes the core of its driveline
// (designLineDrive), with the control of what sits between the axles in the load. Main thread only: it derives.

import { forceShare } from '../brakes/force-share.ts';
import { M } from '../brakes/units.ts';
import { buildAwdLineDrive } from '../data/car-drive.ts';
import { centreLevelOptions } from '../data/centre-levels.ts';
import { driveModesOfBox } from '../data/drive-modes.ts';
import { levelSteps } from '../designer/engine-level.ts';
import { torqueMapFor } from '../designer/torque-map.ts';
import { brakeTorques, vehicleLoadSpec } from '../drivetrain/car-load.ts';
import type { AwdDrive } from '../drivetrain/awd.ts';
import { withModes } from '../drivetrain/control/drive-mode.ts';
import type { CarDrive } from '../drivetrain/car-model.ts';
import type { Engine } from '../engine/kinematics.ts';
import type { EngineTorqueMap } from '../engine/torque-map.ts';
import { launchSpecOf } from '../drivetrain/launch-spec.ts';
import { RUN } from '../drivetrain/launch-protocol.ts';
import { designCarDrive } from '../gearbox-designer/drive-run.ts';
import { designLineDrive } from '../gearbox-designer/line.ts';
import { factoryTyre, type DesignEngine } from '../gearbox-designer/vehicle.ts';
import { catalogueChassis } from '../suspension-designer/catalogue.ts';
import { buildChassis } from '../suspension/chassis.ts';
import { chassisCore } from '../suspension/chassis-core.ts';
import { madeSizes, refitted } from '../suspension/chassis-tyres.ts';
import { tyreRadiiM } from '../vehicle/car.ts';
import { onChassis } from '../vehicle/car-tyre.ts';
import { tyreFor } from '../vehicle/tyre.ts';
import type { VehicleLoadSpec } from '../vehicle/vehicle-load.ts';
import { FL, RL } from '../vehicle/wheel-bus.ts';
import { carryingBrakes, knownSpec } from './brakes.ts';
import { factoryBuild, isFactory, type CarBuild } from './build.ts';
import { driveProblem } from './routes.ts';
import { atPressures, evaluateSteps, type CarPerformance } from './evaluate.ts';
import { CrankRpm, G, type Metres } from '../shared/units.ts';

/** A build on the road, whichever axles it drives (`'awd' in cd`). */
export interface DriveBuild<D extends CarDrive | AwdDrive = CarDrive | AwdDrive> {
  build: CarBuild;
  perf: CarPerformance;
  /** The engine the Drive runs and the 3D shows, and its torque map under load. */
  engine: Engine;
  map: EngineTorqueMap;
  cd: D;
  /** The car on the crank, on the whole chassis, as plain data that either thread builds a VehicleLoad from. */
  spec: VehicleLoadSpec;
}

/** The engine of the engine designer as the gearbox model takes it, as evaluate.ts builds it for the build. */
function designEngineOf(p: CarPerformance): DesignEngine | undefined {
  const e = p.engine;
  if (e.catalogueId) return undefined;
  const d = e.design;
  return { key: JSON.stringify(d), map: torqueMapFor(d, e.perf, d.factory?.published ?? null), firingPerRev: (e.engine.cylinders.length * 360) / e.engine.cycle };
}

/**
 * The drivetrain of an evaluated build: the design's own axle, or its driveline (driveline.ts). A car with both axles
 * driven, as made, is the site's own drive of it to the bit, and while the build keeps the donor's centre it has the
 * clutch of the driver's levels on a car that has them (src/data/centre-levels.ts).
 */
function driveOfLine(perf: CarPerformance): CarDrive | AwdDrive {
  const { build, donor, line } = perf;
  if (!line) return designCarDrive(perf.gearboxDesign, designEngineOf(perf));
  const centre = build.driveline ? {} : centreLevelOptions(donor.id);
  if (isFactory(build)) return buildAwdLineDrive(donor.id, centre);
  return designLineDrive(perf.gearboxDesign, { ...line, car: perf.car }, designEngineOf(perf), centre);
}

/** The gearbox record in a build: the donor's, the one put in, or the one a design is still the copy of. */
export function boxOf({ build, donor }: Pick<CarPerformance, 'build' | 'donor'>): string | null {
  const g = build.gearbox;
  if (!g) return donor.gearbox;
  return 'catalogue' in g ? g.catalogue : 'design' in g ? (g.design.factory?.gearbox ?? null) : null;
}

/** The drive of an evaluated build. Throws when the drive cannot take it (driveProblem: the donor, the chassis or the box). */
export function driveOfPerformance(perf: CarPerformance): DriveBuild {
  const problem = driveProblem(perf);
  if (problem) throw new Error(`drive: the build on ${perf.donor.id} cannot be driven (${problem})`);
  const made = driveOfLine(perf);
  // The core of a gearbox design knows the size of one axle; the build says what the other one rolls on too.
  const { front, rear } = tyreRadiiM(perf.car);
  const cd = perf.build.tyre ? { ...made, radius: Float64Array.of(front, front, rear, rear) } : made;
  if (!perf.chassisDesign) throw new Error(`drive: the build on ${perf.donor.id} has no chassis model`);
  const base = atPressures(catalogueChassis(carryingBrakes(perf.chassisDesign, perf.build)), perf.build.tyre?.bar);
  // The chassis pushes against the build's road load and turns a live axle by the build's final drive.
  const finalDrive = 'awd' in cd ? cd.awd.rear.finalDrive.ratio : cd.drive.finalDrive.ratio;
  const chassis = buildChassis({ ...base, longitudinal: { ...base.longitudinal, roadLoad: perf.vehicle.roadLoad, finalDrive } });
  const base0 = vehicleLoadSpec(cd);
  // The tyres as the car was made with them, and on each axle what the build did to its size and pressure.
  const stock = perf.line ? tyreFor(perf.car) : factoryTyre(perf.gearboxDesign);
  // The quasi-static model's upshifts and pauses, so the straight's run is the protocol of the builder's 0–100 km/h. A
  // car with both axles driven shifts as in awd-runs.ts, short of the limiter; as made it is that run's own protocol.
  const atMost = cd.map.limitRpm - RUN.shiftMarginRpm;
  const shifts = !('awd' in cd) ? perf.gearbox.shifts : isFactory(perf.build) ? [] : perf.gearbox.shifts.map((s) => ({ ...s, rpmBefore: CrankRpm(Math.min(s.rpmBefore, atMost)) }));
  // Brakes on record, or of the build's own design, stop with their split, as in the brakes section.
  const brakes = knownSpec(perf.build);
  // The modes of the box in the car, whichever car it came from (src/data/drive-modes.ts).
  const spec: VehicleLoadSpec = withModes({
    ...base0,
    ...(brakes ? { control: { ...base0.control, brakeNm: brakeTorques(cd, forceShare(brakes, { front: M(cd.radius[FL]!), rear: M(cd.radius[RL]!) })) } } : {}),
    chassis: {
      kind: 'road',
      core: {
        chassis: chassisCore(chassis),
        tyre: refitted(onChassis(stock, madeSizes(chassis.spec)), chassis.spec),
        radius: Array.from(cd.radius) as Metres[],
        // The builder's own figure of this chassis: its driver knows the car.
        understeer: (perf.chassis?.understeerPerG ?? 0) / G,
      },
    },
    launch: launchSpecOf(cd, base0, shifts),
  }, driveModesOfBox(boxOf(perf))?.modes);
  return { build: perf.build, perf, engine: perf.engine.engine, map: cd.map, cd, spec };
}

/**
 * The drive of a build, in portions: the builder's evaluation yields between its heavy parts, so a page spreads it over
 * frames (evaluateSteps).
 */
export function* driveSteps(build: CarBuild): Generator<void, DriveBuild, void> {
  const steps = evaluateSteps(build);
  for (;;) {
    const r = steps.next();
    if (r.done) {
      yield;
      const drive = driveOfPerformance(r.value);
      // An engine from the designer comes at no level of its own: it is measured here, before it is first heard.
      return { ...drive, engine: yield* levelSteps(drive.engine) };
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
