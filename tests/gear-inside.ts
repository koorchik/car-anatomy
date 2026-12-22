// Whether the teeth of one drawn gear stand in another's: shared by the tests of the driveline's 3D model.

import * as THREE from 'three';
import type { Vec3 } from '../src/vehicle/car.ts';

/** Share of `probe` points, in the car's front-axle frame, m, that lie inside a gear's teeth: an odd number of its triangles stand over them along one ray. */
export function insideShare(probe: readonly Vec3[], gear: THREE.Mesh, model: { plan: { midX: number } }): number {
  // The gear seen along the ray, near its axle: each vertex across the ray (u, v) and along it (w).
  const w = new THREE.Vector3(0.0131, 0.0217, 1).normalize();
  const u = new THREE.Vector3(1, 0, 0).cross(w).normalize();
  const across = new THREE.Matrix4().makeBasis(u, new THREE.Vector3().crossVectors(w, u), w).invert();
  const flat = gear.geometry.clone().applyMatrix4(across);
  const position = flat.getAttribute('position');
  const index = flat.getIndex()!;
  const corners = Float64Array.from({ length: index.count * 3 }, (_, i) => position.array[index.getX(Math.floor(i / 3)) * 3 + (i % 3)]!);
  flat.computeBoundingBox();
  const box = flat.boundingBox!;
  const toRay = across.multiply(gear.matrixWorld.clone().invert());
  const p = new THREE.Vector3();
  let inside = 0;
  for (const q of probe) {
    p.set(-q[1] * 10, q[2] * 10, -(q[0] - model.plan.midX) * 10).applyMatrix4(toRay);
    if (!box.containsPoint(p)) continue;
    let odd = false;
    for (let i = 0; i < corners.length; i += 9) {
      const au = corners[i]! - p.x;
      const av = corners[i + 1]! - p.y;
      const bu = corners[i + 3]! - p.x;
      const bv = corners[i + 4]! - p.y;
      const cu = corners[i + 6]! - p.x;
      const cv = corners[i + 7]! - p.y;
      // Most triangles stand to one side of the ray.
      if ((au > 0 && bu > 0 && cu > 0) || (au < 0 && bu < 0 && cu < 0) || (av > 0 && bv > 0 && cv > 0) || (av < 0 && bv < 0 && cv < 0)) continue;
      const a = bu * cv - bv * cu;
      const b = cu * av - cv * au;
      const c = au * bv - av * bu;
      if ((a < 0 || b < 0 || c < 0) && (a > 0 || b > 0 || c > 0)) continue;
      if (a * corners[i + 2]! + b * corners[i + 5]! + c * corners[i + 8]! > (a + b + c) * p.z === a + b + c > 0) odd = !odd;
    }
    if (odd) inside++;
  }
  flat.dispose();
  return inside / probe.length;
}
