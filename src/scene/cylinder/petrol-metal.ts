// What brings the fuel into a petrol cylinder and what may hold its spark: the injector in the port, the one in the
// cylinder's side, and a pre-chamber's cap over the plug. Forms are drawn; none is a maker's.

import * as THREE from 'three';
import type { EngineMaterials } from '../materials.ts';
import { tag } from '../model-types.ts';
import type { Nozzle } from './fuel-mist.ts';
import { JET_WAYS } from './jet-lobes.ts';

const lathe = (points: Array<[number, number]>): THREE.LatheGeometry => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 24);
const UP = new THREE.Vector3(0, 1, 0);

/** An injector with its tip at the nozzle, looking the nozzle's way. `slim` is its radius, `long` its length, scene units. */
export function petrolInjector(nozzle: Nozzle, slim: number, long: number, key: 'cyl.port-injector' | 'cyl.direct-injector', materials: EngineMaterials): THREE.Group {
  const group = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: '#3d4a52', metalness: 0.5, roughness: 0.45 });
  const tip: Array<[number, number]> = [[0, 0], [slim * 0.45, 0.004], [slim * 0.55, long * 0.32], [slim, long * 0.36]];
  const body: Array<[number, number]> = [[slim, long * 0.36], [slim, long * 0.8], [slim * 0.7, long * 0.83], [slim * 0.7, long], [0, long]];
  for (const [points, material] of [[tip, materials.pin], [body, dark]] as const) {
    const mesh = new THREE.Mesh(lathe(points), material);
    mesh.castShadow = true;
    group.add(key === 'cyl.port-injector' ? tag(mesh, 'cyl.port-injector') : tag(mesh, 'cyl.direct-injector'));
  }
  group.position.copy(nozzle.tip);
  group.quaternion.setFromUnitVectors(UP, nozzle.way.clone().negate());
  group.traverse((o) => {
    // The camera frames the chamber: what brings the fuel may stand out of it.
    o.userData.noFit = true;
  });
  return group;
}

/** The cap over the plug's gap, in the plug's own frame: its seat in the roof `seat` over the gap, radius `r`. */
export function prechamberCap(r: number, seat: number): THREE.Group {
  const group = new THREE.Group();
  const low = -r * 0.95;
  const cap = tag(new THREE.Mesh(lathe([[0, low], [r * 0.55, low + r * 0.08], [r * 0.9, low + r * 0.5], [r * 0.96, low + r * 0.9], [r * 0.96, seat]]), new THREE.MeshStandardMaterial({ color: '#c8a35a', metalness: 0.7, roughness: 0.35 })), 'cyl.prechamber');
  cap.castShadow = true;
  group.add(cap);
  // The holes the jets come out of, on the cone of the cap.
  const holes = tag(new THREE.InstancedMesh(new THREE.CircleGeometry(r * 0.13, 12), new THREE.MeshBasicMaterial({ color: '#10161a' }), JET_WAYS.length), 'cyl.prechamber');
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const out = new THREE.Vector3();
  JET_WAYS.forEach(([x, y, z], i) => {
    // The core's x is along the ridge, y across it, z up: here Z, X and Y.
    out.set(y, z, x);
    turn.setFromUnitVectors(new THREE.Vector3(0, 0, 1), out);
    matrix.compose(out.clone().multiplyScalar(r * 0.92), turn, new THREE.Vector3(1, 1, 1));
    holes.setMatrixAt(i, matrix);
  });
  group.add(holes);
  return group;
}
