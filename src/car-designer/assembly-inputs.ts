// What the 3D of a build is made from (stage C5): the same CarAssembly as the overview's, with the build's units in the
// donor. The engine is the build's own (its sump and oil included), the gearbox the design the gearbox model drove (so
// another box, a final drive or an ideal box shows its own teeth), and the chassis the donor's under the build's mass,
// weight split and tyres. An engine with a shallower pan (a dry sump) sits as much lower as the figures put it
// (EngineFit.crankDropMm), its gearbox and halfshaft joints with it. A suspension from the suspension designer or another
// car is not drawn yet: the figures take it, the 3D keeps the donor's axles and the page says so. Neither are other driven
// axles than the donor's (CarBuild.driveline).
//
// assemblyKey says what the 3D draws of a build, so the page rebuilds it only when that changed.

import { CHASSIS_CARS } from '../data/chassis.ts';
import { gearboxById } from '../data/gearboxes.ts';
import { gearboxSpec } from '../drivetrain/catalogue.ts';
import { buildGearbox } from '../drivetrain/topology.ts';
import { designBuild, geometryKey as gearboxGeometryKey } from '../gearbox-designer/to-spec.ts';
import { carInputs, drivelineOf, finalDriveInBox, missingForAssembly, type CarInputs } from '../scene/car/assembly.ts';
import { carChassis } from '../suspension/car-chassis.ts';
import type { CarRecord } from '../vehicle/car.ts';
import { transaxleSwapJoint } from '../vehicle/gearbox-place.ts';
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
  return { ...p.car, packaging: { ...pack, crankFront: [x, y, z - drop] } };
}

/** The parts of the 3D, or null when the build cannot be drawn (assemblyGap). */
export function assemblyInputs(p: CarPerformance): CarInputs | null {
  if (assemblyGap(p)) return null;
  const donor = p.donor;
  const record = gearboxById(donor.gearbox!)!;
  const design = ownBox(p) ? null : designBuild(p.gearboxDesign);
  const gearbox = design ? design.box : buildGearbox(gearboxSpec(record));
  const layout = design ? design.layout : record.layout;
  const own = drivelineOf(donor)!.diffOutputs;
  // The axle whose differential sits in the gearbox: of a car that drives both, the front one, and the rear one stays put.
  const axle = own.front ? 'front' : 'rear';
  // The halfshafts start where this gearbox behind this engine puts its differential's stubs: another engine or box
  // moves them, as a real swap would. The donor's own engine and box keep its record's joints, and so does a box
  // without a final drive (the E30's): its rear axle stays put and the propshaft reaches the moved gearbox.
  const asMade = p.engine.catalogueId === donor.engine && !p.build.lubrication && ownBox(p);
  // The donor's own driven axles are drawn, whatever the build drives: the page says so.
  const car = { ...lowered(p), drive: donor.drive };
  const joint = asMade || !finalDriveInBox(gearbox.spec) ? own[axle]! : transaxleSwapJoint(car, p.engine.engine, gearbox.spec);
  return {
    car,
    engine: p.engine.engine,
    gearbox,
    ...(layout.kind === 'dct' ? { dct: layout.desc } : {}),
    chassis: carChassis(car, CHASSIS_CARS[donor.id]!, { ...own, [axle]: joint }),
    joint,
  };
}

/** What the 3D draws of a build: the donor, the engine's spec, the gearbox's teeth, and where the mass and tyres put the
 *  body on its wheels. */
export function assemblyKey(p: CarPerformance): string {
  return JSON.stringify([p.donor.id, p.engine.spec, ownBox(p) ? 'own' : gearboxGeometryKey(p.gearboxDesign), p.car.tyre, p.car.body, p.car.massKg]);
}

/**
 * What the drive draws of a build (src/ui/car/section.ts): what this page draws, so a swapped engine or box moves the
 * gearbox and the halfshafts' inner joints there too, keyed by assemblyKey. A rotary engine is not drawn in a car yet:
 * the donor stands there as made, and the drive's caption says so.
 */
export function driveAssembly(p: CarPerformance): { key: string; inputs: () => CarInputs } {
  if (p.engine.engine.isRotary) return { key: `${p.donor.id}|as-made`, inputs: () => carInputs(p.donor.id) };
  return { key: assemblyKey(p), inputs: () => assemblyInputs(p)! };
}
