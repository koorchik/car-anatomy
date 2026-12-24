// Any propshaft of the site as a chain of straight shafts with a universal joint at each bend (stage V6a), for the 3D of
// a whole driveline and its tests: the points of the car's record (DrivelineGeometry.propshaft, from what drives the
// shaft to the pinion flange) and the shaft's make-up (PropshaftDef) give where the joints stand, and cardan.ts how each
// shaft turns. A two-joint shaft with a centre bearing is propshaft-pose.ts's layout, the BMW M3 E30's, taken as it is;
// the others are the same estimates with a joint at each end.
//
//   0 joints  a shaft inside the gearbox, stiff from end to end (the WRX STI's front pinion shaft)
//   2 joints  one tube, a joint at each end (the Land Cruiser's), or with a centre bearing the E30's
//   3 joints  two tubes on a centre bearing, joints at both ends and behind the bearing (the WRX STI's rear one)
//   4 joints  three tubes on two centre bearings, a joint behind each and at both ends (the Focus RS's)
//
// The joints' second yokes stand in one plane with the first, as a shaft is assembled. With three joints whose bends do
// not cancel, the pinion turns a little unevenly, as it does on the car.
//
// No DOM: the 3D and the tests share it.

import type { Radians } from '../shared/units.ts';
import { across, axisAngle, jointChain, rotate, unitBetween, yokeAngle, type Vec3 } from './cardan.ts';
import type { PropshaftDef } from './drive-car.ts';
import { JOINT_BEHIND_BEARING_M, propshaftLayout, REAR_JOINT_AHEAD_M } from './propshaft-pose.ts';

export interface ShaftChain {
  /** The two ends, as the record gives them: where the drive comes in and the pinion's flange. */
  start: Vec3;
  end: Vec3;
  /** Middles of the joints, in order. */
  joints: Vec3[];
  /** Unit axis of each shaft in the direction the chain runs: joints.length + 1 of them, the last the pinion's. */
  axes: Vec3[];
  /** Bend of each joint, rad. */
  angles: Radians[];
  /** Each shaft's zero angle: a direction across its axis, as near to straight up as the axis allows. */
  refs: Vec3[];
  /** Middle of the centre bearing, the first of two in a three-piece shaft; null without one. */
  bearing: Vec3 | null;
  /** Middles of all the centre bearings, in order. */
  bearings: Vec3[];
  /** The chain starts with a rubber flex disc. */
  flex: boolean;
}

const UP: Vec3 = [0, 0, 1];
const add = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];

function chainOf(start: Vec3, end: Vec3, joints: Vec3[], first: Vec3, last: Vec3, bearings: Vec3[], flex: boolean): ShaftChain {
  const axes = joints.length === 0 ? [unitBetween(start, end)] : [first, ...joints.slice(1).map((j, k) => unitBetween(joints[k]!, j)), last];
  return { start, end, joints, axes, angles: axes.slice(1).map((a, k) => axisAngle(axes[k]!, a)), refs: axes.map((a) => across(a, UP)), bearing: bearings[0] ?? null, bearings, flex };
}

/**
 * The chain along a record's points. `into` is the unit axis of the shaft that drives it, `out` the pinion's, both in the
 * direction the chain runs; `firstJointM` is how far past the first point the first joint stands (the housing the shaft
 * comes out of).
 */
export function shaftChain(points: readonly Vec3[], def: Pick<PropshaftDef, 'ujoints' | 'couplingNmPerRad'>, into: Vec3, out: Vec3, firstJointM = REAR_JOINT_AHEAD_M): ShaftChain {
  if (points.length < 2 || points.length > 4) throw new Error(`propshaft: ${points.length} points; one to three shafts are drawn`);
  const start = points[0]!;
  const end = points.at(-1)!;
  const flex = def.couplingNmPerRad !== null;
  if (def.ujoints === 0) return chainOf(start, end, [], into, out, [], flex);
  if (points.length === 3 && def.ujoints === 2) {
    const l = propshaftLayout(points);
    return { start, end, joints: [l.centreJoint, l.rearJoint], axes: [...l.axes], angles: [...l.angles], refs: [...l.refs], bearing: l.bearing, bearings: [l.bearing], flex };
  }
  if (def.ujoints !== points.length) throw new Error(`propshaft: ${def.ujoints} joints on ${points.length} points`);
  const first = add(start, into, firstJointM);
  const last = add(end, out, -REAR_JOINT_AHEAD_M);
  const bearings = points.slice(1, -1);
  // Each tube ends in a bearing with the next joint just behind it; the last tube hangs between two joints.
  const joints = [first];
  for (const bearing of bearings) joints.push(add(bearing, unitBetween(joints.at(-1)!, bearing), JOINT_BEHIND_BEARING_M));
  return chainOf(start, end, [...joints, last], into, out, bearings, flex);
}

/** What the 3D sets each frame: each shaft's angle about its axis from its ref, rad, and each joint's cross by its two arms. */
export interface ChainPose {
  angles: Radians[];
  crosses: Array<[Vec3, Vec3]>;
}

/** The chain with its first shaft at angle `theta` from its ref. */
export function chainPose(chain: ShaftChain, theta: Radians): ChainPose {
  const { axes, refs } = chain;
  const shafts = jointChain(axes, [], rotate(refs[0]!, axes[0]!, theta));
  return {
    angles: shafts.map((s, k) => (k === 0 ? theta : yokeAngle(s.pins, axes[k]!, refs[k]!))),
    crosses: shafts.slice(1).map((s, k): [Vec3, Vec3] => [shafts[k]!.pins, s.pins]),
  };
}
