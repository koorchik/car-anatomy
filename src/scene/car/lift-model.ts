// The two-post lift the car stands on in «On the lift» (stage C2): two columns beside the car between its axles, a
// carriage on each, and two swing arms per carriage reaching under the sills to the lifting points behind the front
// wheels and ahead of the rear ones. A picture, not data: the sizes are those of a common workshop lift [estimates],
// and only the car's dimensions place it. Built in the car's front-axle frame (car.ts) and drawn as the car is
// (car-frame.ts), so it stands beside the assembly in the stage's extras. setHeight raises the carriages and the arms
// with the car.

import * as THREE from 'three';
import type { CarRecord } from '../../vehicle/car.ts';
import { outOfFrame } from '../arrows.ts';
import { merge } from '../geometry.ts';
import { toScene } from './car-frame.ts';

/** Column section and height, base plate, carriage, arm section and pad, m [estimates: a 3–4 t two-post lift]. */
const COLUMN = { side: 0.28, height: 2.7, gap: 0.42 };
const BASE = { side: 0.6, thick: 0.02 };
const CARRIAGE = { height: 0.36, side: 0.24 };
const ARM = { width: 0.12, thick: 0.08 };
const PAD = { radius: 0.08, height: 0.06 };
/** How far in from the body's side and from the wheels' centres the lifting points sit, m [estimates]. */
const POINT_IN = 0.28;
const POINT_FROM_AXLE = 0.55;

export class LiftRig {
  readonly group = new THREE.Group();
  /** What rises with the car: the carriages, the arms and the pads. */
  private readonly rising = new THREE.Group();
  private readonly materials: THREE.Material[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];

  constructor(car: CarRecord) {
    const dims = car.dimensions!;
    const L = car.body.wheelbaseM;
    const halfWidth = dims.widthM / 2;
    const columnY = halfWidth + COLUMN.gap;
    const columnX = -L / 2;
    const steel = this.own(new THREE.MeshStandardMaterial({ color: '#c4562a', metalness: 0.35, roughness: 0.55 }));
    const dark = this.own(new THREE.MeshStandardMaterial({ color: '#2b3338', metalness: 0.5, roughness: 0.5 }));
    const rubber = this.own(new THREE.MeshStandardMaterial({ color: '#141617', metalness: 0, roughness: 0.9 }));
    // The pieces are baked where they stand and merged into one mesh per material and per group, five draws in all:
    // the lift shares the overview's budget (on a phone 250 draws), and none of its pieces moves on its own.
    const pieces = new Map<string, { parent: THREE.Group; material: THREE.Material; parts: THREE.BufferGeometry[] }>();
    const put = (parent: THREE.Group, material: THREE.Material, geometry: THREE.BufferGeometry, at: THREE.Object3D): void => {
      at.updateMatrix();
      geometry.applyMatrix4(at.matrix);
      const key = `${parent === this.rising ? 'rising' : 'standing'}:${material.uuid}`;
      const entry = pieces.get(key) ?? { parent, material, parts: [] };
      entry.parts.push(geometry);
      pieces.set(key, entry);
    };
    const placed = (p: [number, number, number]): THREE.Object3D => {
      const o = new THREE.Object3D();
      o.position.copy(toScene(p));
      return o;
    };
    // A box between two points of the front-axle frame, metres, with its cross-section.
    const beam = (from: [number, number, number], to: [number, number, number], width: number, thick: number): [THREE.BufferGeometry, THREE.Object3D] => {
      const a = toScene(from);
      const b = toScene(to);
      const o = new THREE.Object3D();
      o.position.copy(a).add(b).multiplyScalar(0.5);
      o.lookAt(b);
      return [new THREE.BoxGeometry(width * 10, thick * 10, a.distanceTo(b)), o];
    };
    const ground = dims.groundClearanceM;
    for (const side of [1, -1]) {
      const y = side * columnY;
      put(this.group, steel, new THREE.BoxGeometry(COLUMN.side * 10, COLUMN.height * 10, COLUMN.side * 10), placed([columnX, y, COLUMN.height / 2]));
      put(this.group, dark, new THREE.BoxGeometry(BASE.side * 10, BASE.thick * 10, BASE.side * 10), placed([columnX, y, BASE.thick / 2]));
      const carriageAt: [number, number, number] = [columnX, y - side * (COLUMN.side / 2 + CARRIAGE.side / 2 - 0.04), ground - ARM.thick / 2 - PAD.height + CARRIAGE.height / 2 - 0.1];
      put(this.rising, dark, new THREE.BoxGeometry(CARRIAGE.side * 10, CARRIAGE.height * 10, CARRIAGE.side * 10), placed(carriageAt));
      // The arms run from the carriage's foot to the lifting points under the sill, just under the pads.
      const armZ = ground - PAD.height - ARM.thick / 2;
      const root: [number, number, number] = [columnX, y - side * (COLUMN.side / 2 + 0.1), armZ];
      for (const x of [-POINT_FROM_AXLE, -L + POINT_FROM_AXLE]) {
        const point: [number, number, number] = [x, side * (halfWidth - POINT_IN), armZ];
        put(this.rising, steel, ...beam(root, point, ARM.width, ARM.thick));
        put(this.rising, rubber, new THREE.CylinderGeometry(PAD.radius * 10, PAD.radius * 10, PAD.height * 10, 20), placed([point[0], point[1], ground - PAD.height / 2]));
      }
    }
    for (const { parent, material, parts } of pieces.values()) {
      const mesh = new THREE.Mesh(this.geo(merge(parts)), material);
      for (const g of parts) g.dispose();
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      // The lift is not a part of the car: a click passes through it.
      mesh.raycast = () => {};
      parent.add(mesh);
    }
    this.group.add(this.rising);
  }

  /** Raises the carriages and the arms by `heightM`, as the car on them. */
  setHeight(heightM: number): void {
    this.rising.position.y = heightM * 10;
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }

  /**
   * A faint outline of the lift instead of the lift itself, and out of the framing: the route «How a car works» looks
   * into the car from beside a column, and the car has to fill the picture.
   */
  ghost(alpha: number): void {
    for (const m of this.materials) {
      m.transparent = true;
      m.opacity = alpha;
      m.depthWrite = false;
    }
    this.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.frustumCulled = false;
      outOfFrame(mesh.geometry);
    });
  }

  /** Meshes it draws: one per material and group. */
  get meshCount(): number {
    let n = 0;
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) n++;
    });
    return n;
  }

  private own<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private geo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }
}
