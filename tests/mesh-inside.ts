// Whether one drawn mesh stands inside another one, which may be several closed bodies merged: shared by the tests of the
// driveline's 3D (gear-inside.ts asks the same of points and one closed gear).

import * as THREE from 'three';

/** Middles of a mesh's triangles in the scene: points on its flanks, not only at the ends of its teeth. */
export function flanks(mesh: THREE.Mesh): THREE.Vector3[] {
  const flat = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const p = flat.getAttribute('position');
  return Array.from({ length: p.count / 3 }, (_, t) => {
    const sum = new THREE.Vector3();
    for (const k of [0, 1, 2]) sum.add(new THREE.Vector3().fromBufferAttribute(p, 3 * t + k));
    return sum.divideScalar(3).applyMatrix4(mesh.matrixWorld);
  });
}

/** Share of one mesh's surface that stands inside another: the surfaces round a point, counted along a ray, do not cancel. */
export function insideShare(probe: THREE.Mesh, solid: THREE.Mesh): number {
  const flat = solid.geometry.index ? solid.geometry.toNonIndexed() : solid.geometry;
  const p = flat.getAttribute('position').array;
  flat.computeBoundingBox();
  const back = solid.matrixWorld.clone().invert();
  // The ray goes nearly along the gear's axis, by this much askew.
  const [kx, ky] = [0.0131, 0.0217];
  let inside = 0;
  const all = flanks(probe);
  for (const q of all) {
    q.applyMatrix4(back);
    if (!flat.boundingBox!.containsPoint(q)) continue;
    let turns = 0;
    for (let i = 0; i < p.length; i += 9) {
      // The triangle's corners across the ray; most triangles stand to one side of it.
      const [az, bz, cz] = [p[i + 2]! - q.z, p[i + 5]! - q.z, p[i + 8]! - q.z];
      const [ax, bx, cx] = [p[i]! - q.x - az * kx, p[i + 3]! - q.x - bz * kx, p[i + 6]! - q.x - cz * kx];
      if ((ax > 0 && bx > 0 && cx > 0) || (ax < 0 && bx < 0 && cx < 0)) continue;
      const [ay, by, cy] = [p[i + 1]! - q.y - az * ky, p[i + 4]! - q.y - bz * ky, p[i + 7]! - q.y - cz * ky];
      if ((ay > 0 && by > 0 && cy > 0) || (ay < 0 && by < 0 && cy < 0)) continue;
      const [sa, sb, sc] = [bx * cy - by * cx, cx * ay - cy * ax, ax * by - ay * bx];
      if ((sa < 0 || sb < 0 || sc < 0) && (sa > 0 || sb > 0 || sc > 0)) continue;
      const sum = sa + sb + sc;
      if (sum !== 0 && (sa * az + sb * bz + sc * cz) / sum > 0) turns += Math.sign(sum);
    }
    if (turns !== 0) inside++;
  }
  return inside / all.length;
}
