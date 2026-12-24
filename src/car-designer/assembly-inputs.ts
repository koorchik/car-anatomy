// What the 3D of a build is made from (stage C5): the same CarAssembly as the overview's, with the build's units in the
// donor. The engine is the build's own (its sump and oil included), the gearbox the design the gearbox model drove (so
// another box, a final drive or an ideal box shows its own teeth), and the chassis the donor's under the build's mass,
// weight split and tyres. An engine with a shallower pan (a dry sump) sits as much lower as the figures put it
// (EngineFit.crankDropMm), its gearbox and halfshaft joints with it. A suspension from the suspension designer or another
// car is not drawn yet: the figures take it, the 3D keeps the donor's axles and the page says so. A drive other than the
// donor's (CarBuild.driveline, stage V9c) is drawn where designed-drive.ts puts it; a car it cannot go into keeps its own.
// Discs of the brake designer (stage B8d) stand in the wheels in their size; its drums are not drawn in a car yet.
//
// assemblyKey says what the 3D draws of a build, so the page rebuilds it only when that changed.

import { modelKey as brakeModelKey } from '../brake-designer/model-key.ts';
import { brakesToSpec } from '../brake-designer/to-spec.ts';
import { CHASSIS_CARS } from '../data/chassis.ts';
import { gearboxById } from '../data/gearboxes.ts';
import { gearboxSpec } from '../drivetrain/catalogue.ts';
import { buildGearbox } from '../drivetrain/topology.ts';
import { designBuild, geometryKey as gearboxGeometryKey } from '../gearbox-designer/to-spec.ts';
import { awdCentrePoint, carInputs, drivelineOf, finalDriveInBox, missingForAssembly, type CarInputs } from '../scene/car/assembly.ts';
import { Metres } from '../shared/units.ts';
import { carChassis } from '../suspension/car-chassis.ts';
import type { CarRecord } from '../vehicle/car.ts';
import { transaxleSwapJoint } from '../vehicle/gearbox-place.ts';
import { designedDrive, drawsDrive } from './designed-drive.ts';
import { drawnDesignOf } from './driveline.ts';
import { drivelineName } from './driveline-words.ts';
import { drivelineDrill } from './routes.ts';
import type { SystemTarget } from '../vehicle/car-systems.ts';
import type { CarPerformance } from './evaluate.ts';

/** Why a build has no 3D, or null when it has one. */
export type AssemblyGap = 'donor' | 'rotary' | null;

/** Why this build cannot be drawn: a donor the overview cannot assemble yet, or a rotary engine. */
export function assemblyGap(p: CarPerformance): AssemblyGap {
  if (missingForAssembly(p.donor)) return 'donor';
  if (p.engine.engine.isRotary) return 'rotary';
  return null;
}

/** The donor's own box as made: its catalogue record, exactly as the overview draws it. */
const ownBox = (p: CarPerformance): boolean => p.gearboxKind === 'donor' && p.build.finalDrive === null;

/** The build's car with the engine's crank where the figures put it: lower by the fit's crank drop. */
function lowered(p: CarPerformance): CarRecord {
  const drop = p.fit.crankDropMm / 1000;
  const pack = p.car.packaging;
  if (!(drop > 0) || !pack) return p.car;
  const [x, y, z] = pack.crankFront;
  return { ...p.car, packaging: { ...pack, crankFront: [x, y, Metres(z - drop)] } };
}

/** The parts of the 3D, or null when the build cannot be drawn (assemblyGap). */
export function assemblyInputs(p: CarPerformance): CarInputs | null {
  if (assemblyGap(p)) return null;
  const donor = p.donor;
  const record = gearboxById(donor.gearbox!)!;
  const design = ownBox(p) ? null : designBuild(p.gearboxDesign);
  const gearbox = design ? design.box : buildGearbox(gearboxSpec(record));
  const layout = design ? design.layout : record.layout;
  // A drive the 3D has no place for leaves the donor's own axles: the page says so.
  const designed = p.build.driveline !== null && drawsDrive(p.build, donor, finalDriveInBox(gearbox.spec));
  const recorded = drivelineOf(donor)!.diffOutputs;
  // The axle whose differential sits in the gearbox: of a car that drives both, the front one, and the rear one stays put.
  const axle = recorded.front ? 'front' : 'rear';
  // The halfshafts start where this gearbox behind this engine puts its differential's stubs: another engine or box
  // moves them, as a real swap would. The donor's own engine and box keep its record's joints, and so does a box
  // without a final drive (the E30's): its rear axle stays put and the propshaft reaches the moved gearbox.
  const asMade = p.engine.catalogueId === donor.engine && !p.build.lubrication && ownBox(p);
  const at = { ...lowered(p), drive: donor.drive };
  // The donor whose own gearbox drives both axles (the WRX STI) has its unit right behind the case.
  const unit = donor.drive === 'awd' ? awdCentrePoint(at, p.engine.engine, gearbox.spec) : null;
  const put = designed ? designedDrive(drawnDesignOf(p.build), at, unit) : null;
  const car = put ? { ...at, drive: put.drive } : at;
  const own = put?.joints ?? recorded;
  const joint = asMade || !finalDriveInBox(gearbox.spec) ? recorded[axle]! : transaxleSwapJoint(car, p.engine.engine, gearbox.spec);
  return {
    car,
    engine: p.engine.engine,
    gearbox,
    ...(layout.kind === 'dct' ? { dct: layout.desc } : {}),
    chassis: carChassis(car, CHASSIS_CARS[donor.id]!, { ...own, [axle]: joint }),
    joint,
    ...(put && finalDriveInBox(gearbox.spec) ? { line: put.line } : {}),
    ...(p.build.brakes ? { brakes: { spec: brakesToSpec(p.build.brakes.design), options: [], unverified: [] } } : {}),
  };
}

/** What the 3D draws of the build's drive: where it stands and what it is, not how strong its clutches are. */
function driveKey(p: CarPerformance): unknown {
  if (!p.build.driveline) return null;
  const { drive, joints, line } = designedDrive(drawnDesignOf(p.build), p.donor, null);
  if (!line) return [drive, joints];
  const { driveline, ...drawn } = line;
  return [drive, joints, drawn, driveline[line.far]!.shaft?.tubeOuterMm, driveline.link?.kind === 'centre' && driveline.link.centre.lock];
}

/** Whether the 3D shows the drive the build has: a rotary engine leaves the donor as made, and see drawsDrive. */
export const drawsBuildDrive = (p: CarPerformance): boolean =>
  !p.build.driveline || (!p.engine.engine.isRotary && drawsDrive(p.build, p.donor, finalDriveInBox(ownBox(p) ? gearboxSpec(gearboxById(p.donor.gearbox!)!) : designBuild(p.gearboxDesign).box.spec)));

/** Whether the 3D shows the build's brakes: a drum has no place in the car's wheels yet. */
export const drawsBuildBrakes = ({ build: { brakes } }: Pick<CarPerformance, 'build'>): boolean => !brakes || (brakes.design.brakeF === 'disc' && brakes.design.brakeR === 'disc');

/** What the 3D draws of a build: the donor, the engine's spec, the gearbox's teeth, the brakes, and where the mass and tyres
 *  put the body on its wheels. */
export function assemblyKey(p: CarPerformance): string {
  return JSON.stringify([p.donor.id, p.engine.spec, ownBox(p) ? 'own' : gearboxGeometryKey(p.gearboxDesign), p.car.tyre, p.car.body, p.car.massKg, driveKey(p), p.build.brakes && brakeModelKey(p.build.brakes.design)]);
}

/**
 * What the drive draws of a build (src/ui/car/section.ts): what this page draws, so a swapped engine or box moves the
 * gearbox and the halfshafts' inner joints there too, keyed by assemblyKey. A rotary engine is not drawn in a car yet:
 * the donor stands there as made, and the drive's caption says so.
 */
export function driveAssembly(p: CarPerformance): DriveAssembly {
  if (p.engine.engine.isRotary) return { key: `${p.donor.id}|as-made`, inputs: () => carInputs(p.donor.id), driveline: null };
  const { driveline } = p.build;
  return { key: assemblyKey(p), inputs: () => assemblyInputs(p)!, driveline: driveline && drawsBuildDrive(p) ? { name: drivelineName(driveline), target: drivelineDrill(p) } : null };
}

/** What the drive mode puts on the stage for a build. */
export interface DriveAssembly {
  key: string;
  inputs: () => CarInputs;
  /** A drive the 3D shows and the donor never had, for the cards of its parts: its name, and where they lead. The key
   *  does not tell two such drives apart that look alike, so the target belongs to the showing and not to the model. */
  driveline: { name: string; target: SystemTarget } | null;
}
