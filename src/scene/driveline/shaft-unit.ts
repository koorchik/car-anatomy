// A propshaft in 3D (stage V6a) along a chain of propshaft-chain.ts: its tubes with a painted stripe, a yoke each side
// of every joint with the cross between them, each centre bearing in its rubber mount, the flex disc, or, for a chain
// without joints, the plain shaft inside the gearbox. Every shaft turns by the joints' own kinematics (cardan.ts), so a
// bent shaft turns as unevenly as it does on the car.

import * as THREE from 'three';
import { chainPose, type ShaftChain } from '../../drivetrain/propshaft-chain.ts';
import type { Radians } from '../../shared/units.ts';
import type { Vec3 } from '../../vehicle/car.ts';
import { lathe } from '../gearbox/scene-base.ts';
import { crossGeometry, flangeArms, flexDiscBolts, flexDiscGeometry, yokeGeometry } from '../gearbox/shaft-parts.ts';
import { MM, zCylinder } from '../geometry.ts';
import { sceneDir, wrap, type TrainKit } from './train.ts';
import type { TrainPart } from '../part-keys.ts';

/** The yoke's base stands this far from its joint, and a tube's neck takes this much more, mm. */
const YOKE = 40;
const NECK = 50;
/** Shafts shorter than this are solid, mm. */
const SHORT = 220;

const spanMm = (a: Vec3, b: Vec3): number => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 1000;

export class ShaftUnit {
  /** The whole shaft, turned about its first joint when a beam axle takes its end up. */
  readonly pivot = new THREE.Group();
  readonly chain: ShaftChain;
  private readonly kit: TrainKit;
  private readonly spins: THREE.Group[] = [];
  private readonly crosses: THREE.Group[] = [];
  private readonly lengthM: number;
  private readonly vx = new THREE.Vector3();
  private readonly vy = new THREE.Vector3();
  private readonly vz = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();

  /** `part` is 'prop-front' or 'prop-rear'; `tube` glows with the torque; `stripe` is the paint that shows the turning. */
  constructor(kit: TrainKit, on: THREE.Object3D, chain: ShaftChain, radiusMm: number, part: TrainPart, tube: THREE.Material, stripe: THREE.Material) {
    this.kit = kit;
    this.chain = chain;
    const { joints } = chain;
    const from = joints[0] ?? chain.start;
    this.lengthM = Math.max(0.1, spanMm(from, chain.end) / 1000);
    this.pivot.position.copy(kit.at(from));
    on.add(this.pivot);
    const ends: Vec3[] = [chain.start, ...joints, chain.end];
    for (let k = 0; k + 1 < ends.length; k++) {
      const holder = this.frame(ends[k]!, chain.axes[k]!, chain.refs[k]!);
      const spin = new THREE.Group();
      holder.add(spin);
      this.spins.push(spin);
      const length = spanMm(ends[k]!, ends[k + 1]!);
      const jointAhead = k > 0;
      const jointBehind = k < joints.length;
      if (jointAhead) spin.add(kit.mesh(yokeGeometry(0, -1), kit.steel, 'ujoint'));
      if (jointBehind) spin.add(kit.mesh(yokeGeometry(length, 1), kit.steel, 'ujoint'));
      const flex = chain.flex && k === 0;
      if (flex) this.buildFlex(spin);
      const last = jointAhead && !jointBehind;
      // The last shaft is the pinion's: here only its flange, the axle draws the rest.
      if (last) {
        spin.add(kit.mesh(zCylinder(46 * MM, 12 * MM, 28, 0, 0, Math.max(YOKE + 10, length) * MM), kit.steel, part));
        continue;
      }
      const a = jointAhead || flex ? YOKE : 0;
      const b = length - (jointBehind ? YOKE : 0);
      const withBearing = k + 1 < joints.length + 1 && chain.bearings.some((b) => ends[k + 1] === this.jointBehind(b));
      const neck = withBearing ? 120 : NECK;
      const slim = joints.length === 0 || b - a < SHORT;
      const r = slim ? Math.min(radiusMm, 18) : radiusMm;
      const profile: Array<[number, number]> = slim
        ? [[0, a], [r, a], [r, b], [0, b]]
        : [[0, a], [r * 0.7, a], [r, a + NECK], [r, b - neck - 50], [Math.min(22, r * 0.7), b - neck], [Math.min(22, r * 0.7), b], [0, b]];
      spin.add(kit.mesh(lathe(profile, 28), tube, part));
      // A stripe along the tube, so its turning reads.
      const mark = kit.mesh(new THREE.BoxGeometry(6 * MM, 9 * MM, Math.min(420, (b - a) * 0.45) * MM), stripe, part);
      mark.position.set((r + 0.5) * MM, 0, ((a + b) / 2) * MM);
      spin.add(mark);
    }
    for (const bearing of chain.bearings) this.buildBearing(bearing);
    for (const joint of joints) {
      const g = new THREE.Group();
      g.position.copy(this.inPivot(joint));
      g.add(kit.mesh(crossGeometry(), kit.darkSteel, 'ujoint'));
      this.pivot.add(g);
      this.crosses.push(g);
    }
  }

  /** The joint a centre bearing carries: the first one past it. */
  private jointBehind(b: Vec3): Vec3 | undefined {
    const { start, end, joints } = this.chain;
    const along = (p: Vec3): number => (p[0] - start[0]) * Math.sign(end[0] - start[0]);
    return joints.find((j) => along(j) > along(b));
  }

  private inPivot(p: Vec3): THREE.Vector3 {
    return this.kit.at(p).sub(this.pivot.position);
  }

  /** A group at `origin` whose local Z runs along `axis` and local X along `ref` (car frame). */
  private frame(origin: Vec3, axis: Vec3, ref: Vec3): THREE.Group {
    const z = sceneDir(axis);
    const x = sceneDir(ref);
    const y = new THREE.Vector3().crossVectors(z, x);
    const g = new THREE.Group();
    g.position.copy(this.inPivot(origin));
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    this.pivot.add(g);
    return g;
  }

  /** The flex disc between two three-armed flanges, turning with the first tube (its twist is a few tenths of a degree). */
  private buildFlex(spin: THREE.Group): void {
    const { kit } = this;
    const disc = kit.mesh(flexDiscGeometry(), kit.rubber, 'flex-disc');
    disc.position.z = 18 * MM;
    spin.add(disc);
    spin.add(kit.mesh(flangeArms(56, 14, 0), kit.steel, 'flex-disc'), kit.mesh(flangeArms(56, 14, Math.PI / 3, 36), kit.steel, 'flex-disc'));
    spin.add(kit.mesh(flexDiscBolts(18), kit.darkSteel, 'flex-disc'));
  }

  /** A bearing and its rubber mount, bolted to the body by a strap over it. */
  private buildBearing(at: Vec3): void {
    const { kit } = this;
    const before = this.chain.joints.findIndex((j) => j === this.jointBehind(at));
    const g = this.frame(at, this.chain.axes[before]!, this.chain.refs[before]!);
    g.add(kit.mesh(lathe([[15, -7], [27.5, -7], [27.5, 7], [15, 7], [15, -7]], 24), kit.darkSteel, 'centre-bearing'));
    g.add(kit.mesh(lathe([[28, -16], [52, -16], [52, 16], [28, 16], [28, -16]], 28), kit.rubber, 'centre-bearing'));
    // Local X is up (the shaft's ref).
    const bracket = kit.mesh(new THREE.BoxGeometry(170 * MM, 8 * MM, 46 * MM), kit.darkSteel, 'centre-bearing');
    bracket.rotation.z = Math.PI / 2;
    bracket.position.x = 58 * MM;
    g.add(bracket);
    kit.still(g);
  }

  /** Turns the chain with its first shaft at `theta` about the direction it runs in, rad. */
  turn(theta: number): void {
    const pose = chainPose(this.chain, wrap(theta) as Radians);
    this.spins.forEach((s, k) => (s.rotation.z = pose.angles[k]!));
    this.crosses.forEach((cross, k) => {
      const [p, q] = pose.crosses[k]!;
      const x = sceneDir(p, this.vx);
      const y = sceneDir(q, this.vy);
      cross.quaternion.setFromRotationMatrix(this.basis.makeBasis(x, y, this.vz.crossVectors(x, y)));
    });
  }

  /** Each shaft's angle about its own axis as drawn, rad. */
  shaftAngles(): number[] {
    return this.spins.map((s) => s.rotation.z);
  }

  /** The far end goes up by `height` m with a beam axle: the whole shaft turns about its first joint. */
  lift(height: number): void {
    const back = this.chain.end[0] < this.chain.start[0] ? -1 : 1;
    this.pivot.rotation.x = back * Math.atan2(height, this.lengthM);
  }
}
