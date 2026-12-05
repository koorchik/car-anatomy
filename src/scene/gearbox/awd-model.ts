// A four-wheel-drive car's driveline without its body (stage K16b, the awd page): the gearbox housing, the transfer
// case with its two range gears (the Land Cruiser's), the centre unit with the device the page has switched in (the
// centre differential's gears, the driver's lock collar, a Torsen's helical gears, a coupling's plate pack), the
// propshafts, both axles with their final drive and differential case, the four halfshafts, the wheels and the road
// under each wheel (dry, ice, or nothing: the wheel in the air). It is drawn from the AWD record's driveline points
// and the car record's wheelbase, tracks and tyres; the housings, the centre unit and the gears are drawn to look
// right, not data (the AWD records list them as unverified).
//
// Every part turns by an angle of the scene (awd-rig.ts): the range gears, the centre case and its outputs, each
// axle's pinion, case and side gears, the wheels; the road under each wheel moves by the distance its centre has gone.
// The halfshafts and the propshafts glow with the torque they carry.
//
// Frame: the car's front-axle frame (x forward, y left, z up, metres) turned so that scene x is the car's right, y is
// up and z is backward, with the origin on the road under the middle of the wheelbase (1 unit = 100 mm, MM).
//
// A SceneModel<AwdFrame> (model-types.ts); the views, glow, ghost and pulling apart come from scene-base.ts.
//
// In a car (the overview, stage C8b, `inCar`) the model draws only what the car's other models do not: the centre unit
// behind the gearbox's case, the propshaft to the rear axle and the rear axle's final drive. The gearbox page's
// transaxle holds the front final drive, and the chassis the halfshafts and the wheels. The propshaft then starts at
// the point the car gives, not the record's.

import * as THREE from 'three';
import type { AwdCar } from '../../drivetrain/awd-car.ts';
import type { AwdAngles, AwdGround, CentreMode } from '../../drivetrain/awd-rig.ts';
import type { Range } from '../../drivetrain/awd.ts';
import type { CarRecord, Vec3 } from '../../vehicle/car.ts';
import { tyreRadiiM } from '../../vehicle/car.ts';
import { extrude, gearShape, merge, MM, zCylinder } from '../geometry.ts';
import { castAluminiumMaterial } from '../materials.ts';
import { tag, type SceneModel } from '../model-types.ts';
import { acquireBevelGeometry, type BevelMeshSpec } from './bevel-mesh.ts';
import type { MeshQuality } from './gear-mesh.ts';
import { GearboxSceneBase, lathe } from './scene-base.ts';

export interface AwdFrame {
  angles: AwdAngles;
  mode: CentreMode;
  /** The driver's lock is closed and holding. */
  locked: boolean;
  /** The coupling's capacity as a share of its most, 0–1. */
  coupling: number;
  range: Range;
  grounds: readonly AwdGround[];
  /** Share of the most torque each halfshaft (FL, FR, RL, RR) and each axle's shaft carry, 0–1. */
  glowWheels: readonly number[];
  glowFront: number;
  glowRear: number;
}

export interface AwdModelOptions {
  quality?: MeshQuality;
  /** In a car: the centre unit and the propshaft's points, from the centre unit to the rear pinion's flange. */
  inCar?: { points: readonly Vec3[] };
}

const M = 1000 * MM;
const TAU = Math.PI * 2;
const PINION_TEETH = 10;
const CROWN_DIAMETER = 190;
const BEVEL_FACE = 26;
const CASE_R = 62;
const CASE_HALF = 58;
const RIM_WIDTH = 190;
const ROAD_W = 320;
const ROAD_L = 1200;
const MARK_EVERY = 400;
const AIR_DROP = 90;
/** The centre drum's radius and half length, mm [illustration]. */
const CENTRE_R = 78;
const CENTRE_HALF = 70;
/** How far the centre unit's housing reaches ahead of the unit's point, mm: a car puts the point this far behind the case. */
export const CENTRE_AHEAD_MM = CENTRE_HALF + 60;

const wrap = (a: number): number => a - Math.floor(a / TAU) * TAU;

export class AwdModel extends GearboxSceneBase implements SceneModel<AwdFrame> {
  private readonly quality: MeshQuality;
  /** x of the middle of the wheelbase in the car frame, m. */
  private readonly midX: number;
  private readonly frontX: number;
  private readonly rearX: number;
  private readonly tyreR: [number, number];
  private readonly tracks: [number, number];
  private readonly coupled: boolean;
  private readonly transfer: boolean;
  private readonly lockable: boolean;
  private readonly wheelSpins: THREE.Group[] = [];
  private readonly halfSpins: Array<{ spin: THREE.Group; axisSign: number }> = [];
  private readonly halfMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly axles: Array<{ caseSpin: THREE.Group; pinionSpin: THREE.Group; sides: [THREE.Group, THREE.Group]; sign: number; index: 0 | 1 }> = [];
  private readonly roads: Array<{ group: THREE.Group; marks: THREE.Group; dry: THREE.Mesh; ice: THREE.Mesh }> = [];
  private readonly grounds: Array<AwdGround | null> = [null, null, null, null];
  private readonly propSpins: { front: THREE.Group[]; rear: THREE.Group[] } = { front: [], rear: [] };
  private readonly propMaterials: { front: THREE.MeshStandardMaterial; rear: THREE.MeshStandardMaterial };
  private readonly centreSpin = new THREE.Group();
  private readonly rangeSpins: Record<Range, THREE.Group> = { high: new THREE.Group(), low: new THREE.Group() };
  private readonly rangeMaterials: Record<Range, THREE.MeshStandardMaterial>;
  private readonly devices: Record<'gears' | 'torsen' | 'lock' | 'coupling', THREE.Object3D[]> = { gears: [], torsen: [], lock: [], coupling: [] };
  private readonly lockMaterial: THREE.MeshStandardMaterial;
  private readonly couplingMaterial: THREE.MeshStandardMaterial;
  private mode: CentreMode | null = null;

  constructor(car: CarRecord, awd: AwdCar, options: AwdModelOptions = {}) {
    super();
    const front = awd.driveline.diffOutputs.front;
    const rear = awd.driveline.diffOutputs.rear;
    const points = options.inCar?.points ?? awd.driveline.propshaft?.points;
    if (!front || !rear || !points || points.length < 2) throw new Error(`${car.id}: the AWD model draws two driven axles and a propshaft`);
    this.quality = options.quality ?? 'high';
    this.frontX = front[0];
    this.rearX = rear[0];
    this.midX = (front[0] + rear[0]) / 2;
    const radii = tyreRadiiM(car);
    this.tyreR = [radii.front, radii.rear];
    this.tracks = [car.body.trackFrontM, car.body.trackRearM];
    this.coupled = awd.centre.device.kind === 'coupling';
    this.transfer = awd.transfer !== null;
    this.lockable = awd.centre.lock;
    const steel = this.own(new THREE.MeshStandardMaterial({ color: '#a9adb1', metalness: 1, roughness: 0.32 }));
    const darkSteel = this.own(new THREE.MeshStandardMaterial({ color: '#6e7378', metalness: 0.95, roughness: 0.4 }));
    const gearSteel = this.own(new THREE.MeshStandardMaterial({ color: '#b9bdc1', metalness: 1, roughness: 0.28 }));
    const rubber = this.own(new THREE.MeshStandardMaterial({ color: '#26272a', metalness: 0, roughness: 0.8 }));
    const tubeColour = { color: '#4c5157', metalness: 0.7, roughness: 0.45 };
    this.propMaterials = { front: this.own(new THREE.MeshStandardMaterial(tubeColour)), rear: this.own(new THREE.MeshStandardMaterial(tubeColour)) };
    this.rangeMaterials = { high: this.own(new THREE.MeshStandardMaterial({ color: '#b9bdc1', metalness: 1, roughness: 0.28 })), low: this.own(new THREE.MeshStandardMaterial({ color: '#b9bdc1', metalness: 1, roughness: 0.28 })) };
    this.lockMaterial = this.own(new THREE.MeshStandardMaterial({ color: '#c9a64a', metalness: 0.9, roughness: 0.35 }));
    this.couplingMaterial = this.own(new THREE.MeshStandardMaterial({ color: '#b08d57', metalness: 0.8, roughness: 0.4 }));
    for (let k = 0; k < 4; k++) this.halfMaterials.push(this.own(new THREE.MeshStandardMaterial({ color: '#9ea3a8', metalness: 1, roughness: 0.3 })));

    const housing = this.own(castAluminiumMaterial());
    const housingGlass = () => this.glass('#9fb7c8', 0.035, 0.42);
    const centre = points[0]!;
    const inCar = !!options.inCar;
    if (!inCar) this.buildGearbox(car, awd, centre, housing, housingGlass);
    this.buildCentre(awd, centre, steel, gearSteel, darkSteel, housing, housingGlass, inCar);
    this.buildPropshafts(awd, points, front, centre, darkSteel, !inCar);
    if (!inCar) this.buildAxle(0, front, awd.front.finalDrive.kind === 'helical', steel, gearSteel, housing, housingGlass);
    this.buildAxle(1, rear, false, steel, gearSteel, housing, housingGlass);
    if (!inCar) {
      this.buildHalfshafts(front, rear, rubber);
      this.buildWheels(car, rubber);
      this.buildRoads();
    }
    this.setView('xray');
  }

  /** A point of the car's frame in the scene, units. */
  at(p: Vec3): THREE.Vector3 {
    return new THREE.Vector3(-p[1] * M, p[2] * M, -(p[0] - this.midX) * M);
  }

  private mesh(geometry: THREE.BufferGeometry, material: THREE.Material, part: string): THREE.Mesh {
    const m = tag(new THREE.Mesh(geometry, material), part);
    m.castShadow = true;
    return m;
  }

  /** A group at `origin` (car frame) whose local Z runs from `origin` toward `toward`. */
  private along(origin: Vec3, toward: Vec3): { group: THREE.Group; length: number } {
    const a = this.at(origin);
    const b = this.at(toward);
    const dir = new THREE.Vector3().subVectors(b, a);
    const g = new THREE.Group();
    g.position.copy(a);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize());
    this.mounted.add(g);
    return { group: g, length: dir.length() / MM };
  }

  // ---- Gearbox and centre ----

  private buildGearbox(car: CarRecord, awd: AwdCar, centre: Vec3, housing: THREE.MeshStandardMaterial, glass: () => THREE.MeshStandardMaterial): void {
    let shell: THREE.Mesh;
    if (car.mount.axis === 'transverse') {
      // A transverse box beside the front axle, its differential on the axle line (the GR Yaris's).
      const out = awd.driveline.diffOutputs.front!;
      const g = lathe([[0, 0], [150, 0], [170, 60], [160, 300], [120, 380], [0, 380]], 36);
      const { group } = this.along([out[0] + 0.05, out[1] + 0.05, out[2] + 0.06], [out[0] + 0.05, out[1] + 1, out[2] + 0.06]);
      shell = this.mesh(g, housing, 'gbx-awd-gearbox');
      group.add(shell);
    } else {
      // A longitudinal box from the bellhousing behind the front axle back to the centre unit.
      const start: Vec3 = [this.frontX - 0.1, 0, centre[2] + 0.02];
      const { group, length } = this.along(start, [centre[0] + 0.12, 0, centre[2]]);
      const g = lathe([[0, 0], [190, 0], [200, 40], [150, 160], [120, length * 0.6], [105, length], [0, length]], 36);
      shell = this.mesh(g, housing, 'gbx-awd-gearbox');
      group.add(shell);
    }
    this.shells.push({ mesh: shell, solid: housing, glass: glass() });
    this.explode(shell, new THREE.Vector3(0, 1, 0), 220);
  }

  private buildCentre(
    awd: AwdCar, centre: Vec3, steel: THREE.Material, gearSteel: THREE.Material, darkSteel: THREE.Material, housing: THREE.MeshStandardMaterial,
    glass: () => THREE.MeshStandardMaterial, inCar = false,
  ): void {
    const backward: Vec3 = [centre[0] - 1, centre[1], centre[2]];
    if (this.coupled) {
      // The transfer gear at the front axle: a small bevel box taking the drive back to the propshaft.
      const { group } = this.along([centre[0] + 0.12, centre[1], centre[2]], backward);
      const box = this.mesh(lathe([[0, 0], [70, 0], [80, 40], [70, 120], [0, 120]], 28), housing, 'gbx-awd-ptu');
      group.add(box);
      this.shells.push({ mesh: box, solid: housing, glass: glass() });
      this.explode(box, new THREE.Vector3(0, 1, 0), 160);
      // The coupling stands ahead of the rear axle: its plate pack at the propshaft's end.
      const end = awd.driveline.propshaft!.points.at(-1)!;
      const at = this.along([end[0] + 0.05, end[1], end[2]], [end[0] - 1, end[1], end[2]]);
      this.buildCoupling(at.group, darkSteel, housing, glass);
      return;
    }
    const { group } = this.along(centre, backward);
    // The transfer case's two range gears ahead of the centre drum, on the gearbox output (the Land Cruiser's).
    if (this.transfer) {
      (['high', 'low'] as const).forEach((range, k) => {
        const spin = this.rangeSpins[range];
        spin.position.z = (-150 + k * 60) * MM;
        group.add(spin);
        const r = range === 'high' ? 70 : 100;
        const teeth = range === 'high' ? 28 : 40;
        const gear = extrude(gearShape(r * MM, (r - 7) * MM, teeth, 18 * MM), 22 * MM);
        gear.translate(0, 0, -11 * MM);
        spin.add(this.mesh(gear, this.rangeMaterials[range], range === 'high' ? 'gbx-awd-range-high' : 'gbx-awd-range-low'));
      });
      const box = this.mesh(lathe([[0, -230], [150, -230], [170, -170], [160, 120], [110, 170], [0, 170]], 36), housing, 'gbx-awd-transfer');
      box.position.y = -30 * MM;
      group.add(box);
      this.shells.push({ mesh: box, solid: housing, glass: glass() });
      this.explode(box, new THREE.Vector3(0, 1, 0), 200);
    }
    group.add(this.centreSpin);
    const drum = this.mesh(
      lathe([[24, -CENTRE_HALF - 16], [34, -CENTRE_HALF - 16], [34, -CENTRE_HALF], [CENTRE_R, -CENTRE_HALF + 6], [CENTRE_R, CENTRE_HALF - 6], [34, CENTRE_HALF], [34, CENTRE_HALF + 16], [24, CENTRE_HALF + 16]], 36),
      steel,
      'gbx-awd-centre',
    );
    const drumSolid = this.own(new THREE.MeshStandardMaterial({ color: '#8f8a80', metalness: 0.85, roughness: 0.45 }));
    drum.material = drumSolid;
    this.centreSpin.add(drum);
    this.shells.push({ mesh: drum, solid: drumSolid, glass: this.glass('#c8c2b6', 0.05, 0.5) });
    // The centre gears inside: planet pinions round the drum's axis (any share), as drawn.
    const planets: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 4; k++) {
      const a = (k * TAU) / 4;
      planets.push(zCylinder(16 * MM, 70 * MM, 16, Math.cos(a) * 46 * MM, Math.sin(a) * 46 * MM, 0));
    }
    planets.push(zCylinder(26 * MM, 90 * MM, 20, 0, 0, 0));
    // In a car the gearbox's output shaft ends at its case, where the housing starts: a stub from 10 mm into the case to
    // the sun gear joins them, seen where the housing and the drum are not (the mechanism view, a focus).
    if (inCar) planets.push(zCylinder(20 * MM, (CENTRE_AHEAD_MM + 10 - 45) * MM, 16, 0, 0, (-(CENTRE_AHEAD_MM + 10 + 45) / 2) * MM));
    const gearsMesh = this.mesh(merge(planets), gearSteel, 'gbx-awd-centre-gears');
    this.centreSpin.add(gearsMesh);
    this.devices.gears.push(gearsMesh);
    // A Torsen's helical gears: pairs of slanted pinions in the drum's pockets.
    const helical: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 3; k++) {
      const a = (k * TAU) / 3;
      const g = zCylinder(14 * MM, 100 * MM, 12, 0, 0, 0);
      g.rotateX(0.35);
      g.translate(Math.cos(a) * 50 * MM, Math.sin(a) * 50 * MM, 0);
      helical.push(g);
    }
    const torsen = this.mesh(merge(helical), gearSteel, 'gbx-awd-torsen');
    this.centreSpin.add(torsen);
    this.devices.torsen.push(torsen);
    // The driver's lock: a dog collar on the rear output, against the drum.
    if (this.lockable) {
      const collar = this.mesh(lathe([[30, CENTRE_HALF + 20], [52, CENTRE_HALF + 20], [52, CENTRE_HALF + 52], [30, CENTRE_HALF + 52], [30, CENTRE_HALF + 20]], 32), this.lockMaterial, 'gbx-awd-centre-lock');
      this.centreSpin.add(collar);
      this.devices.lock.push(collar);
    }
    // The comparison coupling in place of the centre gears.
    const couplingAt = new THREE.Group();
    couplingAt.position.z = 10 * MM;
    group.add(couplingAt);
    this.buildCoupling(couplingAt, darkSteel, null, glass);
    // The extension housing round the centre unit.
    const shell = this.mesh(lathe([[0, -CENTRE_AHEAD_MM], [120, -CENTRE_AHEAD_MM], [125, CENTRE_HALF + 40], [70, CENTRE_HALF + 90], [0, CENTRE_HALF + 90]], 36), housing, 'gbx-awd-centre-housing');
    group.add(shell);
    this.shells.push({ mesh: shell, solid: housing, glass: glass() });
    this.explode(shell, new THREE.Vector3(0, 1, 0), 260);
  }

  /** A wet plate pack in its drum: the coupling's, glowing with its clamp. */
  private buildCoupling(group: THREE.Group, darkSteel: THREE.Material, housing: THREE.MeshStandardMaterial | null, glass: () => THREE.MeshStandardMaterial): void {
    const plates: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 9; k++) {
      const g = lathe([[22, -2.5], [62, -2.5], [62, 2.5], [22, 2.5], [22, -2.5]], 32);
      g.translate(0, 0, (k * 9 - 36) * MM);
      plates.push(g);
    }
    const pack = this.mesh(merge(plates), this.couplingMaterial, 'gbx-awd-coupling');
    group.add(pack);
    this.devices.coupling.push(pack);
    const drum = this.mesh(lathe([[60, -52], [72, -52], [72, 52], [60, 52], [60, -52]], 32), darkSteel, 'gbx-awd-coupling');
    group.add(drum);
    this.devices.coupling.push(drum);
    if (housing) {
      const shell = this.mesh(lathe([[0, -80], [96, -80], [100, 70], [60, 100], [0, 100]], 32), housing, 'gbx-awd-coupling');
      group.add(shell);
      this.shells.push({ mesh: shell, solid: housing, glass: glass() });
      this.explode(shell, new THREE.Vector3(0, 1, 0), 160);
    }
  }

  // ---- Propshafts ----

  private buildPropshafts(awd: AwdCar, points: readonly Vec3[], front: Vec3, centre: Vec3, darkSteel: THREE.Material, toFront = true): void {
    const rearPinion: Vec3 = [this.rearX + 0.17, 0, awd.driveline.diffOutputs.rear![2]];
    const rearPath: Vec3[] = [...points.slice(0, -1), points.at(-1)!, rearPinion];
    // In a car, which stands still in the overview, the tubes go without their marks: three draws fewer on a phone.
    this.shaftAlong(rearPath, awd.rear.shaft.tubeOuterMm / 2, 'rear', 'gbx-awd-prop-rear', darkSteel, toFront);
    if (this.coupled || !toFront) return;
    // To the front axle: a propshaft beside the gearbox (the Land Cruiser's) or the drive pinion shaft inside it.
    const frontPinion: Vec3 = [this.frontX - 0.17, 0, front[2]];
    const start: Vec3 = this.transfer ? [centre[0] + 0.1, 0.12, centre[2] - 0.13] : [centre[0] + 0.05, 0, centre[2] - 0.08];
    const path: Vec3[] = this.transfer ? [start, [frontPinion[0], 0.12, frontPinion[2]], frontPinion] : [start, frontPinion];
    this.shaftAlong(path, awd.front.shaft.tubeOuterMm / 2, 'front', 'gbx-awd-prop-front', darkSteel);
  }

  /** Tubes along a polyline, each spinning about its own axis with the axle's shaft, a joint at each bend. */
  private shaftAlong(path: readonly Vec3[], rMm: number, which: 'front' | 'rear', part: string, darkSteel: THREE.Material, marks = true): void {
    for (let k = 0; k + 1 < path.length; k++) {
      const { group, length } = this.along(path[k]!, path[k + 1]!);
      const spin = new THREE.Group();
      group.add(spin);
      spin.add(this.mesh(zCylinder(Math.max(14, rMm) * MM, length * MM, 20, 0, 0, (length / 2) * MM), this.propMaterials[which], part));
      // A mark along the tube, so its turn reads.
      if (marks) {
        const mark = this.mesh(new THREE.BoxGeometry(6 * MM, 6 * MM, Math.min(200, length * 0.5) * MM), this.lockMaterial, part);
        mark.position.set(0, (Math.max(14, rMm) + 2) * MM, (length / 2) * MM);
        spin.add(mark);
      }
      if (k > 0) spin.add(this.mesh(merge([zCylinder((rMm + 12) * MM, 34 * MM, 16, 0, 0, 0)]), darkSteel, 'gbx-awd-ujoint'));
      this.propSpins[which].push(spin);
    }
  }

  // ---- Axles ----

  private buildAxle(
    index: 0 | 1, out: Vec3, helical: boolean, steel: THREE.Material, gearSteel: THREE.Material, housing: THREE.MeshStandardMaterial, glass: () => THREE.MeshStandardMaterial,
  ): void {
    const centre: Vec3 = [out[0], 0, out[2]];
    const axle = new THREE.Group();
    axle.position.copy(this.at(centre));
    // The front axle is the rear one turned about the vertical: its pinion faces back toward the centre unit.
    if (index === 0) axle.rotation.y = Math.PI;
    this.mounted.add(axle);
    const caseSpin = new THREE.Group();
    const pinionSpin = new THREE.Group();
    axle.add(caseSpin);
    const crownTeeth = 39;
    const module = CROWN_DIAMETER / crownTeeth;
    if (helical) {
      // A transverse box's final drive: a helical ring gear on the case, driven by the gearbox's output pinion.
      const ring = extrude(gearShape(92 * MM, 86 * MM, 67, 40 * MM), 26 * MM);
      ring.rotateY(Math.PI / 2);
      ring.translate(-13 * MM - 40 * MM, 0, 0);
      caseSpin.add(this.mesh(ring, gearSteel, 'gbx-awd-crown'));
    } else {
      const crownCone = (Math.atan2(crownTeeth, PINION_TEETH) * 180) / Math.PI;
      const crown: BevelMeshSpec = { teeth: crownTeeth, module, pressureAngle: 20, shift: 0, faceWidth: BEVEL_FACE, cone: crownCone, boreRadius: CASE_R - 4 };
      const pinion: BevelMeshSpec = { teeth: PINION_TEETH, module, pressureAngle: 20, shift: 0, faceWidth: BEVEL_FACE, cone: 90 - crownCone, boreRadius: 0 };
      const crownGeom = acquireBevelGeometry(crown, this.quality);
      const pinionGeom = acquireBevelGeometry(pinion, this.quality);
      this.acquired.push(crownGeom, pinionGeom);
      const crownFrame = new THREE.Group();
      crownFrame.rotation.y = Math.PI / 2;
      caseSpin.add(crownFrame);
      const crownMesh = this.mesh(crownGeom, gearSteel, 'gbx-awd-crown');
      crownMesh.rotation.z = Math.PI / 2;
      crownFrame.add(crownMesh);
      // The pinion on the car's axis, its teeth reaching forward (local −Z) from the apex at the axle's middle.
      const pinionFrame = new THREE.Group();
      axle.add(pinionFrame);
      pinionFrame.add(pinionSpin);
      pinionSpin.add(this.mesh(pinionGeom, gearSteel, 'gbx-awd-pinion'));
      pinionSpin.add(this.mesh(zCylinder(16 * MM, 120 * MM, 20, 0, 0, -150 * MM), steel, 'gbx-awd-pinion'));
    }
    const caseSolid = this.own(new THREE.MeshStandardMaterial({ color: '#8f8a80', metalness: 0.85, roughness: 0.45 }));
    const caseGeom = lathe([[22, -CASE_HALF - 18], [30, -CASE_HALF - 18], [30, -CASE_HALF], [CASE_R, -CASE_HALF + 4], [CASE_R, CASE_HALF - 4], [30, CASE_HALF], [30, CASE_HALF + 18], [22, CASE_HALF + 18]], 36);
    caseGeom.rotateY(Math.PI / 2);
    const caseMesh = this.mesh(caseGeom, caseSolid, 'gbx-awd-diff-case');
    caseSpin.add(caseMesh);
    this.shells.push({ mesh: caseMesh, solid: caseSolid, glass: this.glass('#c8c2b6', 0.05, 0.5) });
    // The side gears, each turning with its halfshaft: a wheel in the air spins its own while the case barely moves.
    const sides: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
    sides.forEach((spin, s) => {
      axle.add(spin);
      const disc = extrude(gearShape(34 * MM, 29 * MM, 16, 10 * MM), 12 * MM);
      disc.rotateY(Math.PI / 2);
      disc.translate((s === 0 ? -1 : 1) * 36 * MM, 0, 0);
      spin.add(this.mesh(disc, gearSteel, 'gbx-awd-side-gear'));
    });
    const shell = this.mesh(lathe([[0, -140], [70, -140], [104, -90], [116, -20], [110, 60], [70, 106], [0, 106]], 40), housing, index === 0 ? 'gbx-awd-front-diff' : 'gbx-awd-rear-diff');
    shell.geometry.rotateY(Math.PI / 2);
    axle.add(shell);
    this.shells.push({ mesh: shell, solid: housing, glass: glass() });
    this.explode(shell, new THREE.Vector3(0, 1, 0), 160);
    this.axles.push({ caseSpin, pinionSpin, sides, sign: index === 0 ? 1 : -1, index });
  }

  private buildHalfshafts(front: Vec3, rear: Vec3, rubber: THREE.Material): void {
    ([front, rear] as const).forEach((out, a) => {
      for (const s of [0, 1] as const) {
        const y = s === 0 ? out[1] : -out[1];
        const inner = this.at([out[0], y, out[2]]);
        const outer = this.at([out[0], (s === 0 ? 1 : -1) * (this.tracks[a]! / 2 - 0.08), this.tyreR[a]!]);
        const holder = new THREE.Group();
        holder.position.copy(inner);
        const along = new THREE.Vector3().subVectors(outer, inner);
        const length = along.length() / MM;
        holder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), along.clone().normalize());
        this.mounted.add(holder);
        const spin = new THREE.Group();
        holder.add(spin);
        const material = this.halfMaterials[a * 2 + s]!;
        spin.add(this.mesh(zCylinder(12 * MM, length * MM, 16, 0, 0, (length / 2) * MM), material, 'gbx-awd-halfshaft'));
        const boot = (z: number, dir: 1 | -1) => lathe([[42, 0], [44, 12 * dir], [34, 30 * dir], [24, 50 * dir], [14, 66 * dir]].map(([r, dz]) => [r, z + dz] as [number, number]), 20);
        spin.add(this.mesh(merge([boot(0, 1), boot(length, -1)]), rubber, 'gbx-awd-halfshaft'));
        this.halfSpins.push({ spin, axisSign: along.x > 0 ? -1 : 1 });
      }
    });
  }

  private buildWheels(car: CarRecord, rubber: THREE.Material): void {
    const width = Number(/^(\d+)\//.exec(car.tyre.size)?.[1] ?? 205);
    const rim = Number(/R(\d+)/.exec(car.tyre.size)?.[1] ?? 15) * 25.4 * 0.5;
    const alloy = this.own(new THREE.MeshStandardMaterial({ color: '#c3c6c9', metalness: 0.9, roughness: 0.3 }));
    const marker = this.own(new THREE.MeshStandardMaterial({ color: '#f2c14e', metalness: 0.2, roughness: 0.6 }));
    for (let k = 0; k < 4; k++) {
      const a = k < 2 ? 0 : 1;
      const s = k % 2;
      const r = this.tyreR[a]! * 1000;
      const x = a === 0 ? this.frontX : this.rearX;
      const holder = new THREE.Group();
      holder.position.copy(this.at([x, (s === 0 ? 1 : -1) * (this.tracks[a]! / 2), this.tyreR[a]!]));
      holder.rotation.y = s === 0 ? -Math.PI / 2 : Math.PI / 2;
      this.mounted.add(holder);
      const spin = new THREE.Group();
      holder.add(spin);
      this.wheelSpins.push(spin);
      const tyre = lathe(
        [[rim, -width / 2 + 8], [rim + 12, -width / 2], [r - 30, -width / 2 + 2], [r - 6, -width / 2 + 14], [r, -width / 2 + 34], [r, width / 2 - 34], [r - 6, width / 2 - 14], [r - 30, width / 2 - 2], [rim + 12, width / 2], [rim, width / 2 - 8]],
        40,
      );
      spin.add(this.mesh(tyre, rubber, 'gbx-awd-wheel'));
      const barrel = lathe([[rim - 6, -RIM_WIDTH / 2], [rim, -RIM_WIDTH / 2], [rim - 10, -RIM_WIDTH / 2 + 14], [rim - 10, RIM_WIDTH / 2 - 14], [rim, RIM_WIDTH / 2], [rim - 6, RIM_WIDTH / 2]], 36);
      const spokes: THREE.BufferGeometry[] = [barrel, zCylinder(70 * MM, 30 * MM, 24, 0, 0, 40 * MM)];
      for (let n = 0; n < 5; n++) {
        const spoke = new THREE.BoxGeometry(34 * MM, (rim - 70) * MM, 20 * MM);
        spoke.translate(0, ((rim + 60) / 2) * MM, 46 * MM);
        spoke.rotateZ((n * TAU) / 5);
        spokes.push(spoke);
      }
      spin.add(this.mesh(merge(spokes), alloy, 'gbx-awd-wheel'));
      const mark = this.mesh(new THREE.BoxGeometry(26 * MM, 50 * MM, 4 * MM), marker, 'gbx-awd-wheel');
      mark.position.set(0, (r - 50) * MM, (width / 2 - 6) * MM);
      spin.add(mark);
    }
  }

  private buildRoads(): void {
    const dryMat = this.own(new THREE.MeshStandardMaterial({ color: '#3a3d42', metalness: 0, roughness: 0.95 }));
    const iceMat = this.own(new THREE.MeshStandardMaterial({ color: '#bfe3f2', metalness: 0.1, roughness: 0.15 }));
    const markMat = this.own(new THREE.MeshStandardMaterial({ color: '#e8e8e8', metalness: 0, roughness: 0.8 }));
    for (let k = 0; k < 4; k++) {
      const a = k < 2 ? 0 : 1;
      const s = k % 2;
      const group = new THREE.Group();
      group.position.copy(this.at([a === 0 ? this.frontX : this.rearX, (s === 0 ? 1 : -1) * (this.tracks[a]! / 2), 0]));
      this.mounted.add(group);
      const slab = new THREE.BoxGeometry(ROAD_W * MM, 20 * MM, ROAD_L * MM);
      slab.translate(0, -10 * MM, 0);
      const dry = this.mesh(slab, dryMat, 'gbx-awd-road');
      const ice = this.mesh(slab, iceMat, 'gbx-awd-ice');
      dry.receiveShadow = ice.receiveShadow = true;
      group.add(dry, ice);
      const marks = new THREE.Group();
      const geoms: THREE.BufferGeometry[] = [];
      for (let n = 0; n < Math.ceil(ROAD_L / MARK_EVERY); n++) {
        const g = new THREE.BoxGeometry((ROAD_W - 120) * MM, 2 * MM, 60 * MM);
        g.translate(0, 1 * MM, (-ROAD_L / 2 + n * MARK_EVERY) * MM);
        geoms.push(g);
      }
      marks.add(this.mesh(merge(geoms), markMat, 'gbx-awd-road'));
      group.add(marks);
      this.roads.push({ group, marks, dry, ice });
    }
  }

  // ---- Frame ----

  /** Each wheel's spin as drawn, about the car's −X for forward (FL, FR, RL, RR), rad. */
  wheelAngles(): number[] {
    return this.wheelSpins.map((w, k) => (k % 2 === 0 ? w.rotation.z : -w.rotation.z));
  }

  /** Each axle's case angle as drawn, forward positive, rad. */
  caseAngles(): number[] {
    return this.axles.map((a) => a.sign * a.caseSpin.rotation.x);
  }

  /** Which centre parts show now. */
  shownDevices(): string[] {
    return (Object.keys(this.devices) as Array<keyof typeof this.devices>).filter((k) => this.devices[k].some((o) => o.visible));
  }

  update(frame: AwdFrame): void {
    const a = frame.angles;
    if (frame.mode !== this.mode) {
      this.mode = frame.mode;
      const show = (key: keyof typeof this.devices, on: boolean) => {
        for (const o of this.devices[key]) o.visible = on;
      };
      const gears = !this.coupled && (frame.mode === 'open' || frame.mode === 'locked');
      show('gears', gears);
      show('lock', gears && this.lockable);
      show('torsen', frame.mode === 'torsen');
      show('coupling', frame.mode === 'coupling' || (this.coupled && frame.mode === 'open'));
    }
    this.centreSpin.rotation.z = wrap(a.centreCase);
    this.rangeSpins.high.rotation.z = wrap(a.rangeHigh);
    this.rangeSpins.low.rotation.z = wrap(a.rangeLow);
    this.setGlow(this.rangeMaterials.high, frame.range === 'high' ? 0.8 : 0);
    this.setGlow(this.rangeMaterials.low, frame.range === 'low' ? 0.8 : 0);
    this.setGlow(this.lockMaterial, frame.locked ? 1 : 0);
    this.setGlow(this.couplingMaterial, Math.max(0, Math.min(1, frame.coupling)));
    for (const spin of this.propSpins.front) spin.rotation.z = wrap(a.axles[0]!.prop);
    for (const spin of this.propSpins.rear) spin.rotation.z = wrap(a.axles[1]!.prop);
    this.setGlow(this.propMaterials.front, Math.max(0, Math.min(1, frame.glowFront)));
    this.setGlow(this.propMaterials.rear, Math.max(0, Math.min(1, frame.glowRear)));
    for (const axle of this.axles) {
      const k = axle.index;
      const angles = a.axles[k]!;
      // The rear case turns about −X going forward; the front axle is the rear one turned, so +X in its own frame.
      axle.caseSpin.rotation.x = wrap(axle.sign * angles.diffCase);
      axle.pinionSpin.rotation.z = wrap(-axle.sign * angles.pinion);
      // In the turned front frame the car's left side gear sits on local +X.
      const left = k === 0 ? axle.sides[1] : axle.sides[0];
      const right = k === 0 ? axle.sides[0] : axle.sides[1];
      left.rotation.x = wrap(axle.sign * angles.sides[0]);
      right.rotation.x = wrap(axle.sign * angles.sides[1]);
    }
    // In a car the chassis draws the halfshafts and the wheels, and there is no road.
    for (let k = 0; k < this.halfSpins.length; k++) {
      const h = this.halfSpins[k]!;
      const axle = a.axles[k < 2 ? 0 : 1]!;
      h.spin.rotation.z = wrap(h.axisSign * axle.sides[k % 2]!);
      this.wheelSpins[k]!.rotation.z = wrap(k % 2 === 0 ? a.wheels[k]! : -a.wheels[k]!);
      const road = this.roads[k]!;
      const ground = frame.grounds[k]!;
      if (ground !== this.grounds[k]) {
        this.grounds[k] = ground;
        road.dry.visible = ground !== 'ice';
        road.ice.visible = ground === 'ice';
        road.group.position.y = ground === 'air' ? -AIR_DROP * MM : 0;
      }
      const shift = (((a.roads[k]! * 1000) % MARK_EVERY) + MARK_EVERY) % MARK_EVERY;
      road.marks.position.z = shift * MM;
      this.setGlow(this.halfMaterials[k]!, Math.max(0, Math.min(1, frame.glowWheels[k]!)));
    }
  }
}
