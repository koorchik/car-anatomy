// The Cardan bench of demonstration 17 (stage K6b): an input shaft turning evenly, one universal joint bent by β, or
// two in the Z arrangement (the intermediate shaft's yokes in one plane, or turned by 90°), or a constant-velocity
// joint. Each shaft carries a yellow mark; the output's end has a dial whose yellow needle turns with it and a grey
// needle that turns evenly with the input, so the gap between them is the joint's unevenness, as large as it really
// is. The shafts turn by the joints' kinematics of propshaft-pose.ts (benchPose), the same function the test checks.
//
// Frame: the bench's own (input along +z, bends in the x–z plane) turned so that the input runs along scene +X and
// the bend goes up (scene +Y); the first joint at the origin. A SceneModel<BenchFrame> (model-types.ts).

import * as THREE from 'three';
import { across, rotate, type Vec3 } from '../../drivetrain/cardan.ts';
import { benchAxes, benchPose } from '../../drivetrain/propshaft-pose.ts';
import type { Radians } from '../../shared/units.ts';
import { merge, MM, zCylinder } from '../geometry.ts';
import { tag, type SceneModel } from '../model-types.ts';
import { GearboxSceneBase, lathe } from './scene-base.ts';

export type BenchMode = 'single' | 'double' | 'double-90' | 'cv';

export interface BenchFrame {
  /** The input's angle, rad. */
  theta: number;
  /** Bend of each joint, rad. */
  beta: number;
  mode: BenchMode;
}

/** Disposes the geometry of every mesh under `root` (none of the bench's comes from the shared cache). */
function disposeGeometry(root: THREE.Object3D): void {
  root.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
}

/** Lengths as drawn, mm. */
const INPUT = 420;
const MIDDLE = 380;
const OUTPUT = 420;
const SHAFT_R = 14;
const DIAL_R = 90;

export class CardanBenchModel extends GearboxSceneBase implements SceneModel<BenchFrame> {
  private readonly shafts: THREE.Group[] = [];
  private readonly crosses: THREE.Group[] = [];
  private readonly dial = new THREE.Group();
  private readonly needle = new THREE.Group();
  private readonly ghost = new THREE.Group();
  private readonly cv = new THREE.Group();
  private readonly balls = new THREE.Group();
  private readonly steel: THREE.MeshStandardMaterial;
  private readonly dark: THREE.MeshStandardMaterial;
  private readonly mark: THREE.MeshStandardMaterial;
  private readonly bellGlass: THREE.MeshStandardMaterial;
  private built: { mode: BenchMode; beta: number } | null = null;
  /** The output's mean angle minus the input's: where the even needle stands. */
  private offset = 0;
  /** The intermediate shaft's second yoke as drawn, when there are two joints. */
  private backYoke: THREE.Mesh | null = null;
  /** The shafts' axes as laid out (bench frame), and scratch for the crosses and the balls: update allocates nothing. */
  private axes: Vec3[] = [];
  private readonly vx = new THREE.Vector3();
  private readonly vy = new THREE.Vector3();
  private readonly vz = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();
  private readonly ballNormal = new THREE.Vector3();
  private readonly ballStart = new THREE.Vector3();

  constructor() {
    super();
    this.steel = this.own(new THREE.MeshStandardMaterial({ color: '#a9adb1', metalness: 1, roughness: 0.32 }));
    this.dark = this.own(new THREE.MeshStandardMaterial({ color: '#5d6268', metalness: 0.9, roughness: 0.4 }));
    this.mark = this.own(new THREE.MeshStandardMaterial({ color: '#f2c14e', metalness: 0.2, roughness: 0.6 }));
    this.bellGlass = this.glass('#c8c2b6', 0.06, 0.5);
    // The bench frame in the scene: bench z → scene X, bench x → scene Y, bench y → scene Z; lifted off the floor.
    this.mounted.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));
    this.mounted.position.set(-2.5, 2.2, 0);
    // The stand under the input: a block with a bearing, so the floor is not empty.
    const stand = tag(new THREE.Mesh(new THREE.BoxGeometry(60 * MM, 60 * MM, 40 * MM), this.dark), 'gbx-bench-shaft');
    stand.position.set(0, 0, -INPUT * 0.6 * MM);
    this.mounted.add(stand);
    this.setView('mechanism');
  }

  /** Lays the shafts out again for a mode and a bend. */
  private build(mode: BenchMode, beta: number): void {
    // The old layout's geometry is this model's own: the β slider rebuilds many times a second, so it goes back now.
    // The dial is kept (it moves to the new output), the materials are shared.
    this.dial.removeFromParent();
    for (const g of [...this.shafts.map((s) => s.parent!), ...this.crosses, this.cv]) {
      g.removeFromParent();
      disposeGeometry(g);
    }
    this.shafts.length = 0;
    this.crosses.length = 0;
    this.backYoke = null;
    this.cv.clear();
    this.balls.clear();
    const joints = mode === 'single' || mode === 'cv' ? 1 : 2;
    const axes = benchAxes(beta as Radians, joints);
    this.axes = axes;
    const refs = axes.map((a) => across(a, [1, 0, 0]));
    const starts: Vec3[] = [[0, 0, -INPUT * MM], [0, 0, 0]];
    const lengths = [INPUT, joints === 1 ? OUTPUT : MIDDLE, OUTPUT];
    if (joints === 2) starts.push([axes[1]![0] * MIDDLE * MM, 0, axes[1]![2] * MIDDLE * MM]);
    axes.forEach((axis, k) => {
      const frame = new THREE.Group();
      frame.position.set(...starts[k]!);
      const z = new THREE.Vector3(...axis);
      const x = new THREE.Vector3(...refs[k]!);
      frame.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z));
      const spin = new THREE.Group();
      frame.add(spin);
      const len = lengths[k]!;
      spin.add(tag(new THREE.Mesh(zCylinder(SHAFT_R * MM, len * MM, 24, 0, 0, (len / 2) * MM), this.steel), 'gbx-bench-shaft'));
      const markMesh = tag(new THREE.Mesh(new THREE.BoxGeometry(8 * MM, 6 * MM, 120 * MM), this.mark), 'gbx-bench-shaft');
      markMesh.position.set((SHAFT_R + 2) * MM, 0, (len / 2) * MM);
      spin.add(markMesh);
      if (mode !== 'cv') {
        if (k > 0) spin.add(this.yoke(0, -1));
        if (k < axes.length - 1) {
          // The intermediate shaft's second yoke turned by 90° in that mode, as the kinematics has it (jointChain).
          const back = this.yoke(len, 1);
          if (k === 1 && mode === 'double-90') back.rotation.z = Math.PI / 2;
          if (k === 1) this.backYoke = back;
          spin.add(back);
        }
      }
      this.mounted.add(frame);
      this.shafts.push(spin);
      if (k === axes.length - 1) {
        // The dial at the output's end: the needles lie along the shaft's own X.
        this.dial.position.set(0, 0, (len + 10) * MM);
        spin.parent!.add(this.dial);
      }
    });
    if (mode !== 'cv') {
      for (let j = 0; j < joints; j++) {
        const g = new THREE.Group();
        g.position.set(...starts[j + 1]!);
        g.add(
          tag(
            new THREE.Mesh(
              merge([
                new THREE.CylinderGeometry(7 * MM, 7 * MM, 64 * MM, 12).rotateZ(Math.PI / 2),
                new THREE.CylinderGeometry(7 * MM, 7 * MM, 64 * MM, 12),
                new THREE.BoxGeometry(20 * MM, 20 * MM, 20 * MM),
              ]),
              this.dark,
            ),
            'gbx-bench-ujoint',
          ),
        );
        this.mounted.add(g);
        this.crosses.push(g);
      }
    } else {
      // The bell on the output, the inner race on the input, six balls in the plane that halves the bend.
      const bell = tag(new THREE.Mesh(lathe([[0, -6], [44, -6], [48, 20], [40, 46], [20, 52], [20, 80]], 32), this.steel), 'gbx-bench-cv');
      bell.material = this.bellGlass;
      const holder = new THREE.Group();
      const z = new THREE.Vector3(...axes[1]!);
      holder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), z.clone().negate());
      holder.add(bell);
      this.cv.add(holder);
      const inner = tag(new THREE.Mesh(new THREE.SphereGeometry(26 * MM, 24, 16), this.dark), 'gbx-bench-cv');
      this.cv.add(inner);
      for (let k = 0; k < 6; k++) this.balls.add(tag(new THREE.Mesh(new THREE.SphereGeometry(8 * MM, 14, 10), this.mark), 'gbx-bench-cv'));
      this.cv.add(this.balls);
      this.mounted.add(this.cv);
    }
    if (this.dial.children.length === 0) {
      this.dial.add(tag(new THREE.Mesh(zCylinder(DIAL_R * MM, 4 * MM, 48), this.own(new THREE.MeshStandardMaterial({ color: '#e9e6df', metalness: 0, roughness: 0.9 }))), 'gbx-bench-ref'));
      const needleGeom = new THREE.BoxGeometry((DIAL_R - 8) * MM, 8 * MM, 4 * MM).translate(((DIAL_R - 8) / 2) * MM, 0, 0);
      this.needle.add(tag(new THREE.Mesh(needleGeom, this.mark), 'gbx-bench-shaft'));
      this.needle.position.z = 6 * MM;
      const ghostMat = this.own(new THREE.MeshStandardMaterial({ color: '#7f858c', metalness: 0, roughness: 0.8 }));
      this.ghost.add(tag(new THREE.Mesh(needleGeom.clone(), ghostMat), 'gbx-bench-ref'));
      this.ghost.position.z = 4 * MM;
      this.dial.add(this.needle, this.ghost);
    }
    this.built = { mode, beta };
    this.offset = 0;
    if (mode !== 'cv') {
      // The circular mean of the output's lead over a turn.
      let c = 0;
      let sn = 0;
      for (let i = 0; i < 72; i++) {
        const th = (i * Math.PI) / 36;
        const d = benchPose(beta as Radians, joints, (mode === 'double-90' ? Math.PI / 2 : 0) as Radians, th as Radians).angles[joints]! - th;
        c += Math.cos(d);
        sn += Math.sin(d);
      }
      this.offset = Math.atan2(sn, c);
    }
  }

  /** A fork whose pins lie along local X at z (mm), reaching toward the joint (+1 back, −1 forward). */
  private yoke(z: number, toward: 1 | -1): THREE.Mesh {
    const parts: THREE.BufferGeometry[] = [zCylinder(24 * MM, 14 * MM, 24, 0, 0, (z - toward * 34) * MM)];
    for (const side of [-1, 1]) {
      parts.push(new THREE.BoxGeometry(10 * MM, 24 * MM, 40 * MM).translate(side * 31 * MM, 0, (z - toward * 15) * MM));
    }
    return tag(new THREE.Mesh(merge(parts), this.steel), 'gbx-bench-ujoint');
  }

  /** How far the intermediate shaft's second yoke is turned from its first as drawn, rad; null with one joint. */
  intermediatePhase(): number | null {
    return this.backYoke ? this.backYoke.rotation.z : null;
  }

  /** Each shaft's angle about its own axis as drawn, input first, rad: what the visitor sees turn. */
  shaftAngles(): number[] {
    return this.shafts.map((s) => s.rotation.z);
  }

  update(frame: BenchFrame): void {
    if (!this.built || this.built.mode !== frame.mode || this.built.beta !== frame.beta) this.build(frame.mode, frame.beta);
    const { theta, beta, mode } = frame;
    if (mode === 'cv') {
      // Both shafts turn alike; the balls ride round the plane that halves the bend.
      for (const s of this.shafts) s.rotation.z = theta;
      const axes = this.axes;
      const n = this.ballNormal.set(axes[0]![0] + axes[1]![0], 0, axes[0]![2] + axes[1]![2]).normalize();
      const start = this.ballStart.set(1, 0, 0).addScaledVector(n, -n.x).normalize();
      const balls = this.balls.children;
      for (let k = 0; k < balls.length; k++) balls[k]!.position.copy(start).applyAxisAngle(n, theta + (k * Math.PI) / 3).multiplyScalar(34 * MM);
      this.needle.rotation.z = theta;
      this.ghost.rotation.z = theta;
      return;
    }
    const joints = mode === 'single' ? 1 : 2;
    const pose = benchPose(beta as Radians, joints, (mode === 'double-90' ? Math.PI / 2 : 0) as Radians, theta as Radians);
    for (let k = 0; k < pose.angles.length; k++) this.shafts[k]!.rotation.z = pose.angles[k]!;
    const axes = this.axes;
    for (let j = 0; j < joints; j++) {
      // A cross's arms: along the yoke in front (shaft j's pins, turned by the phase on the intermediate) and the one behind.
      const front = j === 1 && mode === 'double-90' ? rotate(pose.pins[1]!, axes[1]!, (Math.PI / 2) as Radians) : pose.pins[j]!;
      const x = this.vx.set(front[0], front[1], front[2]);
      const behind = pose.pins[j + 1]!;
      const y = this.vy.set(behind[0], behind[1], behind[2]);
      this.crosses[j]!.quaternion.setFromRotationMatrix(this.basis.makeBasis(x, y, this.vz.crossVectors(x, y)));
    }
    this.needle.rotation.z = pose.angles[joints]!;
    // The even needle keeps the output's mean lead over the input (a quarter turn per joint).
    this.ghost.rotation.z = theta + this.offset;
  }
}
