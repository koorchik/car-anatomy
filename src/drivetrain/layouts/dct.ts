// A dual-clutch transmission (stage K13; research §8): two concentric input shafts, each behind its own wet clutch,
// one for the odd speeds and one for the even ones, one or two output shafts with the loose gears and their sleeves,
// a reverse shaft, and the final drive in the same case.
//
// - Clutch K1 joins the clutch basket (the spec's input, which the engine turns through the damper) to the inner,
//   solid input shaft with the odd speeds; K2 joins it to the outer, hollow shaft with the even speeds. A gear is its
//   clutch and its sleeve closed. With the other clutch open, the other shaft is free to turn at another gear's speed:
//   its sleeve can be in already. That is the pre-selection (preselected()), and the shift is a swap of the clutches.
// - A speed whose input gear is another speed's (`shares`) is a shared gear: one input gear meshes two loose gears on
//   two output shafts (VW DQ250's 4/6), or a loose gear and the reverse shaft (DQ250's 1/R). Both meshes then have the
//   input gear's module and helix; the second pair reaches its output shaft through the profile shift of its loose
//   gear, solved here (shiftSumForCentre), never typed in.
// - Reverse: the input gear of a speed drives a gear on the reverse shaft, a second gear on the reverse shaft drives
//   the loose reverse gear on an output shaft. The reverse shaft's axis follows from its two centre distances. Its
//   clutch is the clutch of the speed whose input gear it takes, so which side carries reverse is part of the data.
// - The final drive: with a transverse engine a pinion on each output shaft drives one ring gear on the differential
//   case (DQ250: two final drive ratios in one case), whose axis follows from the two centre distances; with a
//   longitudinal box a crown wheel and pinion, the pinion on the only output shaft or on a pinion shaft that a
//   constant pair from each output shaft turns (Porsche's "rear constant transaxle ratio").
//
// Along the shafts every gear plane and every sleeve takes a slot of its own, front (engine side) to back, in the order
// the description gives (`stack`): no two parts of different planes meet along the shafts, whatever the angles.
//
// dctSpec() expands the description into the core's GearboxSpec. The differential case is the spec's output, so the
// state ratios are overall; dctSpeedRatio() gives a speed's own ratio (input over its output shaft), the figure makers
// publish. No DOM, no text: the audio thread gets the flat core, never this file.

import { Degrees, KilogramSquareMetres, Millimetres, type Newtons, RAD_PER_DEG, RadPerS } from '../../shared/units.ts';
import { WET_PACK } from '../elements.ts';
import { centreDistance, gearGeometry, helixForCentre, shiftSumForCentre } from '../gear-geometry.ts';
import type { Gearbox, StateInfo } from '../topology.ts';
import type { AxisDef, ElementDef, FrictionDef, GearboxSpec, GearDef, GearState, MemberDef, MeshDef, SleevePlace, SynchroDef } from '../spec.ts';
import { ESTIMATED_SYNCHRO } from '../elements.ts';
import { bevelCones, bevelSizes, TRANSAXLE_LAYOUT, type DiffPlace, type GearboxPoint } from './transaxle.ts';

export type DctSpeed = number | 'R';

/** A speed's pair: the input gear on its side's input shaft, the loose gear on an output shaft. */
export interface DctPairDesc {
  teeth: [number, number];
  /** Normal module, mm. */
  module: Millimetres;
  faceWidth: Millimetres;
  /** Index into `outputs` of the shaft carrying the loose gear. */
  output: number;
  /** The input gear is this speed's (same teeth and module): a shared gear. The loose gear's shift is solved. */
  shares?: number;
  /** Profile shift of the input and the loose gear; with `shares` only the input gear's is read (it is the shared one's). */
  shift?: [number, number];
  /** Cones of its synchroniser. Default 1. */
  cones?: 1 | 2 | 3;
}

export interface DctReverseDesc {
  /** The speed whose input gear drives the reverse shaft: its side's clutch carries reverse. */
  shares: number;
  /** Reverse-shaft gear meshing that input gear, reverse-shaft gear meshing the reverse gear, the loose reverse gear. */
  teeth: [number, number, number];
  output: number;
  /** Module and face width of the spur pair from the reverse shaft to the reverse gear. */
  module: Millimetres;
  faceWidth: Millimetres;
  /** Profile shift of that pair's two gears, against undercut: a spur gear of fewer than 17 teeth needs some. */
  shift?: [number, number];
  /** Side of the line from the input axis to the reverse gear's output axis the reverse shaft sits on: +1 to the right. */
  side: 1 | -1;
  cones?: 1 | 2 | 3;
}

/** An output shaft: its direction and distance from the input axis. */
export interface DctOutputDesc {
  centreMm: Millimetres;
  /** Degrees clockwise from +Y seen from the front. */
  deg: Degrees;
}

/** A sleeve between two loose gears on one output shaft, front to back. */
export interface DctSleeveDesc {
  id: string;
  output: number;
  front: DctSpeed | null;
  back: DctSpeed | null;
}

/** One wet clutch: its plates' radii and faces, and the piston's clamp at full pressure. */
export interface DctClutchDesc {
  rIn: Millimetres;
  rOut: Millimetres;
  faces: number;
  clampN: Newtons;
}

export type DctFinalDesc =
  | {
      kind: 'helical';
      /** One pinion per output shaft, in the order of `outputs`, all meshing one ring gear. */
      pinions: number[];
      ring: number;
      module: Millimetres;
      /** One helix for the ring and every pinion, degrees: the centre distances follow from it. */
      helix: Degrees;
      faceWidth: Millimetres;
      /** Side of the line from output 0 to output 1 the differential sits on: +1 to the right. */
      side: 1 | -1;
    }
  | {
      kind: 'bevel';
      teeth: [number, number];
      module: Millimetres;
      faceWidth: Millimetres;
      /** Long and short addendum: the pinion's profile shift, the crown wheel's is its negative. */
      shift: number;
      /** The crown wheel's side of the pinion's axis along X. */
      side: 1 | -1;
      /**
       * A constant pair from each output shaft to the pinion shaft: the teeth on every output shaft and on the pinion
       * shaft. Absent: the pinion sits on the only output shaft.
       */
      transfer?: { teeth: [number, number]; module: Millimetres; helix: Degrees; faceWidth: Millimetres; side: 1 | -1 };
      /**
       * A four-wheel-drive car takes the torque off the output shaft ahead of this pair, for a centre differential or a
       * coupling behind the box: the spec then names the pair (GearboxSpec.finalDrive), so withoutFinalDrive (awd.ts)
       * can take it out. Only with the pinion on the only output shaft. The box itself is the same.
       */
      outputAhead?: boolean;
    };

export interface DctDesc {
  id: string;
  outputs: DctOutputDesc[];
  pressureAngle: Degrees;
  /** Hand of the input shafts' gears; their mates have the other one. */
  inputHand: 'left' | 'right';
  /** First, second, … in order. Odd speeds sit on the inner input shaft behind K1, even ones on the hollow shaft behind K2. */
  speeds: DctPairDesc[];
  reverse: DctReverseDesc;
  sleeves: DctSleeveDesc[];
  sleeveWidth: Millimetres;
  /** Front to back along the shafts: a speed's gear plane (a shared speed sits in the plane of the speed it shares), 'R' for the reverse pair's plane, a sleeve's id. */
  stack: Array<DctSpeed | string>;
  clutches: { odd: DctClutchDesc; even: DctClutchDesc };
  final: DctFinalDesc;
  meshEfficiency: number;
}

/** Spacing along the shafts, mm (layout estimates for the 3D, not data), as in transaxle.ts. @source gearboxes/layout-spacing */
const FRONT_WALL = 12;
/** @source gearboxes/layout-spacing */
const CONE = 9;
/** @source gearboxes/layout-spacing */
const GAP = 4;
/** @source gearboxes/layout-spacing */
const CROWN_CLEAR = 6;
/** A shaft as the layout keeps gears clear of it, mm [estimate]; the 3D draws them no thicker. @source gearboxes/shaft-stiffness */
export const DCT_SHAFT_R = Millimetres(13);
/** The reverse shaft and the pinion shaft reach this far past their gears, mm [estimate]. @source gearboxes/shaft-stiffness */
export const SHAFT_STUB = Millimetres(8);
/** Gear tips keep this far from gears they do not mesh with, mm. */
const TIP_CLEAR = 1;

/** Shafts and clutch hubs for the dynamics [estimates]: steel shafts, the clutch carriers as rings. @source gearboxes/steel */
const STEEL = 7850;
const ringInertia = (w: number, r1: number, r2: number): number => (STEEL * Math.PI * (w / 1000) * ((r2 / 1000) ** 4 - (r1 / 1000) ** 4)) / 2;
/** A clutch's carrier with half its plates, as a steel ring 2 mm thick per face across the plates [estimate]. */
const carrierInertia = (c: DctClutchDesc): number => ringInertia(2 * c.faces, c.rIn, c.rOut) / 2;

/** Wet plates in automatic transmission fluid (WET_PACK) with a Stribeck decay for oil [estimate]. @source gearboxes/stribeck */
const WET_STRIBECK = 5;


export const K1 = 'K1';
export const K2 = 'K2';
export const BASKET = 'input';
export const ODD = 'input-odd';
export const EVEN = 'input-even';
export const REVERSE_SHAFT = 'reverse-shaft';
export const PINION_SHAFT = 'pinion-shaft';
export const DIFF = 'diff';
export const RING = 'final-ring';
export const outputMember = (k: number): string => `output-${k + 1}`;
export const pinionId = (k: number): string => `final-pinion-${k + 1}`;
export const constantId = (k: number): string => `constant-${k + 1}`;
export const TRANSFER = 'transfer';
export const elementId = (speed: DctSpeed): string => `sync-${speed}`;
export const inputGearId = (speed: DctSpeed): string => `in-${speed}`;
export const outputGearId = (speed: DctSpeed): string => `out-${speed}`;
export const looseMember = (speed: DctSpeed): string => `gear-${speed}`;
export const REVERSE_IN = 'reverse-a';
export const REVERSE_OUT = 'reverse-b';

/** The side a forward speed sits on: 0 odd (K1, inner shaft), 1 even (K2, hollow shaft). */
export const sideOf = (speed: number): 0 | 1 => (speed % 2 === 1 ? 0 : 1);
export const clutchOf = (side: 0 | 1): string => (side === 0 ? K1 : K2);
export const shaftOf = (side: 0 | 1): string => (side === 0 ? ODD : EVEN);
/** The side reverse sits on: the side of the speed whose input gear drives the reverse shaft. */
export const reverseSide = (desc: DctDesc): 0 | 1 => sideOf(desc.reverse.shares);

/** The elements closed in a gear: its side's clutch and its sleeve. */
export function gearElements(desc: DctDesc, speed: DctSpeed): string[] {
  const side = speed === 'R' ? reverseSide(desc) : sideOf(speed);
  return [clutchOf(side), elementId(speed)];
}

/** A gear with the next one's sleeve in on the other side as well (its clutch open): what the box runs with. */
export function preselected(desc: DctDesc, speed: DctSpeed, next: DctSpeed): string[] {
  const nextSide = next === 'R' ? reverseSide(desc) : sideOf(next);
  const side = speed === 'R' ? reverseSide(desc) : sideOf(speed);
  if (nextSide === side) throw new Error(`${desc.id}: ${speed} and ${next} sit on one input shaft, so one cannot wait behind the other`);
  return [...gearElements(desc, speed), elementId(next)];
}

/** The hand sign of the input shafts' gears. */
const handSign = (desc: DctDesc): number => (desc.inputHand === 'right' ? 1 : -1);

/** Where an axis lies at distance d1 from p and d2 from q, on `side` of the line from p to q (+1 to the right). */
function axisFromTwo(p: { x: number; y: number }, d1: number, q: { x: number; y: number }, d2: number, side: 1 | -1, what: string): { x: Millimetres; y: Millimetres } {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const a = Math.hypot(dx, dy);
  const t = (d1 * d1 - d2 * d2 + a * a) / (2 * a);
  const h2 = d1 * d1 - t * t;
  if (!(h2 > 0)) throw new Error(`${what} cannot reach both of its mates`);
  const ux = dx / a;
  const uy = dy / a;
  // Right of the direction (ux, uy), clockwise seen from the front: (uy, −ux).
  const h = side * Math.sqrt(h2);
  return { x: Millimetres(p.x + t * ux + h * uy), y: Millimetres(p.y + t * uy - h * ux) };
}

const synchroOf = (cones: 1 | 2 | 3 | undefined): SynchroDef => ({ ...ESTIMATED_SYNCHRO, cones: cones ?? 1 });

const friction = (c: DctClutchDesc): FrictionDef => ({
  faces: c.faces, rIn: c.rIn, rOut: c.rOut, muStatic: WET_PACK.muStatic, muKinetic: WET_PACK.muKinetic, stribeck: RadPerS(WET_STRIBECK), clampN: c.clampN, actuator: 'hydraulic',
});

/** Expands a dual-clutch description into the core's GearboxSpec. Throws on a description that cannot be built. @source gearboxes/layout-spacing */
export function dctSpec(desc: DctDesc): GearboxSpec {
  const alpha = desc.pressureAngle;
  const sign = handSign(desc);
  const hand = (beta: number): number => (beta === 0 ? 0 : sign * beta);
  const n = desc.speeds.length;
  const fail = (what: string): never => {
    throw new Error(`${desc.id}: ${what}`);
  };
  if (!desc.outputs.length || desc.outputs.length > 2) fail('a dual-clutch box has one or two output shafts');

  // Sleeves: which one engages each speed, and on which output shaft.
  const sleeveOf = new Map<DctSpeed, DctSleeveDesc>();
  for (const s of desc.sleeves) {
    if (!desc.outputs[s.output]) fail(`sleeve ${s.id} sits on output shaft ${s.output + 1}, which the box does not have`);
    for (const speed of [s.front, s.back]) {
      if (speed === null) continue;
      if (speed !== 'R' && !(Number.isInteger(speed) && speed >= 1 && speed <= n)) fail(`sleeve ${s.id} engages speed ${speed}, but the box has speeds 1–${n}`);
      if (sleeveOf.has(speed)) fail(`speed ${speed} sits on two sleeves`);
      sleeveOf.set(speed, s);
    }
  }
  for (const s of desc.sleeves) if (s.id === 'R' || /^\d+$/.test(s.id)) fail(`a sleeve's id ${s.id} reads as a speed in the stack`);
  const all: DctSpeed[] = [...desc.speeds.map((_, i) => i + 1), 'R'];
  for (const speed of all) {
    const s = sleeveOf.get(speed);
    if (!s) fail(`speed ${speed} has no sleeve`);
    const out = speed === 'R' ? desc.reverse.output : desc.speeds[speed - 1]!.output;
    if (s!.output !== out) fail(`speed ${speed}'s loose gear is on output shaft ${out + 1}, its sleeve ${s!.id} on ${s!.output + 1}`);
  }
  desc.speeds.forEach((p, i) => {
    if (p.shares === undefined) return;
    const other = desc.speeds[p.shares - 1];
    if (!other || other.shares !== undefined) fail(`speed ${i + 1} shares the input gear of speed ${p.shares}, which has no gear of its own`);
    if (sideOf(i + 1) !== sideOf(p.shares)) fail(`speed ${i + 1} shares an input gear with speed ${p.shares} on the other input shaft`);
    if (other!.teeth[0] !== p.teeth[0] || other!.module !== p.module) fail(`speed ${i + 1} shares the input gear of speed ${p.shares} but names other teeth or another module`);
    if (other!.output === p.output) fail(`speed ${i + 1} shares an input gear with speed ${p.shares} on the same output shaft`);
  });
  const rs = desc.speeds[desc.reverse.shares - 1];
  if (!rs || rs.shares !== undefined) fail(`reverse takes the input gear of speed ${desc.reverse.shares}, which has no gear of its own`);

  // Axes and members.
  const outAxis = desc.outputs.map((o) => ({ x: Millimetres(o.centreMm * Math.sin(o.deg * RAD_PER_DEG)), y: Millimetres(o.centreMm * Math.cos(o.deg * RAD_PER_DEG)) }));
  const axes: AxisDef[] = [{ id: 'input', x: Millimetres(0), y: Millimetres(0) }, ...outAxis.map((p, k) => ({ id: outputMember(k), x: p.x, y: p.y }))];
  const members: MemberDef[] = [
    { id: BASKET, axis: 'input', inertia: KilogramSquareMetres(carrierInertia(desc.clutches.odd) + carrierInertia(desc.clutches.even)) },
    { id: ODD, axis: 'input', inertia: KilogramSquareMetres(carrierInertia(desc.clutches.odd)) },
    { id: EVEN, axis: 'input', inertia: KilogramSquareMetres(carrierInertia(desc.clutches.even)) },
    ...desc.outputs.map((_, k) => ({ id: outputMember(k), axis: outputMember(k) })),
    { id: DIFF, axis: DIFF },
  ];
  const gears: GearDef[] = [];
  const meshes: MeshDef[] = [];
  const elements: ElementDef[] = [
    { id: K1, kind: 'clutch', a: BASKET, b: ODD, friction: friction(desc.clutches.odd) },
    { id: K2, kind: 'clutch', a: BASKET, b: EVEN, friction: friction(desc.clutches.even) },
  ];
  const sleeves: SleevePlace[] = [];
  let z = FRONT_WALL;
  const place = (width: number): number => {
    const middle = z + width / 2;
    z += width;
    return middle;
  };

  // The final drive at the front of the output shafts, next to the engine.
  const f = desc.final;
  // Read as plain data: a record may carry the flag on a pair its type does not have it for.
  const ahead = (f as { outputAhead?: boolean }).outputAhead === true;
  if (ahead && f.kind !== 'bevel') fail('the drive leaves ahead of the final drive (outputAhead) only of a bevel pair');
  if (ahead && f.kind === 'bevel' && f.transfer) fail('the drive cannot leave ahead of the final drive (outputAhead) past a transfer pair: the output shafts meet behind it');
  if (ahead && desc.outputs.length !== 1) fail('the drive leaves ahead of the final drive (outputAhead) on the only output shaft, and this box has two');
  if (f.kind === 'helical') {
    if (f.pinions.length !== desc.outputs.length) fail('the helical final drive needs one pinion per output shaft');
    if (desc.outputs.length !== 2) fail('a helical final drive finds its ring gear from two output shafts');
    const d = f.pinions.map((zp) => centreDistance(f.module, zp, f.ring, f.helix, alpha));
    const ring = axisFromTwo(outAxis[0]!, d[0]!, outAxis[1]!, d[1]!, f.side, `${desc.id}: the ring gear`);
    axes.push({ id: DIFF, ...ring });
    const gz = place(f.faceWidth);
    f.pinions.forEach((zp, k) => {
      // The pinions have the hand of the output shafts' loose gears: they drive where those are driven, so their
      // axial forces oppose, as on a countershaft.
      gears.push({ id: pinionId(k), member: outputMember(k), teeth: zp, module: f.module, helix: Degrees(hand(-f.helix)), pressureAngle: alpha, shift: 0, faceWidth: f.faceWidth, z: Millimetres(gz) });
      meshes.push({ a: pinionId(k), b: RING });
    });
    gears.push({ id: RING, member: DIFF, teeth: f.ring, module: f.module, helix: Degrees(hand(f.helix)), pressureAngle: alpha, shift: 0, faceWidth: f.faceWidth, z: Millimetres(gz) });
  } else {
    const cones = bevelCones(f.teeth[0], f.teeth[1]);
    const { rCrown, cone } = bevelSizes(f.module, f.teeth[0], f.teeth[1]);
    if (f.faceWidth > cone / 3) fail(`a bevel face of ${f.faceWidth} mm is wider than a third of the cone distance ${cone.toFixed(1)} mm`);
    let pinionAxis: { x: Millimetres; y: Millimetres };
    let pinionMember: string;
    const tr = f.transfer;
    if (tr) {
      const d = centreDistance(tr.module, tr.teeth[0], tr.teeth[1], tr.helix, alpha);
      pinionAxis = desc.outputs.length === 2 ? axisFromTwo(outAxis[0]!, d, outAxis[1]!, d, tr.side, `${desc.id}: the pinion shaft`) : fail('a transfer pair joins two output shafts');
      axes.push({ id: PINION_SHAFT, ...pinionAxis });
      members.push({ id: PINION_SHAFT, axis: PINION_SHAFT });
      pinionMember = PINION_SHAFT;
    } else {
      if (desc.outputs.length !== 1) fail('without a transfer pair the pinion sits on the only output shaft');
      pinionAxis = outAxis[0]!;
      pinionMember = outputMember(0);
    }
    const gz = place(f.faceWidth * Math.cos(cones.pinion));
    const mean = cone - f.faceWidth / 2;
    const apex = gz - mean * Math.cos(cones.pinion);
    axes.push({ id: DIFF, x: pinionAxis.x, y: pinionAxis.y, across: Millimetres(apex) });
    gears.push(
      { id: pinionId(0), member: pinionMember, teeth: f.teeth[0], module: f.module, helix: Degrees(0), pressureAngle: alpha, shift: f.shift, faceWidth: f.faceWidth, z: Millimetres(gz), cone: Degrees(cones.pinion / RAD_PER_DEG) },
      { id: RING, member: DIFF, teeth: f.teeth[1], module: f.module, helix: Degrees(0), pressureAngle: alpha, shift: -f.shift, faceWidth: f.faceWidth, z: Millimetres(f.side * mean * Math.sin(cones.pinion)), cone: Degrees(cones.crown / RAD_PER_DEG) },
    );
    // The core takes a crown wheel and pinion as an external pair (transaxle.ts: the crown on side −1). One on side +1
    // turns the other way; the pinion shaft behind a constant pair turns with the crank, so it needs that side.
    meshes.push({ a: pinionId(0), b: RING, ...(f.side === 1 ? { flip: true } : {}) });
    z = Math.max(z, apex + rCrown + f.module * (1 + f.shift) + CROWN_CLEAR);
    if (tr) {
      z += GAP;
      const tz = place(tr.faceWidth);
      desc.outputs.forEach((_, k) => {
        gears.push({ id: constantId(k), member: outputMember(k), teeth: tr.teeth[0], module: tr.module, helix: Degrees(hand(-tr.helix)), pressureAngle: alpha, shift: 0, faceWidth: tr.faceWidth, z: Millimetres(tz) });
        meshes.push({ a: constantId(k), b: TRANSFER });
      });
      gears.push({ id: TRANSFER, member: PINION_SHAFT, teeth: tr.teeth[1], module: tr.module, helix: Degrees(hand(tr.helix)), pressureAngle: alpha, shift: 0, faceWidth: tr.faceWidth, z: Millimetres(tz) });
    }
  }

  // The pairs: the helix of an unshared pair closes its output shaft's centre; a shared one keeps its input gear's helix
  // and reaches its shaft through the shift of its loose gear.
  const helixOf = new Map<number, number>();
  const planeZ = new Map<number, number>();
  for (const [i, p] of desc.speeds.entries()) {
    if (p.shares !== undefined) continue;
    const a = desc.outputs[p.output]!.centreMm;
    const shift = p.shift ?? [0, 0];
    const beta = helixForCentre(a, p.module, p.teeth[0], p.teeth[1], alpha, shift[0] + shift[1]);
    if (!Number.isFinite(beta)) fail(`speed ${i + 1} ${p.teeth.join('/')} with module ${p.module} cannot span ${a} mm`);
    helixOf.set(i + 1, beta);
  }

  const addPair = (speed: number, zAt: number) => {
    const p = desc.speeds[speed - 1]!;
    const owner = p.shares ?? speed;
    const beta = helixOf.get(owner)!;
    const inShift = (desc.speeds[owner - 1]!.shift ?? [0, 0])[0];
    let outShift = (p.shift ?? [0, 0])[1];
    if (p.shares !== undefined) {
      const a = desc.outputs[p.output]!.centreMm;
      outShift = shiftSumForCentre(a, p.module, p.teeth[0], p.teeth[1], Degrees(beta), alpha) - inShift;
      if (!Number.isFinite(outShift) || Math.abs(outShift) > 0.5) fail(`speed ${speed} shares the input gear of speed ${p.shares} but reaches output shaft ${p.output + 1} only with a shift of ${outShift.toFixed(2)}`);
    }
    const side = sideOf(speed);
    if (p.shares === undefined) {
      gears.push({ id: inputGearId(speed), member: shaftOf(side), teeth: p.teeth[0], module: p.module, helix: Degrees(hand(beta)), pressureAngle: alpha, shift: inShift, faceWidth: p.faceWidth, z: Millimetres(zAt) });
    }
    members.push({ id: looseMember(speed), axis: outputMember(p.output) });
    gears.push({ id: outputGearId(speed), member: looseMember(speed), teeth: p.teeth[1], module: p.module, helix: Degrees(hand(-beta)), pressureAngle: alpha, shift: outShift, faceWidth: p.faceWidth, z: Millimetres(zAt) });
    meshes.push({ a: inputGearId(owner), b: outputGearId(speed) });
    elements.push({ id: elementId(speed), kind: 'synchro', a: looseMember(speed), b: outputMember(p.output), synchro: synchroOf(p.cones), actuator: sleeveOf.get(speed)!.id });
  };

  // Reverse: the reverse shaft's axis from its mesh with the shared input gear and with the reverse gear.
  const r = desc.reverse;
  const shared = desc.speeds[r.shares - 1]!;
  const betaR = helixOf.get(r.shares)!;
  const dA = centreDistance(shared.module, shared.teeth[0], r.teeth[0], Degrees(betaR), alpha, (shared.shift ?? [0, 0])[0]);
  const [xB, xR] = r.shift ?? [0, 0];
  const dB = centreDistance(r.module, r.teeth[1], r.teeth[2], Degrees(0), alpha, xB + xR);
  const revAxis = axisFromTwo({ x: 0, y: 0 }, dA, outAxis[r.output]!, dB, r.side, `${desc.id}: the reverse shaft`);
  axes.push({ id: REVERSE_SHAFT, ...revAxis });
  members.push({ id: REVERSE_SHAFT, axis: REVERSE_SHAFT }, { id: looseMember('R'), axis: outputMember(r.output) });

  const addReverse = (zAt: number) => {
    gears.push(
      { id: REVERSE_OUT, member: REVERSE_SHAFT, teeth: r.teeth[1], module: r.module, helix: Degrees(0), pressureAngle: alpha, shift: xB, faceWidth: r.faceWidth, z: Millimetres(zAt) },
      { id: outputGearId('R'), member: looseMember('R'), teeth: r.teeth[2], module: r.module, helix: Degrees(0), pressureAngle: alpha, shift: xR, faceWidth: r.faceWidth, z: Millimetres(zAt) },
    );
    meshes.push({ a: REVERSE_OUT, b: outputGearId('R') });
    elements.push({ id: elementId('R'), kind: 'synchro', a: looseMember('R'), b: outputMember(r.output), synchro: synchroOf(r.cones), actuator: sleeveOf.get('R')!.id });
  };

  // The stack, front to back.
  const placed = new Set<DctSpeed | string>();
  for (const item of desc.stack) {
    if (placed.has(item)) fail(`${item} stands twice in the stack`);
    placed.add(item);
    if (item === 'R') {
      z += GAP;
      addReverse(place(r.faceWidth));
      continue;
    }
    if (typeof item === 'number') {
      const p = desc.speeds[item - 1];
      if (!p) fail(`the stack names speed ${item}, which the box does not have`);
      if (p!.shares !== undefined) fail(`speed ${item} shares a gear plane with speed ${p!.shares}: list ${p!.shares}`);
      z += GAP;
      const width = Math.max(p!.faceWidth, ...desc.speeds.filter((q) => q.shares === item).map((q) => q.faceWidth), item === r.shares ? shared.faceWidth : 0);
      const zAt = place(width);
      planeZ.set(item, zAt);
      addPair(item, zAt);
      desc.speeds.forEach((q, j) => {
        if (q.shares === item) addPair(j + 1, zAt);
      });
      if (item === r.shares) {
        gears.push({ id: REVERSE_IN, member: REVERSE_SHAFT, teeth: r.teeth[0], module: shared.module, helix: Degrees(hand(-betaR)), pressureAngle: alpha, shift: 0, faceWidth: shared.faceWidth, z: Millimetres(zAt) });
        meshes.push({ a: inputGearId(r.shares), b: REVERSE_IN });
      }
      continue;
    }
    const s = desc.sleeves.find((x) => x.id === item);
    if (!s) fail(`the stack names ${item}, which is no speed and no sleeve`);
    z += CONE;
    const middle = place(desc.sleeveWidth);
    z += CONE;
    sleeves.push({
      id: s!.id, z: Millimetres(middle), width: desc.sleeveWidth, gap: Millimetres(CONE), shaft: outputMember(s!.output),
      front: s!.front === null ? null : elementId(s!.front), back: s!.back === null ? null : elementId(s!.back),
    });
  }
  for (let i = 1; i <= n; i++) {
    const p = desc.speeds[i - 1]!;
    if (p.shares === undefined && !placed.has(i)) fail(`speed ${i} is not in the stack`);
  }
  if (!placed.has('R')) fail('reverse is not in the stack');
  for (const s of desc.sleeves) if (!placed.has(s.id)) fail(`sleeve ${s.id} is not in the stack`);

  // Each sleeve sits next to the gears it engages: no other loose gear of its shaft lies between.
  const looseZ = (speed: DctSpeed) => gears.find((g) => g.id === outputGearId(speed))!.z;
  for (const s of sleeves) {
    const shaft = s.shaft!;
    const onShaft = gears.filter((g) => g.id.startsWith('out-') && axisOfMember(members, g.member) === shaft);
    for (const [side, id] of [[-1, s.front], [1, s.back]] as const) {
      if (!id) continue;
      const speed = id.slice('sync-'.length);
      const gz = looseZ(speed === 'R' ? 'R' : Number(speed));
      if (Math.sign(gz - s.z) !== side) fail(`sleeve ${s.id} engages ${speed} on its wrong side`);
      const between = onShaft.filter((g) => (g.z - s.z) * side > 0 && Math.abs(g.z - s.z) < Math.abs(gz - s.z));
      if (between.length) fail(`sleeve ${s.id} cannot reach ${speed} past ${between[0]!.id}`);
    }
  }

  // Gears of one plane on different axes clear each other unless they mesh, and clear the other shafts.
  const axisById = new Map(axes.map((ax) => [ax.id, ax]));
  const axisOf = (g: GearDef) => axisById.get(axisOfMember(members, g.member))!;
  const tipOf = (g: GearDef) => gearGeometry({ teeth: g.teeth, module: g.module, helix: Degrees(Math.abs(g.helix)), pressureAngle: g.pressureAngle, shift: g.shift, faceWidth: g.faceWidth }).ra;
  const meshSet = new Set(meshes.map((m) => `${m.a}|${m.b}`));
  const cylindrical = gears.filter((g) => g.cone === undefined);
  // The reverse shaft and the pinion shaft stand only as long as their gears; the others run the whole case.
  const reach = new Map<string, [number, number]>();
  for (const id of [REVERSE_SHAFT, PINION_SHAFT]) {
    const own = gears.filter((g) => axisOfMember(members, g.member) === id);
    if (own.length) reach.set(id, [Math.min(...own.map((g) => g.z - g.faceWidth / 2)) - SHAFT_STUB, Math.max(...own.map((g) => g.z + g.faceWidth / 2)) + SHAFT_STUB]);
  }
  for (let i = 0; i < cylindrical.length; i++) {
    const g = cylindrical[i]!;
    const ga = axisOf(g);
    for (const other of axes) {
      if (other.id === ga.id || other.across !== undefined || other.id === DIFF) continue;
      const span = reach.get(other.id);
      if (span && (g.z + g.faceWidth / 2 < span[0] || g.z - g.faceWidth / 2 > span[1])) continue;
      if (Math.hypot(other.x - ga.x, other.y - ga.y) < tipOf(g) + DCT_SHAFT_R && !cylindrical.some((h) => axisOf(h).id === other.id && Math.abs(h.z - g.z) < 1e-6 && (meshSet.has(`${g.id}|${h.id}`) || meshSet.has(`${h.id}|${g.id}`)))) {
        fail(`gear ${g.id} reaches the shaft on axis ${other.id}`);
      }
    }
    for (let j = i + 1; j < cylindrical.length; j++) {
      const h = cylindrical[j]!;
      const ha = axisOf(h);
      if (ha.id === ga.id || Math.abs(h.z - g.z) > (g.faceWidth + h.faceWidth) / 2) continue;
      if (meshSet.has(`${g.id}|${h.id}`) || meshSet.has(`${h.id}|${g.id}`)) continue;
      if (Math.hypot(ha.x - ga.x, ha.y - ga.y) < tipOf(g) + tipOf(h) + TIP_CLEAR) fail(`gears ${g.id} and ${h.id} collide`);
    }
  }

  // Shafts over the stack, the inner input on to the clutches; the hollow one only as far back as its last gear.
  const evenBack = Math.max(FRONT_WALL, ...gears.filter((g) => g.member === EVEN).map((g) => g.z + g.faceWidth / 2));
  const set = (id: string, inertia: number) => {
    const m = members.find((x) => x.id === id)!;
    m.inertia = KilogramSquareMetres((m.inertia ?? 0) + inertia);
  };
  set(ODD, ringInertia(z + 150, 0, DCT_SHAFT_R - 4));
  set(EVEN, ringInertia(evenBack + 120, DCT_SHAFT_R - 3, DCT_SHAFT_R + 3));
  desc.outputs.forEach((_, k) => set(outputMember(k), ringInertia(z, 0, DCT_SHAFT_R)));
  set(REVERSE_SHAFT, ringInertia(60, 0, 10));
  if (members.some((m) => m.id === PINION_SHAFT)) set(PINION_SHAFT, ringInertia(z, 0, DCT_SHAFT_R));

  const states: GearState[] = [
    { name: 'R', closed: gearElements(desc, 'R') },
    { name: 'N', closed: [] },
    ...desc.speeds.map((_, i) => ({ name: String(i + 1), closed: gearElements(desc, i + 1) })),
  ];
  return {
    id: desc.id,
    kind: 'dct',
    axes,
    members,
    gears,
    meshes,
    couplings: [],
    elements,
    states,
    input: BASKET,
    output: DIFF,
    launch: { kind: 'dual-clutch', elements: [K1, K2] },
    meshEfficiency: desc.meshEfficiency,
    sleeves,
    ...(ahead && f.kind === 'bevel' ? { finalDrive: { pinion: pinionId(0), ring: RING, shaft: outputMember(0), kind: 'bevel' as const, side: f.side } } : {}),
  };
}

function axisOfMember(members: MemberDef[], id: string): string {
  return members.find((m) => m.id === id)!.axis;
}

/** A speed's output shaft member. */
export function speedOutput(desc: DctDesc, speed: DctSpeed): string {
  return outputMember(speed === 'R' ? desc.reverse.output : desc.speeds[speed - 1]!.output);
}

/** A state's own ratio, input over the output shaft its speed's power leaves on: the figure makers publish. */
export function dctSpeedRatio(box: Gearbox, desc: DctDesc, state: StateInfo, speed: DctSpeed): number | null {
  if (state.ratio === null || !state.speeds) return null;
  return 1 / state.speeds[box.members.indexOf(speedOutput(desc, speed))]!;
}

/** The final drive of an output shaft from the teeth: everything from that shaft to the differential case. */
export function dctFinalRatio(desc: DctDesc, output: number): number {
  const f = desc.final;
  if (f.kind === 'helical') return f.ring / f.pinions[output]!;
  const bevel = f.teeth[1] / f.teeth[0];
  return f.transfer ? (bevel * f.transfer.teeth[1]) / f.transfer.teeth[0] : bevel;
}

/** Forward speeds' own ratios from the teeth (input over the output shaft), first first. */
export function dctRatios(desc: DctDesc): number[] {
  return desc.speeds.map((p) => p.teeth[1] / p.teeth[0]);
}

/** Reverse's own ratio from the teeth, the magnitude. */
export function dctReverseRatio(desc: DctDesc): number {
  const r = desc.reverse;
  const shared = desc.speeds[r.shares - 1]!;
  return (r.teeth[0] / shared.teeth[0]) * (r.teeth[2] / r.teeth[1]);
}

/**
 * A clutch plate with its steel partner along the shaft, mm per friction face [estimate]; the 3D draws the packs so.
 * @source gearboxes/layout-spacing
 */
export const DCT_FACE_MM = Millimetres(2.4);
/** The case's back wall behind the last gear or sleeve, mm [estimate]. @source gearboxes/layout-spacing */
export const DCT_WALL = Millimetres(10);

/** Where the parts of a dual-clutch box stand that the car needs (gearbox frame, mm: z behind the front face). */
export interface DctLayoutFrame {
  /** The clutch packs' front and back faces along the input, z: in front of the case. */
  packFront: Millimetres;
  packBack: Millimetres;
  /** The bellhousing's engine face, z: the plane where the engine's block ends, on the input axis. */
  bellhousing: Millimetres;
  /** The case's back face, z. */
  back: Millimetres;
  /** The differential's case, as the 3D draws it. */
  diff: Pick<DiffPlace, 'axis' | 'centre' | 'halfLength' | 'radius'>;
  /** Inner joint centres of the default stubs, first on the negative side of the case's axis, then the positive one. */
  stubs: [GearboxPoint, GearboxPoint];
}

/**
 * The frame of a dual-clutch box, for the car (gearbox-place.ts) and the 3D (dct-model.ts), so the two put the
 * bellhousing and the differential at one place: the packs end 10 mm ahead of the case, the bellhousing reaches 22 mm
 * past them, the differential's case is half the ring gear's pitch radius across and 1.25 of that on either side of
 * its middle (a crown wheel's case sits 0.35 of the pinion's pitch radius toward the crown wheel), and each stub
 * reaches TRANSAXLE_LAYOUT.stubMm past the case to its inner joint [layout estimates]. A box whose drive leaves ahead of
 * its bevel pair (outputAhead) stands behind an engine over the front axle: its crown wheel comes in under the packs, and
 * the bellhousing starts far enough ahead of it for the flywheel, as a transaxle's does (transaxleFrame).
 * @source gearboxes/layout-spacing
 */
export function dctFrame(spec: GearboxSpec): DctLayoutFrame {
  if (spec.kind !== 'dct') throw new Error(`${spec.id}: not a dual-clutch box`);
  const faces = spec.elements.map((e) => (e.kind === 'clutch' ? (e.friction?.faces ?? 0) : 0));
  const packW = DCT_FACE_MM * Math.max(...faces);
  const packBack = -10;
  const packFront = packBack - packW;
  const back = Math.max(...spec.gears.filter((g) => g.cone === undefined).map((g) => g.z + g.faceWidth / 2), ...(spec.sleeves ?? []).map((s) => s.z + s.width / 2 + s.gap)) + DCT_WALL;
  const ring = spec.gears.find((g) => g.id === RING)!;
  const axis = spec.axes.find((a) => a.id === DIFF)!;
  const radius = (0.5 * ring.module * ring.teeth) / 2 / (ring.cone === undefined ? Math.cos((Math.abs(ring.helix) * Math.PI) / 180) : 1);
  const halfLength = 1.25 * radius;
  const reach = halfLength + TRANSAXLE_LAYOUT.stubMm;
  let diff: DctLayoutFrame['diff'];
  let stubs: [GearboxPoint, GearboxPoint];
  if (axis.across !== undefined) {
    const pinion = spec.gears.find((g) => g.id.startsWith('final-pinion'))!;
    // The crown wheel sits on the side its face does (MeshDef ring z: side · mean cone · sin of the pinion's cone).
    const side = Math.sign(ring.z) || 1;
    const c: GearboxPoint = [axis.x + side * 0.35 * ((ring.module * pinion.teeth) / 2), axis.y, axis.across];
    diff = { axis: 'x', centre: c, halfLength: Millimetres(halfLength), radius: Millimetres(radius) };
    stubs = [[c[0] - reach, c[1], c[2]], [c[0] + reach, c[1], c[2]]];
  } else {
    const c: GearboxPoint = [axis.x, axis.y, ring.z];
    diff = { axis: 'z', centre: c, halfLength: Millimetres(halfLength), radius: Millimetres(radius) };
    stubs = [[c[0], c[1], c[2] - reach], [c[0], c[1], c[2] + reach]];
  }
  const crownTip = 2 * radius + ring.module * (1 + ring.shift);
  const underPacks = spec.finalDrive ? diff.centre[2] - crownTip - TRANSAXLE_LAYOUT.margin - TRANSAXLE_LAYOUT.flywheelDepthMm : 0;
  return { packFront: Millimetres(packFront), packBack: Millimetres(packBack), bellhousing: Millimetres(Math.min(packFront - 22, underPacks)), back: Millimetres(back), diff, stubs };
}
