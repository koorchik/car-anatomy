// The engine and the gearbox of a driveline in its car (stage V6a), as plain bodies: the engine's block, heads and pan
// in the proportions of its own 3D model (engine/envelope.ts), its crankshaft with the pulley and the flywheel, and the
// gearbox's case drawn round the shafts and the final drive its record has. Both stand where the car's record puts them
// (packaging.crankFront, gearbox-place.ts), or where plan.ts estimates it; the cases' own shape is not data.
//
// Local frame: the engine's (kinematics.ts): the crank on Z, its front +Z, Y up, 1 unit = 100 mm. A gearbox depth (mm
// behind its front face) lies at −Z behind the block.

import * as THREE from 'three';
import { dctFrame } from '../../drivetrain/layouts/dct.ts';
import { transaxleFrame } from '../../drivetrain/layouts/transaxle.ts';
import type { GearboxSpec } from '../../drivetrain/spec.ts';
import {
  COVER_BORES, CRANKCASE_BORES, engineEnvelope, FLYWHEEL_FACE_BORES, flywheelRadiusMm, HEAD_BORES, HEAD_HALF_WIDTH_BORES, PULLEY_FACE_BORES, ROTARY,
} from '../../engine/envelope.ts';
import type { Engine } from '../../engine/kinematics.ts';
import type { Millimetres } from '../../shared/units.ts';
import type { Vec3 } from '../../vehicle/car.ts';
import { blockBackZMm, gearboxToCar } from '../../vehicle/gearbox-place.ts';
import { lathe, ring } from '../gearbox/scene-base.ts';
import { blockSection, extrude, hullShape, merge, MM, roundedRect, zCylinder } from '../geometry.ts';
import type { DrivelinePlan } from './plan.ts';
import { finalDriveInBox } from './plan.ts';
import type { TrainKit } from './train.ts';

/** Wall and clearance of a gearbox case round its gears, mm. */
const CASE_WALL = 12;
/** Radius of a longitudinal gearbox's tail, mm. */
const TAIL_R = 72;

/** A box's output shaft with another shaft inside, mm, and the window along it, rad from the engine's X [illustration]. */
const TUBE = { rIn: 13, rOut: 18 } as const;
const WINDOW = [-Math.PI / 9, (10 * Math.PI) / 9] as const;

/** The castings' edges, mm; an extruded body grows by as much all round. */
const BEVEL = 4;

/** A body of one section between two depths, mm. */
const slab = (shape: THREE.Shape, z0: number, z1: number): THREE.BufferGeometry => {
  const g = extrude(shape, (z1 - z0) * MM, { thickness: BEVEL * MM, segments: 1 }, 12);
  g.translate(0, 0, ((z0 + z1) / 2) * MM);
  return g;
};

/** The engine as three bodies: castings, covers, and what turns. The pan stays above `panOverMm` (engine frame). */
export function engineBlock(engine: Engine, panOverMm = -Infinity): { block: THREE.BufferGeometry; covers: THREE.BufferGeometry; crank: THREE.BufferGeometry } {
  const b = engine.spec.bore;
  const { zMin, zMax } = engine;
  const pan = Math.max(engineEnvelope(engine).min[1] * 1000, panOverMm) + BEVEL;
  const flywheel = flywheelRadiusMm(engine);
  const crank = [
    zCylinder(0.3 * b * MM, (zMax - zMin + 1.1 * b) * MM, 24, 0, 0, ((zMax + zMin + 0.05 * b) / 2) * MM),
    zCylinder(flywheel * MM, 26 * MM, 48, 0, 0, (zMin - (engine.isRotary ? ROTARY.flywheelMm : FLYWHEEL_FACE_BORES * b) + 13) * MM),
    zCylinder(0.85 * b * MM, 0.32 * b * MM, 40, 0, 0, (zMax + (engine.isRotary ? ROTARY.shaftEndMm : PULLEY_FACE_BORES * b) - 0.16 * b) * MM),
  ];
  const z0 = zMin - 0.32 * b;
  const z1 = zMax + 0.42 * b;
  if (engine.isRotary) {
    const w = 1.25 * b;
    return { block: slab(roundedRect(-w * MM, -w * MM, w * MM, w * MM, 0.5 * b * MM), z0, z1), covers: slab(roundedRect(-0.6 * w * MM, pan * MM, 0.6 * w * MM, -0.9 * w * MM, 10 * MM), z0, z1), crank: merge(crank) };
  }
  const half = HEAD_HALF_WIDTH_BORES * b;
  const caseR = engine.r + CRANKCASE_BORES * b;
  const castings: THREE.BufferGeometry[] = [slab(blockSection(engine.banks.map((bank) => ({ alpha: bank.alpha, halfWidth: half * MM })), engine.deck * MM, caseR * MM), z0, z1)];
  const covers: THREE.BufferGeometry[] = [];
  const head = (engine.spec.valvetrain === 'ohv' ? HEAD_BORES.ohv : HEAD_BORES.overhead) * b;
  const cover = (engine.spec.valvetrain === 'dohc' ? COVER_BORES.dohc : COVER_BORES.other) * b;
  for (const bank of engine.banks) {
    const zs = bank.cylinders.map((n) => engine.cylinders.find((c) => c.n === n)?.z ?? 0);
    const lo = Math.min(...zs) - 0.62 * b;
    const hi = Math.max(...zs) + 0.62 * b;
    const turned = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.rotateZ((-bank.alpha * Math.PI) / 180);
    castings.push(turned(slab(roundedRect(-half * MM, engine.deck * MM, half * MM, (engine.deck + head) * MM, 6 * MM), lo, hi)));
    covers.push(turned(slab(roundedRect(-half * 0.86 * MM, (engine.deck + head) * MM, half * 0.86 * MM, (engine.deck + head + cover) * MM, 14 * MM), lo + 8, hi - 8)));
  }
  // The pan hangs under the crankcase; a flat engine's is as wide as its case.
  covers.push(slab(roundedRect(-caseR * 0.86 * MM, pan * MM, caseR * 0.86 * MM, -caseR * 0.5 * MM, 16 * MM), z0 + 10, z1 - 10));
  return { block: merge(castings), covers: merge(covers), crank: merge(crank) };
}

/** Circles round every shaft that carries gears along the box, mm: its case is drawn round them. */
function shafts(spec: GearboxSpec): Array<{ x: number; y: number; r: number; diff: boolean }> {
  return spec.axes
    .filter((a) => a.across === undefined)
    .flatMap((axis) => {
      const gears = spec.gears.filter((g) => g.cone === undefined && spec.members.find((m) => m.id === g.member)?.axis === axis.id);
      if (!gears.length) return [];
      const radii = gears.map((g) => (g.module * g.teeth) / 2 / Math.cos((g.helix * Math.PI) / 180) + g.module * (1 + g.shift));
      return [{ x: axis.x, y: axis.y, r: Math.max(...radii) + CASE_WALL, diff: axis.id === 'diff' }];
    });
}

/**
 * The gearbox's case in the engine's frame. `tailMm` is how far behind the block a longitudinal box without its final
 * drive ends: where the propshaft or the transfer case starts.
 */
export function gearboxCase(spec: GearboxSpec, engine: Engine, tailMm: number): THREE.BufferGeometry {
  const back = blockBackZMm(engine);
  const bellR = flywheelRadiusMm(engine) + 22;
  const parts: THREE.BufferGeometry[] = [];
  if (!finalDriveInBox(spec)) {
    const bell = Math.min(170, tailMm * 0.3);
    const profile: Array<[number, number]> = [[0, 0], [bellR, 0], [bellR, 34], [118, bell], [112, tailMm * 0.68], [TAIL_R, tailMm * 0.74], [TAIL_R - 14, tailMm], [0, tailMm]];
    const g = lathe(profile.map(([r, z]) => [r, -z] as [number, number]).reverse(), 40);
    g.translate(0, 0, back * MM);
    return g;
  }
  const frame = spec.kind === 'dct' ? dctFrame(spec) : transaxleFrame(spec);
  /** Engine-frame Z of a gearbox depth. */
  const at = (z: number): number => back - (z - frame.bellhousing);
  const circles = shafts(spec);
  const gears = circles.filter((c) => !c.diff).map(({ x, y, r }) => ({ x: x * MM, y: y * MM, r: r * MM }));
  const front = 'front' in frame ? frame.front : frame.packBack;
  parts.push(slab(hullShape(gears), at(frame.back), at(front)));
  // The bellhousing: round the clutch at the block, narrowing onto the case.
  const throat = Math.max(...circles.filter((c) => !c.diff).map((c) => Math.hypot(c.x, c.y) + c.r)) * 0.8;
  const depth = front - frame.bellhousing + 6;
  const bell = lathe([[0, -depth], [Math.min(throat, bellR), -depth], [bellR, -Math.min(depth * 0.6, 90)], [bellR, 0], [0, 0]], 44);
  bell.translate(0, 0, back * MM);
  parts.push(bell);
  const { diff } = frame;
  if (diff.axis === 'x') {
    // A crown wheel across the box: its drum on the axle's line, tied to the case by the box's own section.
    const r = 118;
    const h = diff.halfLength + 26;
    const drum = lathe([[0, -h], [62, -h], [r, -h + 34], [r, h - 34], [62, h], [0, h]], 40);
    drum.rotateY(Math.PI / 2);
    drum.translate(diff.centre[0] * MM, diff.centre[1] * MM, at(diff.centre[2]) * MM);
    parts.push(drum);
  } else {
    // A helical ring gear beside the box: a drum on its own axis, webbed to the shafts.
    const ring = circles.find((c) => c.diff)!;
    const wide = 26;
    parts.push(slab(hullShape([{ x: ring.x * MM, y: ring.y * MM, r: ring.r * MM }, ...gears.slice(0, 2)]), at(diff.centre[2] + wide), at(diff.centre[2] - wide)));
    const h = diff.halfLength + 24;
    const hub = lathe([[0, -h], [58, -h], [84, -h + 30], [84, h - 30], [58, h], [0, h]], 36);
    hub.translate(diff.centre[0] * MM, diff.centre[1] * MM, at(diff.centre[2]) * MM);
    parts.push(hub);
  }
  return merge(parts);
}

/**
 * The gearbox's shafts with their gears as plain discs, in the engine's frame. Without teeth they look the same at any
 * angle, so they need no angles of their own: which gear is in, and how the box meshes, is the gearbox page's to show.
 * The shaft on the axis of `output` goes on to the case's back wall, to the unit behind it; hollow, it is a tube cut open
 * along its top, because another shaft runs inside.
 */
export function gearboxGears(spec: GearboxSpec, engine: Engine, tailMm: number, output: { axis: string | null; hollow: boolean } | null = null): THREE.BufferGeometry {
  const inBox = finalDriveInBox(spec);
  const frame = inBox ? (spec.kind === 'dct' ? dctFrame(spec) : transaxleFrame(spec)) : null;
  // A longitudinal box's gears start behind its bellhousing.
  const face = frame ? -frame.bellhousing : Math.min(170, tailMm * 0.3) - 10;
  const at = (z: number): number => blockBackZMm(engine) - z - face;
  const final = spec.finalDrive ? [spec.finalDrive.ring, spec.finalDrive.pinion] : [];
  const parts: THREE.BufferGeometry[] = [];
  for (const axis of spec.axes) {
    if (axis.across !== undefined) continue;
    const gears = spec.gears.filter((g) => g.cone === undefined && !g.internal && !final.includes(g.id) && spec.members.find((m) => m.id === g.member)?.axis === axis.id);
    if (!gears.length) continue;
    const zs = gears.flatMap((g) => [g.z - g.faceWidth / 2, g.z + g.faceWidth / 2]);
    const first = axis.x === 0 && axis.y === 0 ? -face + 20 : Math.min(...zs) - 14;
    const last = !inBox && axis.x === 0 && axis.y === 0 ? tailMm - face : Math.max(...zs) + 14;
    const out = axis.id === output?.axis;
    const open = out && output!.hollow;
    const end = out ? frame!.back + 4 : last;
    const shaft = open ? extrude(cutTube(TUBE.rIn, TUBE.rOut), (end - first) * MM) : zCylinder(14 * MM, (end - first) * MM, 18);
    parts.push(shaft.translate(axis.x * MM, axis.y * MM, at((first + end) / 2) * MM));
    for (const g of gears) {
      const r = (g.module * g.teeth) / 2 / Math.cos((g.helix * Math.PI) / 180);
      if (open) parts.push(ring(TUBE.rIn, r, g.faceWidth, 0, 40).translate(axis.x * MM, axis.y * MM, at(g.z) * MM));
      else parts.push(zCylinder(r * MM, g.faceWidth * MM, 40, axis.x * MM, axis.y * MM, at(g.z) * MM));
    }
  }
  return merge(parts);
}

/** The section of a tube cut open from above, scene units: what runs inside shows from the side as well. */
function cutTube(rIn: number, rOut: number): THREE.Shape {
  const [from, to] = [WINDOW[1], WINDOW[0] + 2 * Math.PI];
  const shape = new THREE.Shape();
  shape.absarc(0, 0, rOut * MM, from, to, false);
  shape.absarc(0, 0, rIn * MM, to, from, true);
  shape.closePath();
  return shape;
}

/** The axis of the shaft whose front end carries the final drive's pinion. */
const pinionAxis = (spec: GearboxSpec): string | null => {
  const pinion = spec.gears.find((g) => g.id === spec.finalDrive?.pinion);
  return spec.members.find((m) => m.id === pinion?.member)?.axis ?? null;
};

/** The engine and the gearbox's case on `on`, in the car's scene. */
export class PowerUnit {
  readonly group = new THREE.Group();
  private readonly crank = new THREE.Group();

  constructor(kit: TrainKit, on: THREE.Object3D, plan: DrivelinePlan, engine: Engine, gearbox: GearboxSpec) {
    // A point of the engine's frame, mm, in the car's: gearbox-place.ts measures its depth back from the block.
    const toCar = gearboxToCar(plan.placed, engine, 0 as Millimetres);
    const engineToCar = ([x, y, z]: Vec3): Vec3 => toCar([x, y, blockBackZMm(engine) - z]);
    // The engine's axes in the scene, from where three of its points stand.
    const o = kit.at(engineToCar([0, 0, 0]));
    const axis = (p: Vec3): THREE.Vector3 => kit.at(engineToCar(p)).sub(o).normalize();
    this.group.position.copy(o);
    this.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(axis([1000, 0, 0]), axis([0, 1000, 0]), axis([0, 0, 1000])));
    on.add(this.group);
    const { block, covers, crank } = engineBlock(engine, (plan.panOverM - plan.placed.packaging!.crankFront[2]) * 1000);
    const cast = kit.metal('#8d9498', 0.55, 0.62);
    const dark = kit.metal('#3b4045', 0.35, 0.6);
    const body = [kit.mesh(block, cast, 'engine'), kit.mesh(covers, dark, 'engine')];
    this.group.add(...body);
    body.forEach((m) => kit.still(m));
    this.crank.add(kit.mesh(crank, kit.darkSteel, 'flywheel'));
    this.group.add(this.crank);
    // How far behind the block a longitudinal box reaches: to the propshaft, or to the unit between the axles.
    const start = plan.centre?.at ?? plan.shafts.find((s) => s.axle === 'rear')?.chain.start;
    const backM = engineToCar([0, 0, blockBackZMm(engine)])[0];
    const reach = start ? backM - start[0] - (plan.centre ? (plan.centre.transfer ? 0.2 : 0.12) : 0.03) : 0.6;
    const tail = Math.max(0.3, reach) * 1000;
    kit.shell(this.group, gearboxCase(gearbox, engine, tail), 'gearbox', 240);
    this.group.add(kit.mesh(gearboxGears(gearbox, engine, tail, plan.centre?.forward ? { axis: pinionAxis(gearbox), hollow: plan.centre.forward.kind === 'inside' } : null), kit.gearSteel, 'gears'));
  }

  /** The crankshaft's angle, clockwise from the engine's front, rad. */
  turn(angle: number): void {
    this.crank.rotation.z = -angle;
  }
}
