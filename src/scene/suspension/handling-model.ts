// The handling scene's model (suspensions plan, the handling scene; stage P12a): the whole chassis of the roll scene
// (roll-model.ts, its chassis view) driving on a ground of its own, with the skidpad's circle painted on it. The car
// stays at the scene's origin, heading along +z, so the camera follows it; the ground moves and turns under it as the
// car's position and heading on the plane say. The front wheels steer by the rack that gives the driver's road-wheel
// angle, every wheel turns at its own spin.
//
// Frames: the plane of free-car.ts has x forward at the start, y left; a point (X, Y) of the plane is drawn at
// (10·Y, 0, 10·X) in the ground's own group, the same mapping as the car's frame (scene = (y, z, x)·10), and the ground
// is then moved by −(x, y) and turned by −ψ about the vertical.
//
// Stage P12b paints each manoeuvre's ground (setGround: the skidpad's circle, the braking circle, ISO 3888-2's cones)
// and adds the ghost of setup A (setGhostCar): the same chassis model in faint glass, standing on the ground's plane where
// its own run puts it, so with the same setup it covers the car exactly.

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

/** What a manoeuvre paints on the ground: a circle (its centre on the plane and radius, m) and cones (their centres). */
export interface HandlingGround {
  circle?: { x: number; y: number; radiusM: number } | null;
  cones?: ReadonlyArray<{ x: number; y: number }>;
}

export interface HandlingModelOptions extends HandlingGround {
  roll: Omit<RollModelOptions, 'view' | 'road'>;
}

/** A cone of ISO 3888-2, m: at least 500 mm high (the standard), its base 0.3 m across [estimate]. */
const CONE_HEIGHT_M = 0.5;
const CONE_BASE_M = 0.15;
/** How faint the ghost is drawn. */
const GHOST_ALPHA = 0.3;

/** Half the side of the ground, m, and the spacing of its grid lines, m: enough to see the car move against. */
const GROUND_HALF_M = 120;
const GRID_M = 4;
/** Half the side of the grid, m: a patch that moves with the car a whole cell at a time, so its lines stay where they
 *  lie on the ground. Lines across the whole ground ran far behind the camera, and the software renderer (and maybe
 *  others) dropped them. */
const GRID_HALF_M = 32;
/** The floor as it shows under the studio light: the faint lines are this colour mixed toward their own. */
const FLOOR_SEEN = '#4d5351';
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
  private readonly grid: THREE.GridHelper;
  private readonly disposables: Array<{ dispose(): void }> = [];
  /** What setGround painted, freed when it paints again. */
  private readonly paint = new THREE.Group();
  private readonly paintDisposables: Array<{ dispose(): void }> = [];
  private ghost: RollModel | null = null;
  private view: ViewMode = 'solid';

  constructor(options: HandlingModelOptions) {
    this.car = new RollModel({ ...options.roll, view: 'car', road: false });
    this.car.setConstruction(false);
    this.parts = this.car.parts;
    this.group.add(this.car.group);

    const plane = new THREE.PlaneGeometry(GROUND_HALF_M * 20, GROUND_HALF_M * 20).rotateX(-Math.PI / 2);
    const planeMat = new THREE.MeshStandardMaterial({ color: '#2b3438', roughness: 0.95, metalness: 0 });
    const floor = (this.floor = new THREE.Mesh(plane, planeMat));
    floor.position.set(0, -0.04, 0);
    // The stage's own shadow floor lies just above it and takes the car's shadow.
    floor.raycast = () => {};
    // The painted lines lie millimetres above the floor, closer than the depth buffer tells apart a hundred units away
    // (and far closer than the software renderer does): they are drawn on the floor in order instead, before the car,
    // with no depth test, and the car's own depth test against the floor puts it over them.
    floor.renderOrder = -3;
    const divisions = Math.round((2 * GRID_HALF_M) / GRID_M);
    const grid = (this.grid = new THREE.GridHelper(GRID_HALF_M * 20, divisions, '#66777e', '#66777e'));
    grid.position.set(0, -0.01, 0);
    grid.raycast = () => {};
    grid.renderOrder = -2;
    const gridMat = grid.material as THREE.LineBasicMaterial;
    gridMat.toneMapped = false;
    gridMat.depthTest = false;
    gridMat.depthWrite = false;
    this.ground.add(floor, grid, this.paint);
    this.disposables.push(plane, planeMat, grid.geometry, grid.material as THREE.Material);
    this.setGround(options);
    this.turn.add(this.ground);
    this.turn.userData.noFit = true;
    this.group.add(this.turn);
  }

  private readonly floor: THREE.Mesh;

  /** Paints a manoeuvre's ground in place of the last one's. */
  setGround(ground: HandlingGround): void {
    for (const d of this.paintDisposables) d.dispose();
    this.paintDisposables.length = 0;
    this.paint.clear();
    const circle = ground.circle ?? null;
    if (circle) {
      const cx = circle.y * 10;
      const cz = circle.x * 10;
      // The floor is centred on what is painted, so it reaches round the whole circle.
      this.floor.position.set(cx, -0.04, cz);
      const ring = (radiusM: number, widthM: number, color: string, opacity: number): THREE.Mesh => {
        const geo = new THREE.RingGeometry((radiusM - widthM / 2) * 10, (radiusM + widthM / 2) * 10, 256).rotateX(-Math.PI / 2);
        // Opaque, its faintness mixed in: a transparent line would be drawn after the car and, with no depth test, over it.
        const mixed = new THREE.Color(FLOOR_SEEN).lerp(new THREE.Color(color), opacity);
        const mat = new THREE.MeshBasicMaterial({ color: mixed, depthTest: false, depthWrite: false, toneMapped: false });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(cx, 0.01, cz);
        mesh.renderOrder = -1;
        mesh.raycast = () => {};
        this.paintDisposables.push(geo, mat);
        return mesh;
      };
      this.paint.add(ring(circle.radiusM, LINE_M, '#ece6d6', 0.9));
      this.paint.add(ring(circle.radiusM - LANE_M, LINE_M / 2, '#ece6d6', 0.35), ring(circle.radiusM + LANE_M, LINE_M / 2, '#ece6d6', 0.35));
    } else {
      this.floor.position.set(0, -0.04, 0);
    }
    const cones = ground.cones ?? [];
    if (cones.length) {
      const geo = new THREE.ConeGeometry(CONE_BASE_M * 10, CONE_HEIGHT_M * 10, 20).translate(0, CONE_HEIGHT_M * 5, 0);
      const mat = new THREE.MeshStandardMaterial({ color: '#ff7a1a', roughness: 0.6, metalness: 0 });
      const mesh = new THREE.InstancedMesh(geo, mat, cones.length);
      const m = new THREE.Matrix4();
      cones.forEach((c, i) => mesh.setMatrixAt(i, m.makeTranslation(c.y * 10, 0, c.x * 10)));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = true;
      mesh.raycast = () => {};
      this.paint.add(mesh);
      this.paintDisposables.push(geo, mat, mesh);
      if (!circle) {
        const xs = cones.map((c) => c.x);
        this.floor.position.z = ((Math.min(...xs) + Math.max(...xs)) / 2) * 10;
      }
    }
  }

  /** Puts the ghost of setup A beside the car (its own chassis and axles), or takes it away (null). */
  setGhostCar(roll: Omit<RollModelOptions, 'view' | 'road'> | null): void {
    if (this.ghost) {
      this.ground.remove(this.ghost.group);
      this.ghost.dispose();
      this.ghost = null;
    }
    if (!roll) return;
    const ghost = (this.ghost = new RollModel({ ...roll, view: 'car', road: false }));
    ghost.setView(this.view);
    ghost.setGhost(GHOST_ALPHA);
    ghost.group.traverse((o) => (o.raycast = () => {}));
    ghost.group.userData.noFit = true;
    this.ground.add(ghost.group);
  }

  get hasGhost(): boolean {
    return this.ghost !== null;
  }

  /** The car at `f` and, when there is a ghost, the ghost at `ghost` on the same plane. */
  update(f: HandlingFrame, ghost: HandlingFrame | null = null): void {
    this.car.setSteer(f.rack, f.spin);
    this.car.update(f.roll);
    if (this.ghost) {
      this.ghost.group.visible = !!ghost;
      if (ghost) {
        this.ghost.setSteer(ghost.rack, ghost.spin);
        this.ghost.update(ghost.roll);
        this.ghost.group.position.set(ghost.y * 10, 0, ghost.x * 10);
        this.ghost.group.rotation.y = ghost.yaw;
      }
    }
    this.ground.position.set(-f.y * 10, 0, -f.x * 10);
    this.turn.rotation.y = -f.yaw;
    // The grid's patch under the car, moved by whole cells.
    const cell = GRID_M * 10;
    this.grid.position.x = Math.round((f.y * 10) / cell) * cell;
    this.grid.position.z = Math.round((f.x * 10) / cell) * cell;
  }

  /** Where the body stands at rest, for the jacking arrow (RollModel.setRest). */
  setRest(s: RollState): void {
    this.car.setRest(s);
  }

  setView(view: ViewMode): void {
    this.view = view;
    this.car.setView(view);
    if (this.ghost) {
      this.ghost.setView(view);
      this.ghost.setGhost(GHOST_ALPHA);
    }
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
    this.setGhostCar(null);
    for (const d of this.paintDisposables) d.dispose();
    this.car.dispose();
    for (const d of this.disposables) d.dispose();
  }
}
