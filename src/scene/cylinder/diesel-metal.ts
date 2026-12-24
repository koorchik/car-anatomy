// The metal of a diesel's cylinder that a petrol one does not have: the piston with its bowl, cut in half so that one looks
// into it, and the injector between the valves. Forms are drawn; only the bowl's room is the engine's (bowl.ts).

import * as THREE from 'three';
import { pistonGeometry, zCylinder } from '../geometry.ts';
import type { EngineMaterials } from '../materials.ts';
import { tag } from '../model-types.ts';
import type { Bowl } from './bowl.ts';
import { TIP } from './spray-shape.ts';

const AROUND = 40;

/** Half a piston behind the plane of the cut, its crown's rim `top` over the pin. All of it moves with `piston`. */
export function cutPiston(piston: THREE.Group, bowl: Bowl, bore: number, top: number, skirt: number, materials: EngineMaterials, cut: THREE.Material): void {
  const R = bore / 2 - 0.004;
  const crown: Array<[number, number]> = [];
  for (let i = 0; i <= 30; i++) {
    const r = (i / 30) * bowl.radius;
    crown.push([r, top - bowl.depthAt(r)]);
  }
  // The rings' grooves and the skirt as the other engines' pistons have them; the crown is thick enough under the bowl.
  const land = bore * 0.038;
  const side: Array<[number, number]> = [[R - 0.01, top], [R, top - 0.01]];
  let y = top - bore * 0.07;
  for (let i = 0; i < 3; i++) {
    side.push([R, y], [R - 0.03, y], [R - 0.03, y - land * 0.55], [R, y - land * 0.55]);
    y -= land * 1.35;
  }
  const under = Math.min(top - bore * 0.17, top - bowl.depth - bore * 0.055);
  side.push([R, y], [R, -skirt], [R * 0.9, -skirt], [R * 0.88, under - bore * 0.03], [R * 0.7, under], [0, under]);
  const outline = [...crown, ...side];

  // Smooth in the bowl, sharp at its rim and on the lands: two lathes. z = r·cos φ, so the back half is a quarter turn on.
  const lathe = (points: Array<[number, number]>): THREE.LatheGeometry => new THREE.LatheGeometry(points.map(([r, h]) => new THREE.Vector2(r, h)), AROUND, Math.PI / 2, Math.PI);
  const metal = materials.piston.clone();
  metal.side = THREE.DoubleSide;
  for (const points of [crown, [crown[crown.length - 1]!, ...side]]) {
    const mesh = tag(new THREE.Mesh(lathe(points), metal), points === crown ? 'cyl.bowl' : 'piston');
    mesh.castShadow = mesh.receiveShadow = true;
    piston.add(mesh);
  }

  const section = new THREE.Shape();
  outline.forEach(([r, h], i) => (i === 0 ? section.moveTo(r, h) : section.lineTo(r, h)));
  for (const [r, h] of [...outline].reverse()) if (r > 0) section.lineTo(-r, h);
  section.closePath();
  const face = tag(new THREE.Mesh(new THREE.ShapeGeometry(section).translate(0, 0, 0.001), cut), 'piston');
  face.receiveShadow = true;
  piston.add(face);

  const { body, rings } = pistonGeometry(bore, top, skirt);
  body.dispose();
  piston.add(tag(new THREE.Mesh(backHalf(rings), materials.ring), 'piston'));
  // The pin's front half goes with the metal round it.
  piston.add(tag(new THREE.Mesh(zCylinder(bore * 0.115, bore * 0.39, 24).translate(0, 0, -bore * 0.195), materials.pin), 'piston'));
}

/** The triangles behind the plane of the cut. */
function backHalf(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const at = geometry.getAttribute('position');
  const faces = geometry.getIndex();
  const kept: number[] = [];
  const corner = (i: number): number => (faces ? faces.getX(i) : i);
  for (let i = 0; i < (faces ?? at).count; i += 3) {
    const [a, b, c] = [corner(i), corner(i + 1), corner(i + 2)];
    if (Math.max(at.getZ(a), at.getZ(b), at.getZ(c)) < 1e-4) kept.push(a, b, c);
  }
  geometry.setIndex(kept);
  return geometry;
}

/** The injector on the bore's axis, its nozzle's tip where the jets start. Frame of the deck. */
export function injectorMetal(bore: number, roof: number, materials: EngineMaterials): THREE.Group {
  const group = new THREE.Group();
  const lathe = (points: Array<[number, number]>): THREE.LatheGeometry => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 28);
  const r = bore * 0.05;
  const nozzle: Array<[number, number]> = [[0, TIP.y - 0.016], [TIP.r * 0.6, TIP.y - 0.012], [TIP.r, TIP.y + 0.004], [TIP.r * 1.15, roof + 0.004], [r * 0.62, roof + 0.012], [r * 0.7, bore * 0.16]];
  const nut: Array<[number, number]> = [[r * 0.7, bore * 0.16], [r, bore * 0.19], [r, bore * 0.4], [r * 1.25, bore * 0.42]];
  const body: Array<[number, number]> = [[r * 1.25, bore * 0.42], [r * 1.25, bore * 0.72], [r * 0.9, bore * 0.75], [r * 0.9, bore * 0.86], [0, bore * 0.86]];
  const dark = new THREE.MeshStandardMaterial({ color: '#3d4a52', metalness: 0.5, roughness: 0.45 });
  for (const [points, material] of [[nozzle, materials.pin], [nut, dark], [body, materials.pin]] as const) {
    const mesh = tag(new THREE.Mesh(lathe(points), material), 'cyl.injector');
    mesh.castShadow = true;
    group.add(mesh);
  }
  return group;
}
