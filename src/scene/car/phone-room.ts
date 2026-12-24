// What a phone may draw of a whole car, and what gives way when a system in focus asks for more: the focus brings the
// models it speaks of to full detail and tints them, a second draw of each part, beside the ghosts of all the others.
// The ghosts of the inner models then go, one by one, until the frame fits; the body and the wheels stay to say which
// car it is. No DOM: tests/car-detail.test.ts counts every system of every car.

import type * as THREE from 'three';
import { drawCalls, drawn } from './detail.ts';
import { PHONE_DRAWS } from './road-look.ts';

/** The triangles a phone may draw in a whole-car picture (the whole-car plan): of the whole model, however the visitor turns it. */
export const PHONE_TRIANGLES = 300_000;

/** What may stand beside the car: the lift is five meshes, the road one. */
const BESIDE_DRAWS = 5;

/** Triangles of what is drawn now, for the budget. */
export function drawnTriangles(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    const mesh = o as THREE.InstancedMesh;
    if (!mesh.isMesh || !drawn(mesh)) return;
    const { index, attributes } = mesh.geometry;
    n += ((index ? index.count : attributes.position!.count) / 3) * (mesh.isInstancedMesh ? mesh.count : 1);
  });
  return Math.round(n);
}

/** Whether what `root` draws now, with the lift or the road beside it, fits a phone. */
export const fitsPhone = (root: THREE.Object3D): boolean =>
  drawCalls(root) + PHONE_DRAWS.reserve + BESIDE_DRAWS <= PHONE_DRAWS.budget && drawnTriangles(root) <= PHONE_TRIANGLES;

/** Hides `ghosts` in their order until `root` fits a phone; the ones it need not hide are shown. */
export function dropGhosts(root: THREE.Object3D, ghosts: readonly THREE.Object3D[]): void {
  for (const ghost of ghosts) ghost.visible = true;
  for (const ghost of ghosts) {
    if (fitsPhone(root)) return;
    ghost.visible = false;
  }
}
