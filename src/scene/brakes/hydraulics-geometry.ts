// The solids of the brake hydraulics, each about its own axis along +Z from the origin, scene units; hydraulics.ts puts
// them in their places. A shell comes whole and cut in half: the half away from −X, the side the press scene is seen
// from, with the cut's faces closed. Its insides are whole bodies that show in the opening.

import * as THREE from 'three';
import { extrude, gearShape, MM, roundedRect } from '../geometry.ts';
import { rodBetween } from '../suspension/geometry.ts';
import type { HydraulicsLayout, MasterLayout, PedalLayout, ServoLayout, SimulatorLayout } from './hydraulics-layout.ts';
import { creased, fuse } from './shapes.ts';

const mm = (millimetres: number): number => millimetres * MM;
const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** A corner of a profile: along the axis, and out from it. */
type ProfilePoint = readonly [z: number, r: number];
type Profile = readonly ProfilePoint[];

export interface Shell {
  whole: THREE.BufferGeometry;
  half: THREE.BufferGeometry;
}

const box = (z0: number, z1: number, r0: number, r1: number): Profile => [[z0, r0], [z1, r0], [z1, r1], [z0, r1]];

/** A closed profile turned round +Z, or its half on the +X side with the faces of the cut, over the axis and under it. */
export function turnedZ(profile: Profile, segments = 48, half = false, cutFaces: readonly number[] = [1, -1]): THREE.BufferGeometry {
  const closed = [...profile, profile[0]!].map(([z, r]) => new THREE.Vector2(Math.max(r, 1e-4), z));
  // A lathe faces out where its line runs up its axis on the outside.
  const area = closed.slice(1).reduce((sum, p, i) => sum + closed[i]!.x * p.y - p.x * closed[i]!.y, 0);
  const g = new THREE.LatheGeometry(area > 0 ? closed : closed.reverse(), half ? segments / 2 : segments, 0, half ? Math.PI : 2 * Math.PI).rotateX(Math.PI / 2);
  if (!half) return creased(g);
  // The two faces of the cut lie in x = 0 and look to −X: the shape's x runs along +Z and its y along ±Y.
  const stand = new THREE.Matrix4().makeBasis(v(0, 0, 1), v(0, 1, 0), v(-1, 0, 0));
  const faces = cutFaces.map((side) => new THREE.ShapeGeometry(new THREE.Shape(profile.map(([z, r]) => new THREE.Vector2(z, side * r)))).applyMatrix4(stand));
  return fuse([creased(g), ...faces]);
}

/** Several profiles, each about its own axis at a height `y`, as one shell; `more` stands on the kept side of the cut. */
function shell(bodies: ReadonlyArray<{ profile: Profile; y?: number; cutFaces?: readonly number[] }>, more: () => THREE.BufferGeometry[] = () => []): Shell {
  const make = (half: boolean): THREE.BufferGeometry => fuse([...bodies.map(({ profile, y = 0, cutFaces }) => turnedZ(profile, 48, half, cutFaces).translate(0, y, 0)), ...more()]);
  return { whole: make(false), half: make(true) };
}

const boxAt = (x: number, y: number, z: number, at: THREE.Vector3): THREE.BufferGeometry => new THREE.BoxGeometry(x, y, z).translate(at.x, at.y, at.z);

// ---- The pedal ----

/** The wall between the cabin and the engine bay with the pedal's bracket on it. Axis of the pushrod at the origin. */
export function pedalBox(p: PedalLayout, hole: number): THREE.BufferGeometry {
  const [y, z] = p.pivot;
  const plate = roundedRect(-1.25, -1.35, 1.25, y + 0.75, 0.2);
  const opening = new THREE.Path();
  opening.absarc(0, 0, hole, 0, 2 * Math.PI, true);
  plate.holes.push(opening);
  const parts = [extrude(plate, mm(3)).translate(0, 0, -mm(3))];
  for (const side of [-1, 1]) {
    // A cheek from the plate to the pivot, each side of the arm.
    const cheek = new THREE.Shape([[0, -0.1], [0, 0.55], [z - 0.16, 0.2], [z - 0.16, -0.2]].map(([a, b]) => new THREE.Vector2(a!, y + b!)));
    const g = extrude(cheek, mm(3));
    // Drawn in (z, y): the shape's x onto +Z.
    g.applyMatrix4(new THREE.Matrix4().makeBasis(v(0, 0, 1), v(0, 1, 0), v(-1, 0, 0))).translate(side * 0.3, 0, 0);
    parts.push(g);
  }
  parts.push(rodBetween(v(-0.36, y, z), v(0.36, y, z), mm(7), 16));
  return fuse(parts);
}

/** The pedal hanging from its pivot at the origin: the arm down past the pushrod's pin to the pad. */
export function pedalArm(p: PedalLayout): THREE.BufferGeometry {
  const pad = -p.arm;
  const blade = new THREE.Shape(
    [[-0.11, 0.13], [0.11, 0.13], [0.15, -p.lever], [0.07, pad * 0.8], [-0.1, pad], [-0.22, pad], [-0.07, pad * 0.78], [-0.13, -p.lever]].map(([a, b]) => new THREE.Vector2(a!, b!)),
  );
  const arm = extrude(blade, mm(9)).applyMatrix4(new THREE.Matrix4().makeBasis(v(0, 0, 1), v(0, 1, 0), v(-1, 0, 0)));
  const parts = [arm, rodBetween(v(-0.12, 0, 0), v(0.12, 0, 0), mm(15), 20), rodBetween(v(-0.14, -p.lever, 0), v(0.14, -p.lever, 0), mm(6), 14)];
  // The pad with the ribs of its rubber, tilted towards the foot.
  const rubber: THREE.BufferGeometry[] = [boxAt(0.62, 0.46, mm(9), v(0, 0, 0))];
  for (let i = -2; i <= 2; i++) rubber.push(boxAt(0.56, mm(4), mm(4), v(0, i * 0.09, -mm(6))));
  parts.push(fuse(rubber).rotateX(0.18).translate(0, pad, -0.2));
  return fuse(parts);
}

/** The pushrod with its fork, from the pin at the origin along +Z. */
export function pushrod(length: number): THREE.BufferGeometry {
  return fuse([rodBetween(v(0, 0, mm(14)), v(0, 0, length), mm(5), 16), ...[-1, 1].map((side) => boxAt(mm(3), mm(14), mm(26), v(side * mm(7), 0, mm(6)))), boxAt(mm(17), mm(14), mm(5), v(0, 0, mm(19)))]);
}

// ---- The servos ----

/** The vacuum servo's can, from its rear wall at 0; its vacuum hose on the front. The rear wall's hole takes the valve body. */
export function servoShell(s: ServoLayout, front: number): Shell {
  const wall = mm(2.2);
  const { radius: R, depth: D, rim } = s;
  const hole = mm(23);
  // From the hole in the rear wall round to the front one, outside, and back inside.
  const outside: ProfilePoint[] = [[0, hole], [0, 0.55 * R], [mm(9), 0.92 * R], [rim - mm(5), R], [rim - mm(5), R + mm(5)], [rim + mm(5), R + mm(5)], [rim + mm(5), R], [D - mm(16), 0.9 * R], [D, 0.5 * R], [D, front]];
  const inside: ProfilePoint[] = [[D - wall, front], [D - wall, 0.5 * R - wall / 2], [D - mm(16) - wall / 2, 0.9 * R - wall], [rim, R - wall], [mm(9) + wall / 2, 0.92 * R - wall], [wall, 0.55 * R - wall / 2], [wall, hole]];
  // The hose stands on the side the cut keeps.
  const at = v(0.55 * R, 0.42 * R, D - mm(9));
  const hose = (): THREE.BufferGeometry[] => [
    rodBetween(at, at.clone().add(v(0, 0, mm(26))), mm(7), 16),
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([at.clone().add(v(0, 0, mm(18))), at.clone().add(v(0, 0, mm(38))), at.clone().add(v(0.12, 0.2, mm(56))), at.clone().add(v(0.2, 0.75, mm(62)))]), 24, mm(8.5), 12),
  ];
  return shell([{ profile: [...outside, ...inside] }], hose);
}

/** What the diaphragm carries: the valve body out through the rear wall, the plate, and the rod to the master piston. `tip` is the rod's end. */
export function servoPlate(s: ServoLayout, tip: number): THREE.BufferGeometry {
  const { plate: z, plateR: R } = s;
  const front = Math.max(z + mm(20), Math.min(tip - mm(6), z + mm(22)));
  return turnedZ([
    [-mm(26), 0], [-mm(26), mm(17)], [-mm(22), mm(20)], [z - mm(2), mm(20)], [z - mm(2), R], [z + mm(2), R], [z + mm(2), mm(28)], [front, mm(18)], [front, mm(5)], [tip, mm(5)], [tip, 0],
  ]);
}

/**
 * The rubber diaphragm between the plate's edge and the rim, rewritten in place as the plate moves. Its fold rolls from
 * the plate to the rim, so it is drawn as a sheet with a wave that flattens as it is pulled out.
 */
export class Diaphragm {
  readonly geometry = new THREE.BufferGeometry();
  private readonly servo: ServoLayout;
  private readonly positions: Float32Array;
  private readonly normals: Float32Array;
  private at = Infinity;
  private static readonly RINGS = 12;
  private static readonly ROUND = 48;

  constructor(servo: ServoLayout) {
    this.servo = servo;
    const { RINGS, ROUND } = Diaphragm;
    const count = (RINGS + 1) * (ROUND + 1);
    this.positions = new Float32Array(3 * count);
    this.normals = new Float32Array(3 * count);
    const index: number[] = [];
    for (let i = 0; i < RINGS; i++) {
      for (let k = 0; k < ROUND; k++) {
        const a = i * (ROUND + 1) + k;
        const b = a + ROUND + 1;
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    this.geometry.setIndex(index);
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(this.normals, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, servo.rim), servo.radius + servo.travel);
    this.geometry.boundingBox = new THREE.Box3(v(-servo.radius, -servo.radius, 0), v(servo.radius, servo.radius, servo.depth));
    this.update(0);
  }

  update(travel: number): void {
    if (Math.abs(travel - this.at) < 1e-5) return;
    this.at = travel;
    const { RINGS, ROUND } = Diaphragm;
    const { plate, plateR, radius, rim } = this.servo;
    const r0 = plateR - 0.02;
    const r1 = radius - mm(1);
    const from = plate + travel;
    // The fold hangs towards the front, the vacuum's side.
    const fold = 0.09;
    for (let i = 0; i <= RINGS; i++) {
      const s = i / RINGS;
      const r = r0 + (r1 - r0) * s;
      const z = from + (rim - from) * s * s * (3 - 2 * s) + fold * Math.sin(Math.PI * s) ** 2;
      const dz = ((rim - from) * 6 * s * (1 - s) + fold * Math.PI * Math.sin(2 * Math.PI * s)) / (r1 - r0);
      const long = Math.sqrt(1 + dz * dz);
      for (let k = 0; k <= ROUND; k++) {
        const a = (k / ROUND) * 2 * Math.PI;
        const c = Math.cos(a);
        const d = Math.sin(a);
        const o = 3 * (i * (ROUND + 1) + k);
        this.positions[o] = r * c;
        this.positions[o + 1] = r * d;
        this.positions[o + 2] = z;
        this.normals[o] = (-dz / long) * c;
        this.normals[o + 1] = (-dz / long) * d;
        this.normals[o + 2] = 1 / long;
      }
    }
    this.geometry.attributes.position!.needsUpdate = true;
    this.geometry.attributes.normal!.needsUpdate = true;
  }
}

/** The motor servo: the wheel on the spindle's nut and the motor's pinion, and where they and the motor stand. */
const GEARS = { wheel: { r: mm(56), teeth: 56 }, pinion: { r: mm(20), teeth: 20 }, at: mm(18), wide: mm(12), case: mm(46) } as const;
export const GEAR_RATIO = GEARS.wheel.teeth / GEARS.pinion.teeth;
/**
 * The pinion's turn that puts its teeth into the wheel's gaps. A tooth's middle stands 0.35 of a step on from where its
 * step begins (gearShape); steps of both begin on the line between the axes, and there the two count opposite ways, so
 * the teeth are 0.7 of a step apart, and half a step is wanted.
 */
export const ROTOR_PHASE = (-0.2 * 2 * Math.PI) / GEARS.pinion.teeth;
/** The motor's axis under the pushrod's. */
export const MOTOR_Y = -(GEARS.wheel.r + GEARS.pinion.r);

/** Its case: the gears and the spindle on the pushrod's axis, the motor below. */
export function electricShell(e: { depth: number; radius: number }): Shell {
  const wall = mm(3);
  const { depth: D, radius: R } = e;
  const neck = R - mm(18);
  const can = (r: number, z0: number, z1: number): Profile => [[z0, 0], [z0, r], [z1, r], [z1, 0], [z1 - wall, 0], [z1 - wall, r - wall], [z0 + wall, r - wall], [z0 + wall, 0]];
  return shell(
    [
      { profile: [[0, mm(22)], [0, R], [GEARS.case, R], [GEARS.case + mm(4), neck], [D, neck], [D, mm(16)], [D - wall, mm(16)], [D - wall, neck - wall], [GEARS.case + mm(2), neck - wall], [GEARS.case - wall, R - wall], [wall, R - wall], [wall, mm(22)]] },
      // The gear case reaches round the pinion: cut open, its wall shows only below, where it is a wall.
      { profile: can(mm(27), 0, GEARS.case), y: MOTOR_Y, cutFaces: [-1] },
      { profile: can(mm(30), GEARS.case, D + mm(8)), y: MOTOR_Y },
    ],
    // The electronics, on the kept side.
    () => [boxAt(mm(26), mm(92), mm(64), v(R - mm(2), MOTOR_Y / 2 - mm(4), D - mm(36)))],
  );
}

const gear = (g: { r: number; teeth: number }, hole: number): THREE.BufferGeometry => creased(extrude(gearShape(g.r + mm(1.4), g.r - mm(1.8), g.teeth, hole), GEARS.wide).translate(0, 0, GEARS.at));

/** The nut of the spindle with its wheel, about the pushrod's axis. */
export const spindleGear = (): THREE.BufferGeometry => fuse([gear(GEARS.wheel, mm(13)), turnedZ(box(mm(6), mm(44), mm(13), mm(19)), 32)]);
/** The motor's rotor with its pinion, about its own axis. */
export function rotorGear(e: { depth: number }): THREE.BufferGeometry {
  const spokes = Array.from({ length: 8 }, (_, i) => boxAt(mm(7), mm(5), mm(50), v(mm(21), 0, mm(84))).rotateZ((i * Math.PI) / 4));
  return fuse([gear(GEARS.pinion, mm(4)), turnedZ(box(mm(6), e.depth, 0, mm(5)), 20), turnedZ(box(mm(59), mm(109), mm(5), mm(20)), 32), ...spokes]);
}
/** The threaded spindle that the nut drives, on the pushrod's end, with the rod to the master piston. */
export function spindle(tip: number): THREE.BufferGeometry {
  const thread: ProfilePoint[] = [];
  for (let z = -mm(18); z < mm(62); z += mm(5)) thread.push([z, mm(12)], [z + mm(2.5), mm(10)]);
  return turnedZ([[-mm(22), 0], [-mm(22), mm(12)], ...thread, [mm(64), mm(12)], [mm(64), mm(5)], [tip, mm(5)], [tip, 0]], 28);
}

// ---- The master cylinder ----

/** The master cylinder, planes as in its layout, with the necks of the reservoir and the bosses of the lines. */
export function masterShell(m: MasterLayout): Shell {
  const flangeR = m.outer + mm(17);
  const profile: Profile = [
    [m.flange - mm(4), m.bore], [m.flange - mm(4), m.outer + mm(3)], [m.flange, m.outer + mm(3)], [m.flange, flangeR], [m.flange + mm(9), flangeR], [m.flange + mm(9), m.outer], [m.end - mm(4), m.outer], [m.end, m.outer - mm(4)], [m.end, 0], [m.end - mm(8), 0], [m.end - mm(8), m.bore],
  ];
  const necks = (): THREE.BufferGeometry[] => m.chambers.map(([from]) => rodBetween(v(0, m.outer - mm(2), from + mm(4)), v(0, m.outer + mm(15), from + mm(4)), mm(9), 20));
  const bosses = (): THREE.BufferGeometry[] => m.outlets.map((z) => rodBetween(v(0, -m.outer + mm(2), z), v(0, -m.outer - mm(4), z), mm(8), 20));
  return shell([{ profile }], () => [...necks(), ...bosses()]);
}

/** A piston of radius and length 1 along +Z: two lands with a waist, and the grooves of its seals. */
export function unitPiston(): THREE.BufferGeometry {
  return turnedZ([[0, 0], [0, 0.97], [0.12, 0.97], [0.12, 0.85], [0.2, 0.85], [0.2, 0.97], [0.3, 0.97], [0.36, 0.66], [0.66, 0.66], [0.72, 0.97], [0.8, 0.97], [0.8, 0.85], [0.88, 0.85], [0.88, 0.97], [1, 0.97], [1, 0]], 36);
}

export const unitCylinder = (segments = 32): THREE.BufferGeometry => new THREE.CylinderGeometry(1, 1, 1, segments).rotateX(Math.PI / 2).translate(0, 0, 0.5);

/** The tank over the master cylinder: outside sizes and where its middle stands, along the cylinder from the bulkhead. */
export interface TankLayout {
  width: number;
  height: number;
  long: number;
  y: number;
  z: number;
}

export function tankLayout(m: MasterLayout): TankLayout {
  const [a, b] = [m.chambers[0][0], m.chambers[1][0]];
  return { width: mm(62), height: mm(52), long: Math.max(mm(106), b - a + mm(56)), y: m.outer + mm(14) + mm(26), z: (a + b) / 2 + mm(8) };
}

const rounded = (x: number, y: number, z: number, r: number): THREE.BufferGeometry => creased(extrude(roundedRect(-x / 2, -y / 2, x / 2, y / 2, r), z, { thickness: Math.min(r, mm(3)), segments: 2 }));

export const tank = (t: TankLayout): THREE.BufferGeometry => rounded(t.width, t.height, t.long, mm(9));
/** Its cap with the grip's ridges, on the front half. */
export function tankCap(t: TankLayout): THREE.BufferGeometry {
  const r = mm(21);
  const parts: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(r, r, mm(13), 36).translate(0, mm(6.5), 0), new THREE.CylinderGeometry(r * 0.8, r * 0.92, mm(4), 36).translate(0, mm(15), 0)];
  for (let i = 0; i < 18; i++) parts.push(boxAt(mm(2.4), mm(11), mm(3), v(r + mm(0.6), mm(6.5), 0)).rotateY((i * Math.PI) / 9));
  return fuse(parts).translate(0, t.height / 2 - mm(1), t.long * 0.2);
}

export function simulatorShell(s: SimulatorLayout): Shell {
  const R = s.bore + mm(5);
  const { length: L } = s;
  const wall = mm(5);
  return shell([{ profile: [[-wall, 0], [-wall, R], [L + wall, R], [L + wall, 0], [L, 0], [L, s.bore], [0, s.bore], [0, 0]] }]);
}

/** The cylinder that a servo in a line presses with, from the servo's front wall. */
export function slaveShell(bore: number, length: number): Shell {
  const R = bore + mm(5);
  return shell([{ profile: [[0, mm(6)], [0, R + mm(12)], [mm(7), R + mm(12)], [mm(7), R], [length, R], [length, 0], [length - mm(5), 0], [length - mm(5), bore], [mm(7), bore], [mm(7), mm(6)]] }]);
}

// ---- The modulator ----

export const blockGeometry = (size: THREE.Vector3): THREE.BufferGeometry => rounded(size.x, size.y, size.z, mm(4));

/** What is bolted to the block, in its frame: the pump's motor and the two small accumulators on the +X side. */
export function pumpMotor(size: THREE.Vector3): THREE.BufferGeometry {
  const x = size.x / 2;
  const can = turnedZ([[0, 0], [0, mm(29)], [mm(4), mm(29)], [mm(4), mm(26)], [mm(58), mm(26)], [mm(62), mm(22)], [mm(62), mm(8)], [mm(66), mm(8)], [mm(66), 0]], 40).rotateY(Math.PI / 2);
  // Under the middle of each half of the block.
  const cups = [-1, 1].map((side) => turnedZ([[0, 0], [0, mm(11)], [mm(12), mm(11)], [mm(15), mm(8)], [mm(15), 0]], 28).rotateY(Math.PI / 2).translate(0, -mm(20), side * mm(37)));
  return fuse([can, ...cups]).translate(x, 0, 0);
}

/** The gas accumulator of a by-wire system, in the block's frame: a bottle standing at its front end. */
export function accumulator(size: THREE.Vector3): THREE.BufferGeometry {
  const bottle = turnedZ([[0, 0], [0, mm(20)], [mm(8), mm(26)], [mm(96), mm(26)], [mm(110), mm(18)], [mm(115), mm(7)], [mm(115), 0]], 40).rotateX(-Math.PI / 2);
  const z = size.z / 2 + mm(30);
  return fuse([bottle.translate(0, -mm(38), z), rodBetween(v(0, mm(8), size.z / 2 - mm(2)), v(0, mm(8), z), mm(6), 16)]);
}

/** A valve's coil, out of the block towards −X from the origin, open in the middle for its stem. */
export const valveCoil = (): THREE.BufferGeometry => turnedZ([[0, mm(4)], [0, mm(9)], [mm(3), mm(9)], [mm(3), mm(8)], [mm(21), mm(8)], [mm(21), mm(9)], [mm(24), mm(9)], [mm(24), mm(4)]], 28).rotateY(-Math.PI / 2);
/** The stem that the coil pulls: its cone in the seat at the origin, out along −X past the coil's end. */
export const VALVE_TRAVEL = mm(5);
export const valveStem = (): THREE.BufferGeometry => turnedZ([[-mm(1), 0], [mm(3), mm(4)], [mm(5), mm(4)], [mm(5), mm(2.6)], [mm(36), mm(2.6)], [mm(36), 0]], 18).rotateY(-Math.PI / 2);

/** The pump's shaft with its eccentric, about X through the block's middle. */
export const ECCENTRIC = { r: mm(9), by: mm(3.5) } as const;
export const eccentric = (size: THREE.Vector3): THREE.BufferGeometry =>
  fuse([rodBetween(v(-size.x * 0.28, 0, 0), v(size.x / 2, 0, 0), mm(4.5), 20), rodBetween(v(-mm(2), ECCENTRIC.by, 0), v(mm(10), ECCENTRIC.by, 0), ECCENTRIC.r, 32)]);
/** One plunger of the pump, along +Z from the eccentric it rides on. */
export const plunger = (): THREE.BufferGeometry => rodBetween(v(0, 0, 0), v(0, 0, mm(17)), mm(3.6), 18);

// ---- Fittings ----

/** A union nut at a line's end, its middle at `at`, the line leaving along `dir`. */
const nut = (at: THREE.Vector3, dir: THREE.Vector3, r = 5.6): THREE.BufferGeometry => {
  const d = dir.clone().normalize();
  return rodBetween(at.clone().addScaledVector(d, -mm(2)), at.clone().addScaledVector(d, mm(11)), mm(r), 6);
};

/** The nuts of all the lines, the clips where the hoses begin, the junctions of a car without a modulator, and the rear limiter. */
export function fittings(l: HydraulicsLayout): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const p of l.pieces) {
    if (p.drilled) continue;
    const [a, b] = [p.points[0]!, p.points[1]!];
    parts.push(nut(a, b.clone().sub(a)));
    if (p.wheel === null) {
      const [y, z] = [p.points[p.points.length - 2]!, p.points[p.points.length - 1]!];
      parts.push(nut(z, y.clone().sub(z)));
      continue;
    }
    // Where the pipe ends and the hose begins.
    let along = 0;
    let k = 0;
    while (along < p.pipeLength - 1e-6) along += p.points[++k]!.distanceTo(p.points[k - 1]!);
    const [end, before] = [p.points[k]!, p.points[k - 1]!];
    const back = before.clone().sub(end).normalize();
    parts.push(rodBetween(end.clone().addScaledVector(back, -mm(12)), end.clone().addScaledVector(back, mm(10)), mm(7.5), 6), boxAt(mm(30), mm(2.5), mm(24), end));
    if (l.spec.rearLimiter && l.spec.rearLimiter.by !== 'pedal-spring' && p.wheel >= 2) parts.push(rodBetween(end.clone().addScaledVector(back, mm(18)), end.clone().addScaledVector(back, mm(52)), mm(13), 20));
  }
  for (const at of l.junctions) parts.push(rounded(mm(24), mm(24), mm(40), mm(3)).translate(at.x, at.y, at.z));
  return fuse(parts);
}
