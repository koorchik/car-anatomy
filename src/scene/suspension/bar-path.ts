// The path of a bent bar: straight runs joined by round bends (axle-model.ts, solid-bar.ts).

import * as THREE from 'three';

/** A polyline with its inner corners rounded off by quadratic arcs of `r`. */
export function roundedPath(points: THREE.Vector3[], r: number): THREE.CurvePath<THREE.Vector3> {
  const path = new THREE.CurvePath<THREE.Vector3>();
  let from = points[0]!.clone();
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]!;
    const a = p.clone().addScaledVector(points[i - 1]!.clone().sub(p).normalize(), Math.min(r, p.distanceTo(points[i - 1]!) / 2));
    const b = p.clone().addScaledVector(points[i + 1]!.clone().sub(p).normalize(), Math.min(r, p.distanceTo(points[i + 1]!) / 2));
    path.add(new THREE.LineCurve3(from, a));
    path.add(new THREE.QuadraticBezierCurve3(a, p.clone(), b));
    from = b;
  }
  path.add(new THREE.LineCurve3(from, points[points.length - 1]!.clone()));
  return path;
}
