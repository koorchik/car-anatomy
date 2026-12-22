// The parts a propshaft is joined with, as geometry round the shaft's own Z with X as its pins' direction (millimetres
// in, scene units out): the universal joint's yoke and cross, the rubber flex disc and the three-armed flanges that hold
// it. The differential page's axle (axle-model.ts) and the drivetrain section's cars (src/scene/driveline/) draw them.
// Drawn to look right for a tube of 60 to 80 mm; the joints' own sizes are not published.

import * as THREE from 'three';
import { extrude, merge, MM, zCylinder } from '../geometry.ts';

const TAU = Math.PI * 2;

/** Three arms of a flange round local Z, with a boss for a bolt at the end of each, mm. */
export function flangeArms(reach: number, width: number, phase: number, z = 0): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 3; k++) {
    const a = phase + (k * TAU) / 3;
    const arm = new THREE.BoxGeometry(reach * MM, width * MM, 10 * MM);
    arm.translate((reach / 2) * MM, 0, 0);
    arm.rotateZ(a);
    arm.translate(0, 0, z * MM);
    parts.push(arm, zCylinder(11 * MM, 14 * MM, 14, Math.cos(a) * 48 * MM, Math.sin(a) * 48 * MM, z * MM));
  }
  return merge(parts);
}

/** The six bolts through the disc and both flanges, their middle at z mm. */
export function flexDiscBolts(z: number): THREE.BufferGeometry {
  const bolts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    bolts.push(zCylinder(7 * MM, 70 * MM, 10, Math.cos(a) * 48 * MM, Math.sin(a) * 48 * MM, z * MM));
  }
  return merge(bolts);
}

/** The rubber flex disc: a rounded hexagon with six bolt bosses, round local Z, mm. */
export function flexDiscGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const n = 6;
  for (let k = 0; k <= n * 8; k++) {
    const a = (k / (n * 8)) * TAU;
    const r = 62 + 8 * Math.cos(n * a);
    const x = Math.cos(a) * r * MM;
    const y = Math.sin(a) * r * MM;
    if (k === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const hole = new THREE.Path();
  hole.absarc(0, 0, 24 * MM, 0, TAU, true);
  shape.holes.push(hole);
  const g = extrude(shape, 24 * MM);
  g.translate(0, 0, -12 * MM);
  return g;
}

/** A yoke whose fork reaches from z (mm) toward the joint by `toward` (−1 forward, +1 back): its pins along local X. */
export function yokeGeometry(z: number, toward: 1 | -1): THREE.BufferGeometry {
  const base = zCylinder(30 * MM, 18 * MM, 24, 0, 0, (z - toward * 40) * MM);
  const arms: THREE.BufferGeometry[] = [base];
  for (const side of [-1, 1]) {
    const arm = new THREE.BoxGeometry(12 * MM, 30 * MM, 46 * MM);
    arm.translate(side * 36 * MM, 0, (z - toward * 18) * MM);
    arms.push(arm, zCylinder(12 * MM, 12 * MM, 14, 0, 0, 0).rotateY(Math.PI / 2).translate(side * 38 * MM, 0, z * MM));
  }
  return merge(arms);
}

/** The cross of a joint, its arms along local X and Y. */
export const crossGeometry = (): THREE.BufferGeometry =>
  merge([
    new THREE.CylinderGeometry(8 * MM, 8 * MM, 76 * MM, 12).rotateZ(Math.PI / 2),
    new THREE.CylinderGeometry(8 * MM, 8 * MM, 76 * MM, 12),
    new THREE.BoxGeometry(22 * MM, 22 * MM, 22 * MM),
  ]);
