// The page's car once more, with another drive (stages V5c, V5d): the ghosts of a race. A ghost is the car's own body in
// its lane's colour on plain wheels, the driven ones and the shafts to them in the colour of the power, so which drive it
// has is seen from afar. The launch stands them on lanes beside the car, the gas in a turn on the ground the car drives on.
//
// Frame: a car's own as train.ts draws it, forward −Z, x to the right, the origin on the road under the wheelbase's
// middle. All ghosts' wheels are one instanced mesh, their shafts another.

import * as THREE from 'three';
import { lathe } from '../gearbox/scene-base.ts';
import { merge } from '../geometry.ts';
import type { ViewMode } from '../model-types.ts';
import { POWER } from '../palette.ts';
import type { Vec3 } from '../../vehicle/car.ts';
import { drivelineBody, leanBody, type DrivelineBody } from './car-body.ts';
import type { CarPlan } from './plan.ts';
import { M } from './train.ts';

/** The ghosts' glass draws after the page's car, which has its own band up to 60 (model.ts). */
const GHOST_ORDER = 80;

export interface GhostLane {
  /** The lane's colour. */
  color: string;
  drivesFront: boolean;
  drivesRear: boolean;
}

/** Where a ghost stands in the group's frame, scene units, and how. */
export interface GhostPlace {
  x: number;
  z: number;
  /** Heading, rad, to the left. */
  yaw: number;
  /** The angle of each wheel, FL, FR, RL, RR, and the front ones' steering to the left, rad. */
  angle: ArrayLike<number>;
  steer?: number;
  /** The body: up, m, nose down and left side up, rad. */
  heaveM: number;
  pitch: number;
  roll?: number;
  /** Left out of the picture. */
  hidden?: boolean;
}

/** A wheel of radius and width 1 about X: a dark tyre and five pale spokes, which take the instance's colour. */
function wheelGeometry(): THREE.BufferGeometry {
  const paint = (g: THREE.BufferGeometry, shade: number): THREE.BufferGeometry => {
    const n = g.getAttribute('position').count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(3 * n).fill(shade), 3));
    return g;
  };
  // lathe() takes millimetres and gives scene units: back to one.
  const unit = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.scale(1 / (M / 1000), 1 / (M / 1000), 1 / (M / 1000));
  const parts = [paint(unit(lathe([[0.7, -0.5], [0.94, -0.5], [1, -0.36], [1, 0.36], [0.94, 0.5], [0.7, 0.5], [0.7, -0.5]], 28)), 0.1), paint(unit(lathe([[0.6, -0.46], [0.7, -0.46], [0.7, 0.46], [0.6, 0.46], [0.6, -0.46]], 28)), 1)];
  for (let k = 0; k < 5; k++) {
    const spoke = new THREE.BoxGeometry(0.16, 0.62, 0.8);
    spoke.translate(0, 0.33, 0);
    spoke.rotateZ((k * 2 * Math.PI) / 5);
    parts.push(paint(spoke, 1));
  }
  const merged = merge(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
  return merged.rotateY(Math.PI / 2);
}

const X = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
/** Radius of a ghost's shafts, m: thick enough to be seen a hundred metres off [illustration]. */
const ROD_M = 0.03;

const NOTHING = new THREE.Matrix4().makeScale(0, 0, 0);

export class GhostCars {
  readonly group = new THREE.Group();
  private readonly ghosts: Array<{ group: THREE.Group; holder: THREE.Group; body: DrivelineBody; color: THREE.Color; tinted: Set<THREE.Material> }>;
  private readonly wheels: THREE.InstancedMesh;
  private readonly shafts: THREE.InstancedMesh;
  private readonly cg: THREE.Vector3;
  /** Each wheel's centre and size in its car, FL, FR, RL, RR, and each shaft's place there with the ghost it belongs to. */
  private readonly hubs: Array<{ at: THREE.Vector3; size: THREE.Vector3 }>;
  private readonly rods: Array<{ ghost: number; local: THREE.Matrix4 }> = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly steer = new THREE.Quaternion();

  /** `cg` is the centre of mass in the car's frame, which the bodies lean about. */
  constructor(plan: CarPlan, lanes: readonly GhostLane[], cg: Vec3) {
    const at = (p: Vec3): THREE.Vector3 => new THREE.Vector3(-p[1] * M, p[2] * M, -(p[0] - plan.midX) * M);
    this.cg = at(cg);
    this.hubs = [plan.front, plan.rear].flatMap(({ wheels, tyre }) =>
      wheels.map((p) => ({ at: at(p), size: new THREE.Vector3((tyre.widthMm / 1000) * M, (tyre.radiusMm / 1000) * M, (tyre.radiusMm / 1000) * M) })),
    );
    const rod = (ghost: number, from: Vec3, to: Vec3): void => {
      const [p, q] = [at(from), at(to)];
      const along = q.clone().sub(p);
      const length = along.length();
      const local = new THREE.Matrix4().compose(p.add(q).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, along.normalize()), new THREE.Vector3(ROD_M * M, length, ROD_M * M));
      this.rods.push({ ghost, local });
    };
    lanes.forEach(({ drivesFront, drivesRear }, k) => {
      const [[fl, fr], [rl, rr]] = [plan.front.wheels, plan.rear.wheels];
      if (drivesFront) rod(k, fl, fr);
      if (drivesRear) rod(k, rl, rr);
      if (drivesFront && drivesRear) rod(k, [fl[0], 0, fl[2]], [rl[0], 0, rl[2]]);
    });
    this.ghosts = lanes.map(({ color }, k) => {
      const group = new THREE.Group();
      const holder = new THREE.Group();
      const body = drivelineBody(plan, color);
      body.setRenderBand(GHOST_ORDER + 10 * k);
      holder.add(body.group);
      group.add(holder);
      this.group.add(group);
      return { group, holder, body, color: new THREE.Color(color), tinted: new Set<THREE.Material>() };
    });
    const material = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.6, metalness: 0.1 });
    this.wheels = new THREE.InstancedMesh(wheelGeometry(), material, 4 * lanes.length);
    this.wheels.castShadow = true;
    const driven = new THREE.Color(POWER);
    const rolling = new THREE.Color('#8b969c');
    lanes.forEach((lane, k) => [0, 1, 2, 3].forEach((w) => this.wheels.setColorAt(4 * k + w, (w < 2 ? lane.drivesFront : lane.drivesRear) ? driven : rolling)));
    this.shafts = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 12), new THREE.MeshStandardMaterial({ color: POWER, emissive: POWER, emissiveIntensity: 0.35, roughness: 0.5 }), this.rods.length);
    this.group.add(this.wheels, this.shafts);
    // They drive about: their bounds of the first frame would cull them later.
    this.wheels.frustumCulled = this.shafts.frustumCulled = false;
    // Nothing here is a part to look up: a click goes through to the page's car.
    this.group.traverse((o) => (o.raycast = () => {}));
  }

  setView(view: ViewMode): void {
    for (const { body, color, tinted } of this.ghosts) {
      body.setView(view);
      // The body's glass is every car's: here it takes its lane's colour.
      if (view === 'solid') continue;
      body.group.traverse((o) => {
        const m = (o as THREE.Mesh).material as (THREE.Material & { color?: THREE.Color; emissive?: THREE.Color; emissiveIntensity?: number }) | undefined;
        if (!m?.color || tinted.has(m)) return;
        tinted.add(m);
        m.color.copy(color);
        if (m.emissive) {
          m.emissive.copy(color);
          m.emissiveIntensity = 0.5;
        }
      });
    }
  }

  update(places: readonly GhostPlace[]): void {
    this.ghosts.forEach(({ group, holder }, k) => {
      const p = places[k]!;
      group.visible = !p.hidden;
      group.position.set(p.x, 0, p.z);
      group.rotation.y = p.yaw;
      group.updateMatrix();
      leanBody(holder, this.cg, p.heaveM, p.pitch, p.roll);
      this.hubs.forEach(({ at, size }, w) => {
        // Forward is −Z: a wheel rolling that way turns the negative way about +X.
        this.turn.setFromAxisAngle(X, -(p.angle[w]! % (2 * Math.PI)));
        if (w < 2 && p.steer) this.turn.premultiply(this.steer.setFromAxisAngle(UP, p.steer));
        this.wheels.setMatrixAt(4 * k + w, p.hidden ? NOTHING : this.matrix.compose(at, this.turn, size).premultiply(group.matrix));
      });
    });
    this.rods.forEach(({ ghost, local }, i) => this.shafts.setMatrixAt(i, places[ghost]!.hidden ? NOTHING : this.matrix.multiplyMatrices(this.ghosts[ghost]!.group.matrix, local)));
    this.wheels.instanceMatrix.needsUpdate = this.shafts.instanceMatrix.needsUpdate = true;
  }

  /** A point over a ghost's roof, in the group's frame: where its label hangs. */
  roof(k: number, out: THREE.Vector3): THREE.Vector3 {
    const { group, body } = this.ghosts[k]!;
    return out.set(group.position.x, body.heightM * M + 1.5, group.position.z);
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const { body } of this.ghosts) body.dispose();
    for (const mesh of [this.wheels, this.shafts]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
  }
}
