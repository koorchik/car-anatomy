// The space the flame grows in: the bore, a flat piston and a pent roof of two planes over it, seen from the spark plug
// along 240 fixed rays. Each ray knows how far it is to the wall, so the volume and the front of a flame are sums over the
// rays, and the same rays draw the flame in 3D.
//
// Axes: z up along the bore from the deck, x along the roof's ridge, y across it.

import { RAD_PER_DEG, type CrankDegrees, type CubicMetres, type Degrees, type Metres, type SquareMetres } from '../shared/units.ts';
import type { Cylinder } from './cylinder.ts';

/** @source combustion/numerics */
export const RAY_COUNT = 240;

/** Directions of the rays from the plug, unit vectors on a golden-angle spiral from the top down: equal solid angles. @source combustion/flame-sphere */
export const RAYS: { readonly x: Float64Array; readonly y: Float64Array; readonly z: Float64Array } = (() => {
  const x = new Float64Array(RAY_COUNT);
  const y = new Float64Array(RAY_COUNT);
  const z = new Float64Array(RAY_COUNT);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < RAY_COUNT; i++) {
    z[i] = 1 - (2 * (i + 0.5)) / RAY_COUNT;
    const s = Math.sqrt(1 - z[i]! ** 2);
    x[i] = s * Math.cos(i * golden);
    y[i] = s * Math.sin(i * golden);
  }
  return { x, y, z };
})();

/** Least mean gap between the piston at TDC and the deck [estimate: a usual squish height with its gasket]. @source combustion/chamber-guesses */
const LEAST_CLEARANCE_M = 0.8e-3;
/** The plug's gap stands at this share of the roof's height [estimate]. @source combustion/chamber-guesses */
const PLUG_HEIGHT = 0.92;
/** Mean height of the pent roof over the bore as a share of its ridge: 1 − 4/(3π). @source combustion/chamber-shape */
const ROOF_MEAN = 1 - 4 / (3 * Math.PI);

export interface Chamber {
  readonly radius: Metres;
  readonly area: SquareMetres;
  /** Of the roof and the piston's crown together: what the gas touches besides the liner. */
  readonly crown: SquareMetres;
  readonly swept: CubicMetres;
  readonly clearance: CubicMetres;
  /** The roof as built: Cylinder.roof or flatter. */
  readonly roof: Degrees;
  /** Of the ridge over the deck. */
  readonly ridge: Metres;
  /** The plug's gap over the deck. */
  readonly plugHeight: Metres;
  readonly plugOffset: Metres;
  /** Between the deck and the piston at TDC. */
  readonly gap: Metres;
  readonly crank: Metres;
  readonly rod: Metres;
  /** Each ray's way to the roof or the liner, m: what the piston cannot change. */
  readonly fixed: Float64Array;
}

/** @source combustion/chamber-shape */
export function chamberOf(c: Cylinder): Chamber {
  const radius = c.bore / 2;
  const area = Math.PI * radius * radius;
  const swept = area * c.stroke;
  const clearance = swept / (c.compression - 1);
  // A tightly squeezed engine cannot have a tall roof: it is flattened until the clearance volume holds it.
  const wanted = Math.tan(c.roof * RAD_PER_DEG);
  const fits = Math.max(0, clearance / area - LEAST_CLEARANCE_M) / (radius * ROOF_MEAN);
  const slope = Math.max(0.02, Math.min(wanted, fits));
  const ridge = radius * slope;
  const plug = ridge * PLUG_HEIGHT;
  const off = c.plugOffset;
  const fixed = new Float64Array(RAY_COUNT);
  for (let i = 0; i < RAY_COUNT; i++) {
    const x = RAYS.x[i]!;
    const y = RAYS.y[i]!;
    const flat = x * x + y * y;
    const b = off * x;
    let d = (-b + Math.sqrt(b * b - flat * (off * off - radius * radius))) / flat;
    const climb = RAYS.z[i]! + Math.abs(y) * slope;
    if (climb > 0) d = Math.min(d, (ridge - plug) / climb);
    fixed[i] = d;
  }
  return {
    radius: radius as Metres,
    area: area as SquareMetres,
    crown: (area * (1 + Math.sqrt(1 + slope * slope))) as SquareMetres,
    swept: swept as CubicMetres,
    clearance: clearance as CubicMetres,
    roof: (Math.atan(slope) / RAD_PER_DEG) as Degrees,
    ridge: ridge as Metres,
    plugHeight: plug as Metres,
    plugOffset: off,
    gap: Math.max(clearance / area - ridge * ROOF_MEAN, 1e-4) as Metres,
    crank: (c.stroke / 2) as Metres,
    rod: c.rod,
    fixed,
  };
}

/** The piston's way down from TDC. */
export function pistonTravel(ch: Chamber, angle: CrankDegrees): Metres {
  const a = angle * RAD_PER_DEG;
  const s = ch.crank * Math.sin(a);
  return (ch.crank * (1 - Math.cos(a)) + ch.rod - Math.sqrt(ch.rod * ch.rod - s * s)) as Metres;
}

export const volumeAt = (ch: Chamber, angle: CrankDegrees): CubicMetres => (ch.clearance + ch.area * pistonTravel(ch, angle)) as CubicMetres;

/** From the plug to the farthest corner: the edge of the piston, across the bore if the plug stands aside. */
export const farthestWall = (ch: Chamber, travel: Metres): Metres =>
  Math.hypot(ch.radius + Math.abs(ch.plugOffset), ch.plugHeight + ch.gap + travel) as Metres;

/** Each ray's distance from the plug to the wall, m, with the piston this far below its TDC. */
export function wallDistances(ch: Chamber, travel: Metres, out: Float64Array): Float64Array {
  const drop = ch.plugHeight + ch.gap + travel;
  const { fixed } = ch;
  for (let i = 0; i < RAY_COUNT; i++) {
    const z = RAYS.z[i]!;
    const d = fixed[i]!;
    out[i] = z < 0 ? Math.min(d, drop / -z) : d;
  }
  return out;
}
