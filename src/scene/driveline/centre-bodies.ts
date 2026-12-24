// What stands between the axles instead of the centre gears of train.ts (stage V6c): the dog of a part-time drive, a
// viscous coupling, and Audi's two self-locking centres, the planetary one of 2005 and the crown-gear one of 2010.
// DrivelineModel builds those its car and its page need and shows one at a time.
//
// The proportions come from how each works, the sizes are drawn to look right:
//   crown gears   pinions across the case mesh with a small crown gear (front axle) and a large one (rear axle). A tooth
//                 pushes both alike, so the torques go as the radii: 24 and 36 teeth are 40:60. The gears push apart
//                 onto the plates behind them.
//   planetary     the case carries the planets, the sun gear drives the front axle and the ring gear the rear one: 44
//                 and 66 teeth are 40:60. Drawn straight-cut; the real ones are helical, and their thrust loads the plates.
//   viscous       holed plates that turn with the drum between slotted ones that turn with the hub, none of them touching.
//   dog           a toothed rim on each shaft and a sleeve that the fork slides over both.
//
// Teeth always mesh: the pinions and the planets turn from the difference of the two outputs, by the drawn teeth.
//
// Frame of a unit: Z along the shafts, backward, so everything that takes the car forward turns by +angle about Z.

import * as THREE from 'three';
import type { CentreBody } from '../../drive-layout/driveline-frame.ts';
import { internalMeshPhase, meshPhase } from '../../drivetrain/gear-geometry.ts';
import { type Degrees, Millimetres, type Radians } from '../../shared/units.ts';
import { acquireGearGeometry } from '../gearbox/gear-mesh.ts';
import { acquireRingGeometry } from '../gearbox/ring-mesh.ts';
import { lathe } from '../gearbox/scene-base.ts';
import { extrude, gearShape, hullShape, merge, MM, zCylinder } from '../geometry.ts';
import { CENTRE_AHEAD_MM, TAU, wrap, type TrainKit } from './train.ts';

/** Angles of a unit, rad: what drives it (the centre's case), and the shafts to the front and to the rear axle. */
export interface CentreTurn {
  drive: number;
  front: number;
  rear: number;
}

export interface CentreUnitBody {
  /** Shown and hidden whole. */
  readonly group: THREE.Group;
  turn(a: CentreTurn): void;
  /** `closed`: the dog is in. `hold`: the friction in the unit as a share of its most, 0–1. */
  state(closed: boolean, hold: number): void;
}

/** From the gearbox's case, 10 mm inside it, to the unit: where its shafts start, mm. */
export const IN = -(CENTRE_AHEAD_MM + 10);
/** The shafts to the axles start inside the unit: the front one this far ahead of its middle, the rear one at it, mm. */
const FRONT_FROM = -100;

/** A closed ring's profile round Z: radii and ends in mm. */
export const band = (rIn: number, rOut: number, z0: number, z1: number, segments = 36): THREE.BufferGeometry =>
  lathe([[rIn, z0], [rOut, z0], [rOut, z1], [rIn, z1], [rIn, z0]], segments);

/** A pack of plates from z0 on: those that turn with the case, and between them those that turn with the shaft. */
function platePack(z0: number, step: number, count: number, rIn: number, rOut: number): { outer: THREE.BufferGeometry; inner: THREE.BufferGeometry } {
  const outer: THREE.BufferGeometry[] = [];
  const inner: THREE.BufferGeometry[] = [];
  for (let k = 0; k < count; k++) {
    const z = z0 + k * step;
    if (k % 2 === 0) outer.push(band(rIn + 8, rOut, z - 1.1, z + 1.1));
    else inner.push(band(rIn, rOut - 9, z - 1.1, z + 1.1));
  }
  return { outer: merge(outer), inner: merge(inner) };
}

export const spinIn = (group: THREE.Group): THREE.Group => {
  const spin = new THREE.Group();
  group.add(spin);
  return spin;
};

// ---- Crown gears ----

const CROWN = { module: 3, front: 24, rear: 36, pinion: 12, pinions: 4, face: 9 } as const;

/**
 * A crown gear as the pinion's rack wrapped into a ring: straight-sided teeth across the face, a gap at +X (and so at
 * every pinion, since the teeth divide by the pinions). Its pitch plane is z = 0 and its teeth face +Z.
 */
export function crownGearGeometry(teeth: number, module: number, face: number, back: number, bore: number): THREE.BufferGeometry {
  const r = (teeth * module) / 2;
  const tan = Math.tan((20 * Math.PI) / 180);
  // Thinner and lower than a rack's, and narrower toward the axis: the teeth beside the middle one stand askew to the
  // pinion, and their inner ends would touch it. A real crown gear is cut by the pinion's own shape.
  const half = (Math.PI * module) / 4 - 0.16 * module;
  const [tip, root] = [0.45 * module, -1.25 * module];
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < teeth; k++) {
    const shape = new THREE.Shape();
    shape.moveTo(-(half - root * tan) * MM, (root - 0.5) * MM);
    shape.lineTo((half - root * tan) * MM, (root - 0.5) * MM);
    shape.lineTo((half - tip * tan) * MM, tip * MM);
    shape.lineTo(-(half - tip * tan) * MM, tip * MM);
    shape.closePath();
    const tooth = extrude(shape, face * MM);
    const at = tooth.getAttribute('position');
    for (let i = 0; i < at.count; i++) at.setX(i, at.getX(i) * (1 + at.getZ(i) / (r * MM)));
    // Its section stands across the radius: shape X along the rim, Y along the axis, the extrusion along the radius.
    tooth.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));
    tooth.translate(r * MM, 0, 0);
    tooth.rotateZ(((k + 0.5) * TAU) / teeth);
    parts.push(tooth);
  }
  parts.push(band(bore, r + face / 2, root - back, root, 48));
  return merge(parts);
}

/** With the way forward beside the gearbox the gearbox's shaft runs in the middle and the front output is a sleeve round it, up to its gear (side-gears.ts). */
const SLEEVE = { bore: 13, r: 20, from: -78 } as const;
/** Radius of the gearbox's shaft inside that sleeve, mm. */
const INPUT_R = 11;

function crownGearCentre(kit: TrainKit, beside: boolean): CentreUnitBody {
  const group = new THREE.Group();
  const { module, pinion: zp, face } = CROWN;
  const rp = (module * zp) / 2;
  const [caseSpin, frontSpin, rearSpin] = [spinIn(group), spinIn(group), spinIn(group)];
  kit.drum(caseSpin, lathe([[30, -62], [44, -62], [74, -54], [74, 54], [44, 62], [21, 62]], 40), 'centre');
  // The front one faces back and the rear one forward, both to the pinions between them.
  const front = crownGearGeometry(CROWN.front, module, face, 5, beside ? SLEEVE.bore : 13);
  front.translate(0, 0, -rp * MM);
  const forward = beside ? band(SLEEVE.bore, SLEEVE.r, SLEEVE.from, -rp - 4) : zCylinder(13 * MM, (-rp - 4 - FRONT_FROM) * MM, 20, 0, 0, ((-rp - 4 + FRONT_FROM) / 2) * MM);
  frontSpin.add(kit.mesh(merge([front, forward, band(beside ? SLEEVE.r - 1 : 13, 26, -57, -rp - 4)]), kit.gearSteel, 'crown-gears'));
  const rear = crownGearGeometry(CROWN.rear, module, face, 5, 18);
  rear.rotateX(Math.PI);
  rear.translate(0, 0, rp * MM);
  rearSpin.add(kit.mesh(merge([rear, band(18, 26, rp + 4, 66)]), kit.gearSteel, 'crown-gears'));
  const plate = kit.metal('#c9a04e', 0.9, 0.4);
  for (const [s, spin, rIn, rOut] of [[-1, frontSpin, 26, 62], [1, rearSpin, 26, 70]] as const) {
    const pack = platePack(rp + 12, 4, 7, rIn, rOut);
    if (s < 0) [pack.outer, pack.inner].forEach((g) => g.rotateX(Math.PI));
    caseSpin.add(kit.mesh(pack.outer, plate, 'centre-plates'));
    spin.add(kit.mesh(pack.inner, kit.darkSteel, 'centre-plates'));
  }
  // The pinions reach over both crown gears, their pins in the case; the input's hollow shaft round the front one's.
  const from = (module * CROWN.front) / 2 - face / 2 - 2;
  const to = (module * CROWN.rear) / 2 + face / 2 + 2;
  const teeth = kit.keep(acquireGearGeometry({ teeth: zp, module: module as Millimetres, helix: 0 as Degrees, pressureAngle: 20 as Degrees, shift: 0, faceWidth: (to - from) as Millimetres, boreRadius: 5 }, kit.quality));
  const pins: THREE.BufferGeometry[] = [beside ? zCylinder(INPUT_R * MM, -IN * MM, 20, 0, 0, (IN / 2) * MM) : band(22, 28, IN, -60)];
  const pinions: THREE.Group[] = [];
  for (let k = 0; k < CROWN.pinions; k++) {
    const holder = new THREE.Group();
    const a = (k * TAU) / CROWN.pinions;
    const out = new THREE.Vector3(Math.cos(a), Math.sin(a), 0);
    const up = new THREE.Vector3(0, 0, 1);
    holder.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, out), up, out));
    holder.position.copy(out).multiplyScalar(((from + to) / 2) * MM);
    const spin = new THREE.Group();
    spin.add(kit.mesh(teeth, kit.gearSteel, 'crown-pinions'));
    holder.add(spin);
    caseSpin.add(holder);
    pinions.push(spin);
    const pin = zCylinder(4.6 * MM, 62 * MM, 12, 0, 0, 41 * MM);
    pin.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, out), up, out));
    pins.push(pin);
  }
  pins.push(zCylinder(11 * MM, 24 * MM, 16));
  caseSpin.add(kit.mesh(merge(pins), kit.steel, 'centre'));
  const share = CROWN.front / (CROWN.front + CROWN.rear);
  return {
    group,
    turn({ drive, front: f, rear: r }) {
      const ahead = (1 - share) * (f - r);
      caseSpin.rotation.z = wrap(drive);
      frontSpin.rotation.z = wrap(drive + ahead);
      rearSpin.rotation.z = wrap(drive - (ahead * CROWN.front) / CROWN.rear);
      for (const p of pinions) p.rotation.z = wrap((ahead * CROWN.front) / zp);
    },
    state: (_closed, hold) => kit.glow(plate, hold),
  };
}

// ---- Planetary ----

const PLANETARY = { module: Millimetres(1.6), sun: 44, ring: 66, planet: 11, planets: 5, face: Millimetres(36), ringFace: 14 } as const;

function selfLockingCentre(kit: TrainKit, beside: boolean): CentreUnitBody {
  const group = new THREE.Group();
  const { module, sun: zs, ring: zr, planet: zp, planets: n, face, ringFace } = PLANETARY;
  const [caseSpin, frontSpin, rearSpin] = [spinIn(group), spinIn(group), spinIn(group)];
  kit.drum(caseSpin, lathe([[30, -62], [44, -62], [74, -54], [74, 54], [44, 62], [21, 62]], 40), 'centre');
  const cut = { module, helix: 0 as Degrees, pressureAngle: 20 as Degrees, shift: 0, faceWidth: face };
  const at = (module * (zs + zp)) / 2;
  frontSpin.add(kit.mesh(kit.keep(acquireGearGeometry({ ...cut, teeth: zs, boreRadius: beside ? SLEEVE.bore : 12 }, kit.quality)), kit.gearSteel, 'centre-sun'));
  const forward = beside ? band(SLEEVE.bore, SLEEVE.r, SLEEVE.from, 0) : zCylinder(13 * MM, (18 - FRONT_FROM) * MM, 20, 0, 0, ((18 + FRONT_FROM) / 2) * MM);
  frontSpin.add(kit.mesh(merge([forward, band(beside ? SLEEVE.r - 1 : 13, 26, -57, -18)]), kit.gearSteel, 'centre-sun'));
  // Planet 0 stands straight up from the sun; the ring meshes with it, and since both gears' teeth together divide by the
  // planets, with all of them.
  const planet = kit.keep(acquireGearGeometry({ ...cut, teeth: zp, boreRadius: 0 }, kit.quality));
  const phase0 = meshPhase(0 as Radians, zs, zp, 0 as Radians);
  const ringMesh = kit.mesh(kit.keep(acquireRingGeometry({ ...cut, faceWidth: ringFace as Millimetres, teeth: zr, outerRadius: 61 }, kit.quality)), kit.gearSteel, 'centre-ring');
  // The ring covers only the planets' rear ends, so that they and the sun show from the side.
  ringMesh.position.z = ((face - ringFace) / 2) * MM;
  ringMesh.rotation.z = -internalMeshPhase(phase0, zp, zr, Math.PI as Radians, false);
  rearSpin.add(ringMesh, kit.mesh(merge([band(18, 61, 21, 27), band(56, 61, 17, 22), band(18, 26, 26, 66)]), kit.gearSteel, 'centre-ring'));
  const planets: Array<{ spin: THREE.Group; phase: number }> = [];
  // Beside the box: its shaft goes through the sun to a disc behind the planets, inside the ring gear's rim.
  const drive = beside ? [zCylinder(INPUT_R * MM, (20 - IN) * MM, 20, 0, 0, ((20 + IN) / 2) * MM), band(0, 50, 18.6, 20.4, 40)] : [band(22, 28, IN, -60)];
  const frame: THREE.BufferGeometry[] = [...drive, band(37, 73, -25, -20, 48)];
  for (let k = 0; k < n; k++) {
    const phi = (k * TAU) / n;
    // Clockwise from up, seen from +Z, as the gears' own angles.
    const [x, y] = [at * Math.sin(phi) * MM, at * Math.cos(phi) * MM];
    const spin = new THREE.Group();
    spin.position.set(x, y, 0);
    spin.add(kit.mesh(planet, kit.gearSteel, 'centre-planets'));
    caseSpin.add(spin);
    planets.push({ spin, phase: meshPhase(0 as Radians, zs, zp, phi as Radians) });
    frame.push(beside ? zCylinder(3.5 * MM, 42 * MM, 10, x, y, -2 * MM) : zCylinder(3.5 * MM, 40 * MM, 10, x, y, -3 * MM));
  }
  caseSpin.add(kit.mesh(merge(frame), kit.steel, 'centre'));
  const plate = kit.metal('#c9a04e', 0.9, 0.4);
  for (const [s, spin] of [[-1, frontSpin], [1, rearSpin]] as const) {
    const pack = platePack(31, 4, 6, 26, 70);
    if (s < 0) [pack.outer, pack.inner].forEach((g) => g.rotateX(Math.PI));
    caseSpin.add(kit.mesh(pack.outer, plate, 'centre-plates'));
    spin.add(kit.mesh(pack.inner, kit.darkSteel, 'centre-plates'));
  }
  const share = zs / (zs + zr);
  return {
    group,
    turn({ drive, front: f, rear: r }) {
      const ahead = (1 - share) * (f - r);
      caseSpin.rotation.z = wrap(drive);
      frontSpin.rotation.z = wrap(drive + ahead);
      rearSpin.rotation.z = wrap(drive - (ahead * zs) / zr);
      // Clockwise angles are −Z ones here.
      for (const { spin, phase } of planets) spin.rotation.z = -wrap(phase + (ahead * zs) / zp);
    },
    state: (_closed, hold) => kit.glow(plate, hold),
  };
}

// ---- Viscous coupling ----

/** A plate with windows round it: holes in the drum's plates, slots in the hub's, so that both turnings read. */
export function windowed(rIn: number, rOut: number, windows: number, slot: boolean): THREE.Shape {
  // Points of its own for the rims: they need more of them than the windows do.
  const circle = (r: number, turn: 1 | -1): THREE.Vector2[] => Array.from({ length: 44 }, (_, k) => new THREE.Vector2(Math.cos((turn * k * TAU) / 44), Math.sin((turn * k * TAU) / 44)).multiplyScalar(r * MM));
  const shape = new THREE.Shape(circle(rOut, 1));
  shape.holes.push(new THREE.Path(circle(rIn, -1)));
  const [a, b] = [rIn + (rOut - rIn) * 0.25, rIn + (rOut - rIn) * 0.8];
  for (let k = 0; k < windows; k++) {
    const phi = (k * TAU) / windows;
    const path = new THREE.Path();
    if (slot) {
      const p = (r: number, side: number): [number, number] => [(Math.cos(phi) * r - Math.sin(phi) * side) * MM, (Math.sin(phi) * r + Math.cos(phi) * side) * MM];
      path.moveTo(...p(a, 1.6));
      path.lineTo(...p(b, 1.6));
      path.lineTo(...p(b, -1.6));
      path.lineTo(...p(a, -1.6));
      path.closePath();
    } else path.absarc(Math.cos(phi) * ((a + b) / 2) * MM, Math.sin(phi) * ((a + b) / 2) * MM, 4.2 * MM, 0, TAU, true);
    shape.holes.push(path);
  }
  return shape;
}

/**
 * Beside centre gears it is a short drum behind them that joins the two outputs, as in the core (awd.ts): the case turns
 * with the front one and the hub is on the rear one. Alone on an axle's nose it is the whole unit.
 */
function viscousCoupling(kit: TrainKit, beside: boolean): CentreUnitBody {
  const group = new THREE.Group();
  const [z, half, rOut, count] = beside ? [107, 20, 64, 7] : [0, 50, 84, 13];
  const hub = 26;
  const [drumSpin, hubSpin] = [spinIn(group), spinIn(group)];
  drumSpin.position.z = hubSpin.position.z = z * MM;
  kit.drum(drumSpin, lathe([[hub + 2, -half], [rOut - 6, -half], [rOut, -half + 6], [rOut, half - 6], [rOut - 6, half], [hub + 2, half], [hub + 2, -half]], 40), 'viscous-unit');
  const plate = kit.metal('#c9a04e', 0.9, 0.4);
  const [outer, inner] = [windowed(hub + 7, rOut - 3, 14, false), windowed(hub, rOut - 10, 18, true)];
  const step = (2 * (half - 8)) / (count - 1);
  const [outers, inners]: [THREE.BufferGeometry[], THREE.BufferGeometry[]] = [[], []];
  for (let k = 0; k < count; k++) (k % 2 === 0 ? outers : inners).push(extrude(k % 2 === 0 ? outer : inner, 1.6 * MM, undefined, 8).translate(0, 0, (k * step - half + 8) * MM));
  drumSpin.add(kit.mesh(merge(outers), plate, 'viscous-unit'));
  hubSpin.add(kit.mesh(merge([...inners, band(18, hub, -half - 4, half + (beside ? 4 : 26))]), kit.darkSteel, 'viscous-unit'));
  // The shaft that brings the drive ends in the drum's flange.
  if (!beside) drumSpin.add(kit.mesh(lathe([[0, -half - 34], [30, -half - 34], [38, -half - 6], [hub + 30, -half], [0, -half]], 28), kit.steel, 'viscous-unit'));
  return {
    group,
    turn({ drive, front, rear }) {
      drumSpin.rotation.z = wrap(beside ? front : drive);
      hubSpin.rotation.z = wrap(rear);
    },
    state: (_closed, hold) => kit.glow(plate, hold),
  };
}

// ---- The dog of a part-time drive ----

/** The sleeve's way from the rear shaft's rim over both, mm. */
const DOG_THROW = 28;

/**
 * `beside` is where the shaft to a front axle of its own leaves, mm in the unit's frame: a chain takes the drive to it
 * from the front rim, which then turns free on the shaft through to the rear axle. Without it the front rim is on the
 * gearbox's output itself.
 */
function dogUnit(kit: TrainKit, beside: readonly [number, number, number] | null): CentreUnitBody {
  const group = new THREE.Group();
  const [frontSpin, rearSpin, sleeveSpin] = [spinIn(group), spinIn(group), spinIn(group)];
  const rim = (z0: number, z1: number, bore: number): THREE.BufferGeometry => extrude(gearShape(40 * MM, 36 * MM, 28, bore * MM), (z1 - z0) * MM).translate(0, 0, ((z0 + z1) / 2) * MM);
  const spins = [frontSpin];
  const frontParts = [rim(-34, -12, 17)];
  if (beside) {
    const sprocket = (x: number, y: number): THREE.BufferGeometry => extrude(gearShape(41 * MM, 37 * MM, 26, 16 * MM), 14 * MM).translate(x * MM, y * MM, -54 * MM);
    frontParts.push(sprocket(0, 0), band(17, 28, -62, -30));
    const far = new THREE.Group();
    far.position.set(beside[0] * MM, beside[1] * MM, 0);
    group.add(far);
    far.add(kit.mesh(merge([sprocket(0, 0), zCylinder(17 * MM, (-46 - beside[2]) * MM, 20, 0, 0, ((-46 + beside[2]) / 2) * MM)]), kit.gearSteel, 'dog-chain'));
    spins.push(far);
    const loop = (r: number): THREE.Shape => hullShape([{ x: 0, y: 0, r: r * MM }, { x: beside[0] * MM, y: beside[1] * MM, r: r * MM }]);
    const chain = loop(45);
    chain.holes.push(new THREE.Path(loop(40.5).getPoints()));
    group.add(kit.mesh(extrude(chain, 11 * MM).translate(0, 0, -54 * MM), kit.darkSteel, 'dog-chain'));
    kit.shell(group, extrude(loop(58), 36 * MM, { thickness: 4 * MM, segments: 1 }).translate(0, 0, -56 * MM), 'dog-housing', 260);
    rearSpin.add(kit.mesh(zCylinder(16 * MM, (2 - IN) * MM, 20, 0, 0, ((2 + IN) / 2) * MM), kit.steel, 'dog-rims'));
  } else frontParts.push(zCylinder(17 * MM, (-12 - IN) * MM, 20, 0, 0, ((-12 + IN) / 2) * MM));
  frontSpin.add(kit.mesh(merge(frontParts), kit.gearSteel, 'dog-rims'));
  rearSpin.add(kit.mesh(merge([rim(-6, 32, 14), band(14, 24, 32, 60)]), kit.gearSteel, 'dog-rims'));
  const gold = kit.metal('#c9a64a', 0.9, 0.35);
  // Open, the sleeve rests on the rear rim; its groove takes the fork.
  const sleeve = lathe([[40.5, 2], [54, 2], [54, 11], [48, 11], [48, 21], [54, 21], [54, 30], [40.5, 30], [40.5, 2]], 44);
  const lug = new THREE.BoxGeometry(5 * MM, 5 * MM, 9 * MM).translate(0, 54 * MM, 6.5 * MM);
  sleeveSpin.add(kit.mesh(merge([sleeve, lug]), gold, 'dog-sleeve'));
  // The fork straddles the sleeve and hangs on its rail.
  const fork = new THREE.Group();
  const claw = new THREE.Shape();
  claw.absarc(0, 0, 60 * MM, -0.1, Math.PI + 0.1, false);
  claw.absarc(0, 0, 49 * MM, Math.PI + 0.1, -0.1, true);
  claw.closePath();
  fork.add(kit.mesh(merge([extrude(claw, 7 * MM).translate(0, 0, 16 * MM), new THREE.BoxGeometry(16 * MM, 20 * MM, 7 * MM).translate(0, 66 * MM, 16 * MM), zCylinder(6 * MM, 130 * MM, 14, 0, 76 * MM, 16 * MM)]), kit.steel, 'dog-fork'));
  group.add(fork);
  let engaged = false;
  return {
    group,
    turn({ front, rear }) {
      for (const s of spins) s.rotation.z = wrap(front);
      rearSpin.rotation.z = sleeveSpin.rotation.z = wrap(rear);
    },
    state(closed) {
      kit.glow(gold, closed ? 1 : 0);
      if (closed === engaged) return;
      engaged = closed;
      sleeveSpin.position.z = fork.position.z = closed ? -DOG_THROW * MM : 0;
    },
  };
}

export interface CentreBodyPlace {
  /** The unit stands on an axle's nose, behind the shaft that drives it, not behind the gearbox. */
  hung: boolean;
  /** Output to a front axle of its own from the unit's middle, mm: to the car's right, up, backward. */
  frontOutput: readonly [number, number, number] | null;
  /** The front axle's shaft runs beside the gearbox (ForwardPlan 'side'). */
  beside?: boolean;
}

export function buildCentreBody(body: CentreBody, kit: TrainKit, on: THREE.Object3D, place: CentreBodyPlace): CentreUnitBody {
  const unit =
    body === 'dog' ? dogUnit(kit, place.frontOutput) : body === 'viscous' ? viscousCoupling(kit, !place.hung) : body === 'crown-gear' ? crownGearCentre(kit, place.beside ?? false) : selfLockingCentre(kit, place.beside ?? false);
  unit.group.visible = false;
  on.add(unit.group);
  return unit;
}
