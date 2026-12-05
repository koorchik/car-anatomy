// The two-post lift the car stands on in «On the lift» (stage C2): two columns beside the car between its axles, a
// carriage on each, and two swing arms per carriage reaching under the sills to the lifting points behind the front
// wheels and ahead of the rear ones. A picture, not data: the sizes are those of a common workshop lift [estimates],
// and only the car's dimensions place it. Built in the car's front-axle frame (car.ts) and drawn as the car is
// (car-frame.ts), so it stands beside the assembly in the stage's extras. setHeight raises the carriages and the arms
// with the car.

import * as THREE from 'three';
import type { CarRecord } from '../../vehicle/car.ts';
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
    // A box between two points of the front-axle frame, metres, with its cross-section.
    const beam = (from: [number, number, number], to: [number, number, number], width: number, thick: number, material: THREE.Material): THREE.Mesh => {
      const a = toScene(from);
      const b = toScene(to);
      const length = a.distanceTo(b);
      const mesh = new THREE.Mesh(this.geo(new THREE.BoxGeometry(width * 10, thick * 10, length)), material);
      mesh.position.copy(a).add(b).multiplyScalar(0.5);
      mesh.lookAt(b);
      return mesh;
    };
    const ground = dims.groundClearanceM;
    for (const side of [1, -1]) {
      const y = side * columnY;
      const column = new THREE.Mesh(this.geo(new THREE.BoxGeometry(COLUMN.side * 10, COLUMN.height * 10, COLUMN.side * 10)), steel);
      column.position.copy(toScene([columnX, y, COLUMN.height / 2]));
      const base = new THREE.Mesh(this.geo(new THREE.BoxGeometry(BASE.side * 10, BASE.thick * 10, BASE.side * 10)), dark);
      base.position.copy(toScene([columnX, y, BASE.thick / 2]));
      this.group.add(column, base);
      const carriage = new THREE.Mesh(this.geo(new THREE.BoxGeometry(CARRIAGE.side * 10, CARRIAGE.height * 10, CARRIAGE.side * 10)), dark);
      carriage.position.copy(toScene([columnX, y - side * (COLUMN.side / 2 + CARRIAGE.side / 2 - 0.04), ground - ARM.thick / 2 - PAD.height + CARRIAGE.height / 2 - 0.1]));
      this.rising.add(carriage);
      // The arms run from the carriage's foot to the lifting points under the sill, just under the pads.
      const armZ = ground - PAD.height - ARM.thick / 2;
      const root: [number, number, number] = [columnX, y - side * (COLUMN.side / 2 + 0.1), armZ];
      for (const x of [-POINT_FROM_AXLE, -L + POINT_FROM_AXLE]) {
        const point: [number, number, number] = [x, side * (halfWidth - POINT_IN), armZ];
        this.rising.add(beam(root, point, ARM.width, ARM.thick, steel));
        const pad = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(PAD.radius * 10, PAD.radius * 10, PAD.height * 10, 20)), rubber);
        pad.position.copy(toScene([point[0], point[1], ground - PAD.height / 2]));
        this.rising.add(pad);
      }
    }
    this.group.add(this.rising);
    this.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      // The lift is not a part of the car: a click passes through it.
      mesh.raycast = () => {};
    });
  }

  /** Raises the carriages and the arms by `heightM`, as the car on them. */
  setHeight(heightM: number): void {
    this.rising.position.y = heightM * 10;
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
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
