// The handling scene's model (suspensions plan, the handling scene; stage P12a): the whole chassis of the roll scene
// (roll-model.ts, its chassis view) driving on a ground of its own, with the skidpad's circle painted on it. The car
// stays at the scene's origin, heading along +z, so the camera follows it; the ground moves and turns under it as the
// car's position and heading on the plane say. The front wheels steer by the rack that gives the driver's road-wheel
// angle, every wheel turns at its own spin.
//
// Frames: the plane of free-car.ts has x forward at the start, y left; a point (X, Y) of the plane is drawn at
// (10·Y, 0, 10·X) in the ground's own group, the same mapping as the car's frame (scene = (y, z, x)·10), and the ground
// is then moved by −(x, y) and turned by −ψ about the vertical.

import * as THREE from 'three';
import type { SceneModel, ViewMode } from '../model-types.ts';
import type { PartInfo } from '../parts-info.ts';
import type { RollState } from '../../suspension/roll.ts';
import { RollModel, type RollModelOptions } from './roll-model.ts';

export interface HandlingFrame {
  roll: RollState;
  /** The car's centre of mass on the plane, m, and its heading, rad. */
  x: number;
  y: number;
  yaw: number;
  /** Front rack travel toward a left turn, m, and each wheel's angle turned forward, rad (FL, FR, RL, RR). */
  rack: number;
  spin: ArrayLike<number>;
}

export const newHandlingFrame = (roll: RollState): HandlingFrame => ({ roll, x: 0, y: 0, yaw: 0, rack: 0, spin: new Float64Array(4) });

export interface HandlingModelOptions {
  roll: Omit<RollModelOptions, 'view' | 'road'>;
  /** The circle painted on the ground: its centre on the plane and radius, m. */
  circle: { x: number; y: number; radiusM: number };
}

/** Half the side of the ground, m, and the spacing of its grid lines, m: enough to see the car move against. */
const GROUND_HALF_M = 120;
const GRID_M = 4;
/** The painted line, m wide, and the faint lines a lane's width inside and outside it, m. */
const LINE_M = 0.15;
const LANE_M = 2;

export class HandlingModel implements SceneModel<HandlingFrame> {
  readonly group = new THREE.Group();
  readonly car: RollModel;
  readonly parts: Record<string, PartInfo>;
  /** The ground's turn about the car and its shift under it. */
  private readonly turn = new THREE.Group();
  private readonly ground = new THREE.Group();
  private readonly disposables: Array<{ dispose(): void }> = [];

  constructor(options: HandlingModelOptions) {
    this.car = new RollModel({ ...options.roll, view: 'car', road: false });
    this.car.setConstruction(false);
    this.parts = this.car.parts;
    this.group.add(this.car.group);

    const { circle } = options;
    const cx = circle.y * 10;
    const cz = circle.x * 10;
    const plane = new THREE.PlaneGeometry(GROUND_HALF_M * 20, GROUND_HALF_M * 20).rotateX(-Math.PI / 2);
    const planeMat = new THREE.MeshStandardMaterial({ color: '#2b3438', roughness: 0.95, metalness: 0 });
    const floor = new THREE.Mesh(plane, planeMat);
    floor.position.set(cx, -0.04, cz);
    // The stage's own shadow floor lies just above it and takes the car's shadow.
    floor.raycast = () => {};
    const divisions = Math.round((2 * GROUND_HALF_M) / GRID_M);
    const grid = new THREE.GridHelper(GROUND_HALF_M * 20, divisions, '#7b8c93', '#66777e');
    grid.position.set(cx, -0.01, cz);
    grid.raycast = () => {};
    (grid.material as THREE.LineBasicMaterial).toneMapped = false;
    const ring = (radiusM: number, widthM: number, color: string, opacity: number): THREE.Mesh => {
      const geo = new THREE.RingGeometry((radiusM - widthM / 2) * 10, (radiusM + widthM / 2) * 10, 256).rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: false, toneMapped: false });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(cx, 0.01, cz);
      mesh.raycast = () => {};
      this.disposables.push(geo, mat);
      return mesh;
    };
    this.ground.add(floor, grid, ring(circle.radiusM, LINE_M, '#ece6d6', 0.9));
    this.ground.add(ring(circle.radiusM - LANE_M, LINE_M / 2, '#ece6d6', 0.35), ring(circle.radiusM + LANE_M, LINE_M / 2, '#ece6d6', 0.35));
    this.disposables.push(plane, planeMat, grid.geometry, grid.material as THREE.Material);
    this.turn.add(this.ground);
    this.turn.userData.noFit = true;
    this.group.add(this.turn);
  }

  update(f: HandlingFrame): void {
    this.car.setSteer(f.rack, f.spin);
    this.car.update(f.roll);
    this.ground.position.set(-f.y * 10, 0, -f.x * 10);
    this.turn.rotation.y = -f.yaw;
  }

  /** Where the body stands at rest, for the jacking arrow (RollModel.setRest). */
  setRest(s: RollState): void {
    this.car.setRest(s);
  }

  setView(view: ViewMode): void {
    this.car.setView(view);
  }

  setExplode(amount: number): void {
    this.car.setExplode(amount);
  }

  setFailure(part: string | null): void {
    this.car.setFailure(part);
  }

  anchors(): Record<string, THREE.Vector3> {
    return this.car.anchors();
  }

  dispose(): void {
    this.car.dispose();
    for (const d of this.disposables) d.dispose();
  }
}
