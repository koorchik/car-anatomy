// The parts of a drum brake as geometry, from where drum-layout.ts puts them. Scene units (1 = 100 mm) in the wheel's
// frame of the site's 3D: +X outwards along the wheel's axis, +Y up, +Z forwards, the lining's middle at x = 0.
//
// Wall thicknesses, the hub, the lever and the springs' wire are drawn to look right and scale with the drum
// [illustration]; the drum's radius, the linings, the pivots and the cylinder's bore come from the brakes' record.

import * as THREE from 'three';
import type { DiscBrake } from '../../brakes/spec.ts';
import { merge } from '../geometry.ts';
import { annulus, boss, lathe, rodBetween, slab } from '../suspension/geometry.ts';
import type { DrumLayout, Pt, Which } from './drum-layout.ts';

/** Metres to scene units. */
export const M_TO_SCENE = 10;
const S = M_TO_SCENE;
const X = new THREE.Vector3(1, 0, 0);
const Z = new THREE.Vector3(0, 0, 1);

/** Where the parts stand along the wheel's axis, scene units. */
export interface DrumAxial {
  /** The drum's open end, the inner side of its face and the outer one. */
  open: number;
  face: number;
  outside: number;
  /** The back plate, its side towards the shoes. */
  plate: number;
  /** Half the lining's width. */
  half: number;
}

export function axialOf(layout: DrumLayout): DrumAxial {
  const k = layout.k * 0.01;
  const half = (layout.shoes.widthM * S) / 2;
  return { half, open: -half - 2 * k, face: half + 9 * k, outside: half + 14 * k, plate: -half - 5 * k };
}

/** A flat part of the wheel's plane, `width` thick along the axis about x. */
export function planar(outline: readonly Pt[], x: number, width: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z * S, y * S)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false }).translate(0, 0, -width / 2);
  // The shape's x is the scene's z and its y stays; the third axis then runs inwards, which keeps the winding.
  geo.applyMatrix4(new THREE.Matrix4().makeBasis(Z, new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)));
  return geo.translate(x, 0, 0);
}

/** A ring round the wheel's axis from x0 to x1. */
const ring = (inner: number, outer: number, x0: number, x1: number, radial = 96): THREE.BufferGeometry => annulus(inner, outer, x0, x1, radial).rotateZ(-Math.PI / 2);

/** Radius of a many-sided ring whose flats, not its corners, lie on `radius`: linings on that radius stay inside it. */
const roundOutside = (radius: number, sides: number): number => radius / Math.cos(Math.PI / sides);
const DRUM_SIDES = 96;

const at = (x: number, [z, y]: Pt): THREE.Vector3 => new THREE.Vector3(x, y * S, z * S);

export interface HousingGeometry {
  /** What the linings rub on: the drum's ring, or the disc's hat with the disc. */
  rim: THREE.BufferGeometry;
  /** The wall that closes it on the wheel's side. */
  face: THREE.BufferGeometry;
  /** The cut through the ring, where the wall is taken off. */
  section: THREE.BufferGeometry;
  /** Hub, flange and studs, which turn with it. */
  hub: THREE.BufferGeometry;
  /** Largest radius of the housing. */
  outerR: number;
}

/** The drum and the hub. The drum inside a disc is the disc's hat, with the disc round its open end. */
export function housingGeometry(layout: DrumLayout, x: DrumAxial, disc: DiscBrake | null): HousingGeometry {
  const k = layout.k * 0.01;
  const r = layout.shoes.radiusM * S;
  const wall = r + (disc ? 6 : 8) * k;
  const rubbed = roundOutside(r, DRUM_SIDES);
  const parts = [ring(rubbed, wall, x.open, x.face, DRUM_SIDES)];
  let outerR = wall;
  if (disc) {
    outerR = (disc.outerM * S) / 2;
    const thick = disc.thicknessM * S;
    const cheek = disc.vanes > 0 ? disc.cheekM * S : thick / 2;
    parts.push(ring(wall - k, outerR, x.open, x.open + cheek), ring(wall - k, outerR, x.open + thick - cheek, x.open + thick));
    const inner = Math.max(wall, (disc.innerM * S) / 2);
    for (let i = 0; i < disc.vanes; i++) {
      const vane = new THREE.BoxGeometry(thick - 2 * cheek + 0.002, outerR - inner - 0.04, 0.05).translate(x.open + thick / 2, (outerR + inner) / 2, 0);
      parts.push(vane.rotateX((i / disc.vanes) * 2 * Math.PI));
    }
  } else {
    // Cooling ribs, a lip that covers the edge of the back plate, and a balance weight that shows the drum turning.
    const step = (x.face - x.open) / 4;
    for (let i = 1; i <= 3; i++) parts.push(ring(wall - k, wall + 2.5 * k, x.open + i * step - 1.5 * k, x.open + i * step + 1.5 * k));
    parts.push(ring(wall - k, wall + 4 * k, x.open, x.open + 4 * k));
    outerR = wall + 4 * k;
    parts.push(new THREE.BoxGeometry(10 * k, 5 * k, 22 * k).translate(x.face - 6 * k, wall + 3 * k, 0));
  }
  const bore = 0.2 * r;
  const flange = 0.3 * r;
  const hub = [
    lathe([[bore, x.plate - 4 * k], [bore, x.outside + 4 * k], [bore * 0.8, x.outside + 7 * k], [0, x.outside + 7 * k]], 40, true).rotateZ(-Math.PI / 2),
    ring(bore * 0.5, flange, x.face - 7 * k, x.face, 48),
    ring(0, bore, x.plate - 4 * k, x.plate - 3.9 * k, 40),
  ];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 2 * Math.PI;
    hub.push(boss(new THREE.Vector3(x.outside + 4 * k, 0.24 * r * Math.cos(a), 0.24 * r * Math.sin(a)), X, 3.6 * k, 24 * k, 12));
  }
  return {
    rim: merge(parts),
    face: ring(bore, wall, x.face, x.outside),
    section: ring(rubbed, wall, x.face, x.face + 0.6 * k, DRUM_SIDES),
    hub: merge(hub),
    outerR,
  };
}

/** The steel of a shoe, its platform with the web under it, against the drum. */
export function shoeGeometry(layout: DrumLayout, shoe: Which): THREE.BufferGeometry {
  const { from, to } = layout.terms.pivot;
  const k = layout.k;
  const over = (5 * Math.PI) / 180;
  const width = layout.shoes.widthM * S;
  const platform = layout.sector(shoe, layout.platformR, layout.backR, Math.max(0.12, from - over), Math.min(Math.PI - 0.12, to + over));
  return merge([planar(platform, 0, width * 0.94), planar(layout.webOutline(shoe), 0, 0.045 * k)]);
}

export function liningGeometry(layout: DrumLayout, shoe: Which): THREE.BufferGeometry {
  const { from, to } = layout.terms.pivot;
  return planar(layout.sector(shoe, layout.backR, layout.shoes.radiusM, from, to), 0, layout.shoes.widthM * S);
}

/** The surface the linings rub on, as a thin line at both edges: the drum in the mechanism view. */
export function trackGeometry(layout: DrumLayout, x: DrumAxial): THREE.BufferGeometry {
  const r = layout.shoes.radiusM * S;
  const wire = 0.5 * layout.k * 0.01;
  return merge([-x.half, x.half].map((edge) => new THREE.TorusGeometry(r + wire, wire, 6, 120).rotateY(Math.PI / 2).translate(edge, 0, 0)));
}

export function plateGeometry(layout: DrumLayout, x: DrumAxial, inHat: boolean): THREE.BufferGeometry {
  const k = layout.k * 0.01;
  const r = layout.shoes.radiusM * S;
  const outer = inHat ? r - 2 * k : r + 8 * k;
  return merge([ring(0.24 * r, outer, x.plate - 2.5 * k, x.plate, 72), ring(0.42 * r, 0.56 * r, x.plate, x.plate + 1.6 * k, 72)]);
}

/** What the back plate carries besides the cylinders: the block or the pin, and the adjusting cams. */
export function supportGeometry(layout: DrumLayout, x: DrumAxial): THREE.BufferGeometry | null {
  const k = layout.k * 0.01;
  const { plan, shoes } = layout;
  const parts: THREE.BufferGeometry[] = [];
  if (plan.support === 'block') {
    const half = layout.heelZ * S;
    const y = -layout.footY * S;
    parts.push(new THREE.BoxGeometry(9 * k - x.plate, 17 * k, 2 * half).translate((9 * k + x.plate) / 2, y, 0));
    parts.push(slab(new THREE.Vector3(10.5 * k, y, -half - 6 * k), new THREE.Vector3(10.5 * k, y, half + 6 * k), X, 13 * k, 3 * k));
  }
  if (plan.pin) {
    const y = layout.pinY * S;
    const r = layout.pinR * S;
    parts.push(rodBetween(new THREE.Vector3(x.plate, y, 0), new THREE.Vector3(x.half * 0.75, y, 0), r, 24));
    parts.push(boss(new THREE.Vector3(x.half * 0.75, y, 0), X, r * 1.35, 3 * k, 24));
  }
  if (plan.adjuster === 'cams') {
    const r = 0.007 * layout.k;
    // Where the web's inner edge rests with the foot off, half the wheel's height up.
    const z = layout.webR - shoes.pivotM * layout.swing - r;
    for (const side of [1, -1]) {
      parts.push(rodBetween(at(x.plate, [side * z, 0]), at(4 * k, [side * z, 0]), r * S, 20));
      parts.push(boss(at(5 * k, [side * z, 0]), X, 3 * k, 3 * k, 6));
    }
  }
  return parts.length > 0 ? merge(parts) : null;
}

/** Half round about the wheel's axis: where the cylinder of a second shoe with its own stands. */
const halfTurn = (geo: THREE.BufferGeometry): THREE.BufferGeometry => geo.rotateX(Math.PI);

/** The cylinder bodies, or the block that guides the cable's expander. */
export function cylinderGeometry(layout: DrumLayout, x: DrumAxial): THREE.BufferGeometry {
  const k = layout.k * 0.01;
  const y = layout.pushY * S;
  const r = layout.bodyR * S;
  const half = layout.bodyHalf * S;
  const one = (): THREE.BufferGeometry => {
    if (layout.setup.cylinderM === null) {
      return merge([
        new THREE.BoxGeometry(15 * k, 2 * r, 2 * half).translate(0, y, 0),
        new THREE.BoxGeometry(-x.plate, 1.4 * r, 1.2 * half).translate(x.plate / 2, y, 0),
      ]);
    }
    const parts = [
      rodBetween(new THREE.Vector3(0, y, -half), new THREE.Vector3(0, y, half), r, 32),
      // The foot on the back plate and the pipe's union behind it.
      new THREE.BoxGeometry(-x.plate, 1.5 * r, 1.3 * half).translate(x.plate / 2, y, 0),
      rodBetween(new THREE.Vector3(x.plate - 16 * k, y, 0), new THREE.Vector3(x.plate, y, 0), 4.5 * k, 6),
    ];
    if (layout.plan.support === 'cylinder') {
      // The closed end of this cylinder is what the other shoe stands on.
      const [z, foot] = layout.of(1, layout.heelZ, -layout.footY);
      parts.push(new THREE.BoxGeometry(12 * k, 14 * k, -half - z * S + 0.002).translate(0, foot * S, (z * S - half) / 2));
    }
    return merge(parts);
  };
  if (layout.plan.cylinders === 'shared') return one();
  // Each shoe has a cylinder of its own: a pipe behind the plate takes the fluid from the one to the other.
  const across = new THREE.TorusGeometry(y, 2.2 * k, 8, 40, Math.PI).rotateZ(-Math.PI / 2).rotateY(-Math.PI / 2).translate(x.plate - 12 * k, 0, 0);
  return merge([one(), halfTurn(one()), across]);
}

/** Where the hose screws in: the union of the upper cylinder, behind the back plate. */
export const drumPort = (layout: DrumLayout, x: DrumAxial): THREE.Vector3 => new THREE.Vector3(x.plate - 16 * layout.k * 0.01, layout.pushY * S, 0);

/** One piston with its dust boot, from inside its cylinder to the shoe: its end at the origin, along +Z. */
export function pistonGeometry(layout: DrumLayout): THREE.BufferGeometry {
  const k = layout.k * 0.01;
  const bore = layout.setup.cylinderM === null ? 5 * k : (layout.setup.cylinderM * S) / 2;
  const reach = (layout.bodyHalf * 0.75 + 0.003 * layout.k) * S;
  const o = new THREE.Vector3();
  const back = new THREE.Vector3(0, 0, -reach);
  const step = new THREE.Vector3(0, 0, -3 * k);
  if (layout.setup.cylinderM === null) return merge([slab(back, o, X, 2 * bore, 9 * k)]);
  return merge([rodBetween(back, step, bore * 0.94, 28), rodBetween(step, o, bore * 0.5, 20)]);
}

/** A bar with a star wheel between two points at one height: the adjusting strut, or the link of a duo-servo. */
export function adjusterGeometry(zFrom: number, zTo: number, y: number, x: number, k: number): THREE.BufferGeometry {
  const u = k * 0.01;
  const p = (z: number): THREE.Vector3 => new THREE.Vector3(x, y * S, z * S);
  const mid = (zFrom + zTo) / 2;
  const half = (zTo - zFrom) / 2;
  const parts = [
    rodBetween(p(mid - half * 0.72), p(mid + 0.02 * half), 4.6 * u, 16),
    rodBetween(p(mid), p(mid + half * 0.72), 3.2 * u, 12),
    slab(p(mid - half), p(mid - half * 0.68), X, 9 * u, 3.4 * u),
    slab(p(mid + half * 0.68), p(mid + half), X, 9 * u, 3.4 * u),
    boss(p(mid + half * 0.1), Z, 6.2 * u, 3 * u, 20),
  ];
  // The star wheel's teeth: a screwdriver through the back plate turns it a click at a time.
  for (let i = 0; i < 12; i++) {
    parts.push(new THREE.BoxGeometry(2.2 * u, 3 * u, 3 * u).translate(0, 7 * u, 0).rotateZ((i / 12) * 2 * Math.PI).translate(x, y * S, (mid + half * 0.1) * S));
  }
  return merge(parts);
}

/** A pull-off spring from the origin along +Z, one unit long, to be stretched along Z: hooks at the ends, coils between. */
export function returnSpringGeometry(k: number): THREE.BufferGeometry {
  const u = k * 0.01;
  const turns = 11;
  const radius = 4 * u;
  const points = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0.1), new THREE.Vector3(0, 0, 0.2)];
  const steps = turns * 12;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * turns * 2 * Math.PI;
    points.push(new THREE.Vector3(Math.sin(a) * radius, Math.cos(a) * radius, 0.23 + (0.54 * i) / steps));
  }
  points.push(new THREE.Vector3(0, 0, 0.8), new THREE.Vector3(0, 0, 0.9), new THREE.Vector3(0, 0, 1));
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, false, 'centripetal'), steps * 2, 1.1 * u, 5, false);
}

/** A steady pin with its cup and spring, which holds a web to the back plate: along +X from the web's middle. */
export function holdDownGeometry(layout: DrumLayout, x: DrumAxial): THREE.BufferGeometry {
  const k = layout.k * 0.01;
  return merge([
    lathe([[7 * k, 2.4 * k], [7 * k, 4 * k], [4.6 * k, 4 * k], [4.6 * k, 9 * k], [6.4 * k, 9 * k], [6.4 * k, 10.5 * k], [0, 10.5 * k]], 24, true).rotateZ(-Math.PI / 2),
    rodBetween(new THREE.Vector3(x.plate, 0, 0), new THREE.Vector3(12 * k, 0, 0), 1.6 * k, 10),
  ]);
}

export interface LeverPlace {
  /** The pin on the second shoe, where the strut bears on the lever, and the cable's eye, against the drum. */
  pin: Pt;
  strut: Pt;
  eye: Pt;
  /** Its middle along the axis, metres: against the web, on the wheel's side. */
  x: number;
}

export function leverPlace(layout: DrumLayout): LeverPlace {
  const { midR, leverY, strutY, strutZ, k } = layout;
  const r = layout.shoes.radiusM;
  return {
    pin: [-Math.sqrt(midR * midR - leverY * leverY), leverY],
    strut: [-strutZ - 0.001 * k, strutY],
    eye: [-0.44 * r, -0.44 * r],
    x: 0.0055 * k,
  };
}

/** The parking lever, its pin at the origin: from the pin past the strut down to the cable's eye. */
export function leverGeometry(layout: DrumLayout): THREE.BufferGeometry {
  const place = leverPlace(layout);
  const k = layout.k * 0.01;
  const rel = ([z, y]: Pt): THREE.Vector3 => at(0, [z - place.pin[0], y - place.pin[1]]);
  const knee: Pt = [-0.62 * layout.shoes.radiusM, 0];
  const points = [place.pin, place.strut, knee, place.eye].map(rel);
  const parts = points.flatMap((p, i) => [
    boss(p, X, (i === 0 ? 7 : i === 3 ? 6 : 5.5) * k, 3 * k, 24),
    ...(i > 0 ? [slab(points[i - 1]!, p, X, 11 * k, 3 * k)] : []),
  ]);
  parts.push(boss(new THREE.Vector3(0.5 * k, 0, 0), X, 3.4 * k, 5 * k, 16));
  return merge(parts);
}

/** The cable's casing from its guide on the back plate inwards and forwards to the lever in the car. */
export function casingGeometry(from: THREE.Vector3, k: number): THREE.BufferGeometry {
  const u = k * 0.01;
  const curve = new THREE.CatmullRomCurve3([
    from.clone(), from.clone().add(new THREE.Vector3(-6 * u, 0, 10 * u)), from.clone().add(new THREE.Vector3(-26 * u, 4 * u, 22 * u)), from.clone().add(new THREE.Vector3(-58 * u, 14 * u, 30 * u)),
  ]);
  return merge([new THREE.TubeGeometry(curve, 28, 3.4 * u, 12, false), boss(from, curve.getTangent(0), 5 * u, 7 * u, 16)]);
}

/** A rod of the given radius from the origin along +Z, one unit long, to be stretched along Z. */
export const unitRodGeometry = (radius: number): THREE.BufferGeometry => rodBetween(new THREE.Vector3(), new THREE.Vector3(0, 0, 1), radius, 10);
