// Where a gearbox sits in a car (stage K6a-3d): bolted to the back of the engine's block with its input shaft on the
// crank axis, so the gearbox frame is the engine frame moved along the crank (gearboxes plan, «3D»: the whole car puts
// the gearbox behind the flywheel without any other transformation). From here the halfshafts of a transaxle start:
// DriveCar.diffOutputs holds the left inner joint this gives, and the suspension builds its halfshafts from it.
//
// Gearbox frame (layouts/transaxle.ts): x, y from the input axis as the engine frame's, z in mm behind the case's
// front face. Its bellhousing face, `bellhousing` in that z, meets the block's back face: the end of the crankcase in
// packaging.ts (CRANK_END_BORES past kinematics' zMin), where the flywheel starts. Car frame: front-axle frame, metres.
// This module reads packaging.ts, which brings three.js along, so the audio thread never imports it.

import type { Engine } from '../engine/kinematics.ts';
import { dctFrame } from '../drivetrain/layouts/dct.ts';
import { transaxleFrame, type GearboxPoint } from '../drivetrain/layouts/transaxle.ts';
import type { GearboxSpec } from '../drivetrain/spec.ts';
import { M_PER_MM, Metres, Millimetres, type Along } from '../shared/units.ts';
import { carPoint, type CarPoint, type CarRecord, type Vec3 } from './car.ts';
import { carToEngine } from './mount.ts';
import { CRANK_END_BORES, crankFrontZMm, engineToCar } from './packaging.ts';

/** The block's back face on the crank axis, engine-frame Z in mm: where a bellhousing bolts on. */
export const blockBackZMm = (engine: Engine): Millimetres => Millimetres(engine.zMin - CRANK_END_BORES * engine.spec.bore);

/** Engine-frame Z (mm) of a gearbox z (mm behind its front face) whose bellhousing face is at `bellhousing`. */
const engineZ = (engine: Engine, bellhousing: Millimetres, z: number): number => blockBackZMm(engine) - (z - bellhousing);

/**
 * The bellhousing face and the default stubs of a box with its final drive inside: a transaxle's (transaxleFrame) or a
 * dual-clutch box's (dctFrame), whose 3D draws them at the same places.
 * @source gearboxes/gearbox-place
 */
export function boxFrame(spec: GearboxSpec): { bellhousing: Millimetres; stubs: [GearboxPoint, GearboxPoint] } {
  const { bellhousing, stubs } = spec.kind === 'dct' ? dctFrame(spec) : transaxleFrame(spec);
  return { bellhousing: Millimetres(bellhousing), stubs };
}

/** A gearbox-frame point in the car frame. @source gearboxes/gearbox-place */
export function gearboxToCar(car: CarRecord, engine: Engine, bellhousing: Millimetres): (p: GearboxPoint) => CarPoint {
  if (!car.packaging) throw new Error(`${car.id} has no packaging yet`);
  const at = car.packaging.crankFront;
  const front = crankFrontZMm(engine);
  return ([x, y, z]) => {
    const q = engineToCar(car.mount, [x * M_PER_MM, y * M_PER_MM, (engineZ(engine, bellhousing, z) - front) * M_PER_MM]);
    return [Metres(q[0] + at[0]), Metres(q[1] + at[1]), Metres(q[2] + at[2])];
  };
}

/** A car-frame point in the gearbox frame: the inverse of gearboxToCar. */
export function carToGearbox(car: CarRecord, engine: Engine, bellhousing: Millimetres): (p: CarPoint) => GearboxPoint {
  if (!car.packaging) throw new Error(`${car.id} has no packaging yet`);
  const at = car.packaging.crankFront;
  const front = crankFrontZMm(engine);
  const v = { x: 0, y: 0, z: 0 };
  return (p) => {
    carToEngine(car.mount, p[0] - at[0], p[1] - at[1], p[2] - at[2], v);
    const zEngine = v.z / M_PER_MM + front;
    return [v.x / M_PER_MM, v.y / M_PER_MM, blockBackZMm(engine) - zEngine + bellhousing];
  };
}

/**
 * The left halfshaft's inner joint of a transaxle (or a dual-clutch box, its final drive inside too) in a car: the end of the differential's stub on the car's left
 * (y > 0), as the gearbox's layout places it. DriveCar.diffOutputs stores it; the right joint mirrors it in y, so the
 * right stub reaches across to there (the Civic's intermediate shaft).
 * @source gearboxes/gearbox-place
 */
export function transaxleDiffOutput(car: CarRecord, engine: Engine, spec: GearboxSpec): CarPoint {
  const frame = boxFrame(spec);
  const toCar = gearboxToCar(car, engine, frame.bellhousing);
  const [a, b] = frame.stubs.map(toCar) as [CarPoint, CarPoint];
  return a[1] >= b[1] ? a : b;
}

/**
 * The left inner joint for a transaxle another engine put in a car (the car builder's swaps): transaxleDiffOutput's,
 * but at least as far out as the right stub's end. The right joint mirrors the left one, and an engine much shorter
 * than the car's own (a single in the Civic) moves the differential so far toward the right that the mirror of its
 * left stub would lie inside its case; the right stub then sets the track of the joints, and the left halfshaft reaches
 * in to its stub as the Civic's intermediate shaft does on the right.
 */
export function transaxleSwapJoint(car: CarRecord, engine: Engine, spec: GearboxSpec): CarPoint {
  const frame = boxFrame(spec);
  const toCar = gearboxToCar(car, engine, frame.bellhousing);
  const [a, b] = frame.stubs.map(toCar) as [CarPoint, CarPoint];
  const [left, right] = a[1] >= b[1] ? [a, b] : [b, a];
  return [left[0], Metres(Math.max(left[1], -right[1])), left[2]];
}

/**
 * The stub ends a transaxle's 3D draws in a car: the left inner joint (DriveCar.diffOutputs) and its mirror in y, in
 * the gearbox frame and in the order of transaxleFrame().stubs, for TransaxleModel's `stubs`.
 */
export function transaxleStubs(car: CarRecord, engine: Engine, spec: GearboxSpec, left: Vec3 & Along<'front-axle'>): [GearboxPoint, GearboxPoint] {
  const frame = boxFrame(spec);
  const toCar = gearboxToCar(car, engine, frame.bellhousing);
  const toBox = carToGearbox(car, engine, frame.bellhousing);
  const at = carPoint(Metres(left[0]), Metres(left[1]), Metres(left[2]));
  const mirrored = carPoint(Metres(left[0]), Metres(-left[1]), Metres(left[2]));
  const leftFirst = toCar(frame.stubs[0])[1] >= toCar(frame.stubs[1])[1];
  return leftFirst ? [toBox(at), toBox(mirrored)] : [toBox(mirrored), toBox(at)];
}
