// A car's rear axle with its propshaft and wheels (stage K6b, the differential page): the BMW M3 E30's, from its
// DriveCar record and its car record. From the front: the gearbox output flange, the rubber flex disc, the front tube
// with the centre bearing, the centre universal joint, the rear tube, the rear universal joint on the pinion flange,
// the pinion and the crown wheel (12/39, the parts catalogue's teeth), the differential case with the device the page
// has switched in (spider and side gears; a plate pack each side for the plate device; helical pinions for the
// helical one; a dog collar for the locked one), the halfshafts with a constant-velocity joint at each end, the
// wheels and the road under each wheel (dry, ice, or nothing: the wheel in the air).
//
// Every part turns by an angle of the scene (diff-rig.ts): the case, the side gears and the wheels by the core's own;
// the propshaft's parts by the joints' kinematics (propshaft-pose.ts) from the pinion's angle, so the rear tube turns
// unevenly as a real one does; the spider gears relative to the case by half the side gears' difference times the
// teeth ratio. The road under each wheel moves by the distance its wheel's centre has gone, so in a turn the inner
// road runs slower.
//
// Frame: the car's front-axle frame (x forward, y left, z up, metres) turned so that scene x is the car's right, y is
// up and z is backward, with the origin on the road under the middle of the rear axle (1 unit = 100 mm, MM). Tooth
// counts of the spider and side gears and the device's parts are drawn to look right, not data.
//
// In a car (the overview, stage C8a, `inCar`) the model draws the propshaft and the axle's final drive alone: the car's
// gearbox model draws the gearbox with its output flange, so the propshaft starts at that flange; its chassis draws
// the halfshafts and the wheels, and there is no road; only the car's own device is built.
//
// A SceneModel<AxleFrame> (model-types.ts); the views, glow, ghost and pulling apart come from scene-base.ts.

import * as THREE from 'three';
import type { Vec3 } from '../../drivetrain/cardan.ts';
import type { DiffDevice, RigAngles, WheelGround } from '../../drivetrain/diff-rig.ts';
import type { DriveCar } from '../../drivetrain/drive-car.ts';
import { propshaftLayout, propshaftPose, REAR_JOINT_AHEAD_M, type PropshaftLayout } from '../../drivetrain/propshaft-pose.ts';
import type { CarRecord } from '../../vehicle/car.ts';
import { tyreRadiiM } from '../../vehicle/car.ts';
import { extrude, merge, MM, zCylinder } from '../geometry.ts';
import { castAluminiumMaterial } from '../materials.ts';
import { tag, type SceneModel } from '../model-types.ts';
import { acquireBevelGeometry, bevelSize, type BevelMeshSpec } from './bevel-mesh.ts';
import { acquireGearGeometry, type MeshQuality } from './gear-mesh.ts';
import { GearboxSceneBase, lathe } from './scene-base.ts';

export interface AxleFrame {
  angles: RigAngles;
  device: DiffDevice;
  grounds: readonly [WheelGround, WheelGround];
  /** Share of the most torque each halfshaft may carry, 0–1: the power glow of the left and right side. */
  glow: readonly [number, number];
}

export interface AxleModelOptions {
  quality?: MeshQuality;
  /**
   * In a car: the propshaft's points (gearbox output flange, centre bearing, pinion flange; front-axle frame) where the
   * car's gearbox puts its flange, and the one device the car has. The gearbox's tail, the halfshafts, the wheels and the
   * roads are left out.
   */
  inCar?: { points: readonly Vec3[]; device: DiffDevice };
}

const M = 1000 * MM;
const TAU = Math.PI * 2;
const PINION_TEETH_DEFAULT = 12;
const CROWN_TEETH_DEFAULT = 39;
/** Crown wheel outer pitch diameter, mm: BMW's "type 188" axle [the type is the catalogue's; reading it as the crown wheel's diameter is an estimate]. */
const CROWN_DIAMETER = 188;
const BEVEL_FACE = 26;
/** Spider and side gears as drawn [illustration: the teeth are not published]. */
const SIDE_TEETH = 16;
const SPIDER_TEETH = 10;
const DIFF_MODULE = 4.2;
/** How fast a spider gear turns on its pin per unit of half the side gears' difference. */
export const SIDE_TO_SPIDER = SIDE_TEETH / SPIDER_TEETH;
const DIFF_FACE = 11;
/** Case radius and half length, mm [illustration]. */
const CASE_R = 66;
const CASE_HALF = 62;
/** Helical device's side gears and pinions [illustration]. */
const HELICAL_SIDE_TEETH = 18;
const HELICAL_PINION_TEETH = 10;
const HELICAL_MODULE = 2.6;
const HELICAL_FACE = 30;
const HELICAL_PAIRS = 3;
/** Tyre and rim as drawn from the car's tyre size; rim width, mm. */
const RIM_WIDTH = 190;
/** Road strip under each wheel: width and length, mm, and the spacing of its marks. */
const ROAD_W = 300;
const ROAD_L = 2400;
const MARK_EVERY = 400;
/** How far the road drops under a wheel in the air, mm. */
const AIR_DROP = 90;

const wrap = (a: number): number => a - Math.floor(a / TAU) * TAU;

export class AxleModel extends GearboxSceneBase implements SceneModel<AxleFrame> {
  readonly layout: PropshaftLayout;
  private readonly quality: MeshQuality;
  private readonly axleX: number;
  /** Crown wheel teeth over pinion teeth. */
  readonly ratio: number;
  private readonly flangeSpin = new THREE.Group();
  private readonly shafts: THREE.Group[] = [];
  private readonly crosses: THREE.Group[] = [];
  private readonly pinionSpin = new THREE.Group();
  private readonly caseSpin = new THREE.Group();
  private readonly sideSpins: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
  private readonly wheelSpins: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
  private readonly spiders: THREE.Group[] = [];
  private readonly helicalPinions: Array<{ spin: THREE.Group; sign: number }> = [];
  private readonly devices: Record<DiffDevice, THREE.Object3D[]> = { open: [], plate: [], helical: [], locked: [] };
  private readonly roads: Array<{ group: THREE.Group; marks: THREE.Group; dry: THREE.Mesh; ice: THREE.Mesh }> = [];
  private readonly halfMaterials: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  private readonly wheelCentres: [THREE.Vector3, THREE.Vector3];
  private readonly track: number;
  private readonly tyreR: number;
  private device: DiffDevice | null = null;
  /** The one device built in a car; null builds them all. */
  private readonly only: DiffDevice | null;
  private readonly grounds: [WheelGround | null, WheelGround | null] = [null, null];
  /** Scratch for the crosses' poses: update allocates no THREE objects. */
  private readonly vx = new THREE.Vector3();
  private readonly vy = new THREE.Vector3();
  private readonly vz = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();

  constructor(car: CarRecord, drive: DriveCar, options: AxleModelOptions = {}) {
    super();
    const points = options.inCar?.points ?? drive.driveline.propshaft?.points;
    const out = drive.driveline.diffOutputs.rear;
    if (!points || !out) throw new Error(`${car.id}: the axle model draws a rear axle with a propshaft`);
    this.quality = options.quality ?? 'high';
    this.only = options.inCar?.device ?? null;
    this.layout = propshaftLayout(points);
    this.axleX = out[0];
    const [pinionTeeth, crownTeeth] = drive.finalDrive.teeth ?? [PINION_TEETH_DEFAULT, CROWN_TEETH_DEFAULT];
    this.ratio = crownTeeth / pinionTeeth;
    this.track = car.body.trackRearM;
    this.tyreR = tyreRadiiM(car).rear;
    const steel = this.own(new THREE.MeshStandardMaterial({ color: '#a9adb1', metalness: 1, roughness: 0.32 }));
    const darkSteel = this.own(new THREE.MeshStandardMaterial({ color: '#6e7378', metalness: 0.95, roughness: 0.4 }));
    const gearSteel = this.own(new THREE.MeshStandardMaterial({ color: '#b9bdc1', metalness: 1, roughness: 0.28 }));
    const rubber = this.own(new THREE.MeshStandardMaterial({ color: '#26272a', metalness: 0, roughness: 0.8 }));
    const tube = this.own(new THREE.MeshStandardMaterial({ color: '#4c5157', metalness: 0.7, roughness: 0.45 }));
    this.halfMaterials = [
      this.own(new THREE.MeshStandardMaterial({ color: '#9ea3a8', metalness: 1, roughness: 0.3 })),
      this.own(new THREE.MeshStandardMaterial({ color: '#9ea3a8', metalness: 1, roughness: 0.3 })),
    ];
    this.wheelCentres = [this.at([this.axleX, this.track / 2, this.tyreR]), this.at([this.axleX, -this.track / 2, this.tyreR])];
    this.buildPropshaft(steel, darkSteel, rubber, tube, !options.inCar);
    this.buildFinalDrive(steel, gearSteel, crownTeeth, pinionTeeth);
    this.buildDevices(steel, gearSteel, darkSteel);
    if (!options.inCar) {
      this.buildHalfshafts(out, rubber);
      this.buildWheels(car, rubber);
      this.buildRoads();
    }
    this.setView('xray');
  }

  /** A point of the car's frame in the scene, units. */
  at(p: Vec3): THREE.Vector3 {
    return new THREE.Vector3(-p[1] * M, p[2] * M, -(p[0] - this.axleX) * M);
  }

  /** A direction of the car's frame in the scene, into `out` when given. */
  private dir(v: Vec3, out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(-v[1], v[2], -v[0]).normalize();
  }

  /** A group at `origin` whose local Z runs along `axis` and local X along `ref` (car frame). */
  private frame(origin: Vec3, axis: Vec3, ref: Vec3): THREE.Group {
    const z = this.dir(axis);
    const x = this.dir(ref);
    const y = new THREE.Vector3().crossVectors(z, x);
    const g = new THREE.Group();
    g.position.copy(this.at(origin));
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    this.mounted.add(g);
    return g;
  }

  private mesh(geometry: THREE.BufferGeometry, material: THREE.Material, part: string): THREE.Mesh {
    const m = tag(new THREE.Mesh(geometry, material), part);
    m.castShadow = true;
    return m;
  }

  // ---- Propshaft ----

  private buildPropshaft(steel: THREE.Material, darkSteel: THREE.Material, rubber: THREE.Material, tube: THREE.Material, gearboxTail: boolean): void {
    const L = this.layout;
    const len = (a: Vec3, b: Vec3) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 1000;
    // The gearbox's tail and its output flange: the flange turns with the gearbox output, the tail stands. In a car the
    // gearbox model draws both.
    const head = this.frame(L.flange, L.axes[0], L.refs[0]);
    head.add(this.flangeSpin);
    if (gearboxTail) {
      const tail = this.mesh(lathe([[0, -260], [48, -260], [62, -150], [52, -40], [40, -24], [0, -24]], 32), darkSteel, 'gbx-axle-gearbox');
      head.add(tail);
      this.peripheral.push(tail);
      this.flangeSpin.add(this.mesh(merge([zCylinder(18 * MM, 30 * MM, 20, 0, 0, -12 * MM), this.spiderArms(56, 14, 0)]), steel, 'gbx-axle-gearbox'));
    }
    // The flex disc between the two three-armed flanges, turning with the front tube (its twist is a few tenths of a degree).
    const front = this.frame(L.flange, L.axes[0], L.refs[0]);
    const spin0 = new THREE.Group();
    front.add(spin0);
    this.shafts.push(spin0);
    const disc = this.mesh(this.flexDisc(), rubber, 'gbx-axle-flex-disc');
    disc.position.z = 18 * MM;
    spin0.add(disc);
    spin0.add(this.mesh(this.spiderArms(56, 14, Math.PI / 3, 36), steel, 'gbx-axle-flex-disc'));
    const bolts: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      bolts.push(zCylinder(7 * MM, 70 * MM, 10, Math.cos(a) * 48 * MM, Math.sin(a) * 48 * MM, 18 * MM));
    }
    spin0.add(this.mesh(merge(bolts), darkSteel, 'gbx-axle-flex-disc'));
    // Front tube: the shaft from the disc's flange to the slip spline, the centre bearing on it, then the centre yoke.
    const toBearing = len(L.flange, L.bearing);
    const toJoint = len(L.flange, L.centreJoint);
    spin0.add(
      this.mesh(
        lathe([[0, 40], [30, 40], [35, 80], [35, toBearing - 170], [22, toBearing - 120], [22, toJoint - 40], [0, toJoint - 40]], 28),
        tube,
        'gbx-axle-prop-front',
      ),
    );
    spin0.add(this.mesh(zCylinder(26 * MM, 40 * MM, 24, 0, 0, (toBearing - 95) * MM), steel, 'gbx-axle-prop-front'));
    spin0.add(this.yoke(toJoint, 1, steel));
    // The centre bearing and its rubber mount stand on the body.
    const bearing = this.frame(L.bearing, L.axes[0], L.refs[0]);
    bearing.add(this.mesh(lathe([[15, -7], [27.5, -7], [27.5, 7], [15, 7], [15, -7]], 24), darkSteel, 'gbx-axle-centre-bearing'));
    bearing.add(this.mesh(lathe([[28, -16], [52, -16], [52, 16], [28, 16], [28, -16]], 28), rubber, 'gbx-axle-centre-bearing'));
    const bracket = this.mesh(new THREE.BoxGeometry(170 * MM, 8 * MM, 46 * MM), darkSteel, 'gbx-axle-centre-bearing');
    // Local X is up (the shaft's ref): the bracket's strap goes over the mount and bolts to the tunnel.
    bracket.rotation.z = Math.PI / 2;
    bracket.position.x = 58 * MM;
    bearing.add(bracket);
    // Rear tube between the two joints.
    const rear = this.frame(L.centreJoint, L.axes[1], L.refs[1]);
    const spin1 = new THREE.Group();
    rear.add(spin1);
    this.shafts.push(spin1);
    const rearLen = len(L.centreJoint, L.rearJoint);
    spin1.add(this.yoke(0, -1, steel));
    spin1.add(this.mesh(lathe([[0, 40], [24, 40], [35, 90], [35, rearLen - 90], [24, rearLen - 40], [0, rearLen - 40]], 28), tube, 'gbx-axle-prop-rear'));
    spin1.add(this.yoke(rearLen, 1, steel));
    // The pinion's yoke and its four-bolt flange, then the pinion itself: one member.
    const pinionFrame = this.frame(L.rearJoint, L.axes[2], L.refs[2]);
    pinionFrame.add(this.pinionSpin);
    this.shafts.push(this.pinionSpin);
    this.pinionSpin.add(this.yoke(0, -1, steel));
    this.pinionSpin.add(this.mesh(zCylinder(46 * MM, 12 * MM, 28, 0, 0, 56 * MM), steel, 'gbx-axle-pinion'));
    // The two crosses.
    for (const at of [L.centreJoint, L.rearJoint]) {
      const g = new THREE.Group();
      g.position.copy(this.at(at));
      const arms = merge([
        new THREE.CylinderGeometry(8 * MM, 8 * MM, 76 * MM, 12).rotateZ(Math.PI / 2),
        new THREE.CylinderGeometry(8 * MM, 8 * MM, 76 * MM, 12),
        new THREE.BoxGeometry(22 * MM, 22 * MM, 22 * MM),
      ]);
      g.add(this.mesh(arms, darkSteel, 'gbx-axle-ujoint'));
      this.mounted.add(g);
      this.crosses.push(g);
    }
  }

  /** Three arms of a flange round local Z, with a boss for a bolt at the end of each, mm. */
  private spiderArms(reach: number, width: number, phase: number, z = 0): THREE.BufferGeometry {
    const parts: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 3; k++) {
      const a = phase + (k * TAU) / 3;
      const arm = new THREE.BoxGeometry(reach * MM, width * MM, 10 * MM);
      arm.translate((reach / 2) * MM, 0, 0);
      arm.rotateZ(a);
      arm.translate(0, 0, z * MM);
      parts.push(arm, zCylinder(11 * MM, 14 * MM, 14, Math.cos(a) * 48 * MM, Math.sin(a) * 48 * MM, z * MM));
    }
    return merge(parts);
  }

  /** The rubber flex disc: a rounded hexagon with six bolt bosses, round local Z, mm. */
  private flexDisc(): THREE.BufferGeometry {
    const shape = new THREE.Shape();
    const n = 6;
    for (let k = 0; k <= n * 8; k++) {
      const a = (k / (n * 8)) * TAU;
      const r = 62 + 8 * Math.cos(n * a);
      const x = Math.cos(a) * r * MM;
      const y = Math.sin(a) * r * MM;
      if (k === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    const hole = new THREE.Path();
    hole.absarc(0, 0, 24 * MM, 0, TAU, true);
    shape.holes.push(hole);
    const g = extrude(shape, 24 * MM);
    g.translate(0, 0, -12 * MM);
    return g;
  }

  /** A yoke whose fork reaches from z (mm) toward the joint by `toward` (−1 forward, +1 back): its pins along local X. */
  private yoke(z: number, toward: 1 | -1, material: THREE.Material): THREE.Mesh {
    const base = zCylinder(30 * MM, 18 * MM, 24, 0, 0, (z - toward * 40) * MM);
    const arms: THREE.BufferGeometry[] = [base];
    for (const side of [-1, 1]) {
      const arm = new THREE.BoxGeometry(12 * MM, 30 * MM, 46 * MM);
      arm.translate(side * 36 * MM, 0, (z - toward * 18) * MM);
      arms.push(arm, zCylinder(12 * MM, 12 * MM, 14, 0, 0, 0).rotateY(Math.PI / 2).translate(side * 38 * MM, 0, z * MM));
    }
    return this.mesh(merge(arms), material, 'gbx-axle-ujoint');
  }

  // ---- Final drive and differential ----

  private buildFinalDrive(steel: THREE.Material, gearSteel: THREE.Material, crownTeeth: number, pinionTeeth: number): void {
    const module = CROWN_DIAMETER / crownTeeth;
    const crownCone = (Math.atan2(crownTeeth, pinionTeeth) * 180) / Math.PI;
    const crown: BevelMeshSpec = { teeth: crownTeeth, module, pressureAngle: 20, shift: 0, faceWidth: BEVEL_FACE, cone: crownCone, boreRadius: CASE_R - 4 };
    const pinion: BevelMeshSpec = { teeth: pinionTeeth, module, pressureAngle: 20, shift: 0, faceWidth: BEVEL_FACE, cone: 90 - crownCone, boreRadius: 0 };
    const crownGeom = acquireBevelGeometry(crown, this.quality);
    const pinionGeom = acquireBevelGeometry(pinion, this.quality);
    this.acquired.push(crownGeom, pinionGeom);
    // The case turns about the axle (scene X): forward is a turn about −X.
    const axle = new THREE.Group();
    axle.position.copy(this.at([this.axleX, 0, this.layout.pinionFlange[2]]));
    this.mounted.add(axle);
    axle.add(this.caseSpin);
    // The crown wheel on the car's left of the pinion: its own Z toward the apex (+X), its body on the left.
    const crownFrame = new THREE.Group();
    crownFrame.rotation.y = Math.PI / 2;
    this.caseSpin.add(crownFrame);
    const crownMesh = this.mesh(crownGeom, gearSteel, 'gbx-axle-crown');
    // A gap of the odd crown wheel faces the pinion at angle 0 (its tooth 0 points up, the pinion in front).
    crownMesh.rotation.z = Math.PI / 2;
    crownFrame.add(crownMesh);
    // The case: a closed drum with the crown wheel's flange, glass in the X-ray.
    const caseGeom = lathe([[22, -CASE_HALF - 18], [30, -CASE_HALF - 18], [30, -CASE_HALF], [CASE_R, -CASE_HALF + 4], [CASE_R, CASE_HALF - 4], [30, CASE_HALF], [30, CASE_HALF + 18], [22, CASE_HALF + 18]], 36);
    caseGeom.rotateY(Math.PI / 2);
    const caseSolid = this.own(new THREE.MeshStandardMaterial({ color: '#8f8a80', metalness: 0.85, roughness: 0.45 }));
    const caseMesh = this.mesh(caseGeom, caseSolid, 'gbx-axle-case');
    this.caseSpin.add(caseMesh);
    this.shells.push({ mesh: caseMesh, solid: caseSolid, glass: this.glass('#c8c2b6', 0.05, 0.5) });
    // The housing round it all, with its nose over the pinion: it stands on the subframe.
    const housing = lathe([[0, -150], [70, -150], [106, -96], [118, -20], [112, 60], [70, 112], [0, 112]], 40);
    housing.rotateY(Math.PI / 2);
    const solid = this.own(castAluminiumMaterial());
    const housingMesh = this.mesh(housing, solid, 'gbx-axle-housing');
    axle.add(housingMesh);
    this.shells.push({ mesh: housingMesh, solid, glass: this.glass('#9fb7c8', 0.035, 0.42) });
    const nose = lathe([[44, 0], [60, 40], [72, 150], [0, 150]], 32);
    const noseFrame = this.frame([this.axleX, 0, this.layout.pinionFlange[2]], this.layout.axes[2], this.layout.refs[2]);
    nose.translate(0, 0, -200 * MM);
    const noseMesh = this.mesh(nose, solid, 'gbx-axle-housing');
    noseFrame.add(noseMesh);
    this.shells.push({ mesh: noseMesh, solid, glass: this.glass('#9fb7c8', 0.035, 0.42) });
    // The pinion: on its axis through the flange, its apex where that axis passes the axle.
    const pinionMesh = this.mesh(pinionGeom, gearSteel, 'gbx-axle-pinion');
    const L = this.layout;
    const toAxle = (L.pinionFlange[0] - this.axleX) / -L.axes[2][0];
    const fromJoint = (toAxle + REAR_JOINT_AHEAD_M) * 1000;
    pinionMesh.position.z = fromJoint * MM;
    this.pinionSpin.add(pinionMesh);
    // Its shaft from the flange to the heel of its teeth.
    const heel = fromJoint + bevelSize(pinion).heelZ;
    this.pinionSpin.add(this.mesh(zCylinder(16 * MM, (heel - 60) * MM, 20, 0, 0, ((heel + 60) / 2) * MM), steel, 'gbx-axle-pinion'));
    this.explode(housingMesh, new THREE.Vector3(0, 1, 0), 160);
    this.explode(noseMesh, new THREE.Vector3(0, 1, 0), 160);
  }

  private buildDevices(steel: THREE.Material, gearSteel: THREE.Material, darkSteel: THREE.Material): void {
    // Spider and side gears (open, plate and locked devices): straight bevels with their apex in the middle.
    const sideCone = (Math.atan2(SIDE_TEETH, SPIDER_TEETH) * 180) / Math.PI;
    const side: BevelMeshSpec = { teeth: SIDE_TEETH, module: DIFF_MODULE, pressureAngle: 20, shift: 0, faceWidth: DIFF_FACE, cone: sideCone, boreRadius: 12 };
    const spider: BevelMeshSpec = { teeth: SPIDER_TEETH, module: DIFF_MODULE, pressureAngle: 20, shift: 0, faceWidth: DIFF_FACE, cone: 90 - sideCone, boreRadius: 7 };
    const sideGeom = acquireBevelGeometry(side, this.quality);
    const spiderGeom = acquireBevelGeometry(spider, this.quality);
    this.acquired.push(sideGeom, spiderGeom);
    const axle = this.caseSpin.parent!;
    const bevelParts: THREE.Object3D[] = [];
    this.sideSpins.forEach((spin, s) => {
      axle.add(spin);
      const sideMesh = this.mesh(sideGeom, gearSteel, 'gbx-axle-side-gear');
      const holder = new THREE.Group();
      // Left (s 0) on −X with its Z toward +X; right on +X with its Z toward −X.
      holder.rotation.y = s === 0 ? Math.PI / 2 : -Math.PI / 2;
      holder.add(sideMesh);
      spin.add(holder);
      bevelParts.push(holder);
      sideMesh.userData.side = s;
    });
    // The cross pin and two spiders on it, turning with the case.
    const pin = this.mesh(new THREE.CylinderGeometry(7 * MM, 7 * MM, 2 * (CASE_R - 6) * MM, 12), steel, 'gbx-axle-spider');
    this.caseSpin.add(pin);
    bevelParts.push(pin);
    for (const up of [1, -1]) {
      const holder = new THREE.Group();
      // Its own Z toward the middle (−up along Y), its body outward.
      holder.rotation.x = up > 0 ? Math.PI / 2 : -Math.PI / 2;
      const spin = new THREE.Group();
      holder.add(spin);
      const m = this.mesh(spiderGeom, gearSteel, 'gbx-axle-spider');
      m.rotation.z = Math.PI / SPIDER_TEETH;
      spin.add(m);
      this.caseSpin.add(holder);
      this.spiders.push(spin);
      bevelParts.push(holder);
    }
    for (const device of ['open', 'plate', 'locked'] as const) this.devices[device].push(...bevelParts);
    const sideBack = bevelSize(side).cone * Math.cos((sideCone * Math.PI) / 180) + 4;
    const built = (device: DiffDevice): boolean => this.only === null || this.only === device;
    if (built('plate')) this.buildPlates(sideBack, darkSteel);
    if (built('locked')) this.buildLock(sideBack, darkSteel);
    if (built('helical')) this.buildHelical(gearSteel);
  }

  /** Plate packs between each side gear and the case wall: outer plates turn with the case, inner ones with the side gear. */
  private buildPlates(sideBack: number, darkSteel: THREE.Material): void {
    const outerMat = this.own(new THREE.MeshStandardMaterial({ color: '#c9a04e', metalness: 0.9, roughness: 0.4 }));
    this.sideSpins.forEach((spin, s) => {
      const sign = s === 0 ? -1 : 1;
      const outers: THREE.BufferGeometry[] = [];
      const inners: THREE.BufferGeometry[] = [];
      for (let k = 0; k < 7; k++) {
        const x = sign * (sideBack + 3 + k * 4.4);
        const g = (k % 2 === 0 ? ringX(30, CASE_R - 6, 2.2, x) : ringX(18, CASE_R - 16, 2.2, x));
        (k % 2 === 0 ? outers : inners).push(g);
      }
      const outer = this.mesh(merge(outers), outerMat, 'gbx-axle-plates');
      this.caseSpin.add(outer);
      const inner = this.mesh(merge(inners), darkSteel, 'gbx-axle-plates');
      spin.add(inner);
      this.devices.plate.push(outer, inner);
    });
  }

  /** The locked device: a dog collar on the right side gear's hub, in the case's teeth. */
  private buildLock(sideBack: number, darkSteel: THREE.Material): void {
    const collar = this.mesh(ringX(18, 40, 12, sideBack + 10), darkSteel, 'gbx-axle-lock');
    const dogs: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 8; k++) {
      const a = (k * TAU) / 8;
      const d = new THREE.BoxGeometry(10 * MM, 10 * MM, 10 * MM);
      d.translate((sideBack + 10) * MM, Math.cos(a) * 44 * MM, Math.sin(a) * 44 * MM);
      dogs.push(d);
    }
    const lock = new THREE.Group();
    lock.add(collar, this.mesh(merge(dogs), darkSteel, 'gbx-axle-lock'));
    this.caseSpin.add(lock);
    this.devices.locked.push(lock);
  }

  /** The helical device: two helical side gears and pairs of pinions in pockets of the case, parallel to the axle. */
  private buildHelical(gearSteel: THREE.Material): void {
    const hSide = acquireGearGeometry({ teeth: HELICAL_SIDE_TEETH, module: HELICAL_MODULE, helix: 25, pressureAngle: 20, shift: 0, faceWidth: HELICAL_FACE, boreRadius: 10 }, this.quality);
    const hPin = acquireGearGeometry({ teeth: HELICAL_PINION_TEETH, module: HELICAL_MODULE, helix: -25, pressureAngle: 20, shift: 0, faceWidth: HELICAL_FACE * 1.7, boreRadius: 0 }, this.quality);
    this.acquired.push(hSide, hPin);
    const rSide = (HELICAL_SIDE_TEETH * HELICAL_MODULE) / 2 / Math.cos((25 * Math.PI) / 180);
    const rPin = (HELICAL_PINION_TEETH * HELICAL_MODULE) / 2 / Math.cos((25 * Math.PI) / 180);
    this.sideSpins.forEach((spin, s) => {
      const holder = new THREE.Group();
      holder.rotation.y = Math.PI / 2;
      holder.position.x = (s === 0 ? -1 : 1) * (HELICAL_FACE / 2 + 2) * MM;
      holder.add(this.mesh(hSide, gearSteel, 'gbx-axle-helical'));
      spin.add(holder);
      this.devices.helical.push(holder);
    });
    for (let k = 0; k < HELICAL_PAIRS; k++) {
      const a = (k * TAU) / HELICAL_PAIRS;
      for (const s of [0, 1]) {
        const ang = a + (s === 0 ? -0.33 : 0.33);
        const r = rSide + rPin + 0.5;
        const holder = new THREE.Group();
        holder.rotation.y = Math.PI / 2;
        holder.position.set((s === 0 ? -1 : 1) * 14 * MM, Math.cos(ang) * r * MM, Math.sin(ang) * r * MM);
        const spinP = new THREE.Group();
        holder.add(spinP);
        spinP.add(this.mesh(hPin, gearSteel, 'gbx-axle-helical'));
        this.caseSpin.add(holder);
        this.helicalPinions.push({ spin: spinP, sign: s === 0 ? 1 : -1 });
        this.devices.helical.push(holder);
      }
    }
  }

  // ---- Halfshafts, wheels, road ----

  private buildHalfshafts(out: Vec3, rubber: THREE.Material): void {
    for (const s of [0, 1] as const) {
      const y = s === 0 ? out[1] : -out[1];
      const inner = this.at([this.axleX, y, out[2]]);
      const outer = this.at([this.axleX, (s === 0 ? 1 : -1) * (this.track / 2 - 0.08), this.tyreR]);
      const holder = new THREE.Group();
      holder.position.copy(inner);
      const along = new THREE.Vector3().subVectors(outer, inner);
      const length = along.length() / MM;
      holder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), along.clone().normalize());
      this.mounted.add(holder);
      const spin = new THREE.Group();
      holder.add(spin);
      const shaft = this.mesh(zCylinder(12 * MM, length * MM, 16, 0, 0, (length / 2) * MM), this.halfMaterials[s], 'gbx-axle-halfshaft');
      spin.add(shaft);
      const boot = (z: number, dir: 1 | -1) =>
        lathe([[44, 0], [46, 12 * dir], [36, 30 * dir], [30, 42 * dir], [22, 56 * dir], [14, 70 * dir]].map(([r, dz]) => [r, z + dz] as [number, number]), 20);
      spin.add(this.mesh(merge([boot(0, 1), boot(length, -1)]), rubber, 'gbx-axle-cv'));
      spin.add(this.mesh(merge([zCylinder(48 * MM, 22 * MM, 24, 0, 0, -4 * MM), zCylinder(46 * MM, 26 * MM, 24, 0, 0, (length + 6) * MM)]), this.halfMaterials[s], 'gbx-axle-cv'));
      (spin.userData as { side: number }).side = s;
      this.halfSpins.push({ spin, axisSign: along.x > 0 ? -1 : 1 });
    }
  }

  private readonly halfSpins: Array<{ spin: THREE.Group; axisSign: number }> = [];

  private buildWheels(car: CarRecord, rubber: THREE.Material): void {
    const r = this.tyreR * 1000;
    const width = Number(/^(\d+)\//.exec(car.tyre.size)?.[1] ?? 205);
    const rim = Number(/R(\d+)/.exec(car.tyre.size)?.[1] ?? 15) * 25.4 * 0.5;
    const tyre = lathe(
      [[rim, -width / 2 + 8], [rim + 12, -width / 2], [r - 30, -width / 2 + 2], [r - 6, -width / 2 + 14], [r, -width / 2 + 34], [r, width / 2 - 34], [r - 6, width / 2 - 14], [r - 30, width / 2 - 2], [rim + 12, width / 2], [rim, width / 2 - 8]],
      48,
    );
    const alloy = this.own(new THREE.MeshStandardMaterial({ color: '#c3c6c9', metalness: 0.9, roughness: 0.3 }));
    const marker = this.own(new THREE.MeshStandardMaterial({ color: '#f2c14e', metalness: 0.2, roughness: 0.6 }));
    for (const s of [0, 1] as const) {
      const holder = new THREE.Group();
      holder.position.copy(this.wheelCentres[s]);
      // Local Z outward from the car, so the spokes face out.
      holder.rotation.y = s === 0 ? -Math.PI / 2 : Math.PI / 2;
      this.mounted.add(holder);
      holder.add(this.wheelSpins[s]);
      const spin = this.wheelSpins[s];
      spin.add(this.mesh(tyre, rubber, 'gbx-axle-wheel'));
      const barrel = lathe([[rim - 6, -RIM_WIDTH / 2], [rim, -RIM_WIDTH / 2], [rim - 10, -RIM_WIDTH / 2 + 14], [rim - 10, RIM_WIDTH / 2 - 14], [rim, RIM_WIDTH / 2], [rim - 6, RIM_WIDTH / 2]], 40);
      const spokes: THREE.BufferGeometry[] = [barrel, zCylinder(70 * MM, 30 * MM, 28, 0, 0, 40 * MM)];
      for (let k = 0; k < 5; k++) {
        const spoke = new THREE.BoxGeometry(34 * MM, (rim - 70) * MM, 20 * MM);
        spoke.translate(0, ((rim + 60) / 2) * MM, 46 * MM);
        spoke.rotateZ((k * TAU) / 5);
        spokes.push(spoke);
      }
      spin.add(this.mesh(merge(spokes), alloy, 'gbx-axle-wheel'));
      // A mark on the sidewall, so the wheel's turn reads at any speed.
      const mark = this.mesh(new THREE.BoxGeometry(26 * MM, 50 * MM, 4 * MM), marker, 'gbx-axle-wheel');
      mark.position.set(0, (r - 50) * MM, (width / 2 - 6) * MM);
      spin.add(mark);
    }
  }

  private buildRoads(): void {
    const dryMat = this.own(new THREE.MeshStandardMaterial({ color: '#3a3d42', metalness: 0, roughness: 0.95 }));
    const iceMat = this.own(new THREE.MeshStandardMaterial({ color: '#bfe3f2', metalness: 0.1, roughness: 0.15 }));
    const markMat = this.own(new THREE.MeshStandardMaterial({ color: '#e8e8e8', metalness: 0, roughness: 0.8 }));
    for (const s of [0, 1] as const) {
      const group = new THREE.Group();
      group.position.set(this.wheelCentres[s].x, 0, 0);
      this.mounted.add(group);
      const slab = new THREE.BoxGeometry(ROAD_W * MM, 20 * MM, ROAD_L * MM);
      slab.translate(0, -10 * MM, 0);
      const dry = this.mesh(slab, dryMat, 'gbx-axle-road');
      const ice = this.mesh(slab, iceMat, 'gbx-axle-ice');
      dry.receiveShadow = ice.receiveShadow = true;
      group.add(dry, ice);
      const marks = new THREE.Group();
      const n = Math.ceil(ROAD_L / MARK_EVERY);
      const geoms: THREE.BufferGeometry[] = [];
      for (let k = 0; k < n; k++) {
        const g = new THREE.BoxGeometry((ROAD_W - 120) * MM, 2 * MM, 60 * MM);
        g.translate(0, 1 * MM, (-ROAD_L / 2 + k * MARK_EVERY) * MM);
        geoms.push(g);
      }
      const markMesh = this.mesh(merge(geoms), markMat, 'gbx-axle-road');
      marks.add(markMesh);
      group.add(marks);
      this.roads.push({ group, marks, dry, ice });
    }
  }

  // ---- Frame ----

  /** The propshaft's three shafts' angles about their own axes as drawn (front tube, rear tube, pinion), rad. */
  propshaftAngles(): number[] {
    return this.shafts.map((s) => s.rotation.z);
  }

  /** Each spider gear's angle on its pin as drawn, relative to the case, rad. */
  spiderAngles(): number[] {
    return this.spiders.map((s) => s.rotation.z);
  }

  update(frame: AxleFrame): void {
    const a = frame.angles;
    if (frame.device !== this.device) {
      this.device = frame.device;
      for (const parts of Object.values(this.devices)) for (const p of parts) p.visible = false;
      for (const p of this.devices[frame.device]) p.visible = true;
    }
    // The propshaft from the pinion's angle through the joints, the gearbox flange at the gearbox output's.
    this.flangeSpin.rotation.z = wrap(a.propFront);
    const pose = propshaftPose(this.layout, wrap(a.pinion));
    for (let k = 0; k < 3; k++) this.shafts[k]!.rotation.z = pose.angles[k]!;
    for (let k = 0; k < 2; k++) {
      const [p, q] = pose.crosses[k]!;
      const x = this.dir(p, this.vx);
      const y = this.dir(q, this.vy);
      this.crosses[k]!.quaternion.setFromRotationMatrix(this.basis.makeBasis(x, y, this.vz.crossVectors(x, y)));
    }
    // The case and everything on it turn about −X when the car goes forward.
    this.caseSpin.rotation.x = -wrap(a.diffCase);
    this.sideSpins[0].rotation.x = -wrap(a.sides[0]);
    this.sideSpins[1].rotation.x = -wrap(a.sides[1]);
    // Relative to the case each spider turns by half the side gears' difference times the teeth ratio.
    const half = (a.sides[0] - a.sides[1]) / 2;
    const spin = wrap(-half * SIDE_TO_SPIDER);
    for (const s of this.spiders) s.rotation.z = -spin;
    const helical = (half * HELICAL_SIDE_TEETH) / HELICAL_PINION_TEETH;
    for (const p of this.helicalPinions) p.spin.rotation.z = wrap(p.sign * helical);
    // In a car the chassis turns the halfshafts and the wheels, and there is no road.
    if (!this.roads.length) return;
    for (const s of [0, 1] as const) {
      const h = this.halfSpins[s]!;
      h.spin.rotation.z = wrap(h.axisSign * a.sides[s]);
      // The wheels turn forward about −X too; their local Z points outward.
      this.wheelSpins[s].rotation.z = wrap(s === 0 ? a.wheels[s] : -a.wheels[s]);
      const road = this.roads[s]!;
      const ground = frame.grounds[s];
      if (ground !== this.grounds[s]) {
        this.grounds[s] = ground;
        road.dry.visible = ground !== 'ice';
        road.ice.visible = ground === 'ice';
        road.group.position.y = ground === 'air' ? -AIR_DROP * MM : 0;
      }
      // The road runs backward under the wheel by the distance its centre went.
      const shift = ((a.roads[s] * 1000) % MARK_EVERY + MARK_EVERY) % MARK_EVERY;
      road.marks.position.z = shift * MM;
      this.setGlow(this.halfMaterials[s], Math.max(0, Math.min(1, frame.glow[s])));
    }
  }
}

/** A flat ring round scene X: radii and thickness in mm, its middle at x mm. */
function ringX(rIn: number, rOut: number, width: number, x: number): THREE.BufferGeometry {
  const h = width / 2;
  const g = lathe([[rIn, -h], [rOut, -h], [rOut, h], [rIn, h], [rIn, -h]], 36);
  g.rotateY(Math.PI / 2);
  g.translate(x * MM, 0, 0);
  return g;
}
