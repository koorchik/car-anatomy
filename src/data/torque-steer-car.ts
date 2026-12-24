// The front axle of a car for the torque-steer scene (stage V8a), from the site's own records: the kingpin axis, the
// steer per metre of rack and the outer joint's height by the wheel's travel from the suspension section's axle, the
// halfshaft and the inner joint from the drivetrain's record, and the differential's right output from the gearbox where
// it stands in the car. The outer joint is where the drivetrain section draws it, on the wheel's axis: its height over
// the travel is what bends it. A module of its own: it brings the suspension catalogue and three.js (gearbox-place.ts),
// so the scene fetches it when it is first opened.

import type { SteerAxle } from '../drive-layout/torque-steer.ts';
import { gearboxSpec } from '../drivetrain/catalogue.ts';
import type { DrivelineRecords } from '../drivetrain/driveline.ts';
import { buildEngine } from '../engine/kinematics.ts';
import { Metres } from '../shared/units.ts';
import { catalogueChassis } from '../suspension-designer/catalogue.ts';
import { kinematicsOf } from '../suspension/evaluate-steering.ts';
import { CornerSolver } from '../suspension/solve.ts';
import type { AxleSpec } from '../suspension/spec.ts';
import { boxFrame, gearboxToCar } from '../vehicle/gearbox-place.ts';
import { engineById } from './engines.ts';
import { k2ChassisDesign } from './k2-chassis.ts';

/** The wheel's travel the table covers, m: a launch from the lowest nose to the most lifted one, with room. */
const TRAVEL_M = { from: -0.07, to: 0.05, step: 0.005 };

const kept = new Map<string, SteerAxle>();

/** Throws for a car whose front wheels are not driven by a gearbox with its own final drive, or that has no chassis. */
export function steerAxleOf(records: DrivelineRecords): SteerAxle {
  const { car, driveline } = records;
  const hit = kept.get(car.id);
  if (hit) return hit;
  const design = k2ChassisDesign(car.id);
  const inner = driveline.driveline.diffOutputs.front;
  if (!design || !inner || !driveline.front) throw new Error(`${car.id}: the torque-steer scene needs a driven front axle with a chassis`);
  const spec = catalogueChassis(design);
  const axle = spec.front.axle as AxleSpec;
  if (axle.linkage.kind !== 'links') throw new Error(`${car.id}: the torque-steer scene needs an independent front axle on links`);
  const { steering, rate, caster, kpi, trail, kingpinOffset } = kinematicsOf(spec);
  const tieRod = axle.linkage.rods.find((r) => r.steer);
  if (!tieRod || !('sign' in steering)) throw new Error(`${car.id}: the torque-steer scene needs a steered corner`);
  const { halfshaft } = driveline.front;
  const [wheelX, wheelY, wheelZ] = axle.wheelCentre;
  // On the wheel's axis, a halfshaft's length from the inner joint.
  const outerY = inner[1] + halfshaft.lengthM;
  const along = outerY - wheelY;
  const joint = axle.wheelCentre.map((v, i) => v + (along * axle.spinAxis[i]!) / axle.spinAxis[1]) as [number, number, number];
  const solver = new CornerSolver(axle);
  const walk = (dir: 1 | -1, end: number): number[] => {
    const pose = CornerSolver.identity();
    const p = [0, 0, 0];
    const heights: number[] = [];
    for (let k = 0; k <= Math.round(Math.abs(end) / TRAVEL_M.step); k++) {
      const { ok, worst } = solver.solve(pose, dir * k * TRAVEL_M.step, 0, 40);
      if (!ok) throw new Error(`${car.id}: the front corner does not solve at ${dir * k * TRAVEL_M.step} m: ${worst}`);
      solver.point(pose, joint, p);
      heights.push(p[2]!);
    }
    return heights;
  };
  const gearbox = gearboxSpec(records.gearbox);
  const frame = boxFrame(gearbox);
  const toCar = gearboxToCar(car, buildEngine(engineById(car.engine)!), frame.bellhousing);
  const made: SteerAxle = {
    wheelRadiusM: Metres(wheelZ),
    kingpinOffsetM: kingpinOffset,
    axisCos: 1 / Math.hypot(1, Math.tan(caster), Math.tan(kpi)),
    steerPerRackM: Metres(rate),
    outerY: Metres(outerY),
    outerZ: { fromM: Metres(TRAVEL_M.from), stepM: Metres(TRAVEL_M.step), z: [...walk(-1, TRAVEL_M.from).reverse(), ...walk(1, TRAVEL_M.to).slice(1)] },
    innerX: inner[0],
    innerZ: inner[2],
    rightOutputY: Metres(Math.min(...frame.stubs.map((s) => toCar(s)[1]))),
    halfshaft,
    picture: {
      rackEnd: tieRod.body,
      knuckle: tieRod.knuckle,
      // The axis leans back by the caster and in by the inclination; it meets the road the trail ahead of the contact.
      axisAt: [wheelX + trail - wheelZ * Math.tan(caster), wheelY - kingpinOffset, wheelZ],
      axisUp: [-Math.tan(caster), -Math.tan(kpi), 1],
      sign: steering.sign,
    },
  };
  kept.set(car.id, made);
  return made;
}
