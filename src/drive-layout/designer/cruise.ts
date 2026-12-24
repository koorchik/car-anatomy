// What a second axle geared to run ahead costs on a motorway (the designer of the drivetrains plan; stage N2). Its lead is
// a gap in speed that somebody has to take. Discs pressed harder than the tyres pull do not slip at all: the shafts turn as
// one, the second axle pushes the first one back through the road, and the tyres of both make the heat, which grows with
// the square of the lead. Only discs that hold less than that slip, and only then the heat is theirs, torque times slip.
//
// So the balance of the car at a steady speed is solved, with the tyres' own curve at the axles' loads:
//   F1 + F2 = road load,   (1 + κ2) = (1 + κ1)·(1 + lead)·(1 − s),
// s the clutch's slip: none while it holds the torque F2 brings to it, else as much as leaves the torque it holds. The
// pedal, from which a coupling is clamped, is the share of the engine's full force that the road load and these losses ask
// for in the highest gear. tests/drivetrain-designer.test.ts holds it to the whole core. No DOM, no text.

import { type MetresPerS, Newtons, Radians, SlipRatio, Watts } from '../../shared/units.ts';
import { mfEval, newMfForces, type Tyre } from '../../vehicle/tyre.ts';

export interface CruiseCar {
  /** Speed of the car, m/s, and what holds it back, N. */
  v: MetresPerS;
  roadN: Newtons;
  tyre: Tyre;
  /** Weight on the axle that always drives, and on the one behind the clutch, N. */
  loadN: readonly [Newtons, Newtons];
  /** How far the second axle runs ahead of the first with the clutch shut, as a share. */
  lead: number;
  /** The engine's full force at the tyres in the highest gear at this speed, N. */
  fullN: Newtons;
  /** What the clutch holds at the second axle's tyres, N, at a slip (a share of its shaft's speed) and a pedal, 0–1. */
  holdsN(slip: number, pedal: number): Newtons;
}

export interface CruiseLoss {
  /** Heat of the discs, W, and what the tyres lose on top of what the same car without a lead loses in them, W. */
  clutchW: Watts;
  tyreW: Watts;
  /** Both over the power the road load takes. */
  share: number;
  /** The clutch's slip as a share, and the pedal, 0–1. */
  slip: number;
  pedal: number;
}

/** Tyres count to this slip: past their peak, and no lead of the designer's asks for more. @source drivetrains/designer-cruise */
const MOST_SLIP = 0.4;
const mf = newMfForces();

/** Where a function that falls from above zero at `lo` to below it at `hi` crosses it (the Illinois rule). @source drivetrains/numerics */
function crossing(f: (x: number) => number, lo: number, hi: number, tolerance: number): number {
  let [a, b] = [lo, hi];
  let [fa, fb] = [f(a), f(b)];
  if (fa <= 0) return a;
  if (fb >= 0) return b;
  let side = 0;
  for (let i = 0; i < 40; i++) {
    const x = (a * fb - b * fa) / (fb - fa);
    const fx = f(x);
    if (Math.abs(fx) < tolerance || b - a < 1e-7) return x;
    if (fx > 0) {
      [a, fa] = [x, fx];
      if (side === 1) fb /= 2;
      side = 1;
    } else {
      [b, fb] = [x, fx];
      if (side === -1) fa /= 2;
      side = -1;
    }
  }
  return (a + b) / 2;
}

interface Balance {
  clutchW: Watts;
  tyreW: Watts;
  slip: number;
}

/** @source drivetrains/designer-cruise */
function balance(car: CruiseCar, lead: number, pedal: number): Balance {
  const { v, roadN, tyre, loadN } = car;
  const force = (axle: 0 | 1, kappa: number): number => {
    mfEval(tyre.set, SlipRatio(kappa), Radians(0), Radians(0), Newtons(loadN[axle] / 2), 1, mf);
    return 2 * mf.fx;
  };
  let [k1, k2, f2] = [0, 0, 0];
  /** The second axle's force with the clutch slipping by `s`: the first axle brings the rest of the road load. */
  const second = (s: number): number => {
    const way = (1 + lead) * (1 - s);
    k1 = crossing((k) => roadN - force(0, k) - force(1, (1 + k) * way - 1), -MOST_SLIP, MOST_SLIP, 0.02);
    k2 = (1 + k1) * way - 1;
    return (f2 = force(1, k2));
  };
  const tied = second(0);
  let slip = 0;
  if (Math.abs(tied) > car.holdsN(0, pedal)) {
    // The faster side pulls the slower one: the slip has the sign of the torque.
    const sign = Math.sign(tied);
    slip = sign * crossing((s) => sign * second(sign * s) - car.holdsN(s, pedal), 0, MOST_SLIP, 0.2);
    second(slip);
  }
  return { clutchW: Watts(Math.abs(f2 * slip) * v), tyreW: Watts(((roadN - f2) * k1 + f2 * k2) * v), slip };
}

/** @source drivetrains/designer-cruise */
export function cruiseLoss(car: CruiseCar): CruiseLoss {
  const power = car.roadN * car.v;
  const { fullN } = car;
  let out: CruiseLoss = { clutchW: Watts(0), tyreW: Watts(0), share: 0, slip: 0, pedal: Math.min(1, car.roadN / fullN) };
  // The losses ask for more of the pedal, and the pedal clamps the discs harder: three passes settle it.
  for (let pass = 0; pass < 3; pass++) {
    const pedal = Math.min(1, (car.roadN * (1 + out.share)) / fullN);
    const own = balance(car, car.lead, pedal);
    const tyreW = Math.max(0, own.tyreW - balance(car, 0, pedal).tyreW);
    out = { clutchW: own.clutchW, tyreW: Watts(tyreW), share: (own.clutchW + tyreW) / power, slip: own.slip, pedal };
  }
  return out;
}
