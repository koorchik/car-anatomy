// Where the valves of a cylinder stand in the pent roof, and the ports behind them: shared by the metal of the cylinder's
// model and by the dots of the charge, which must come out where the ports are drawn.
//
// Frame of the deck, scene units: y up from the deck, z along the ridge, x across it, the intake on the left (x < 0).

import type { Chamber } from '../../combustion/chamber.ts';
import type { Cylinder, ValveSet } from '../../combustion/cylinder.ts';
import { UNITS } from './scale.ts';

/** Between two valve heads, m. */
const BETWEEN = 0.0015;
/** Two valves and a plug beside them: how far the valves stand back from it, of the bore. */
const ASIDE = 0.07;
/** The same with a diesel's injector on the bore's axis: two valves stand clear of it, four have it between them. */
export const DIESEL_ASIDE = 0.13;
/** The head over the deck and to the bore's side, of the bore. */
export const HEAD = { height: 0.62, side: 0.2 } as const;

export interface ValvePlace {
  /** The seat's centre and the lean of the stem from the bore's axis. */
  x: number;
  y: number;
  z: number;
  lean: number;
  radius: number;
  intake: boolean;
}

/**
 * Where the valves of one side stand in the roof: their seats on its plane, side by side along the ridge. A head that
 * would leave the bore is drawn a little smaller.
 */
function placeSide(set: ValveSet, side: -1 | 1, ch: Chamber, aside: number): ValvePlace[] {
  const slope = ch.ridge / ch.radius;
  const lean = Math.atan(slope);
  const places: ValvePlace[] = [];
  let d = set.diameter as number;
  const across = (): number => (d / 2) * Math.cos(lean) + BETWEEN / 2;
  const along = (i: number): number => (i - (set.count - 1) / 2) * (d + BETWEEN) - aside * 2 * ch.radius;
  const outmost = (): number => Math.hypot(across(), Math.max(Math.abs(along(0)), Math.abs(along(set.count - 1)))) + d / 2;
  while (outmost() > ch.radius - 0.0004 && d > 0.004) d *= 0.985;
  for (let i = 0; i < set.count; i++) {
    const x = side * across();
    places.push({ x: x * UNITS, y: (ch.ridge - slope * Math.abs(x)) * UNITS, z: along(i) * UNITS, lean: -side * lean, radius: (d / 2) * UNITS, intake: side < 0 });
  }
  return places;
}

/** `aside` is how far two valves stand back from the bore's middle, of the bore; four stand round it. */
export function placeValves(cylinder: Cylinder, ch: Chamber, aside: number = ASIDE): ValvePlace[] {
  const two = cylinder.intake.count + cylinder.exhaust.count === 2;
  const back = two && (ch.plugOffset > 0 || aside !== ASIDE) ? aside : 0;
  return [...placeSide(cylinder.intake, -1, ch, back), ...placeSide(cylinder.exhaust, 1, ch, back)];
}

/** Two sides of a port in the plane through its valve's stem, each a cubic Bézier from the seat out to the head's side. */
export interface Port {
  outer: readonly [Point, Point, Point, Point];
  inner: readonly [Point, Point, Point, Point];
}
type Point = readonly [x: number, y: number];

/** A valve's port in a head whose sides stand at ±half and whose top is `height` over the deck. */
export function portOf(v: ValvePlace, half: number, height: number): Port {
  const side = v.x < 0 ? -1 : 1;
  const w = v.radius * 0.9;
  const sin = Math.sin(Math.abs(v.lean));
  const cos = Math.cos(v.lean);
  // `a` runs outwards along the seat's plane, `u` up along the stem.
  const at = (a: number, u: number): Point => [v.x + side * (cos * a + sin * u), v.y - sin * a + cos * u];
  const end = side * half * 0.94;
  const top = height * 0.74;
  const low = height * 0.4;
  return {
    outer: [at(w, 0), at(w, height * 0.16), [end * 0.86, low], [end, low]],
    inner: [at(-w, 0), at(-w, height * 0.52), [end * 0.62, top], [end, top]],
  };
}

/** A coordinate of a Bézier at t. */
export function bezier(p: readonly [Point, Point, Point, Point], axis: 0 | 1, t: number): number {
  const s = 1 - t;
  return s * s * s * p[0][axis] + 3 * s * s * t * p[1][axis] + 3 * s * t * t * p[2][axis] + t * t * t * p[3][axis];
}
