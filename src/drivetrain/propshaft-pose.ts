// Where the parts of a two-piece propshaft sit and how each turns (stage K6b, demonstration 17): the pose the 3D
// draws, from the car's driveline points (DriveCar.driveline.propshaft: gearbox output flange, centre bearing,
// pinion flange) and the universal joints' kinematics of cardan.ts.
//
// The layout is the BMW M3 E30's, as its parts catalogue shows it (src/data/drive-cars/bmw-m3-e30.ts): a rubber flex
// disc on the gearbox output, the front tube with its slip spline and the centre bearing, a universal joint just
// behind the bearing, the rear tube, and a second universal joint at the pinion flange. The flex disc and the
// centering sleeve keep the front tube on the gearbox's axis, so the first joint bends between the front and the
// rear tube and the second between the rear tube and the pinion. The pinion's axis is taken parallel to the gearbox
// output's: the Z arrangement, in which two equal joint angles with the rear tube's yokes in one plane cancel
// [estimate: BMW does not publish the angles; it is how a two-joint shaft is laid out, research §13]. Where the
// joints sit along the shaft is an estimate too: JOINT_BEHIND_BEARING_M and REAR_JOINT_AHEAD_M.
//
// No DOM: the 3D and the tests share it, so the test of the joints checks what the visitor sees.

import { Metres, type Radians } from '../shared/units.ts';
import { across, axisAngle, jointChain, rotate, unitBetween, yokeAngle, type Vec3 } from './cardan.ts';

/** The centre joint's middle behind the centre bearing, m [estimate from the parts catalogue's drawing]. @source drivetrains/propshaft-joints */
export const JOINT_BEHIND_BEARING_M = Metres(0.08);
/** The rear joint's middle ahead of the pinion flange, m [estimate]. @source drivetrains/propshaft-joints */
export const REAR_JOINT_AHEAD_M = Metres(0.05);

export interface PropshaftLayout {
  /** In the car's front-axle frame (x forward, y left, z up), m. */
  flange: Vec3;
  bearing: Vec3;
  centreJoint: Vec3;
  rearJoint: Vec3;
  pinionFlange: Vec3;
  /** Unit axes, pointing rearward: the gearbox output with the front tube, the rear tube, the pinion. */
  axes: [Vec3, Vec3, Vec3];
  /** Bend of the centre and the rear joint, rad. */
  angles: [Radians, Radians];
  /** Each shaft's zero angle: a direction across its axis, as near to straight up as the axis allows. */
  refs: [Vec3, Vec3, Vec3];
}

const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const UP: Vec3 = [0, 0, 1];

/** The layout of a propshaft with one centre bearing: gearbox output flange, centre bearing, pinion flange. */
export function propshaftLayout(points: readonly Vec3[]): PropshaftLayout {
  if (points.length !== 3) throw new Error(`propshaft: ${points.length} points; one centre bearing (three points) is drawn`);
  const [flange, bearing, pinionFlange] = points as [Vec3, Vec3, Vec3];
  const front = unitBetween(flange, bearing);
  const centreJoint = add(bearing, front, JOINT_BEHIND_BEARING_M);
  // The pinion parallel to the gearbox output; the rear joint just ahead of its flange, on its axis.
  const pinion = front;
  const rearJoint = add(pinionFlange, pinion, -REAR_JOINT_AHEAD_M);
  const rear = unitBetween(centreJoint, rearJoint);
  const axes: [Vec3, Vec3, Vec3] = [front, rear, pinion];
  return {
    flange,
    bearing,
    centreJoint,
    rearJoint,
    pinionFlange,
    axes,
    angles: [axisAngle(front, rear), axisAngle(rear, pinion)],
    refs: [across(front, UP), across(rear, UP), across(pinion, UP)],
  };
}

/** What the 3D sets each frame: each shaft's angle about its axis from its ref, rad, its speed per unit input speed, and each joint's cross. */
export interface PropshaftPose {
  angles: [Radians, Radians, Radians];
  speeds: [number, number, number];
  /** Each cross's two arms (unit): along the yoke in front of it and the yoke behind it. */
  crosses: [[Vec3, Vec3], [Vec3, Vec3]];
}

/**
 * The shafts with the input (the front tube) at angle `theta` from its ref and the rear tube's second yoke turned by
 * `phase` from its first (0 as assembled). The pinion turns with the input on average; with equal joint angles and
 * the phase 0 it turns exactly with it.
 */
export function propshaftPose(layout: PropshaftLayout, theta: Radians, phase: Radians | 0 = 0): PropshaftPose {
  const { axes, refs } = layout;
  const input = rotate(refs[0], axes[0], theta);
  const chain = jointChain(axes, [0 as Radians, phase as Radians], input);
  const rearYoke = phase ? rotate(chain[1]!.pins, axes[1], phase) : chain[1]!.pins;
  return {
    angles: [theta, yokeAngle(chain[1]!.pins, axes[1], refs[1]), yokeAngle(chain[2]!.pins, axes[2], refs[2])],
    speeds: [1, chain[1]!.omega, chain[2]!.omega],
    crosses: [
      [input, chain[1]!.pins],
      [rearYoke, chain[2]!.pins],
    ],
  };
}

/**
 * The bench of demonstration 17 in its own frame (input along +z, bends in the x–z plane): one joint bent by β, or
 * two in the Z arrangement with the intermediate shaft's second yoke turned by `phase`. Axes for jointChain.
 */
export function benchAxes(beta: Radians, joints: 1 | 2): Vec3[] {
  const u: Vec3 = [0, 0, 1];
  const w: Vec3 = [Math.sin(beta), 0, Math.cos(beta)];
  return joints === 1 ? [u, w] : [u, w, u];
}

/** The bench's shafts at input angle `theta` (its yoke from +x): angle of each from its ref (+x moved across its axis), and speeds. */
export function benchPose(beta: Radians, joints: 1 | 2, phase: Radians, theta: Radians): { angles: Radians[]; speeds: number[]; pins: Vec3[] } {
  const axes = benchAxes(beta, joints);
  const refs = axes.map((a) => across(a, [1, 0, 0]));
  const input = rotate(refs[0]!, axes[0]!, theta);
  const chain = jointChain(axes, [0 as Radians, phase], input);
  return {
    angles: chain.map((c, k) => yokeAngle(c.pins, axes[k]!, refs[k]!)),
    speeds: chain.map((c) => c.omega),
    pins: chain.map((c) => c.pins),
  };
}
