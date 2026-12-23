// What the launch scene draws round the page's car (stage V5c): a strip of parallel lanes from the start line past the
// finish, and the same car once more in each other lane, with another drive. A ghost is the car's own body in the lane's
// colour on plain wheels, the driven ones and the shafts to them in the colour of the power, so which drive it has is seen
// from afar. The page's car stays where the camera frames it: the strip and the ghosts move past it.
//
// Scene of the layouts' model (train.ts): forward is −Z, x to the right, the origin on the road under the wheelbase's
// middle. The strip is the overview's road (road-look.ts): one mesh. All ghosts' wheels are one instanced mesh, their shafts another.

import * as THREE from 'three';
import { drawCalls } from '../car/detail.ts';
import { GRASS_CELL_M, RibbonBuilder, ROAD_COLOURS, ROAD_UNIT, RoadLook } from '../car/road-look.ts';
import { lathe } from '../gearbox/scene-base.ts';
import { merge } from '../geometry.ts';
import type { ViewMode } from '../model-types.ts';
import { POWER } from '../palette.ts';
import type { Vec3 } from '../../vehicle/car.ts';
import { drivelineBody, leanBody, type DrivelineBody } from './car-body.ts';
import type { CarPlan } from './plan.ts';
import { M } from './train.ts';

/** Width of a lane, m, and the strip's reach behind the start line and past it [illustration]. */
export const STRIP = { laneM: 3.4, behindM: 60, aheadM: 420, finishM: 100, lineM: 0.12, vergeM: 80 } as const;
/** A road under snow in the dusk of the stage: light enough to read as snow, dark enough for the page's pale title over it. */
const SNOW = { grass: '#72848f', asphalt: '#596973', paint: '#dfe7ea' } as const;
/** The ghosts' glass draws after the page's car, which has its own band up to 60 (model.ts). */
const GHOST_ORDER = 80;

/**
 * Where the scene looks from: the right side, high, a little from behind. The lanes stack up the picture, so how far one
 * car is ahead of another is seen as such, and the bodies pitch in profile.
 */
export const LAUNCH_HOME = [1, 0.55, 0.25] as const;
/** Along the road the camera frames this much, scene units: on a wide screen more of it behind the cars, so they stand
 *  clear of the steps' card on the left and the one that pulls away stays longer in sight. */
const ALONG = { wide: [-12, 48], phone: [-30, 30] } as const;

/** What the camera frames instead of the car alone: every lane, from the page's car to the last of the `ghosts`. */
export function launchFrame(ghosts: number, phone: boolean): THREE.Box3 {
  const [ahead, behind] = ALONG[phone ? 'phone' : 'wide'];
  return new THREE.Box3(new THREE.Vector3(-STRIP.laneM * M * ghosts, 0, ahead), new THREE.Vector3(10, 12, behind));
}

export interface GhostLane {
  /** The lane's colour. */
  color: string;
  drivesFront: boolean;
  drivesRear: boolean;
}

/** Where a ghost is and how it stands, against the page's car. */
export interface GhostPose {
  /** How far ahead of the page's car it is, m. */
  aheadM: number;
  /** The angle of each wheel, FL, FR, RL, RR, rad. */
  angle: ArrayLike<number>;
  heaveM: number;
  pitch: number;
}

class Strip {
  readonly group = new THREE.Group();
  readonly look = new RoadLook();
  private readonly geometry: THREE.BufferGeometry;
  private readonly noseM: number;

  /** `lanes` of them, the page's car in the rightmost; `noseM` ahead of the origin the cars' noses stand on the start line. */
  constructor(lanes: number, snow: boolean, noseM: number) {
    this.noseM = noseM;
    const b = new RibbonBuilder();
    const rect = (left: number, right: number, from: number, to: number): void => {
      const a0 = b.vertex(from, left);
      const b0 = b.vertex(from, right);
      b.quad(a0, b0, b.vertex(to, left), b.vertex(to, right));
    };
    const colours = snow ? { ...ROAD_COLOURS, ...SNOW } : ROAD_COLOURS;
    const { laneM, behindM, aheadM, finishM, lineM, vergeM } = STRIP;
    const right = -laneM / 2;
    const left = right + lanes * laneM;
    // The grass by whole squares of its mowing, so the strip's edge does not cut one.
    b.set('grass', colours.grass);
    rect(vergeM, -vergeM, -behindM, Math.ceil(aheadM / GRASS_CELL_M) * GRASS_CELL_M);
    b.set('asphalt', colours.asphalt);
    rect(left, right, -behindM, aheadM);
    b.set('paint', colours.paint);
    for (let k = 0; k <= lanes; k++) rect(right + k * laneM + lineM / 2, right + k * laneM - lineM / 2, -behindM, aheadM);
    // The start line, a line across every ten metres, and a chequered finish.
    rect(left, right, 0, 0.35);
    for (let x = 10; x < aheadM; x += 10) if (x !== finishM) rect(left, right, x, x + (x % 50 === 0 ? 0.35 : 0.12));
    const cell = laneM / 8;
    for (const [row, colour] of [[0, colours.paint], [1, ROAD_COLOURS.chequerDark]] as const) {
      b.set('paint', colour);
      for (let r = 0; r < 3; r++) for (let c = (r + row) % 2; c < lanes * 8; c += 2) rect(right + (c + 1) * cell, right + c * cell, finishM + r * cell, finishM + (r + 1) * cell);
    }
    this.geometry = b.build();
    this.group.add(this.look.mesh(this.geometry));
    // The road's own scene looks along +Z.
    this.group.rotation.y = Math.PI;
    this.setDistance(0);
  }

  setDistance(m: number): void {
    this.group.position.z = (m - this.noseM) * ROAD_UNIT;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.geometry.dispose();
    this.look.dispose();
  }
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

/** The strip with its ghosts, as one group for the stage's scene. */
export class LaunchLanes {
  readonly group = new THREE.Group();
  private readonly strip: Strip;
  private readonly ghosts: Array<{ group: THREE.Group; holder: THREE.Group; body: DrivelineBody; color: THREE.Color; tinted: Set<THREE.Material> }>;
  private readonly wheels: THREE.InstancedMesh;
  private readonly shafts: THREE.InstancedMesh;
  private readonly cg: THREE.Vector3;
  /** Each wheel's centre and size in its car, FL, FR, RL, RR, and each shaft's place there with the ghost it belongs to. */
  private readonly hubs: Array<{ at: THREE.Vector3; size: THREE.Vector3 }>;
  private readonly rods: Array<{ ghost: number; at: THREE.Vector3; turn: THREE.Quaternion; size: THREE.Vector3 }> = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly place = new THREE.Vector3();

  /** `cg` is the centre of mass in the car's frame, which the bodies lean about. */
  constructor(plan: CarPlan, lanes: readonly GhostLane[], { snow, noseM, cg }: { snow: boolean; noseM: number; cg: Vec3 }) {
    const at = (p: Vec3): THREE.Vector3 => new THREE.Vector3(-p[1] * M, p[2] * M, -(p[0] - plan.midX) * M);
    this.cg = at(cg);
    this.hubs = [plan.front, plan.rear].flatMap(({ wheels, tyre }) =>
      wheels.map((p) => ({ at: at(p), size: new THREE.Vector3((tyre.widthMm / 1000) * M, (tyre.radiusMm / 1000) * M, (tyre.radiusMm / 1000) * M) })),
    );
    const rod = (ghost: number, from: Vec3, to: Vec3): void => {
      const [p, q] = [at(from), at(to)];
      const along = q.clone().sub(p);
      const length = along.length();
      this.rods.push({ ghost, at: p.add(q).multiplyScalar(0.5), turn: new THREE.Quaternion().setFromUnitVectors(UP, along.normalize()), size: new THREE.Vector3(ROD_M * M, length, ROD_M * M) });
    };
    lanes.forEach(({ drivesFront, drivesRear }, k) => {
      const [[fl, fr], [rl, rr]] = [plan.front.wheels, plan.rear.wheels];
      if (drivesFront) rod(k, fl, fr);
      if (drivesRear) rod(k, rl, rr);
      if (drivesFront && drivesRear) rod(k, [fl[0], 0, fl[2]], [rl[0], 0, rl[2]]);
    });
    this.strip = new Strip(lanes.length + 1, snow, noseM - plan.midX);
    this.group.add(this.strip.group);
    this.ghosts = lanes.map(({ color }, k) => {
      const group = new THREE.Group();
      group.position.x = -(k + 1) * STRIP.laneM * M;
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
    // They move along the strip: their bounds of the first frame would cull them later.
    this.wheels.frustumCulled = this.shafts.frustumCulled = false;
    // Nothing here is a part to look up: a click goes through to the page's car.
    this.group.traverse((o) => (o.raycast = () => {}));
  }

  /** Draw calls of all this, for a phone's budget. */
  get calls(): number {
    this.group.updateMatrixWorld(true);
    return drawCalls(this.group);
  }

  setView(view: ViewMode): void {
    this.strip.look.setView(view);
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

  /** `wayM` is how far the page's car has gone. */
  update(wayM: number, poses: readonly GhostPose[]): void {
    this.strip.setDistance(wayM);
    this.ghosts.forEach(({ group, holder }, k) => {
      const pose = poses[k]!;
      group.position.z = -pose.aheadM * M;
      leanBody(holder, this.cg, pose.heaveM, pose.pitch);
      this.hubs.forEach(({ at, size }, w) => {
        // Forward is −Z: a wheel rolling that way turns the negative way about +X.
        this.turn.setFromAxisAngle(X, -(pose.angle[w]! % (2 * Math.PI)));
        this.wheels.setMatrixAt(4 * k + w, this.matrix.compose(this.place.copy(at).add(group.position), this.turn, size));
      });
    });
    this.rods.forEach(({ ghost, at, turn, size }, i) => this.shafts.setMatrixAt(i, this.matrix.compose(this.place.copy(at).add(this.ghosts[ghost]!.group.position), turn, size)));
    this.wheels.instanceMatrix.needsUpdate = this.shafts.instanceMatrix.needsUpdate = true;
  }

  /** A point over a ghost's roof, in the scene: where its label hangs. */
  roof(k: number, out: THREE.Vector3): THREE.Vector3 {
    const { group, body } = this.ghosts[k]!;
    return out.set(group.position.x, body.heightM * M + 1.5, group.position.z);
  }

  dispose(): void {
    this.group.removeFromParent();
    this.strip.dispose();
    for (const { body } of this.ghosts) body.dispose();
    for (const mesh of [this.wheels, this.shafts]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
  }
}
