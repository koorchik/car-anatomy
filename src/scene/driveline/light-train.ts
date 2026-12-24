// The plain drawing of a two-axle driveline (stage K16b's, moved here with stage V6a): housings as solids of revolution,
// propshafts as tubes with a boss at each bend, each axle's final drive with its case and side gears, plain halfshafts.
// The models' stand shows it whole; the car overview takes only what its other models do not draw (`inCar`): the
// centre unit behind the gearbox's case, the propshaft to the rear axle and the rear axle's final drive. The drivetrain
// section's cars are drawn in full by DrivelineModel (model.ts).
//
// It is drawn from the driveline's points and the car record's wheelbase, tracks and tyres; the housings and the gears
// are drawn to look right, not data (the AWD records list them as unverified).

import * as THREE from 'three';
import type { DrivelineFrame } from '../../drive-layout/driveline-frame.ts';
import type { AxleName, Driveline } from '../../drivetrain/driveline-record.ts';
import type { CarRecord, Vec3 } from '../../vehicle/car.ts';
import { tyreRadiiM } from '../../vehicle/car.ts';
import { acquireBevelGeometry, type BevelMeshSpec } from '../gearbox/bevel-mesh.ts';
import type { MeshQuality } from '../gearbox/gear-mesh.ts';
import { lathe } from '../gearbox/scene-base.ts';
import { extrude, gearShape, merge, MM, zCylinder } from '../geometry.ts';
import { DrivelineTrain, wrap } from './train.ts';

const PINION_TEETH = 10;
const CROWN_TEETH = 39;
const CROWN_DIAMETER = 190;
const BEVEL_FACE = 26;
const CASE_R = 62;
const CASE_HALF = 58;
const RIM_WIDTH = 190;
/** The propshaft of a line whose record has none, mm. */
const FAR_TUBE_MM = 63.5;

export interface LightTrainOptions {
  /** Of the part keys: the dictionary whose cards explain the parts. */
  prefix: string;
  quality?: MeshQuality;
  /** In a car: the centre unit and the propshaft's points, from the centre unit to the rear pinion's flange. */
  inCar?: { points: readonly Vec3[]; line?: FarLine };
}

/** What stands beyond the gearbox's case of a car whose drive is not its maker's (stage V9c, car/designed-line.ts). */
export interface FarLine {
  /** The driven axle away from the gearbox, at the end of the points. */
  far: AxleName;
  /** The unit at the first point; null where one shaft goes on to the far axle. */
  centre: 'gears' | 'coupling' | null;
  /** The shaft leaves a gearbox that lies across the car: a bevel box turns the drive back to it. */
  takeOff: boolean;
}

export class LightTrain extends DrivelineTrain {
  /** Of a bevel final drive as drawn: the crown wheel's teeth over the pinion's. */
  readonly farRatio = CROWN_TEETH / PINION_TEETH;
  private readonly frontX: number;
  private readonly rearX: number;
  private readonly tyreR: [number, number];
  private readonly tracks: [number, number];
  private readonly halfSpins: Array<{ spin: THREE.Group; axisSign: number }> = [];
  private readonly axles: Array<{ caseSpin: THREE.Group; pinionSpin: THREE.Group; sides: [THREE.Group, THREE.Group]; sign: number; index: 0 | 1 }> = [];
  private readonly propSpins: { front: THREE.Group[]; rear: THREE.Group[] } = { front: [], rear: [] };

  constructor(car: CarRecord, d: Driveline, options: LightTrainOptions) {
    const { front, rear } = d.driveline.diffOutputs;
    const points = options.inCar?.points ?? d.driveline.propshaft?.points;
    const line = options.inCar?.line;
    if (!points || points.length < 2 || !(line ? d.driveline.diffOutputs[line.far] : front && rear && d.front && d.rear?.shaft && d.link)) throw new Error(`${car.id}: the light train draws two driven axles and a propshaft`);
    super(front && rear && !line ? (front[0] + rear[0]) / 2 : -car.body.wheelbaseM / 2, options.prefix, options.quality ?? 'high');
    this.frontX = front?.[0] ?? 0;
    this.rearX = rear?.[0] ?? -car.body.wheelbaseM;
    const radii = tyreRadiiM(car);
    this.tyreR = [radii.front, radii.rear];
    this.tracks = [car.body.trackFrontM, car.body.trackRearM];
    if (line) {
      this.buildFar(points, line, d);
      this.setView('xray');
      return;
    }
    if (!front || !rear || !d.front || !d.rear?.shaft || !d.link) return;
    const coupled = d.link.kind === 'coupling';
    const transfer = d.transfer !== null;
    const centre = points[0]!;
    const inCar = !!options.inCar;
    if (!inCar) this.buildGearbox(car, front, centre);
    const end = d.driveline.propshaft!.points.at(-1)!;
    this.buildCentre({
      at: centre, kind: coupled ? 'coupling' : 'gears', transfer, lock: d.link.kind === 'centre' && d.link.centre.lock,
      coupling: coupled ? [end[0] + 0.05, end[1], end[2]] : null, stub: inCar,
    });
    // In a car, which stands still in the overview, the tubes go without their marks: three draws fewer on a phone.
    this.shaftAlong([...points, [this.rearX + 0.17, 0, rear[2]]], d.rear.shaft.tubeOuterMm / 2, 'rear', !inCar);
    if (!coupled && !inCar && d.front.shaft) this.shaftAlong(this.frontPath(front, centre, transfer), d.front.shaft.tubeOuterMm / 2, 'front', true);
    if (!inCar) this.buildAxle(0, front, d.front.finalDrive.kind === 'helical');
    this.buildAxle(1, rear, false);
    if (!inCar) {
      this.buildHalfshafts(front, rear);
      this.buildWheels(car);
    }
    this.setView('xray');
  }

  /** The unit behind the gearbox's case, the shaft and the far axle, of a line no maker built. */
  private buildFar(points: readonly Vec3[], { far, centre, takeOff }: FarLine, d: Driveline): void {
    const at = points[0]!;
    const end = points.at(-1)!;
    const out = d.driveline.diffOutputs[far]!;
    const ahead = far === 'front' ? 1 : -1;
    const coupled = centre === 'coupling';
    if (centre) {
      const lock = d.link?.kind === 'dog' || (d.link?.kind === 'centre' && d.link.centre.lock);
      this.buildCentre({ at, kind: centre, transfer: false, lock, coupling: coupled ? [end[0] - ahead * 0.05, end[1], end[2]] : null, stub: !coupled, toFront: far === 'front' });
    }
    if (takeOff && !coupled) this.buildTakeOff(at);
    const tubeMm = (d[far]!.shaft?.tubeOuterMm ?? FAR_TUBE_MM) / 2;
    this.shaftAlong([...points, [out[0] - ahead * 0.17, 0, out[2]]], tubeMm, far, false);
    this.buildAxle(far === 'front' ? 0 : 1, out, false);
  }

  // ---- Gearbox ----

  private buildGearbox(car: CarRecord, out: Vec3, centre: Vec3): void {
    if (car.mount.axis === 'transverse') {
      // A transverse box beside the front axle, its differential on the axle line (the GR Yaris's).
      const { group } = this.along([out[0] + 0.05, out[1] + 0.05, out[2] + 0.06], [out[0] + 0.05, out[1] + 1, out[2] + 0.06]);
      this.shell(group, lathe([[0, 0], [150, 0], [170, 60], [160, 300], [120, 380], [0, 380]], 36), 'gearbox', 220);
    } else {
      // A longitudinal box from the bellhousing behind the front axle back to the centre unit.
      const start: Vec3 = [this.frontX - 0.1, 0, centre[2] + 0.02];
      const { group, length } = this.along(start, [centre[0] + 0.12, 0, centre[2]]);
      this.shell(group, lathe([[0, 0], [190, 0], [200, 40], [150, 160], [120, length * 0.6], [105, length], [0, length]], 36), 'gearbox', 220);
    }
  }

  // ---- Propshafts ----

  /** To the front axle: a propshaft beside the gearbox (the Land Cruiser's) or the drive pinion shaft inside it. */
  private frontPath(front: Vec3, centre: Vec3, transfer: boolean): Vec3[] {
    const pinion: Vec3 = [this.frontX - 0.17, 0, front[2]];
    if (!transfer) return [[centre[0] + 0.05, 0, centre[2] - 0.08], pinion];
    return [[centre[0] + 0.1, 0.12, centre[2] - 0.13], [pinion[0], 0.12, pinion[2]], pinion];
  }

  /** Tubes along a polyline, each spinning about its own axis with the axle's shaft, a joint at each bend. */
  private shaftAlong(path: readonly Vec3[], tubeMm: number, which: 'front' | 'rear', marks: boolean): void {
    const part = `prop-${which}` as const;
    const rMm = Math.max(14, tubeMm);
    for (let k = 0; k + 1 < path.length; k++) {
      const { group, length } = this.along(path[k]!, path[k + 1]!);
      const spin = new THREE.Group();
      group.add(spin);
      spin.add(this.mesh(zCylinder(rMm * MM, length * MM, 20, 0, 0, (length / 2) * MM), this.propMaterials[which], part));
      // A mark along the tube, so its turn reads.
      if (marks) {
        const mark = this.mesh(new THREE.BoxGeometry(6 * MM, 6 * MM, Math.min(200, length * 0.5) * MM), this.lockMaterial, part);
        mark.position.set(0, (rMm + 2) * MM, (length / 2) * MM);
        spin.add(mark);
      }
      if (k > 0) spin.add(this.mesh(merge([zCylinder((tubeMm + 12) * MM, 34 * MM, 16, 0, 0, 0)]), this.darkSteel, 'ujoint'));
      this.propSpins[which].push(spin);
    }
  }

  // ---- Axles ----

  private buildAxle(index: 0 | 1, out: Vec3, helical: boolean): void {
    const axle = new THREE.Group();
    axle.position.copy(this.at([out[0], 0, out[2]]));
    // The front axle is the rear one turned about the vertical: its pinion faces back toward the centre unit.
    if (index === 0) axle.rotation.y = Math.PI;
    this.parent.add(axle);
    const caseSpin = new THREE.Group();
    const pinionSpin = new THREE.Group();
    axle.add(caseSpin);
    if (helical) {
      // A transverse box's final drive: a helical ring gear on the case, driven by the gearbox's output pinion.
      const ring = extrude(gearShape(92 * MM, 86 * MM, 67, 40 * MM), 26 * MM);
      ring.rotateY(Math.PI / 2);
      ring.translate(-13 * MM - 40 * MM, 0, 0);
      caseSpin.add(this.mesh(ring, this.gearSteel, 'crown'));
    } else {
      const module = CROWN_DIAMETER / CROWN_TEETH;
      const crownCone = (Math.atan2(CROWN_TEETH, PINION_TEETH) * 180) / Math.PI;
      const crown: BevelMeshSpec = { teeth: CROWN_TEETH, module, pressureAngle: 20, shift: 0, faceWidth: BEVEL_FACE, cone: crownCone, boreRadius: CASE_R - 4 };
      const pinion: BevelMeshSpec = { teeth: PINION_TEETH, module, pressureAngle: 20, shift: 0, faceWidth: BEVEL_FACE, cone: 90 - crownCone, boreRadius: 0 };
      const crownGeom = acquireBevelGeometry(crown, this.quality);
      const pinionGeom = acquireBevelGeometry(pinion, this.quality);
      this.acquired.push(crownGeom, pinionGeom);
      const crownFrame = new THREE.Group();
      crownFrame.rotation.y = Math.PI / 2;
      caseSpin.add(crownFrame);
      const crownMesh = this.mesh(crownGeom, this.gearSteel, 'crown');
      crownMesh.rotation.z = Math.PI / 2;
      crownFrame.add(crownMesh);
      // The pinion on the car's axis, its teeth reaching forward (local −Z) from the apex at the axle's middle.
      axle.add(pinionSpin);
      pinionSpin.add(this.mesh(pinionGeom, this.gearSteel, 'pinion'));
      pinionSpin.add(this.mesh(zCylinder(16 * MM, 120 * MM, 20, 0, 0, -150 * MM), this.steel, 'pinion'));
    }
    const caseGeom = lathe([[22, -CASE_HALF - 18], [30, -CASE_HALF - 18], [30, -CASE_HALF], [CASE_R, -CASE_HALF + 4], [CASE_R, CASE_HALF - 4], [30, CASE_HALF], [30, CASE_HALF + 18], [22, CASE_HALF + 18]], 36);
    caseGeom.rotateY(Math.PI / 2);
    this.drum(caseSpin, caseGeom, 'diff-case');
    // The side gears, each turning with its halfshaft: a wheel in the air spins its own while the case barely moves.
    const sides: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
    sides.forEach((spin, s) => {
      axle.add(spin);
      const disc = extrude(gearShape(34 * MM, 29 * MM, 16, 10 * MM), 12 * MM);
      disc.rotateY(Math.PI / 2);
      disc.translate((s === 0 ? -1 : 1) * 36 * MM, 0, 0);
      spin.add(this.mesh(disc, this.gearSteel, 'side-gear'));
    });
    const shell = lathe([[0, -140], [70, -140], [104, -90], [116, -20], [110, 60], [70, 106], [0, 106]], 40);
    shell.rotateY(Math.PI / 2);
    this.shell(axle, shell, index === 0 ? 'front-diff' : 'rear-diff', 160);
    this.axles.push({ caseSpin, pinionSpin, sides, sign: index === 0 ? 1 : -1, index });
  }

  private buildHalfshafts(front: Vec3, rear: Vec3): void {
    ([front, rear] as const).forEach((out, a) => {
      for (const s of [0, 1] as const) {
        const y = s === 0 ? out[1] : -out[1];
        const { group, length } = this.along([out[0], y, out[2]], [out[0], (s === 0 ? 1 : -1) * (this.tracks[a]! / 2 - 0.08), this.tyreR[a]!]);
        const spin = new THREE.Group();
        group.add(spin);
        spin.add(this.mesh(zCylinder(12 * MM, length * MM, 16, 0, 0, (length / 2) * MM), this.halfMaterials[a * 2 + s]!, 'halfshaft'));
        const boot = (z: number, dir: 1 | -1) => lathe(([[42, 0], [44, 12 * dir], [34, 30 * dir], [24, 50 * dir], [14, 66 * dir]] as Array<[number, number]>).map(([r, dz]) => [r, z + dz] as [number, number]), 20);
        spin.add(this.mesh(merge([boot(0, 1), boot(length, -1)]), this.rubber, 'halfshaft'));
        this.halfSpins.push({ spin, axisSign: s === 1 ? -1 : 1 });
      }
    });
  }

  private buildWheels(car: CarRecord): void {
    const widthMm = Number(/^(\d+)\//.exec(car.tyre.size)?.[1] ?? 205);
    const rimMm = Number(/R(\d+)/.exec(car.tyre.size)?.[1] ?? 15) * 25.4 * 0.5;
    const alloy = this.alloy();
    const marker = this.marker();
    const under: Vec3[] = [];
    for (let k = 0; k < 4; k++) {
      const a = k < 2 ? 0 : 1;
      const at: Vec3 = [a === 0 ? this.frontX : this.rearX, (k % 2 === 0 ? 1 : -1) * (this.tracks[a] / 2), this.tyreR[a]];
      this.buildWheel(k, { at, radiusMm: this.tyreR[a] * 1000, widthMm, rimMm, rimWidthMm: RIM_WIDTH }, alloy, marker);
      under.push([at[0], at[1], 0]);
    }
    this.buildRoads(under, false);
  }

  // ---- Frame ----

  /** Each axle's case angle as drawn, forward positive, rad. */
  caseAngles(): number[] {
    return this.axles.map((a) => a.sign * a.caseSpin.rotation.x);
  }

  protected turnShafts({ angles }: DrivelineFrame): void {
    for (const spin of this.propSpins.front) spin.rotation.z = wrap(angles.axles[0]!.prop);
    for (const spin of this.propSpins.rear) spin.rotation.z = wrap(angles.axles[1]!.prop);
    for (const axle of this.axles) {
      const k = axle.index;
      const a = angles.axles[k]!;
      // The rear case turns about −X going forward; the front axle is the rear one turned, so +X in its own frame.
      axle.caseSpin.rotation.x = wrap(axle.sign * a.diffCase);
      axle.pinionSpin.rotation.z = wrap(-axle.sign * a.pinion);
      // In the turned front frame the car's left side gear sits on local +X.
      const left = k === 0 ? axle.sides[1] : axle.sides[0];
      const right = k === 0 ? axle.sides[0] : axle.sides[1];
      left.rotation.x = wrap(axle.sign * a.sides[0]);
      right.rotation.x = wrap(axle.sign * a.sides[1]);
    }
    for (let k = 0; k < this.halfSpins.length; k++) {
      const h = this.halfSpins[k]!;
      h.spin.rotation.z = wrap(h.axisSign * angles.axles[k < 2 ? 0 : 1]!.sides[k % 2]!);
    }
  }
}
