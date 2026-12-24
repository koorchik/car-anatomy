// Parametric 3D model of a dual-clutch box (stage K13): the clutch basket with the two wet packs K1 and K2 one inside
// the other, the solid inner input shaft (odd speeds) running through the hollow one (even speeds), the output
// shafts with their loose gears and sleeves, the reverse shaft, the final drive (two pinions on one ring gear, or a
// constant pair and a crown wheel and pinion) and a glass case with its bellhousing. Built from the derived Gearbox of
// topology.ts and the description of layouts/dct.ts.
//
// The odd half (K1, the inner shaft, its gears and the loose gears they drive) is tinted with DCT_SIDE.odd, the even
// half with DCT_SIDE.even (palette.ts), as the dash and the charts colour them.
//
// Frame: the gearbox frame of layouts/dct.ts in scene units, the input axis Z at x = y = 0, spec millimetres behind
// the case's front face at −z·MM, so the engine sits at +Z. The crown wheel's axis runs across: its frame is turned so
// its own Z runs along ∓X, as in transaxle-model.ts. A flipped bevel mesh (MeshDef.flip) reads forward as a positive
// crown angle while the crown's own turned frame keeps the plain relation, so it turns by the negative angle here.
//
// A SceneModel<DctFrame> (model-types.ts); what every gearbox model does the same way is in scene-base.ts.

import * as THREE from 'three';
import { BASKET, DCT_FACE_MM, DCT_SHAFT_R, DCT_WALL, DIFF, dctFrame, EVEN, ODD, PINION_SHAFT, REVERSE_SHAFT, RING, SHAFT_STUB, sideOf, TRANSFER, type DctDesc } from '../../drivetrain/layouts/dct.ts';
import type { GearboxPoint } from '../../drivetrain/layouts/transaxle.ts';
import type { GearDef, SleevePlace } from '../../drivetrain/spec.ts';
import type { Gearbox } from '../../drivetrain/topology.ts';
import { extrude, hullShape, merge, MM, zCylinder, type Pulley2D } from '../geometry.ts';
import { castAluminiumMaterial } from '../materials.ts';
import { tag, type SceneModel } from '../model-types.ts';
import { DCT_SIDE } from '../palette.ts';
import { acquireBevelGeometry, bevelSize } from './bevel-mesh.ts';
import { acquireGearGeometry, drawnGear, type MeshQuality } from './gear-mesh.ts';
import type { GearboxFrame } from './gearbox-model.ts';
import { GearboxSceneBase, lathe, ring } from './scene-base.ts';
import type { PartKey } from '../part-keys.ts';

/**
 * What the page turns the model by: the gearbox frame and how hard each clutch works, 0–1 (K1, K2). In a car whose
 * frame has no clutches yet (the overview standing) they do not glow.
 */
export interface DctFrame extends GearboxFrame {
  clutch?: readonly [number, number];
}

export interface DctModelOptions {
  quality?: MeshQuality;
  /**
   * Inner joint centres the differential's two stubs reach, gearbox frame (mm, z behind the front face), in the order of
   * dctFrame().stubs: in a car, the left joint of DriveCar.diffOutputs and its mirror. Absent: no stubs (the table).
   */
  stubs?: [GearboxPoint, GearboxPoint];
}

/** A stub's radius and its inner joint's, in differential case radii (as transaxle-model.ts draws them). */
const STUB = 0.24;
const JOINT = 0.62;

// Layout estimates (not data), mm.
const INNER_R = DCT_SHAFT_R - 4;
const TUBE_IN = DCT_SHAFT_R - 3;
const TUBE_OUT = DCT_SHAFT_R + 3;
const NEEDLE = 4;
const REVERSE_R = 9;
/** A clutch plate with its steel partner, mm per friction face (layouts/dct.ts, as dctFrame places the packs). */
const FACE_MM = DCT_FACE_MM;
const CASE_MARGIN = 6;
const WALL = DCT_WALL;

const TAU = Math.PI * 2;
const wrap = (angle: number): number => angle - Math.floor(angle / TAU) * TAU;
const STEEL = '#b9bdc1';

interface MemberView {
  id: string;
  index: number;
  x: number;
  y: number;
  across: number | null;
  frame: THREE.Group;
  spin: THREE.Group;
  /** Turns by the negative angle: the flipped crown wheel. */
  reversed: boolean;
}

interface GearView {
  def: GearDef;
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  meshes: number[];
  tip: number;
}

export class DctModel extends GearboxSceneBase implements SceneModel<DctFrame> {
  readonly box: Gearbox;
  readonly desc: DctDesc;
  private readonly quality: MeshQuality;
  private readonly members: MemberView[] = [];
  private readonly gears: GearView[] = [];
  private readonly sleeveViews: Array<{ place: SleevePlace; slider: THREE.Object3D; travel: number }> = [];
  private readonly clutchMaterials: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  private readonly steel: THREE.MeshStandardMaterial;
  private readonly side: 1 | -1 | 0;
  /** z of the clutch packs' front and back and of the case's back wall, mm. */
  private packFront = 0;
  private packBack = 0;
  private back = 0;

  constructor(box: Gearbox, desc: DctDesc, options: DctModelOptions = {}) {
    super();
    this.box = box;
    this.desc = desc;
    this.quality = options.quality ?? 'high';
    const spec = box.spec;
    this.side = desc.final.kind === 'bevel' ? desc.final.side : 0;
    this.steel = this.own(new THREE.MeshStandardMaterial({ color: '#a9adb1', metalness: 1, roughness: 0.32 }));
    this.clutchMaterials = [this.sideMaterial(0, 0.75, 0.6), this.sideMaterial(1, 0.75, 0.6)];
    const flipped = box.spec.meshes.some((m) => m.flip);
    const axes = new Map(spec.axes.map((ax) => [ax.id, ax]));
    spec.members.forEach((m, index) => {
      const ax = axes.get(m.axis)!;
      const frame = new THREE.Group();
      const across = ax.across ?? null;
      if (across === null) frame.position.set(ax.x * MM, ax.y * MM, 0);
      else {
        frame.position.set(ax.x * MM, ax.y * MM, -across * MM);
        frame.rotation.y = (this.side < 0 ? 1 : -1) * (Math.PI / 2);
      }
      const spin = new THREE.Group();
      frame.add(spin);
      this.mounted.add(frame);
      this.members.push({ id: m.id, index, x: ax.x, y: ax.y, across, frame, spin, reversed: across !== null && flipped });
    });
    try {
      this.buildGears();
      this.buildShafts();
      this.buildClutches();
      this.buildSleeves();
      this.buildDifferential();
      if (options.stubs) this.buildStubs(options.stubs);
      this.buildCase();
    } catch (error) {
      this.dispose();
      throw error;
    }
    this.mounted.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(this.mounted);
    this.mounted.position.set(0, -bounds.min.y, -(bounds.min.z + bounds.max.z) / 2);
    this.setView('xray');
  }

  // ---- Building ----

  private member(id: string): MemberView {
    return this.members.find((m) => m.id === id)!;
  }

  /** Steel with a share of a side's colour. */
  private sideMaterial(side: 0 | 1, share: number, roughness = 0.3): THREE.MeshStandardMaterial {
    const color = new THREE.Color(STEEL).lerp(new THREE.Color(side === 0 ? DCT_SIDE.odd : DCT_SIDE.even), share);
    return this.own(new THREE.MeshStandardMaterial({ color, metalness: 0.85, roughness }));
  }

  /** The side a member belongs to: an input shaft, or a loose gear of its speed; null for the rest. */
  private sideOfMember(id: string): 0 | 1 | null {
    if (id === ODD) return 0;
    if (id === EVEN) return 1;
    const m = /^gear-(\d+|R)$/.exec(id);
    if (!m) return null;
    return m[1] === 'R' ? sideOf(this.desc.reverse.shares) : sideOf(Number(m[1]));
  }

  private partOf(def: GearDef): PartKey {
    if (def.id === RING || def.id.startsWith('final-pinion')) return 'gbx-final-drive';
    if (def.id === TRANSFER || def.id.startsWith('constant-')) return 'gbx-dct-transfer';
    if (def.member === REVERSE_SHAFT) return 'gbx-dct-reverse-shaft';
    if (def.member === ODD || def.member === EVEN) return 'gbx-dct-gear-fixed';
    return 'gbx-dct-gear-loose';
  }

  private buildGears(): void {
    const box = this.box;
    for (const def of box.spec.gears) {
      const m = this.member(def.member);
      const meshes = box.meshes.flatMap((mesh, j) => (mesh.a === def.id || mesh.b === def.id ? [j] : []));
      const side = this.sideOfMember(def.member);
      const material = side === null ? this.own(new THREE.MeshStandardMaterial({ color: STEEL, metalness: 1, roughness: 0.28 })) : this.sideMaterial(side, 0.45, 0.28);
      let geometry: THREE.BufferGeometry;
      let tip: number;
      let phase = box.phases[def.id] ?? 0;
      let z = -def.z * MM;
      if (def.cone !== undefined) {
        const bore = def.id === RING ? this.diffRadius() : 0;
        const shape = { teeth: def.teeth, module: def.module, pressureAngle: def.pressureAngle, shift: def.shift, faceWidth: def.faceWidth, cone: def.cone, boreRadius: bore };
        geometry = acquireBevelGeometry(shape, this.quality);
        tip = bevelSize(shape).tip;
        // Tooth on gap where the pitch cones touch, as transaxle-model.ts.
        const pinionTouch = this.side > 0 ? Math.PI / 2 : (3 * Math.PI) / 2;
        const crownTouch = this.side > 0 ? (3 * Math.PI) / 2 : Math.PI / 2;
        phase = def.id === RING ? crownTouch + Math.PI / def.teeth : pinionTouch;
        z = def.id === RING ? 0 : -this.member(DIFF).across! * MM;
      } else {
        const tipShortening = Math.max(0, ...meshes.map((j) => box.meshes[j]!.geometry.tipShortening));
        const drawn = drawnGear({ ...def, boreRadius: 0, tipShortening });
        const loose = /^gear-/.test(def.member);
        const bore = def.id === RING ? this.diffRadius() : def.member === EVEN ? TUBE_IN : loose ? Math.min(DCT_SHAFT_R + NEEDLE, 0.5 * (DCT_SHAFT_R + drawn.rf)) : 0;
        geometry = acquireGearGeometry({ ...def, boreRadius: bore, tipShortening }, this.quality);
        tip = drawn.ra;
      }
      this.acquired.push(geometry);
      const mesh = tag(new THREE.Mesh(geometry, material), this.partOf(def));
      mesh.userData.gear = def.id;
      mesh.position.z = z;
      mesh.rotation.z = -phase;
      mesh.castShadow = true;
      m.spin.add(mesh);
      this.gears.push({ def, mesh, material, meshes, tip });
    }
    this.back = Math.max(...box.spec.gears.filter((g) => g.cone === undefined).map((g) => g.z + g.faceWidth / 2), ...(box.spec.sleeves ?? []).map((s) => s.z + s.width / 2 + s.gap)) + WALL;
  }

  /** The differential case's radius, mm: half the ring gear's (crown wheel's) pitch radius. */
  private diffRadius(): number {
    const ring = this.box.spec.gears.find((g) => g.id === RING)!;
    return (0.5 * ring.module * ring.teeth) / 2 / (ring.cone === undefined ? Math.cos((Math.abs(ring.helix) * Math.PI) / 180) : 1);
  }

  private gearsOf(member: string): GearDef[] {
    return this.box.spec.gears.filter((g) => g.member === member);
  }

  private buildShafts(): void {
    const segments = this.quality === 'low' ? 18 : 28;
    const c = this.desc.clutches;
    const packW = FACE_MM * Math.max(c.odd.faces, c.even.faces);
    this.packBack = -10;
    this.packFront = this.packBack - packW;
    const add = (member: string, geometry: THREE.BufferGeometry, part: PartKey, material: THREE.Material = this.steel) => {
      const mesh = tag(new THREE.Mesh(geometry, material), part);
      mesh.castShadow = true;
      this.member(member).spin.add(mesh);
    };
    const span = (from: number, to: number) => ({ length: (to - from) * MM, middle: -((from + to) / 2) * MM });
    // The inner shaft from K1's hub (in front of the packs) to the back wall; the hollow one from K2's hub behind them
    // to its last gear.
    const inner = span(this.packFront - 8, this.back - WALL / 2);
    add(ODD, zCylinder(INNER_R * MM, inner.length, segments, 0, 0, inner.middle), 'gbx-dct-odd-shaft', this.sideMaterial(0, 0.55));
    const evenBack = Math.max(...this.gearsOf(EVEN).map((g) => g.z + g.faceWidth / 2)) + 4;
    const tubeFrom = this.packBack + 3;
    add(EVEN, lathe([[TUBE_IN, -tubeFrom], [TUBE_OUT, -tubeFrom], [TUBE_OUT, -evenBack], [TUBE_IN, -evenBack], [TUBE_IN, -tubeFrom]], segments), 'gbx-dct-even-shaft', this.sideMaterial(1, 0.55));
    // Output shafts from their front gear to the back wall; the reverse shaft and the pinion shaft only as long as their gears.
    for (const m of this.members) {
      if (!/^output-/.test(m.id) && m.id !== REVERSE_SHAFT && m.id !== PINION_SHAFT) continue;
      const own = this.gearsOf(m.id).filter((g) => g.cone === undefined);
      const front = Math.min(...own.map((g) => g.z - g.faceWidth / 2));
      const rear = Math.max(...own.map((g) => g.z + g.faceWidth / 2));
      if (m.id === REVERSE_SHAFT) {
        const s = span(front - SHAFT_STUB, rear + SHAFT_STUB);
        add(m.id, zCylinder(REVERSE_R * MM, s.length, segments, 0, 0, s.middle), 'gbx-dct-reverse-shaft');
      } else if (m.id === PINION_SHAFT) {
        const pinion = this.gearsOf(m.id).find((g) => g.cone !== undefined)!;
        const heel = this.member(DIFF).across! - bevelSize({ ...pinion, cone: pinion.cone!, boreRadius: 0 }).heelZ;
        const s = span(heel, rear + 6);
        add(m.id, zCylinder(DCT_SHAFT_R * MM, s.length, segments, 0, 0, s.middle), 'gbx-dct-output');
      } else {
        const pinion = this.gearsOf(m.id).find((g) => g.cone !== undefined);
        const start = pinion ? this.member(DIFF).across! - bevelSize({ ...pinion, cone: pinion.cone!, boreRadius: 0 }).heelZ : front - 4;
        const s = span(start, this.back - WALL / 2);
        add(m.id, zCylinder(DCT_SHAFT_R * MM, s.length, segments, 0, 0, s.middle), 'gbx-dct-output');
      }
    }
  }

  /** The basket and the two packs in front of the case, K1 round K2, with the hubs to the two shafts. */
  private buildClutches(): void {
    const segments = this.quality === 'low' ? 32 : 56;
    const c = this.desc.clutches;
    const outer = c.odd.rOut;
    const plates = (rIn: number, rOut: number, faces: number, odd: boolean): THREE.BufferGeometry[] => {
      const list: THREE.BufferGeometry[] = [];
      const n = Math.max(1, Math.round(faces / 2));
      const pitch = (this.packBack - this.packFront) / (2 * n);
      for (let k = 0; k < 2 * n; k++) {
        const z = this.packFront + (k + 0.5) * pitch;
        // Friction plates on the hub (the shaft's), steel ones on the basket: they alternate.
        if ((k % 2 === 0) === odd) list.push(ring(rIn, rOut - 3, pitch * 0.8, -z, segments));
      }
      return list;
    };
    const basket = this.member(BASKET);
    const steelPlates = [...plates(c.odd.rIn + 3, c.odd.rOut, c.odd.faces, false), ...plates(c.even.rIn + 3, c.even.rOut, c.even.faces, false)];
    const drum = lathe(
      [
        [DCT_SHAFT_R + 6, this.packFront - 14], [outer + 6, this.packFront - 14], [outer + 6, this.packBack + 2], [outer + 2, this.packBack + 2],
        [outer + 2, this.packFront - 10], [DCT_SHAFT_R + 6, this.packFront - 10], [DCT_SHAFT_R + 6, this.packFront - 14],
      ].map(([r, z]) => [r!, -z!] as [number, number]),
      segments,
    );
    // K2's steel plates hang from an inner drum between the two packs.
    const innerDrum = lathe([[c.even.rOut + 1, -(this.packFront - 10)], [c.even.rOut + 3, -(this.packFront - 10)], [c.even.rOut + 3, -this.packBack], [c.even.rOut + 1, -this.packBack], [c.even.rOut + 1, -(this.packFront - 10)]], segments);
    const basketMesh = tag(new THREE.Mesh(merge([drum, innerDrum, ...steelPlates]), this.steel), 'gbx-dct-basket');
    basketMesh.castShadow = true;
    basket.spin.add(basketMesh);
    this.peripheral.push(basketMesh);
    // The friction plates on their hubs: K1's hub in front of the packs to the inner shaft, K2's behind them to the tube.
    const k1Hub = ring(INNER_R, c.odd.rIn + 3, 3, -(this.packFront - 5), segments);
    const k1Drum = lathe([[c.odd.rIn, -(this.packFront - 5)], [c.odd.rIn + 3, -(this.packFront - 5)], [c.odd.rIn + 3, -this.packBack], [c.odd.rIn, -this.packBack], [c.odd.rIn, -(this.packFront - 5)]], segments);
    const k1 = tag(new THREE.Mesh(merge([k1Hub, k1Drum, ...plates(c.odd.rIn + 3, c.odd.rOut, c.odd.faces, true)]), this.clutchMaterials[0]), 'gbx-dct-k1');
    const k2Hub = ring(TUBE_IN, c.even.rIn + 3, 3, -(this.packBack + 1.5), segments);
    const k2Drum = lathe([[c.even.rIn, -this.packFront], [c.even.rIn + 3, -this.packFront], [c.even.rIn + 3, -this.packBack], [c.even.rIn, -this.packBack], [c.even.rIn, -this.packFront]], segments);
    const k2 = tag(new THREE.Mesh(merge([k2Hub, k2Drum, ...plates(c.even.rIn + 3, c.even.rOut, c.even.faces, true)]), this.clutchMaterials[1]), 'gbx-dct-k2');
    k1.castShadow = k2.castShadow = true;
    this.member(ODD).spin.add(k1);
    this.member(EVEN).spin.add(k2);
    for (const o of [basket.frame]) this.explode(o, new THREE.Vector3(0, 0, 1.2), outer);
  }

  private buildSleeves(): void {
    const segments = this.quality === 'low' ? 24 : 40;
    const elements = new Map(this.box.spec.elements.map((e) => [e.id, e]));
    const hubMaterial = this.own(new THREE.MeshStandardMaterial({ color: '#9da2a7', metalness: 1, roughness: 0.36 }));
    for (const place of this.box.spec.sleeves ?? []) {
      const shaft = this.member(place.shaft!);
      const engaged = [place.front, place.back].flatMap((id) => (id ? [elements.get(id)!.a] : []));
      const roots = this.gears.filter((g) => engaged.includes(g.def.member)).map((g) => drawnGear({ ...g.def, boreRadius: 0 }).rf);
      const hubR = Math.max(DCT_SHAFT_R + 6, Math.min(...roots) - 6);
      const sleeveR = hubR + 5;
      const hub = tag(new THREE.Mesh(ring(DCT_SHAFT_R, hubR, place.width - 1, -place.z, segments), hubMaterial), 'gbx-ta-synchro-hub');
      const sleeve = tag(new THREE.Mesh(ring(hubR - 1, sleeveR, place.width - 1, 0, segments), this.steel), 'gbx-synchro-sleeve');
      sleeve.position.z = -place.z * MM;
      hub.castShadow = sleeve.castShadow = true;
      shaft.spin.add(hub, sleeve);
      this.sleeveViews.push({ place, slider: sleeve, travel: (place.gap - 1) * MM });
    }
  }

  private buildDifferential(): void {
    const diff = this.member(DIFF);
    const ring = this.box.spec.gears.find((g) => g.id === RING)!;
    const R = this.diffRadius();
    const h = 1.25 * R;
    const segments = this.quality === 'low' ? 24 : 40;
    // Along the case's own axis (its spin group's Z), mm: the ring gear's plane, or a little toward the crown wheel.
    const c = ring.cone === undefined ? -ring.z : (-0.35 * ring.module * this.box.spec.gears.find((g) => g.id.startsWith('final-pinion'))!.teeth) / 2;
    const body = lathe([[0.3 * R, c - h], [0.62 * R, c - h], [R, c - 0.45 * h], [R, c + 0.45 * h], [0.62 * R, c + h], [0.3 * R, c + h], [0.3 * R, c - h]], segments);
    const caseMesh = tag(new THREE.Mesh(body, this.own(new THREE.MeshStandardMaterial({ color: '#8f8a80', metalness: 0.85, roughness: 0.45 }))), 'gbx-diff-case');
    caseMesh.castShadow = true;
    diff.spin.add(caseMesh);
    this.explode(diff.frame, new THREE.Vector3(0, -1.4, 0), 100);
  }

  /** The differential's two stubs with their inner joints, turning with the case, out to the car's joints. */
  private buildStubs(ends: [GearboxPoint, GearboxPoint]): void {
    const frame = dctFrame(this.box.spec);
    const d = frame.diff;
    const diff = this.member(DIFF);
    const segments = this.quality === 'low' ? 24 : 40;
    const along = (p: GearboxPoint): number => (d.axis === 'z' ? -p[2] : -this.side * (p[0] - diff.x));
    const c = along(d.centre);
    const R = d.radius;
    const h = d.halfLength;
    const shaftMaterial = this.own(new THREE.MeshStandardMaterial({ color: '#9ea3a8', metalness: 1, roughness: 0.3 }));
    const bootMaterial = this.own(new THREE.MeshStandardMaterial({ color: '#2a2b2e', metalness: 0, roughness: 0.75 }));
    ends.forEach((p, i) => {
      const end = along(p);
      const sign = end < c ? -1 : 1;
      const start = c + sign * (h - 0.02 * h);
      const jointHalf = JOINT * R * 0.9;
      const shaftEnd = end - sign * jointHalf;
      if (sign * (shaftEnd - start) <= 0) throw new Error(`${this.box.spec.id}: a stub end lies inside the differential case`);
      const stub = tag(new THREE.Mesh(zCylinder(STUB * R * MM, Math.abs(shaftEnd - start) * MM, segments, 0, 0, ((start + shaftEnd) / 2) * MM), shaftMaterial), 'gbx-halfshaft');
      const housing = lathe(
        [
          [STUB * R, end - sign * jointHalf * 1.15], [0.55 * JOINT * R, end - sign * jointHalf], [JOINT * R, end - sign * 0.6 * jointHalf],
          [JOINT * R, end + sign * 0.55 * jointHalf], [STUB * R, end + sign * 0.55 * jointHalf], [STUB * R, end - sign * jointHalf * 1.15],
        ],
        segments,
      );
      const joint = tag(new THREE.Mesh(housing, shaftMaterial), 'gbx-cv-joint');
      const boot = tag(new THREE.Mesh(lathe([[0.8 * JOINT * R, end + sign * 0.55 * jointHalf], [0.42 * JOINT * R, end + sign * 1.5 * jointHalf], [STUB * R, end + sign * 1.5 * jointHalf]], segments), bootMaterial), 'gbx-cv-joint');
      for (const mesh of [stub, joint, boot]) {
        mesh.castShadow = true;
        diff.spin.add(mesh);
      }
      this.points[`stub${i}`] = new THREE.Vector3(p[0] * MM, p[1] * MM, -p[2] * MM);
    });
  }

  private buildCase(): void {
    const spec = this.box.spec;
    const solid = this.own(castAluminiumMaterial());
    const glass = this.glass('#bcd9e4', 0.025, 0.34);
    const shell = (geometry: THREE.BufferGeometry, part: PartKey, order: number): THREE.Mesh => {
      const mesh = tag(new THREE.Mesh(geometry, solid), part);
      mesh.userData.ownOrder = order;
      mesh.renderOrder = order;
      this.shells.push({ mesh, solid, glass });
      this.mounted.add(mesh);
      return mesh;
    };
    const circles: Pulley2D[] = [];
    for (const m of this.members) {
      if (m.across !== null) continue;
      const tips = this.gears.filter((g) => g.def.member === m.id || (m.id !== DIFF && this.member(g.def.member).x === m.x && this.member(g.def.member).y === m.y && this.member(g.def.member).across === null)).filter((g) => g.def.cone === undefined).map((g) => g.tip);
      if (tips.length) circles.push({ x: m.x * MM, y: m.y * MM, r: (Math.max(...tips) + CASE_MARGIN) * MM });
    }
    const section = hullShape(circles);
    const caseGeo = extrude(section, (this.back + WALL) * MM, { thickness: 2 * MM, segments: 2 }, 12);
    caseGeo.translate(0, 0, -((this.back - WALL) / 2) * MM);
    this.explode(shell(caseGeo, 'gbx-case', 5), new THREE.Vector3(0, 2.2, 0), 100);
    // The crown wheel's housing round its axis, across the case.
    if (this.side !== 0) {
      const crown = spec.gears.find((g) => g.id === RING)!;
      const size = bevelSize({ ...crown, cone: crown.cone!, boreRadius: 0 });
      const diff = this.member(DIFF);
      const r = size.tip + CASE_MARGIN;
      const half = 1.3 * this.diffRadius() + CASE_MARGIN;
      const housing = lathe([[0.62 * this.diffRadius(), -half], [r - 10, -half], [r, -half + 10], [r, half - 10], [r - 10, half], [0.62 * this.diffRadius(), half]], this.quality === 'low' ? 32 : 56);
      housing.rotateY(Math.PI / 2);
      housing.translate((diff.x + this.side * 0.35 * crown.module * spec.gears.find((g) => g.id.startsWith('final-pinion'))!.teeth / 2) * MM, diff.y * MM, -diff.across! * MM);
      this.explode(shell(housing, 'gbx-case', 5), new THREE.Vector3(0, 2.2, 0), 100);
    }
    // The bellhousing round the basket, open toward the engine (scene z in mm: the engine side is positive).
    const rB = this.desc.clutches.odd.rOut + 14;
    const zEnd = 22 - this.packFront;
    const bell = merge([
      lathe([[rB, -2], [rB + 6, -2], [rB + 6, zEnd], [rB, zEnd], [rB, -2]], this.quality === 'low' ? 32 : 56),
      lathe([[DCT_SHAFT_R + 10, -2], [rB, -2], [rB, 4], [DCT_SHAFT_R + 10, 4], [DCT_SHAFT_R + 10, -2]], this.quality === 'low' ? 32 : 56),
    ]);
    this.explode(shell(bell, 'gbx-bellhousing', 6), new THREE.Vector3(0, 0, 2.6), 100);
    // Where the engine's block meets it (dctFrame's bellhousing, so the car places the box where the 3D draws it).
    this.points.bellhousing = new THREE.Vector3(0, 0, -dctFrame(this.box.spec).bellhousing * MM);
    this.points.input = new THREE.Vector3(0, 0, -(this.packFront - 14) * MM);
    // Pulled apart: the output shafts and the reverse shaft away from the input axis.
    for (const m of this.members) {
      const away = Math.hypot(m.x, m.y);
      if (m.across !== null || m.id === DIFF || away < 1e-6) continue;
      if (/^output-/.test(m.id) || m.id === REVERSE_SHAFT || m.id === PINION_SHAFT || /^gear-/.test(m.id)) this.explode(m.frame, new THREE.Vector3((m.x / away) * 1.3, (m.y / away) * 1.3, 0), 100);
    }
  }

  // ---- SceneModel ----

  update(frame: DctFrame): void {
    for (const m of this.members) {
      const a = wrap(frame.angles[m.index] ?? 0);
      m.spin.rotation.z = m.reversed ? a : -a;
    }
    for (const s of this.sleeveViews) {
      const p = Math.max(-1, Math.min(1, frame.sleeves[s.place.id] ?? 0));
      s.slider.position.z = -s.place.z * MM - p * s.travel;
    }
    for (const g of this.gears) {
      let glow = 0;
      for (const j of g.meshes) glow = Math.max(glow, frame.meshPower[j] ?? 0);
      this.setGlow(g.material, glow);
    }
    this.setGlow(this.clutchMaterials[0], frame.clutch?.[0] ?? 0);
    this.setGlow(this.clutchMaterials[1], frame.clutch?.[1] ?? 0);
  }

  memberFrame(id: string): THREE.Group | undefined {
    return this.members.find((m) => m.id === id)?.frame;
  }

  gearMesh(id: string): THREE.Mesh | undefined {
    return this.gears.find((g) => g.def.id === id)?.mesh;
  }
}
