// The flame as a sphere around the plug, cut off by the walls: its volume and front from the rays of chamber.ts, and the
// radius that holds a given volume.

import type { CubicMetres, Metres, SquareMetres } from '../shared/units.ts';

export interface Flame {
  radius: Metres;
  volume: CubicMetres;
  /** Of the front that still has fresh charge before it. */
  front: SquareMetres;
}
export const newFlame = (): Flame => ({ radius: 0 as Metres, volume: 0 as CubicMetres, front: 0 as SquareMetres });

/**
 * The solid angle one ray stands for, steradians. 240 rays miss the volume of a flat chamber at TDC by up to 5 %, 1.4 % on
 * average, so their share is set to make the rays run out to the walls hold exactly the chamber's volume.
 * @source combustion/flame-sphere
 */
export function raySolidAngle(walls: Float64Array, chamber: CubicMetres): number {
  let v = 0;
  for (let i = 0; i < walls.length; i++) {
    const d = walls[i]!;
    v += d * d * d;
  }
  return (3 * chamber) / v;
}

/** Volume and front of the flame of this radius, written into out. solidAngle from raySolidAngle. @source combustion/flame-sphere */
export function flameOf(walls: Float64Array, solidAngle: number, radius: Metres, out: Flame): Flame {
  const r2 = radius * radius;
  const r3 = r2 * radius;
  let v = 0;
  let free = 0;
  for (let i = 0; i < walls.length; i++) {
    const d = walls[i]!;
    if (d > radius) free++;
    else v += d * d * d;
  }
  out.radius = radius;
  out.volume = (((v + free * r3) * solidAngle) / 3) as CubicMetres;
  out.front = (free * r2 * solidAngle) as SquareMetres;
  return out;
}

/** The flame that holds this volume, by Newton from a radius near it (the last step's). The front is dV/dr. @source combustion/flame-sphere */
export function flameHolding(walls: Float64Array, solidAngle: number, volume: CubicMetres, near: Metres, out: Flame): Flame {
  // Between a radius that is too small and one that is too large; the farthest wall holds all there is.
  let low = 0;
  let high = 0;
  for (let i = 0; i < walls.length; i++) if (walls[i]! > high) high = walls[i]!;
  let r = Math.min(Math.max(near, 1e-4), high);
  for (let i = 0; i < 24; i++) {
    flameOf(walls, solidAngle, r as Metres, out);
    const miss = volume - out.volume;
    if (Math.abs(miss) < 1e-4 * volume) break;
    if (miss > 0) low = r;
    else high = r;
    const next = out.front > 0 ? r + miss / out.front : high;
    r = next > low && next < high ? next : (low + high) / 2;
    if (high - low < 1e-7) break;
  }
  return out;
}
