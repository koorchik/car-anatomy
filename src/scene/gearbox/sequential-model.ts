// Parametric 3D model of a motorcycle's sequential gearbox (stage K17a): the mainshaft with its fixed gears, the
// countershaft with its loose gears and the dog rings between them, the forks, the shift drum with its tracks, the
// primary drive (crank gear and the clutch basket) in front and the front sprocket with a run of chain behind, in a
// crankcase that is glass in the X-ray view.
//
// Everything that moves follows the drum: a fork's pin sits in its track, so the fork and its ring stand where the
// track is under the pin at the drum's angle. The track is drawn from the same function, so the pin never leaves it.
// Gears turn with their members' angles and the phases of topology.ts (the primary pair's phase is set here, as the
// pair is not in the GearboxSpec).
//
// Frame (`mounted`): the mainshaft on Z at x = y = 0, the countershaft below it, spec millimetres behind the case's
// front face map to −z·MM, so the clutch side is +Z. Angles turn clockwise seen from the front, as everywhere.
//
// A SceneModel<SequentialFrame> (model-types.ts); what every gearbox model does the same way is in scene-base.ts.

import * as THREE from 'three';
import { direction, meshPhase } from '../../drivetrain/gear-geometry.ts';
import { COUNTERSHAFT, drumPoses, drumTurns, MAINSHAFT, type SequentialDesc } from '../../drivetrain/layouts/sequential.ts';
import type { GearDef, SleevePlace } from '../../drivetrain/spec.ts';
import type { Gearbox } from '../../drivetrain/topology.ts';
import type { Degrees, Millimetres, Radians } from '../../shared/units.ts';
import { extrude, gearShape, hullShape, merge, MM, zCylinder } from '../geometry.ts';
import { castAluminiumMaterial } from '../materials.ts';
import { tag, type SceneModel } from '../model-types.ts';
import { acquireGearGeometry, drawnGear, type MeshQuality } from './gear-mesh.ts';
import { GearboxSceneBase, lathe } from './scene-base.ts';

/** What the model draws in a frame. */
export interface SequentialFrame {
  /** Angle of every member of the box, rad, in `Gearbox.members` order. */
  angles: ArrayLike<number>;
  /** Crank angle, rad (the crank gear turns with it). */
  crank: number;
  /** The drum's position in drum stops, fractional while it turns (SequentialControl.drum). */
  drum: number;
  /** The power path glows: 0 in neutral or with the clutch out, 1 under load. */
  glow: number;
  /** The gear that carries the power ('1'…), or null: its pair and the primary drive glow. */
  path: string | null;
}

export interface SequentialModelOptions {
  quality?: MeshQuality;
  /**
   * The motorcycle's parts round the box: the primary drive and clutch basket in front, the sprocket and chain behind.
   * Off for a dog box in a car (the gearbox designer, stage K10b), whose countershaft drives a propshaft. Default on.
   */
  bikeParts?: boolean;
  /** Chain pitch, mm, and the front sprocket's teeth. */
  chainPitchMm?: number;
  sprocketTeeth?: number;
}

// Layout estimates (not data), mm.
const SHAFT_R = 8.5;
/** Dog ring: inner and outer radius, the dogs' size. */
const RING_IN = 10;
const RING_OUT = 21;
const DOG_H = 4;
const DOG_ARC = 0.42;
/**
 * The drum: where it stands beside the countershaft (further out when the countershaft's gears reach past it, as a
 * car's do), its radius, and the fork rod above it.
 */
const DRUM_X = 66;
const DRUM_CLEAR = 4;
const DRUM_R = 17;
const ROD_R = 4.5;
const ROD_ABOVE = 31;
/** The drum turns this far per full detent (a six-position drum). */
const DETENT_RAD = Math.PI / 3;
/** The primary drive and the clutch basket stand this far in front of the case wall. */
const PRIMARY_Z = -26;
const BASKET_DEPTH = 34;
/** The front sprocket stands this far behind the last gear, and the chain runs this far toward the rear wheel. */
const SPROCKET_GAP = 22;
const CHAIN_RUN = 120;
const CASE_MARGIN = 7;

const TAU = Math.PI * 2;
const wrap = (angle: number): number => angle - Math.floor(angle / TAU) * TAU;
const smooth = (u: number): number => u * u * (3 - 2 * u);

interface MemberView {
  index: number;
  spin: THREE.Group;
}

interface RingView {
  place: SleevePlace;
  /** Slides along z with the drum: the ring (turning with the countershaft) and its fork (standing). */
  ring: THREE.Object3D;
  fork: THREE.Object3D;
  /** Fork position at each drum stop, −1…1 in units of `travel` mm. */
  poses: number[];
  travel: number;
}

export class SequentialModel extends GearboxSceneBase implements SceneModel<SequentialFrame> {
  readonly box: Gearbox;
  readonly desc: SequentialDesc;
  private readonly quality: MeshQuality;
  private readonly members: MemberView[] = [];
  private readonly rings: RingView[] = [];
  private readonly turns: number[];
  private readonly drum: THREE.Group;
  private readonly crankSpin: THREE.Group | null = null;
  private readonly basketSpin: THREE.Group | null = null;
  private readonly chain: THREE.InstancedMesh | null = null;
  private readonly chainLinks: number = 0;
  private readonly chainPitch: number;
  private readonly sprocketR: number = 0;
  private readonly sprocketZ: number;
  private readonly crankPhase: number = 0;
  private readonly basketPhase: number = 0;
  private readonly gearMaterial: THREE.MeshStandardMaterial;
  /** Each speed pair's own material, by gear name, so only the pair that carries the power glows. */
  private readonly pairMaterials = new Map<string, THREE.MeshStandardMaterial>();
  /** The same pairs as arrays, for the frame (no iterator per frame). */
  private readonly pairNames: string[] = [];
  private readonly pairList: THREE.MeshStandardMaterial[] = [];
  /** Index of the countershaft in the frame's angles (the chain runs with it). */
  private readonly outputIndex: number;
  private readonly dummy = new THREE.Object3D();
  private readonly a: number;

  constructor(box: Gearbox, desc: SequentialDesc, o: SequentialModelOptions = {}) {
    super();
    this.box = box;
    this.desc = desc;
    this.quality = o.quality ?? 'high';
    this.chainPitch = o.chainPitchMm ?? 12.7;
    const bike = o.bikeParts ?? true;
    const sprocketTeeth = o.sprocketTeeth ?? 14;
    const spec = box.spec;
    const segments = this.quality === 'high' ? 48 : 28;
    const a = (this.a = desc.centreMm);
    const counterY = -a;
    const steel = () => this.own(new THREE.MeshStandardMaterial({ color: '#b5babf', metalness: 0.9, roughness: 0.3 }));
    this.gearMaterial = steel();
    const dark = this.own(new THREE.MeshStandardMaterial({ color: '#6f757b', metalness: 0.85, roughness: 0.45 }));
    const shaftSteel = this.own(new THREE.MeshStandardMaterial({ color: '#cfd3d6', metalness: 1, roughness: 0.22 }));
    const back = Math.max(...spec.gears.map((g) => g.z + g.faceWidth / 2));
    this.turns = drumTurns(desc.drum);

    // Members: one group each on its axis.
    spec.members.forEach((m, index) => {
      const axis = spec.axes.find((x) => x.id === m.axis)!;
      const frame = new THREE.Group();
      frame.position.set(axis.x * MM, axis.y * MM, 0);
      const spin = new THREE.Group();
      frame.add(spin);
      this.mounted.add(frame);
      this.members.push({ index, spin });
    });
    const member = (id: string) => this.members[spec.members.findIndex((m) => m.id === id)]!;
    this.outputIndex = spec.members.findIndex((m) => m.id === COUNTERSHAFT);

    try {
      // Gears: fixed on the mainshaft, loose (with a bore) on the countershaft.
      for (const def of spec.gears) {
        const loose = def.member !== MAINSHAFT && def.member !== COUNTERSHAFT;
        const drawn = drawnGear({ ...def, boreRadius: 0 });
        const boreRadius = loose ? Math.min(SHAFT_R + 2.5, (SHAFT_R + drawn.rf) / 2) : 0;
        const geometry = acquireGearGeometry({ ...def, boreRadius }, this.quality);
        this.acquired.push(geometry);
        const speed = def.id.slice(def.id.indexOf('-') + 1);
        let pairMaterial = this.pairMaterials.get(speed);
        if (!pairMaterial) {
          pairMaterial = steel();
          this.pairMaterials.set(speed, pairMaterial);
          this.pairNames.push(speed);
          this.pairList.push(pairMaterial);
        }
        const mesh = tag(new THREE.Mesh(geometry, pairMaterial), loose ? 'gbx-seq-gear-loose' : 'gbx-seq-gear-fixed');
        mesh.userData.gear = def.id;
        mesh.position.z = -def.z * MM;
        mesh.rotation.z = -(box.phases[def.id] ?? 0);
        mesh.castShadow = true;
        member(def.member).spin.add(mesh);
        if (loose) this.addGearDogs(def, member(def.member).spin, dark, segments);
      }

      // Shafts: the mainshaft reaches forward into the clutch, the countershaft back to the sprocket (in a car, out of the
      // case to the propshaft).
      const main = zCylinder(SHAFT_R * MM, (back - PRIMARY_Z + BASKET_DEPTH + 8) * MM, segments, 0, 0, -((back + PRIMARY_Z - BASKET_DEPTH) / 2) * MM);
      member(MAINSHAFT).spin.add(tag(new THREE.Mesh(main, shaftSteel), 'gbx-seq-mainshaft'));
      this.sprocketZ = back + SPROCKET_GAP;
      const counter = zCylinder(SHAFT_R * MM, (this.sprocketZ + 12) * MM, segments, 0, 0, -((this.sprocketZ + 12) / 2) * MM);
      // Its card names the sprocket on a bike and the propshaft in a car.
      if (bike) member(COUNTERSHAFT).spin.add(tag(new THREE.Mesh(counter, shaftSteel), 'gbx-seq-countershaft'));
      else member(COUNTERSHAFT).spin.add(tag(new THREE.Mesh(counter, shaftSteel), 'gbx-seq-output'));

      if (bike) {
        // Front sprocket and a run of chain toward the rear wheel (−X).
        this.sprocketR = this.chainPitch / (2 * Math.sin(Math.PI / sprocketTeeth));
        const sprocket = extrude(gearShape((this.sprocketR + 4) * MM, (this.sprocketR - 3.5) * MM, sprocketTeeth, SHAFT_R * MM), 7 * MM, undefined, 8);
        sprocket.translate(0, 0, -this.sprocketZ * MM);
        member(COUNTERSHAFT).spin.add(tag(new THREE.Mesh(sprocket, dark), 'gbx-seq-sprocket'));
        this.chainLinks = 2 * Math.ceil(CHAIN_RUN / this.chainPitch) + Math.ceil(sprocketTeeth / 2);
        const link = new THREE.BoxGeometry(this.chainPitch * 0.9 * MM, 5 * MM, 7.5 * MM);
        this.chain = tag(new THREE.InstancedMesh(link, this.own(new THREE.MeshStandardMaterial({ color: '#555b61', metalness: 0.8, roughness: 0.5 })), this.chainLinks), 'gbx-seq-chain');
        this.chain.frustumCulled = false;
        this.chain.position.set(0, counterY * MM, -this.sprocketZ * MM);
        this.mounted.add(this.chain);
        this.peripheral.push(this.chain);

        // The primary drive: the clutch basket's gear on the mainshaft's axis, the crank gear above it.
        const [zc, zb] = desc.primary.teeth;
        const pm = desc.primary.module;
        const primaryCentre = (pm * (zc + zb)) / 2;
        const gearDef = (teeth: number): GearDef => ({ id: '', member: '', teeth, module: pm, helix: 0 as Degrees, pressureAngle: 20 as Degrees, shift: 0, faceWidth: desc.primary.faceWidth, z: 0 as Millimetres });
        const crankAxis = { x: -primaryCentre * Math.sin(0.5), y: primaryCentre * Math.cos(0.5) };
        const crankFrame = new THREE.Group();
        crankFrame.position.set(crankAxis.x * MM, crankAxis.y * MM, -PRIMARY_Z * MM);
        this.crankSpin = new THREE.Group();
        crankFrame.add(this.crankSpin);
        this.mounted.add(crankFrame);
        const crankGear = acquireGearGeometry({ ...gearDef(zc), boreRadius: 0 }, this.quality);
        const basketGear = acquireGearGeometry({ ...gearDef(zb), boreRadius: SHAFT_R + 6 }, this.quality);
        this.acquired.push(crankGear, basketGear);
        this.crankSpin.add(tag(new THREE.Mesh(crankGear, this.gearMaterial), 'gbx-seq-primary'));
        this.crankSpin.add(tag(new THREE.Mesh(zCylinder(11 * MM, 60 * MM, segments, 0, 0, 22 * MM), shaftSteel), 'gbx-seq-crank'));
        this.crankPhase = 0;
        this.basketPhase = meshPhase(0 as Radians, zc, zb, direction(crankAxis, { x: 0, y: 0 }));
        const basketFrame = new THREE.Group();
        basketFrame.position.z = -PRIMARY_Z * MM;
        this.basketSpin = new THREE.Group();
        basketFrame.add(this.basketSpin);
        this.mounted.add(basketFrame);
        const basketMesh = tag(new THREE.Mesh(basketGear, this.gearMaterial), 'gbx-seq-primary');
        this.basketSpin.add(basketMesh);
        const rBasket = drawnGear({ ...gearDef(zb), boreRadius: 0 }).rf - 3;
        const basket = lathe([[SHAFT_R + 6, 0], [rBasket, 0], [rBasket, BASKET_DEPTH], [rBasket - 3, BASKET_DEPTH], [rBasket - 3, 3], [SHAFT_R + 6, 3]], segments);
        basket.translate(0, 0, (desc.primary.faceWidth / 2) * MM);
        const basketBody = tag(new THREE.Mesh(basket, dark), 'gbx-seq-clutch');
        this.basketSpin.add(basketBody);
        this.explode(basketFrame, new THREE.Vector3(0, 0, 1), 60);
        this.explode(crankFrame, new THREE.Vector3(0, 0, 1), 60);
      }

      // Dog rings, forks and the drum, clear of the countershaft's gears.
      const counterTip = Math.max(...spec.gears.filter((g) => g.member !== MAINSHAFT).map((g) => drawnGear({ ...g, boreRadius: 0 }).ra));
      const drumX = Math.max(DRUM_X, counterTip + DRUM_R + DRUM_CLEAR);
      this.drum = new THREE.Group();
      const drumFrame = new THREE.Group();
      drumFrame.position.set(drumX * MM, counterY * MM, 0);
      drumFrame.add(this.drum);
      this.mounted.add(drumFrame);
      const front = Math.min(...spec.gears.map((g) => g.z - g.faceWidth / 2)) - 4;
      const drumBody = zCylinder(DRUM_R * MM, (back - front + 6) * MM, segments, 0, 0, -((back + front) / 2) * MM);
      this.drum.add(tag(new THREE.Mesh(drumBody, this.own(new THREE.MeshStandardMaterial({ color: '#9aa0a6', metalness: 0.8, roughness: 0.4 }))), 'gbx-seq-drum'));
      const rod = zCylinder(ROD_R * MM, (back - front + 10) * MM, 16, drumX * MM, (counterY + ROD_ABOVE) * MM, -((back + front) / 2) * MM);
      const rodMesh = tag(new THREE.Mesh(rod, shaftSteel), 'gbx-seq-fork');
      this.mounted.add(rodMesh);

      const poses = drumPoses(desc);
      const trackMaterial = this.own(new THREE.MeshStandardMaterial({ color: '#2f3438', metalness: 0.6, roughness: 0.6 }));
      for (const place of spec.sleeves ?? []) {
        const view: RingView = {
          place,
          ring: new THREE.Group(),
          fork: new THREE.Group(),
          poses: poses.map((p) => p[place.id] ?? 0),
          travel: place.gap - 1.5,
        };
        // The ring: on the countershaft's splines, dogs on both faces toward its gears.
        const ringBody = lathe([[RING_IN, -place.width / 2], [RING_OUT, -place.width / 2], [RING_OUT, -2], [RING_OUT - 2.5, -2], [RING_OUT - 2.5, 2], [RING_OUT, 2], [RING_OUT, place.width / 2], [RING_IN, place.width / 2], [RING_IN, -place.width / 2]], segments);
        const dogs: THREE.BufferGeometry[] = [ringBody];
        for (const side of [-1, 1]) {
          for (let k = 0; k < desc.dogs.teeth; k++) dogs.push(this.dogLug(k, side * (place.width / 2 + DOG_H / 2), 0));
        }
        const ringMesh = tag(new THREE.Mesh(merge(dogs), steel()), 'gbx-seq-dog-ring');
        ringMesh.castShadow = true;
        view.ring.add(ringMesh);
        view.ring.position.z = -place.z * MM;
        member(COUNTERSHAFT).spin.add(view.ring);
        // The fork: a half ring in the groove, an arm to its boss on the rod, and the pin down into the drum's track.
        const forkR = RING_OUT - 1.2;
        const half = new THREE.TorusGeometry(forkR * MM, 1.6 * MM, 8, this.quality === 'low' ? 14 : 24, Math.PI);
        half.rotateZ(-Math.PI / 2);
        const bossX = drumX;
        const bossY = ROD_ABOVE;
        const armLength = Math.hypot(bossX - forkR, bossY);
        const arm = new THREE.BoxGeometry(armLength * MM, 4 * MM, 3.2 * MM);
        arm.rotateZ(Math.atan2(bossY, bossX - forkR));
        arm.translate(((forkR + bossX) / 2) * MM, (bossY / 2) * MM, 0);
        const boss = zCylinder((ROD_R + 2.5) * MM, 12 * MM, 16, bossX * MM, bossY * MM, 0);
        const pinLength = ROD_ABOVE - DRUM_R + 1;
        const pin = new THREE.CylinderGeometry(1.8 * MM, 1.8 * MM, pinLength * MM, 10);
        pin.translate(bossX * MM, (DRUM_R - 1 + pinLength / 2) * MM, 0);
        const fork = tag(new THREE.Mesh(merge([half, arm, boss, pin]), this.own(new THREE.MeshStandardMaterial({ color: '#7d8389', metalness: 0.85, roughness: 0.45 }))), 'gbx-seq-fork');
        fork.castShadow = true;
        view.fork.add(fork);
        view.fork.position.set(0, counterY * MM, -place.z * MM);
        this.mounted.add(view.fork);
        // The track: under the pin (straight up from the drum axis) at every drum angle the fork is where the track is.
        const points: THREE.Vector3[] = [];
        const last = this.turns[this.turns.length - 1]!;
        const steps = this.quality === 'high' ? 96 : 48;
        for (let i = 0; i <= steps; i++) {
          const turn = -0.4 + ((last + 0.8) * i) / steps;
          const angle = turn * DETENT_RAD;
          // The pin stands straight up from the drum's axis; the drum turned clockwise by `angle` brings the point at
          // local angle −angle (clockwise from +Y) under it.
          const z = place.z + this.forkAt(view, turn) * view.travel;
          points.push(new THREE.Vector3(-(DRUM_R - 0.6) * Math.sin(angle) * MM, (DRUM_R - 0.6) * Math.cos(angle) * MM, -z * MM));
        }
        const track = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), steps * 2, 2.1 * MM, 8, false);
        this.drum.add(tag(new THREE.Mesh(track, trackMaterial), 'gbx-seq-drum'));
        this.rings.push(view);
      }

      // The crankcase round the gears, the drum and the primary drive.
      const axisOf = (memberId: string) => spec.members.find((m) => m.id === memberId)!.axis;
      const tipOf = (id: string) => Math.max(...spec.gears.filter((g) => axisOf(g.member) === axisOf(id)).map((g) => drawnGear({ ...g, boreRadius: 0 }).ra));
      const circles = [
        { x: 0, y: 0, r: (tipOf(MAINSHAFT) + CASE_MARGIN) * MM },
        { x: 0, y: counterY * MM, r: (tipOf(COUNTERSHAFT) + CASE_MARGIN) * MM },
        { x: drumX * MM, y: counterY * MM, r: (DRUM_R + CASE_MARGIN) * MM },
        { x: drumX * MM, y: (counterY + ROD_ABOVE) * MM, r: (ROD_R + 10) * MM },
      ];
      const depth = back + 12;
      const shellGeometry = extrude(hullShape(circles), depth * MM, undefined, 48);
      shellGeometry.translate(0, 0, -(depth / 2 - 6) * MM);
      const solid = this.own(castAluminiumMaterial());
      const glass = this.glass('#9fb3c8', 0.04, 0.4);
      // A bike's box sits in the engine's crankcase; a car's has a case of its own.
      const shell = bike ? tag(new THREE.Mesh(shellGeometry, glass), 'gbx-seq-case') : tag(new THREE.Mesh(shellGeometry, glass), 'gbx-seq-gearcase');
      shell.userData.ownOrder = 2;
      this.shells.push({ mesh: shell, solid, glass });
      this.mounted.add(shell);
      this.explode(shell, new THREE.Vector3(0, 1, 0), 150);
      this.points.input = new THREE.Vector3(0, 0, -PRIMARY_Z * MM);
    } catch (error) {
      this.dispose();
      throw error;
    }

    const bounds = new THREE.Box3().setFromObject(this.mounted);
    this.mounted.position.set(0, -bounds.min.y, -(bounds.min.z + bounds.max.z) / 2);
    this.setView('xray');
    this.update({ angles: new Float64Array(spec.members.length), crank: 0, drum: desc.drum.indexOf('N'), glow: 0, path: null });
  }

  /** One dog lug: an arc block on a ring face at angle k, its middle at local z (mm, toward the back when positive). */
  private dogLug(k: number, z: number, offset: number): THREE.BufferGeometry {
    const n = this.desc.dogs.teeth;
    const mid = ((k + offset) / n) * TAU;
    const shape = new THREE.Shape();
    const r1 = RING_IN + 2;
    const r2 = RING_OUT - 2;
    const half = (DOG_ARC * Math.PI) / n;
    const at = (r: number, a: number) => new THREE.Vector2(r * Math.sin(a) * MM, r * Math.cos(a) * MM);
    const p = [at(r1, mid - half), at(r2, mid - half), at(r2, mid + half), at(r1, mid + half)];
    shape.moveTo(p[0]!.x, p[0]!.y);
    for (const q of p.slice(1)) shape.lineTo(q.x, q.y);
    shape.closePath();
    const g = extrude(shape, DOG_H * MM, undefined, 4);
    g.translate(0, 0, -z * MM);
    return g;
  }

  /** Windows for the dogs on a loose gear's face toward its ring: lugs between which the ring's dogs drop. */
  private addGearDogs(def: GearDef, spin: THREE.Group, material: THREE.Material, segments: number): void {
    const place = (this.box.spec.sleeves ?? []).find((s) => {
      const e = this.box.spec.elements.find((x) => x.a === def.member);
      return e && (s.front === e.id || s.back === e.id);
    });
    if (!place) return;
    const toward = place.z > def.z ? 1 : -1;
    const face = def.z + toward * (def.faceWidth / 2 + DOG_H / 2);
    const parts: THREE.BufferGeometry[] = [lathe([[SHAFT_R + 2.5, -1], [RING_IN + 1, -1], [RING_IN + 1, 1], [SHAFT_R + 2.5, 1], [SHAFT_R + 2.5, -1]], segments)];
    parts[0]!.translate(0, 0, -(def.z + toward * (def.faceWidth / 2 + 1)) * MM);
    for (let k = 0; k < this.desc.dogs.teeth; k++) parts.push(this.dogLug(k, face, 0.5));
    const mesh = tag(new THREE.Mesh(merge(parts), material), 'gbx-seq-gear-loose');
    spin.add(mesh);
  }

  /** A fork's position at a drum turn (in full detents), −1…1: smooth between the poses of the stops around it. */
  private forkAt(view: RingView, turn: number): number {
    const t = this.turns;
    if (turn <= t[0]!) return view.poses[0]!;
    for (let i = 1; i < t.length; i++) {
      if (turn <= t[i]!) {
        const u = (turn - t[i - 1]!) / (t[i]! - t[i - 1]!);
        return view.poses[i - 1]! + (view.poses[i]! - view.poses[i - 1]!) * smooth(u);
      }
    }
    return view.poses[view.poses.length - 1]!;
  }

  /** The drum's turn in full detents at a fractional drum stop. */
  turnAt(drum: number): number {
    const t = this.turns;
    const k = Math.max(0, Math.min(t.length - 1, Math.floor(drum)));
    const next = Math.min(t.length - 1, k + 1);
    return t[k]! + (t[next]! - t[k]!) * (drum - k);
  }

  /** Where a ring stands at a fractional drum stop, mm behind the case's front face (for tests). */
  ringZ(id: string, drum: number): number {
    const view = this.rings.find((r) => r.place.id === id)!;
    return view.place.z + this.forkAt(view, this.turnAt(drum)) * view.travel;
  }

  update(frame: SequentialFrame): void {
    for (const m of this.members) m.spin.rotation.z = -wrap(frame.angles[m.index] ?? 0);
    const [zc, zb] = this.desc.primary.teeth;
    if (this.crankSpin) this.crankSpin.rotation.z = -wrap(this.crankPhase + frame.crank);
    // The basket turns back at 1/primary of the crank, from its meshing phase.
    if (this.basketSpin) this.basketSpin.rotation.z = -wrap(this.basketPhase - (frame.crank * zc) / zb);
    const turn = this.turnAt(frame.drum);
    this.drum.rotation.z = -turn * DETENT_RAD;
    for (const r of this.rings) {
      const z = -(r.place.z + this.forkAt(r, turn) * r.travel) * MM;
      r.ring.position.z = z;
      r.fork.position.z = z;
    }
    this.setGlow(this.gearMaterial, frame.path === null ? 0 : frame.glow);
    for (let i = 0; i < this.pairList.length; i++) this.setGlow(this.pairList[i]!, this.pairNames[i] === frame.path ? frame.glow : 0);
    if (!this.chain) return;
    // The chain runs with the sprocket: along the top run, round the sprocket's front half and back along the bottom.
    const travel = (frame.angles[this.outputIndex] ?? 0) * this.sprocketR;
    const d = this.dummy;
    const R = this.sprocketR + 1;
    const arc = Math.PI * R;
    const loop = 2 * CHAIN_RUN + arc;
    // The links spread evenly round the open loop, so none overlaps another where the loop's ends meet.
    const spacing = loop / this.chainLinks;
    for (let k = 0; k < this.chainLinks; k++) {
      let s = (k * spacing + travel) % loop;
      if (s < 0) s += loop;
      if (s < CHAIN_RUN) {
        // Top run: from the rear toward the sprocket (a forward-turning sprocket pulls the top run forward).
        d.position.set((-CHAIN_RUN + s) * MM, R * MM, 0);
        d.rotation.set(0, 0, 0);
      } else if (s < CHAIN_RUN + arc) {
        const phi = (s - CHAIN_RUN) / R;
        d.position.set(R * Math.sin(phi) * MM, R * Math.cos(phi) * MM, 0);
        d.rotation.set(0, 0, -phi);
      } else {
        d.position.set(-(s - CHAIN_RUN - arc) * MM, -R * MM, 0);
        d.rotation.set(0, 0, Math.PI);
      }
      d.updateMatrix();
      this.chain.setMatrixAt(k, d.matrix);
    }
    this.chain.instanceMatrix.needsUpdate = true;
  }

  /** Centre distance, mm (for the page's scale). */
  get centreMm(): number {
    return this.a;
  }
}
