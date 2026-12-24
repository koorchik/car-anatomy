// One axle as the chassis reads it: both wheels' numbers at a pair of travels (q_L, q_R), whatever holds the wheels.
// Conventions are at the top of kinematics.ts. This module solves the tables; axle-tables.ts reads them.
//
// An independent axle is two mirrored corners: each wheel's numbers depend on its own travel only, read from the
// corner's table (buildAxle), and its slopes per metre of the other wheel's travel (`…Cross`) are zero. A twist beam
// or a solid axle carries both wheels on one part, so each wheel's numbers depend on both travels: those are read from
// a grid over (q_L, q_R) with bilinear interpolation, solved once by beam-kinematics.ts or solid-kinematics.ts from
// node to node. Everything is in the car's frame: the right wheel's lateral positions and slopes are negative, as
// Axle.sample gives them.
//
// Two slopes are not in the tables of the axle modules and come from differences of the stored positions on the grid
// (second order, central inside, one-sided at the ends): tanβ_WC = dW_y/dq of the wheel centre, which carries the
// unsprung mass's own side force into the links, and the anti-roll bar's motion ratio, the rise of its drop link per
// metre of travel. The link rises with its point on the knuckle (or the arm, or the axle): the drop link is taken as
// upright and short against the bar's arm (SwayBarSpec).

import type { Metres } from '../shared/units.ts';
import type {
  AnyAxleLinkage, AxleSpec, CornerLinkage, PivotLinkage, SolidAxleLinkage, SwayBarSpec, TwistBeamLinkage, Vec3,
} from './spec.ts';
import { Axle, type Side } from './kinematics.ts';
import { POSE_SIZE, type CornerSolver } from './solve.ts';
import { TwistBeamAxle, newBeamSample } from './beam-kinematics.ts';
import { SolidAxle, newSolidSample } from './solid-kinematics.ts';
import { TwistBeamSolver } from './solve-twist-beam.ts';
import { mirrorY, scale, sub, unit, dot, cross } from './vec.ts';
import { AxleTables, FIELDS, NF, type Field } from './axle-tables.ts';

export { newWheelSample, type ChassisAxleCore, type WheelSample } from './axle-tables.ts';

/** Per-field tables to rows of NF numbers per node (FIELDS order), so a sample reads one contiguous run per node. */
function pack(t: Record<Field, Float64Array>, nodes: number): Float64Array {
  const rows = new Float64Array(nodes * NF);
  for (let f = 0; f < NF; f++) {
    const a = t[FIELDS[f]!];
    for (let k = 0; k < nodes; k++) rows[k * NF + f] = a[k]!;
  }
  return rows;
}

/** Grid step of a beam axle's (q_L, q_R) table, m. Its slopes vary slowly, and a node costs a least-squares solve on a
 *  solid axle. @source suspension/numerics */
export const BEAM_GRID_STEP_M = 0.005;

/** d/dx of samples `f` on a uniform grid of step h, at index i of n (stride `s` between neighbours). */
function slopeAt(f: Float64Array, i: number, n: number, h: number, base: number, s: number): number {
  if (n < 2) return 0;
  if (n === 2) return (f[base + s]! - f[base]!) / h;
  if (i === 0) return (-3 * f[base]! + 4 * f[base + s]! - f[base + 2 * s]!) / (2 * h);
  if (i === n - 1) return (3 * f[base + i * s]! - 4 * f[base + (i - 1) * s]! + f[base + (i - 2) * s]!) / (2 * h);
  return (f[base + (i + 1) * s]! - f[base + (i - 1) * s]!) / (2 * h);
}

/** A point rigid with the knuckle, a wishbone or a rod of an independent corner: where it is for a solved pose. */
type CornerPoint = (pose: Float64Array, out: Float64Array) => void;

function cornerPoint(spec: AxleSpec<CornerLinkage | PivotLinkage>, solver: CornerSolver, k: Vec3, on: string | undefined): CornerPoint {
  if (!on) return (pose, out) => solver.carrierPoint(pose, k, out);
  const link = spec.linkage;
  const wishbones = link.kind === 'links' ? link.wishbones : [];
  const rods = link.kind === 'links' ? link.rods : [];
  const arm = wishbones.find((w) => w.id === on);
  if (arm) {
    // Rigid with the arm: it turns about its pivot axis by the angle its ball joint has turned (as Axle.element does).
    const axis = unit(sub(arm.rear, arm.front));
    const r = sub(arm.ball, arm.front);
    const r0 = sub(r, scale(axis, dot(r, axis)));
    const q = sub(k, arm.front);
    const axq = cross(axis, q);
    const aq = dot(axis, q);
    const B = new Float64Array(3);
    return (pose, out) => {
      solver.carrierPoint(pose, arm.ball, B);
      const r1 = sub([B[0]!, B[1]!, B[2]!], arm.front);
      const r1p = sub(r1, scale(axis, dot(r1, axis)));
      const phi = Math.atan2(dot(axis, cross(r0, r1p)), dot(r0, r1p));
      const c = Math.cos(phi);
      const sn = Math.sin(phi);
      for (let i = 0; i < 3; i++) out[i] = arm.front[i]! + q[i]! * c + axq[i]! * sn + axis[i]! * aq * (1 - c);
    };
  }
  const rod = rods.find((r) => r.id === on);
  if (!rod) throw new Error(`The anti-roll bar sits on a link the corner lacks: ${on}`);
  const d = sub(rod.knuckle, rod.body);
  const along = dot(sub(k, rod.body), d) / dot(d, d);
  const K = new Float64Array(3);
  return (pose, out) => {
    solver.point(pose, rod.knuckle, K);
    for (let i = 0; i < 3; i++) out[i] = rod.body[i]! + along * (K[i]! - rod.body[i]!);
  };
}

/** One axle of a chassis solved from its description: the tables, and the corner behind them. */
export class ChassisAxle extends AxleTables {
  /**
   * With `windowM` the tables cover only ±windowM of travel around design, on the same grid steps (the nodes of a beam
   * are the full grid's own, a corner's are as long as the full table's at the usual 2 mm), so everything read at
   * design matches the full tables while the axle costs a handful of solves: the designer's quick estimates
   * (evaluate-chassis.ts). Past the window the tables extrapolate linearly, as past the end stops. `stepM` is a corner's
   * own grid step (Axle); a beam keeps its grid.
   */
  constructor(spec: AxleSpec<AnyAxleLinkage>, bar: SwayBarSpec | null, options: { windowM?: Metres; stepM?: Metres } = {}) {
    const link = spec.linkage;
    const w = options.windowM;
    const travel = w === undefined ? spec.travel : { droopM: Math.min(w, spec.travel.droopM), bumpM: Math.min(w, spec.travel.bumpM) };
    if (link.kind === 'twist-beam' || link.kind === 'solid') {
      const { droopM, bumpM } = travel;
      const h = BEAM_GRID_STEP_M;
      const down = Math.ceil(droopM / h - 1e-9);
      const up = Math.ceil(bumpM / h - 1e-9);
      const travel0 = -down * h;
      const n = down + up + 1;
      const tables = buildBeam(spec as AxleSpec<TwistBeamLinkage | SolidAxleLinkage>, bar, travel0, h, n, down);
      super({ spec, bar, kind: 'beam', travel0, step: h, n, left: pack(tables.left, n * n), right: pack(tables.right, n * n) });
    } else {
      const corner = new Axle({ ...spec, travel } as AxleSpec<CornerLinkage | PivotLinkage>, { stepM: options.stepM });
      const { travel0, step, n } = corner.table;
      super({ spec, bar, kind: 'corner', travel0, step, n, left: pack(buildCorner(corner, bar), n), right: null }, corner);
    }
  }
}

/** The left corner's table with the chassis's extra slopes, on the corner's own grid. */
function buildCorner(axle: Axle<CornerLinkage | PivotLinkage>, bar: SwayBarSpec | null): Record<Field, Float64Array> {
  const t = axle.table;
  const n = t.n;
  const out = {} as Record<Field, Float64Array>;
  for (const f of FIELDS) out[f] = new Float64Array(n);
  const copied = [
    'camber', 'toe', 'contactX', 'contactY', 'contactZ', 'wheelX', 'wheelY', 'wheelZ', 'springLen', 'damperLen',
    'mrSpring', 'mrDamper', 'tanBeta', 'tanThetaCP', 'tanThetaWC', 'tanThetaKP', 'camberGain', 'rcHeight',
  ] as const;
  for (const f of copied) out[f].set(t.fields[f]);
  for (let i = 0; i < n; i++) out.tanBetaWC[i] = slopeAt(out.wheelY, i, n, t.step, 0, 1);
  if (bar) {
    const point = cornerPoint(axle.spec, axle.solver, bar.link, bar.on);
    const p = new Float64Array(3);
    const design = new Float64Array(POSE_SIZE);
    axle.solvePose(0 as Metres, 0 as Metres, null, design);
    point(design, p);
    const z0 = p[2]!;
    for (let i = 0; i < n; i++) {
      point(t.pose.subarray(POSE_SIZE * i, POSE_SIZE * (i + 1)), p);
      out.barZ[i] = p[2]! - z0;
    }
    for (let i = 0; i < n; i++) out.mrBar[i] = slopeAt(out.barZ, i, n, t.step, 0, 1);
  }
  return out;
}

/** The (q_L, q_R) grid of a twist beam or a solid axle: both wheels per node. Node (i, j) is solved from a solved
 *  neighbour: first along q_L with q_R = 0, then out along q_R from each of those. */
function buildBeam(
  spec: AxleSpec<TwistBeamLinkage | SolidAxleLinkage>,
  bar: SwayBarSpec | null,
  travel0: number,
  h: number,
  n: number,
  zero: number,
): { left: Record<Field, Float64Array>; right: Record<Field, Float64Array> } {
  const nodes = n * n;
  const left = {} as Record<Field, Float64Array>;
  const right = {} as Record<Field, Float64Array>;
  for (const f of FIELDS) {
    left[f] = new Float64Array(nodes);
    right[f] = new Float64Array(nodes);
  }
  const twist = spec.linkage.kind === 'twist-beam';
  const beam = twist ? new TwistBeamAxle(spec as AxleSpec<TwistBeamLinkage>) : null;
  const solid = twist ? null : new SolidAxle(spec as AxleSpec<SolidAxleLinkage>);
  const rest = (): Float64Array => (beam ? TwistBeamSolver.rest() : solid!.rest());
  const solve = (state: Float64Array, zL: number, zR: number): void => {
    if (beam) beam.solve(state, zL as Metres, zR as Metres);
    else solid!.solve(state, zL as Metres, zR as Metres);
  };
  const beamSample = newBeamSample();
  const solidSample = newSolidSample();
  const pose = new Float64Array(POSE_SIZE);
  const p = new Float64Array(3);
  const links: readonly [Vec3, Vec3] | null = bar ? [bar.link, mirrorY(bar.link)] : null;
  const linkZ = (state: Float64Array, side: Side): number => {
    if (!links) return 0;
    if (beam) {
      beam.solver.pose(state, side, pose);
      beam.solver.point(pose, links[0], p);
    } else {
      solid!.solver.point(state, links[side === 'left' ? 0 : 1], p);
    }
    return p[2]!;
  };
  const record = (state: Float64Array, k: number): void => {
    for (const side of ['left', 'right'] as const) {
      const into = side === 'left' ? left : right;
      if (beam) {
        beam.measure(state, side, beamSample);
        for (const f of BEAM_FIELDS) into[f][k] = beamSample[f];
        into.beamTwist[k] = beamSample.beamTwist;
        into.twistRate[k] = beamSample.twistRate;
        into.tanThetaKP[k] = beamSample.tanThetaKP;
        into.tanThetaKPCross[k] = beamSample.tanThetaKPCross;
      } else {
        solid!.measure(state, side, solidSample);
        for (const f of BEAM_FIELDS) into[f][k] = solidSample[f];
        // A solid axle's tanθ_CP already follows the axle's own point at the contact patch (solid-kinematics.ts).
        into.tanThetaKP[k] = solidSample.tanThetaCP;
        into.tanThetaKPCross[k] = solidSample.tanThetaCPCross;
      }
      into.barZ[k] = linkZ(state, side);
    }
  };
  const row = new Float64Array(rest().length * n);
  const size = rest().length;
  // Along q_L at q_R = 0.
  const start = rest();
  solve(start, 0, 0);
  row.set(start, size * zero);
  record(start, zero + n * zero);
  const s = new Float64Array(size);
  for (const dir of [1, -1]) {
    s.set(start);
    for (let i = zero + dir; i >= 0 && i < n; i += dir) {
      solve(s, travel0 + i * h, 0);
      row.set(s, size * i);
      record(s, i + n * zero);
    }
  }
  // Out along q_R from each.
  for (let i = 0; i < n; i++) {
    for (const dir of [1, -1]) {
      s.set(row.subarray(size * i, size * (i + 1)));
      for (let j = zero + dir; j >= 0 && j < n; j += dir) {
        solve(s, travel0 + i * h, travel0 + j * h);
        record(s, i + n * j);
      }
    }
  }
  // Bar link heights from design, and the slopes by differences along each axis.
  for (const into of [left, right]) {
    const z0 = into.barZ[zero + n * zero]!;
    for (let k = 0; k < nodes; k++) into.barZ[k]! -= z0;
  }
  for (const [into, own] of [[left, 'L'], [right, 'R']] as const) {
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = i + n * j;
        // Along q_L (stride 1) and along q_R (stride n).
        const dL = (f: Float64Array): number => slopeAt(f, i, n, h, n * j, 1);
        const dR = (f: Float64Array): number => slopeAt(f, j, n, h, i, n);
        const ownD = own === 'L' ? dL : dR;
        const otherD = own === 'L' ? dR : dL;
        into.tanBetaWC[k] = ownD(into.wheelY);
        into.tanBetaWCCross[k] = otherD(into.wheelY);
        if (bar) {
          into.mrBar[k] = ownD(into.barZ);
          into.mrBarCross[k] = otherD(into.barZ);
        }
      }
    }
  }
  return { left, right };
}

/** Fields a beam or solid sample shares with WheelSample (the axle modules' names). */
const BEAM_FIELDS = [
  'camber', 'toe', 'contactX', 'contactY', 'contactZ', 'wheelX', 'wheelY', 'wheelZ', 'springLen', 'damperLen',
  'mrSpring', 'mrDamper', 'tanBeta', 'tanThetaCP', 'tanThetaWC', 'camberGain', 'mrSpringCross', 'mrDamperCross',
  'tanBetaCross', 'tanThetaCPCross', 'tanThetaWCCross', 'camberGainCross', 'rcHeight',
] as const;
