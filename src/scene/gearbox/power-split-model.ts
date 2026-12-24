// Parametric 3D model of the Prius's power-split transaxle (stage K15b), drawn the way the planetary automatic is
// (planetary-model.ts, stage K11): per simple set the sun, the planets (one InstancedMesh per set), the carrier's plates
// and pins and the ring gear with its rim; plus what the automatic has not: MG1 and MG2 (each a rotor that turns with
// its sun and a still stator with its winding's end turns), the ring member's drum with the counter drive gear on its
// outside, the counter shaft with the final drive pinion, the differential case with its ring gear and the halfshafts'
// stubs, the input shaft from the transaxle damper, and the case.
//
// Frame (`mounted`): the main axis is Z at x = y = 0, spec millimetres behind the case's front face map to −z·MM, so
// the engine side is +Z; the counter shaft and the differential stand at their axes' x, y (layouts/power-split.ts).
// Each member is one group at its axis, turned by its angle; a planet copy stands on its carrier's group at its angle
// round the axis and turns by its own angle less the carrier's. The motors' sizes are ORNL's laminations; their
// places along the axis are estimates, marked in the data's verify note, in ORNL's order:
// MG1 in front of the split set, on the engine's side, and MG2 behind the reduction set.
//
// Colour means the same as on the nomogram (power-split-colors.ts): the engine's carrier, MG1, the ring, MG2.
//
// A SceneModel<PowerSplitFrame> (model-types.ts); what every gearbox model does the same way is in scene-base.ts.

import * as THREE from 'three';
import { DIFF, ENGINE_CARRIER, MG1_ROTOR, MG2_ROTOR, REDUCTION_CARRIER, RING, COUNTER } from '../../drivetrain/layouts/power-split.ts';
import { transverse } from '../../drivetrain/gear-geometry.ts';
import type { GearDef } from '../../drivetrain/spec.ts';
import type { Gearbox } from '../../drivetrain/topology.ts';
import { DEG_PER_RAD, type Degrees } from '../../shared/units.ts';
import { merge, MM, zCylinder } from '../geometry.ts';
import { castAluminiumMaterial } from '../materials.ts';
import { tag, type SceneModel, type ViewMode } from '../model-types.ts';
import { acquireGearGeometry, drawnGear, type MeshQuality } from './gear-mesh.ts';
import { POWER_SPLIT_COLORS } from './power-split-colors.ts';
import { acquireRingGeometry } from './ring-mesh.ts';
import { GearboxSceneBase, lathe, ring } from './scene-base.ts';
import type { PartKey } from '../part-keys.ts';

/** What the model draws in a frame. */
export interface PowerSplitFrame {
  /** Angle of every member, rad, in `Gearbox.members` order. */
  angles: ArrayLike<number>;
  /** Share of the system's power through each mesh, 0–1, in `Gearbox.meshes` order. */
  meshPower: ArrayLike<number>;
}

export interface PowerSplitModelOptions {
  quality?: MeshQuality;
}

/** A motor as drawn, mm: the rotor's and the stator's laminations and the stack's length. */
interface MotorDraw {
  rotorOuter: number;
  rotorInner: number;
  statorInner: number;
  statorOuter: number;
  length: number;
}

// The laminations of the 2010 Prius's motors as ORNL/TM-2010/253 measured them in the teardown (Table 2.7 for MG2,
// Table 2.9 for MG1), the same rotors the data's inertias come from: MG1's stator 246.0/152.7 mm, stack 27 mm, rotor
// 151.3/90.0 mm; MG2's stator 264/161.9 mm, stack 50.8 mm, rotor 160.4/51 mm. The end turns, the gaps between parts
// and where along the axis each stands are ours (the order, MG1 between the bell housing and the gears and MG2 past
// them, is ORNL's text).
const MG1_DRAW: MotorDraw = { rotorOuter: 151.3 / 2, rotorInner: 90 / 2, statorInner: 152.7 / 2, statorOuter: 246 / 2, length: 27 };
const MG2_DRAW: MotorDraw = { rotorOuter: 160.4 / 2, rotorInner: 51 / 2, statorInner: 161.9 / 2, statorOuter: 264 / 2, length: 50.8 };
/** Between a motor's end turns and the set next to it, mm. */
const MOTOR_GAP = 16;
/** The end turns stand this far out of the stack and this thick, mm. */
const END_TURN = 13;
const SHAFT_IN = 11;
const WALL = 3;
const PLATE = 3;
const RIM_MODULES = 3;
const DAMPER_R = 96;
const DAMPER_GAP = 34;
const CASE_WALL = 8;

const TAU = Math.PI * 2;

/** A flat bar from radius r0 to r1 (mm) in the direction `a` (rad, clockwise from +Y), PLATE thick, at scene-side z (mm). */
function box3(r0: number, r1: number, a: number, z: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(8 * MM, (r1 - r0) * MM, PLATE * MM);
  g.translate(0, ((r0 + r1) / 2) * MM, z * MM);
  g.rotateZ(-a);
  return g;
}

/**
 * A planetary set's gear drawn straight-cut with its own transverse section: the transverse module and pressure angle
 * and the shift in transverse modules (x_t·m_t = x_n·m_n). The ring mesh draws only straight-cut rings so far, and the
 * three gears of a set must be drawn alike to stay in mesh; only the twist along the width is left out.
 */
function straight(g: GearDef): GearDef {
  if (!g.helix) return g;
  const { mt, alphaT } = transverse(g.module, g.helix, g.pressureAngle);
  return { ...g, helix: 0 as Degrees, module: mt, pressureAngle: (alphaT * DEG_PER_RAD) as Degrees, shift: (g.shift * g.module) / mt };
}
const wrap = (angle: number): number => angle - Math.floor(angle / TAU) * TAU;

interface MemberView {
  id: string;
  index: number;
  frame: THREE.Group;
  spin: THREE.Group;
  material: THREE.MeshStandardMaterial;
}

interface SetView {
  k: number;
  /** Middle along the axis, scene-side mm (−spec z). */
  z: number;
  width: number;
  sun: GearDef;
  planet: GearDef;
  ring: GearDef;
  carrier: string;
  planetIndex: number;
  carrierIndex: number;
  hub: number;
  rim: number;
  planets: THREE.InstancedMesh;
  phases: number[];
  angles: number[];
  radius: number;
}

const TINT: Record<string, string> = {
  [ENGINE_CARRIER]: POWER_SPLIT_COLORS.engine,
  [MG1_ROTOR]: POWER_SPLIT_COLORS.mg1,
  [RING]: POWER_SPLIT_COLORS.ring,
  [MG2_ROTOR]: POWER_SPLIT_COLORS.mg2,
  [REDUCTION_CARRIER]: POWER_SPLIT_COLORS.held,
};

export class PowerSplitModel extends GearboxSceneBase implements SceneModel<PowerSplitFrame> {
  readonly box: Gearbox;
  private readonly quality: MeshQuality;
  private readonly members: MemberView[] = [];
  private readonly sets: SetView[] = [];
  private readonly gearMaterials = new Map<string, THREE.MeshStandardMaterial>();
  private readonly gearMeshes = new Map<string, number[]>();
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly at = new THREE.Vector3();
  private readonly one = new THREE.Vector3(1, 1, 1);
  private readonly zAxis = new THREE.Vector3(0, 0, 1);
  /** The ring member's materials: see-through in the X-ray and the mechanism, so the sets inside show. */
  private readonly ringMaterials = new Set<THREE.MeshStandardMaterial>();
  /** Where MG1 and MG2 stand along the axis, scene-side mm: the middles of their stacks. */
  private mg1Z = 0;
  private mg2Z = 0;
  /** Front and back of everything on the main axis, scene-side mm. */
  private front = Number.NEGATIVE_INFINITY;
  private back = Number.POSITIVE_INFINITY;

  constructor(box: Gearbox, options: PowerSplitModelOptions = {}) {
    super();
    if (box.spec.kind !== 'power-split') throw new Error(`${box.spec.id}: not a power-split box`);
    this.box = box;
    this.quality = options.quality ?? 'high';
    box.spec.members.forEach((m, index) => {
      if (m.carrier) return;
      const axis = box.spec.axes.find((a) => a.id === m.axis)!;
      const frame = new THREE.Group();
      frame.position.set(axis.x * MM, axis.y * MM, 0);
      const spin = new THREE.Group();
      frame.add(spin);
      this.mounted.add(frame);
      const color = TINT[m.id] ?? POWER_SPLIT_COLORS.steel;
      const material = this.own(new THREE.MeshStandardMaterial({ color, metalness: 0.85, roughness: 0.34 }));
      this.members.push({ id: m.id, index, frame, spin, material });
    });
    try {
      this.buildSets();
      this.buildRingMember();
      this.buildMotors();
      this.buildInput();
      this.buildCounterAndDiff();
      this.buildCase();
    } catch (error) {
      this.dispose();
      throw error;
    }
    this.mounted.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(this.mounted);
    this.mounted.position.set(-(bounds.min.x + bounds.max.x) / 2, -bounds.min.y, -(bounds.min.z + bounds.max.z) / 2);
    this.setView('xray');
  }

  // ---- Building ----

  private member(id: string): MemberView {
    const m = this.members.find((x) => x.id === id);
    if (!m) throw new Error(`${this.box.spec.id}: no member ${id}`);
    return m;
  }

  private gear(id: string): GearDef {
    const g = this.box.spec.gears.find((x) => x.id === id);
    if (!g) throw new Error(`${this.box.spec.id}: no gear ${id}`);
    return g;
  }

  private gearMaterial(def: GearDef, base: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
    // Its own copy of the body's tint, so the power glow lights this gear alone.
    const material = this.own(base.clone());
    this.gearMaterials.set(def.id, material);
    this.gearMeshes.set(def.id, this.box.meshes.flatMap((mesh, j) => (mesh.a === def.id || mesh.b === def.id ? [j] : [])));
    return material;
  }

  private segments(): number {
    return this.quality === 'low' ? 32 : 64;
  }

  private buildSets(): void {
    const box = this.box;
    const segments = this.segments();
    for (const [planetMember, copies] of Object.entries(box.planets)) {
      const planetDef = box.spec.gears.find((g) => g.member === planetMember)!;
      const mates = box.meshes.filter((m) => m.a === planetDef.id || m.b === planetDef.id).map((m) => straight(this.gear(m.a === planetDef.id ? m.b : m.a)));
      const planet = straight(planetDef);
      const sun = mates.find((g) => !g.internal)!;
      const ringDef = mates.find((g) => g.internal)!;
      const k = this.sets.length + 1;
      const sunRoot = drawnGear({ ...sun, boreRadius: 0 }).rf;
      const hub = Math.max(SHAFT_IN + 4, 0.55 * sunRoot);
      const pin = (planet.bore ?? 0) / 2;
      const planetTip = drawnGear({ ...planet, boreRadius: 0 }).ra;
      const ringR = (ringDef.module * ringDef.teeth) / 2;
      const rim = ringR + RIM_MODULES * ringDef.module;
      const z = -sun.z;
      const width = sun.faceWidth;

      // Sun on its sleeve.
      const sunView = this.member(sun.member);
      const sunGeo = acquireGearGeometry({ ...sun, boreRadius: hub }, this.quality);
      this.acquired.push(sunGeo);
      const sunMesh = tag(new THREE.Mesh(sunGeo, this.gearMaterial(sun, sunView.material)), 'gbx-ps-sun');
      sunMesh.userData.gear = sun.id;
      sunMesh.position.z = z * MM;
      sunMesh.rotation.z = -(box.phases[sun.id] ?? 0);
      sunView.spin.add(sunMesh);
      sunView.spin.add(tag(new THREE.Mesh(ring(hub - WALL, hub, width + 6, z, segments), sunView.material), 'gbx-ps-sun'));

      // Ring with its rim: the ring member's drum (buildRingMember) joins the two.
      const ringView = this.member(ringDef.member);
      const ringGeo = acquireRingGeometry({ ...ringDef, outerRadius: rim }, this.quality);
      this.acquired.push(ringGeo);
      const ringMaterial = this.gearMaterial(ringDef, ringView.material);
      this.ringMaterials.add(ringMaterial);
      const ringMesh = tag(new THREE.Mesh(ringGeo, ringMaterial), 'gbx-ps-ring');
      ringMesh.userData.gear = ringDef.id;
      ringMesh.position.z = z * MM;
      ringMesh.rotation.z = -(box.phases[ringDef.id] ?? 0);
      ringView.spin.add(ringMesh);

      // Carrier: two plates and the pins. The engine's carrier opens onto the input shaft; the held one onto the case.
      const carrierView = this.member(copies.carrier);
      const plateIn = copies.carrier === ENGINE_CARRIER ? SHAFT_IN : hub + 2;
      const plateOut = Math.min(copies.radius + 0.6 * planetTip, ringR - 1.6 * ringDef.module);
      const plates = merge([
        ring(plateIn, plateOut, PLATE, z + width / 2 + 2 + PLATE / 2, segments),
        ring(hub + 2, plateOut, PLATE, z - width / 2 - 2 - PLATE / 2, segments),
        ...copies.angles.map((a) => zCylinder(pin * MM, (width + 4 + 2 * PLATE) * MM, 16, copies.radius * Math.sin(a) * MM, copies.radius * Math.cos(a) * MM, z * MM)),
      ]);
      const part = copies.carrier === ENGINE_CARRIER ? 'gbx-ps-carrier' : 'gbx-ps-held-carrier';
      carrierView.spin.add(tag(new THREE.Mesh(plates, carrierView.material), part));
      if (copies.carrier === REDUCTION_CARRIER) {
        // Bolted to the case on MG2's side: a web from its back plate out past the ring, and four arms on to the case.
        const zw = z - width / 2 - 2 - PLATE / 2;
        const arms = [0, 1, 2, 3].map((i) => {
          const a = (i + 0.5) * (TAU / 4);
          const r0 = rim + 6;
          const r1 = MG2_DRAW.statorOuter;
          return box3(r0, r1, a, zw);
        });
        carrierView.spin.add(tag(new THREE.Mesh(merge([ring(plateOut - 2, rim + 8, PLATE, zw, segments), ...arms]), carrierView.material), part));
      }

      // Planets: one instance per copy on the carrier.
      const planetGeo = acquireGearGeometry({ ...planet, boreRadius: pin }, this.quality);
      this.acquired.push(planetGeo);
      const planetMaterial = this.gearMaterial(planet, this.own(new THREE.MeshStandardMaterial({ color: '#c9cdd1', metalness: 0.9, roughness: 0.3 })));
      const planets = tag(new THREE.InstancedMesh(planetGeo, planetMaterial, copies.angles.length), 'gbx-ps-planet');
      planets.userData.gear = planet.id;
      planets.castShadow = true;
      carrierView.spin.add(planets);
      const set: SetView = {
        k, z, width, sun, planet, ring: ringDef, carrier: copies.carrier,
        planetIndex: box.members.indexOf(planetMember), carrierIndex: box.members.indexOf(copies.carrier),
        hub, rim, planets, phases: copies.phases[planet.id]!, angles: copies.angles, radius: copies.radius,
      };
      this.sets.push(set);
      this.placePlanets(set, 0, 0);
    }
    if (this.sets.length !== 2) throw new Error(`${box.spec.id}: a power-split box has two planetary sets`);
    // The split set (engine's carrier) is set 1, the reduction set 2, whatever order the planets came in.
    this.sets.sort((a, b) => (a.carrier === ENGINE_CARRIER ? -1 : b.carrier === ENGINE_CARRIER ? 1 : 0));
  }

  /**
   * The ring member: one drum with both ring gears inside and the counter drive gear outside, from the split set's back
   * face to the reduction set's front face, so the reduction carrier reaches the case behind it.
   */
  private buildRingMember(): void {
    const segments = this.segments();
    const [split, reduction] = this.sets as [SetView, SetView];
    const view = this.member(RING);
    const drive = this.gear('counter-drive');
    const driveRoot = drawnGear({ ...drive, boreRadius: 0 }).rf;
    const r = Math.min(Math.max(split.rim, reduction.rim) + 2, driveRoot - 4);
    const zFront = split.z - split.width / 2 + WALL;
    const zBack = reduction.z + reduction.width / 2 - WALL;
    const parts = [
      ring(r - WALL, r, zFront - zBack, (zFront + zBack) / 2, segments),
      // A rim inside the drum reaches out to it at the face toward the other set.
      ...[split, reduction].filter((s) => s.rim < r - WALL).map((s) => ring(s.rim - 1, r, WALL, s.z + (s === split ? -s.width / 2 + WALL / 2 : s.width / 2 - WALL / 2), segments)),
    ];
    this.ringMaterials.add(view.material);
    view.spin.add(tag(new THREE.Mesh(merge(parts), view.material), 'gbx-ps-ring'));
    // The counter drive gear on the drum.
    const geo = acquireGearGeometry({ ...drive, boreRadius: r - 1 }, this.quality);
    this.acquired.push(geo);
    const mesh = tag(new THREE.Mesh(geo, this.gearMaterial(drive, view.material)), 'gbx-ps-counter-drive');
    mesh.userData.gear = drive.id;
    mesh.position.z = -drive.z * MM;
    mesh.rotation.z = -(this.box.phases[drive.id] ?? 0);
    view.spin.add(mesh);
    this.front = Math.max(this.front, split.z + split.width / 2);
    this.back = Math.min(this.back, reduction.z - reduction.width / 2);
  }

  /** MG1 in front of the split set, MG2 behind the reduction set: a rotor on each sun's sleeve, a still stator round it. */
  private buildMotors(): void {
    const segments = this.segments();
    const [split, reduction] = this.sets as [SetView, SetView];
    const motor = (id: string, set: SetView, d: MotorDraw, side: 1 | -1, part: 'gbx-mg1' | 'gbx-mg2'): number => {
      // Middle of the stack, scene-side mm: past the set's carrier plate and the end turns.
      const z = set.z + side * (set.width / 2 + 2 + PLATE + MOTOR_GAP + END_TURN + d.length / 2);
      const view = this.member(id);
      // The rotor: laminations as a thick tube, a web down to the sun's sleeve, the sleeve itself.
      const rotor = merge([
        ring(d.rotorInner, d.rotorOuter, d.length, z, segments),
        ring(set.hub - WALL, d.rotorInner + 1, WALL + 1, z - side * (d.length / 2 - WALL), segments),
        ring(set.hub - WALL, set.hub, Math.abs(z - set.z) + d.length / 2, (z + set.z) / 2 + (side * d.length) / 4, segments),
      ]);
      view.spin.add(tag(new THREE.Mesh(rotor, view.material), part));
      // The stator: a laminated ring, glass in the X-ray so the rotor shows, and the copper end turns at both ends.
      const statorIn = d.statorInner;
      const stator = new THREE.Mesh(ring(statorIn, d.statorOuter, d.length, z, segments), this.own(new THREE.MeshStandardMaterial({ color: '#59626b', metalness: 0.6, roughness: 0.5 })));
      tag(stator, `${part}-stator`);
      stator.renderOrder = 4;
      stator.userData.ownOrder = 4;
      this.shells.push({ mesh: stator, solid: stator.material as THREE.Material, glass: this.glass('#7d8c99', 0.06, 0.4) });
      this.mounted.add(stator);
      const copper = this.own(new THREE.MeshStandardMaterial({ color: '#b87333', metalness: 0.8, roughness: 0.35 }));
      const turns = merge(
        [1, -1].map((s) => ring(statorIn + 4, d.statorOuter - 10, END_TURN, z + s * (d.length / 2 + END_TURN / 2), segments)),
      );
      const ends = tag(new THREE.Mesh(turns, copper), `${part}-stator`);
      this.mounted.add(ends);
      // Only outside: in the X-ray they would wall the rotor in.
      this.solidOnly.push(ends);
      this.explode(stator, new THREE.Vector3(0, 1, 0), 2.2 * d.statorOuter);
      this.explode(ends, new THREE.Vector3(0, 1, 0), 2.2 * d.statorOuter);
      const outer = z + side * (d.length / 2 + END_TURN);
      this.front = Math.max(this.front, outer);
      this.back = Math.min(this.back, outer);
      return z;
    };
    this.mg1Z = motor(MG1_ROTOR, split, MG1_DRAW, 1, 'gbx-mg1');
    this.mg2Z = motor(MG2_ROTOR, reduction, MG2_DRAW, -1, 'gbx-mg2');
  }

  /** The input shaft through MG1's rotor to the transaxle damper, which the engine's flywheel turns. */
  private buildInput(): void {
    const view = this.member(ENGINE_CARRIER);
    const split = this.sets[0]!;
    const from = split.z + split.width / 2 + 2 + PLATE;
    const damperZ = this.front + DAMPER_GAP;
    view.spin.add(tag(new THREE.Mesh(zCylinder(SHAFT_IN * MM, (damperZ - from) * MM, 24, 0, 0, ((damperZ + from) / 2) * MM), view.material), 'gbx-ps-input'));
    // The damper: a plate with its springs round the hub (a picture; its stiffness is the drivetrain's damper).
    const segments = this.segments();
    const springs = Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * TAU;
      return zCylinder(9 * MM, 14 * MM, 12, 0.62 * DAMPER_R * Math.sin(a) * MM, 0.62 * DAMPER_R * Math.cos(a) * MM, damperZ * MM);
    });
    const damper = merge([ring(SHAFT_IN, DAMPER_R, 4, damperZ, segments), ring(SHAFT_IN, 26, 22, damperZ, segments), ...springs]);
    view.spin.add(tag(new THREE.Mesh(damper, view.material), 'gbx-ps-damper'));
    this.points.flywheel = new THREE.Vector3(0, 0, (damperZ + 10) * MM);
    this.front = damperZ + 10;
  }

  /** The counter shaft with its driven gear and the final pinion; the differential with its ring gear and the stubs. */
  private buildCounterAndDiff(): void {
    const box = this.box;
    const fd = box.spec.finalDrive!;
    const counter = this.member(COUNTER);
    const diff = this.member(DIFF);
    const place = (def: GearDef, view: MemberView, bore: number, part: PartKey): void => {
      const geo = acquireGearGeometry({ ...def, boreRadius: bore }, this.quality);
      this.acquired.push(geo);
      const mesh = tag(new THREE.Mesh(geo, this.gearMaterial(def, view.material)), part);
      mesh.userData.gear = def.id;
      mesh.position.z = -def.z * MM;
      mesh.rotation.z = -(box.phases[def.id] ?? 0);
      mesh.castShadow = true;
      view.spin.add(mesh);
    };
    const driven = this.gear('counter-driven');
    const pinion = this.gear(fd.pinion);
    const crown = this.gear(fd.ring);
    place(driven, counter, 14, 'gbx-ps-counter');
    place(pinion, counter, 0, 'gbx-ps-final');
    const zs = [-driven.z, -pinion.z];
    const shaftFront = Math.max(...zs) + 20;
    const shaftBack = Math.min(...zs) - 20;
    counter.spin.add(tag(new THREE.Mesh(zCylinder(14 * MM, (shaftFront - shaftBack) * MM, 20, 0, 0, ((shaftFront + shaftBack) / 2) * MM), counter.material), 'gbx-ps-counter'));
    // The differential: its case inside the ring gear, and the halfshafts' stubs out along the axle (parallel to the
    // main axis: the engine stands across the car).
    const caseR = 0.42 * drawnGear({ ...crown, boreRadius: 0 }).rf;
    place(crown, diff, caseR - 2, 'gbx-ps-final');
    const zc = -crown.z;
    const segments = this.segments();
    const shell = lathe([[16, zc + 62], [caseR * 0.55, zc + 46], [caseR, zc + 14], [caseR, zc - 14], [caseR * 0.55, zc - 46], [16, zc - 62]], segments);
    diff.spin.add(tag(new THREE.Mesh(shell, diff.material), 'gbx-ps-diff'));
    const stub = 120;
    diff.spin.add(tag(new THREE.Mesh(zCylinder(13 * MM, stub * MM, 20, 0, 0, (zc + 62 + stub / 2) * MM), diff.material), 'gbx-ps-halfshaft'));
    diff.spin.add(tag(new THREE.Mesh(zCylinder(13 * MM, stub * MM, 20, 0, 0, (zc - 62 - stub / 2) * MM), diff.material), 'gbx-ps-halfshaft'));
  }

  private buildCase(): void {
    const segments = this.quality === 'low' ? 40 : 72;
    const solid = this.own(castAluminiumMaterial());
    solid.side = THREE.DoubleSide;
    const outer = Math.max(MG1_DRAW.statorOuter, MG2_DRAW.statorOuter) + CASE_WALL;
    const front = this.front - DAMPER_GAP + 4;
    const back = this.back - 6;
    const main = lathe(
      [
        [SHAFT_IN + 4, front + 2],
        [outer - 10, front + 2],
        [outer, front - 8],
        [outer, back + 8],
        [outer - 10, back - 2],
        [30, back - 2],
      ],
      segments,
    );
    const shell = (geometry: THREE.BufferGeometry, x: number, y: number): void => {
      const mesh = tag(new THREE.Mesh(geometry, solid), 'gbx-ps-case');
      mesh.position.set(x * MM, y * MM, 0);
      mesh.renderOrder = 5;
      mesh.userData.ownOrder = 5;
      this.shells.push({ mesh, solid, glass: this.glass('#bcd9e4', 0.025, 0.34) });
      this.mounted.add(mesh);
      this.explode(mesh, new THREE.Vector3(0, 1, 0), 2.4 * outer);
    };
    shell(main, 0, 0);
    // The differential's housing round its ring gear, on the differential's axis.
    const fd = this.box.spec.finalDrive!;
    const crown = this.gear(fd.ring);
    const tip = drawnGear({ ...crown, boreRadius: 0 }).ra;
    const zc = -crown.z;
    const diffAxis = this.box.spec.axes.find((a) => a.id === 'diff')!;
    // The counter shaft's housing round its driven gear and the final pinion.
    const driven = this.gear('counter-driven');
    const drivenTip = drawnGear({ ...driven, boreRadius: 0 }).ra;
    const pinion = this.gear(fd.pinion);
    const cz = [-driven.z, -pinion.z];
    const cFront = Math.max(...cz) + 24;
    const cBack = Math.min(...cz) - 24;
    const counterAxis = this.box.spec.axes.find((a) => a.id === 'counter')!;
    shell(lathe([[18, cFront], [drivenTip + 8, cFront], [drivenTip + 8, cBack], [18, cBack]], segments), counterAxis.x, counterAxis.y);
    shell(lathe([[18, zc + 70], [tip * 0.6, zc + 64], [tip + 10, zc + crown.faceWidth / 2 + 10], [tip + 10, zc - crown.faceWidth / 2 - 10], [tip * 0.6, zc - 64], [18, zc - 70]], segments), diffAxis.x, diffAxis.y);
  }

  override setView(view: ViewMode): void {
    super.setView(view);
    const see = view !== 'solid';
    for (const m of this.ringMaterials) {
      if (m.transparent !== see) m.needsUpdate = true;
      m.transparent = see;
      m.opacity = see ? 0.3 : 1;
      m.depthWrite = !see;
    }
  }

  // ---- Frame ----

  private placePlanets(set: SetView, planetAngle: number, carrierAngle: number): void {
    for (let c = 0; c < set.angles.length; c++) {
      const a = set.angles[c]!;
      this.at.set(set.radius * Math.sin(a) * MM, set.radius * Math.cos(a) * MM, set.z * MM);
      this.turn.setFromAxisAngle(this.zAxis, -wrap(set.phases[c]! + planetAngle - carrierAngle));
      this.matrix.compose(this.at, this.turn, this.one);
      set.planets.setMatrixAt(c, this.matrix);
    }
    set.planets.instanceMatrix.needsUpdate = true;
  }

  update(frame: PowerSplitFrame): void {
    for (const m of this.members) m.spin.rotation.z = -wrap(frame.angles[m.index] ?? 0);
    for (const set of this.sets) this.placePlanets(set, frame.angles[set.planetIndex] ?? 0, frame.angles[set.carrierIndex] ?? 0);
    for (const [id, material] of this.gearMaterials) {
      let glow = 0;
      for (const j of this.gearMeshes.get(id)!) glow = Math.max(glow, frame.meshPower[j] ?? 0);
      this.setGlow(material, glow);
    }
  }

  // ---- For tests and the page ----

  /** Where the motors' stacks stand along the axis, scene units, in the mounted frame before centring. */
  motorPlaces(): { mg1: number; mg2: number } {
    return { mg1: this.mg1Z * MM, mg2: this.mg2Z * MM };
  }

  /** World positions of a set's planet centres after the last update (1 the split set, 2 the reduction set). */
  planetCentres(k: number): THREE.Vector3[] {
    const set = this.sets[k - 1]!;
    this.group.updateMatrixWorld(true);
    return set.angles.map((_, c) => {
      set.planets.getMatrixAt(c, this.matrix);
      return new THREE.Vector3().setFromMatrixPosition(this.matrix).applyMatrix4(set.planets.matrixWorld);
    });
  }

  gearMesh(id: string): THREE.Object3D | undefined {
    let found: THREE.Object3D | undefined;
    this.group.traverse((o) => {
      if (!found && o.userData.gear === id) found = o;
    });
    return found;
  }
}
