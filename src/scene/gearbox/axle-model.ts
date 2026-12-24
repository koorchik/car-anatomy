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
import { type Radians, SCENE_PER_M } from '../../shared/units.ts';
import type { CarRecord } from '../../vehicle/car.ts';
import { tyreRadiiM } from '../../vehicle/car.ts';
import { merge, MM, zCylinder } from '../geometry.ts';
import { castAluminiumMaterial } from '../materials.ts';
import { tag, type SceneModel } from '../model-types.ts';
import { acquireBevelGeometry, bevelSize, type BevelMeshSpec } from './bevel-mesh.ts';
import { CASE_HALF, CASE_R, DiffGears } from './diff-gears.ts';
import type { MeshQuality } from './gear-mesh.ts';
import { GearboxSceneBase, lathe } from './scene-base.ts';
import { crossGeometry, flangeArms, flexDiscBolts, flexDiscGeometry, yokeGeometry } from './shaft-parts.ts';
import type { PartKey } from '../part-keys.ts';

export { SIDE_TO_SPIDER } from './diff-gears.ts';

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

const TAU = Math.PI * 2;
const PINION_TEETH_DEFAULT = 12;
const CROWN_TEETH_DEFAULT = 39;
/** Crown wheel outer pitch diameter, mm: BMW's "type 188" axle [the type is the catalogue's; reading it as the crown wheel's diameter is an estimate]. */
const CROWN_DIAMETER = 188;
const BEVEL_FACE = 26;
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
  private readonly gears: DiffGears;
  private readonly roads: Array<{ group: THREE.Group; marks: THREE.Group; dry: THREE.Mesh; ice: THREE.Mesh }> = [];
  private readonly halfMaterials: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  private readonly wheelCentres: [THREE.Vector3, THREE.Vector3];
  private readonly track: number;
  private readonly tyreR: number;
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
    this.gears = this.buildDevices(steel, gearSteel, darkSteel, options.inCar?.device ?? null);
    if (!options.inCar) {
      this.buildHalfshafts(out, rubber);
      this.buildWheels(car, rubber);
      this.buildRoads();
    }
    this.setView('xray');
  }

  /** A point of the car's frame in the scene, units. */
  at(p: Vec3): THREE.Vector3 {
    return new THREE.Vector3(-p[1] * SCENE_PER_M, p[2] * SCENE_PER_M, -(p[0] - this.axleX) * SCENE_PER_M);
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

  private mesh(geometry: THREE.BufferGeometry, material: THREE.Material, part: PartKey): THREE.Mesh {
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
      this.flangeSpin.add(this.mesh(merge([zCylinder(18 * MM, 30 * MM, 20, 0, 0, -12 * MM), flangeArms(56, 14, 0)]), steel, 'gbx-axle-gearbox'));
    }
    // The flex disc between the two three-armed flanges, turning with the front tube (its twist is a few tenths of a degree).
    const front = this.frame(L.flange, L.axes[0], L.refs[0]);
    const spin0 = new THREE.Group();
    front.add(spin0);
    this.shafts.push(spin0);
    const disc = this.mesh(flexDiscGeometry(), rubber, 'gbx-axle-flex-disc');
    disc.position.z = 18 * MM;
    spin0.add(disc);
    spin0.add(this.mesh(flangeArms(56, 14, Math.PI / 3, 36), steel, 'gbx-axle-flex-disc'));
    spin0.add(this.mesh(flexDiscBolts(18), darkSteel, 'gbx-axle-flex-disc'));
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
    spin0.add(this.mesh(yokeGeometry(toJoint, 1), steel, 'gbx-axle-ujoint'));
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
    spin1.add(this.mesh(yokeGeometry(0, -1), steel, 'gbx-axle-ujoint'));
    spin1.add(this.mesh(lathe([[0, 40], [24, 40], [35, 90], [35, rearLen - 90], [24, rearLen - 40], [0, rearLen - 40]], 28), tube, 'gbx-axle-prop-rear'));
    spin1.add(this.mesh(yokeGeometry(rearLen, 1), steel, 'gbx-axle-ujoint'));
    // The pinion's yoke and its four-bolt flange, then the pinion itself: one member.
    const pinionFrame = this.frame(L.rearJoint, L.axes[2], L.refs[2]);
    pinionFrame.add(this.pinionSpin);
    this.shafts.push(this.pinionSpin);
    this.pinionSpin.add(this.mesh(yokeGeometry(0, -1), steel, 'gbx-axle-ujoint'));
    this.pinionSpin.add(this.mesh(zCylinder(46 * MM, 12 * MM, 28, 0, 0, 56 * MM), steel, 'gbx-axle-pinion'));
    // The two crosses.
    for (const at of [L.centreJoint, L.rearJoint]) {
      const g = new THREE.Group();
      g.position.copy(this.at(at));
      g.add(this.mesh(crossGeometry(), darkSteel, 'gbx-axle-ujoint'));
      this.mounted.add(g);
      this.crosses.push(g);
    }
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

  /** The gears inside the case, and the one device built in a car; null builds them all. */
  private buildDevices(steel: THREE.Material, gearSteel: THREE.Material, darkSteel: THREE.Material, only: DiffDevice | null): DiffGears {
    const axle = this.caseSpin.parent!;
    for (const spin of this.sideSpins) axle.add(spin);
    return new DiffGears<PartKey>({
      maker: {
        mesh: (geometry, material, part) => this.mesh(geometry, material, part),
        keep: (geometry) => {
          this.acquired.push(geometry);
          return geometry;
        },
      },
      quality: this.quality,
      caseSpin: this.caseSpin,
      sides: this.sideSpins,
      steel,
      gearSteel,
      darkSteel,
      plate: this.own(new THREE.MeshStandardMaterial({ color: '#c9a04e', metalness: 0.9, roughness: 0.4 })),
      keys: { side: 'gbx-axle-side-gear', spider: 'gbx-axle-spider', plates: 'gbx-axle-plates', lock: 'gbx-axle-lock', helical: 'gbx-axle-helical' },
      built: (device) => only === null || only === device,
    });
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
        lathe(([[44, 0], [46, 12 * dir], [36, 30 * dir], [30, 42 * dir], [22, 56 * dir], [14, 70 * dir]] as Array<[number, number]>).map(([r, dz]) => [r, z + dz] as [number, number]), 20);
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
    return this.gears.spiderAngles();
  }

  update(frame: AxleFrame): void {
    const a = frame.angles;
    this.gears.show(frame.device);
    // The propshaft from the pinion's angle through the joints, the gearbox flange at the gearbox output's.
    this.flangeSpin.rotation.z = wrap(a.propFront);
    const pose = propshaftPose(this.layout, wrap(a.pinion) as Radians);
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
    this.gears.turn(a.sides[0], a.sides[1]);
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
