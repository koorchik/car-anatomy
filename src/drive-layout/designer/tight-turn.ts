// What two tied axles do to each other in a tight turn, without running it (stage V9a): the steady state of the K2 run
// of the same name (TIGHT_TURN_RUN in k2-runs.ts: the middle of the rear axle on 6 m at 8 km/h), out of a balance of
// forces instead of a car settling on its circle for nine seconds.
//
// The four wheels' ways are the geometry's. The axles turn at the one speed that the balance along the car sets, or as far
// apart as a slipping clutch lets them, the front tyres' drag taken at the front axle's longer way (their power, not their
// force, is what the rear ones make up):
//   F_rear + a·F_front = rolling resistance + the front tyres' sideways slip · their force,   a = √(1 + (L/R)²).
// An open axle gives both its wheels the same force; one that locks leaves them apart by what its lock holds. The front
// wheels point one way, so on two circles they slip sideways by different angles, and the steering is what holds the car
// on its circle against the drag. The tyre is the model's own at this speed (stepTyre at its steady state): between the
// Magic Formula and the carcass spring of a crawling wheel.
//
// What joins the axles sets how their wheels turn against each other, `frontPerRear`: a dog leaves them what their gears
// make of it, and a clutch that slips lets the front ones go some of the way to rolling freely, which is `a`. No DOM, no text.

import { type Kilograms, type Metres, MetresPerS, Newtons, Radians, SlipRatio } from '../../shared/units.ts';
import { G } from '../../vehicle/constants.ts';
import { lateralPeakN, longitudinalPeakN, LOW_SPEED_MS, lowSpeedShare, mfEval, newMfForces, type Tyre } from '../../vehicle/tyre.ts';
import { axleSpeedRatio } from '../windup.ts';

export interface TightTurnAxle {
  trackM: Metres;
  /** What the device between the wheels holds of the axle's torque, and at rest, N at the tyres. */
  lock: number;
  preloadN: Newtons;
}

export interface TightTurnCar {
  massKg: Kilograms;
  frontShare: number;
  cgHeightM: Metres;
  wheelbaseM: Metres;
  rollingN: Newtons;
  tyre: Tyre;
  front: TightTurnAxle;
  rear: TightTurnAxle;
}

/** The forces of the two axles at their tyres along the wheels, N: the front one drags, the rear one pushes; and the steering. */
export interface TightTurn {
  frontN: Newtons;
  rearN: Newtons;
  /** The angle the front wheels are held at, rad. */
  steerRad: Radians;
}

/** One wheel on its way: its speed along its heading, its load, and what of the tyre does not change with its slip. */
interface Wheel {
  v: MetresPerS;
  fz: Newtons;
  /** The way of its road off the car's axis, rad, and the slip angle the steering gives it. */
  heading: Radians;
  dx: number;
  dy: number;
  kx: number;
  ky: number;
  crawl: number;
  alpha: Radians;
  fx: Newtons;
  fy: Newtons;
}

const mf = newMfForces();

/** Steady force of a wheel whose tyre runs at the surface speed `u`, m/s. */
function push(w: Wheel, tyre: Tyre, mu: number, u: number): number {
  const kappa = u / w.v - 1;
  mfEval(tyre.set, SlipRatio(kappa), w.alpha, Radians(0), w.fz, mu, mf, lowSpeedShare(w.v));
  let sx = w.kx * kappa;
  let sy = w.ky * Math.tan(w.alpha);
  const ellipse = Math.hypot(sx / w.dx, sy / w.dy);
  if (ellipse > 1) {
    sx /= ellipse;
    sy /= ellipse;
  }
  w.fx = Newtons((1 - w.crawl) * mf.fx + w.crawl * sx);
  w.fy = Newtons((1 - w.crawl) * Math.abs(mf.fy) * Math.sign(w.alpha) + w.crawl * sy);
  return w.fx;
}

/** A root of a rising function between two signs, by the Illinois rule. @source drivetrains/numerics */
function root(f: (x: number) => number, from: number, to: number, tolerance: number): number {
  let [a, b] = [from, to];
  let [fa, fb] = [f(a), f(b)];
  if (fa >= 0) return a;
  if (fb <= 0) return b;
  let side = 0;
  for (let i = 0; i < 40; i++) {
    const x = (a * fb - b * fa) / (fb - fa);
    const fx = f(x);
    if (Math.abs(fx) < tolerance || b - a < 1e-7) return x;
    if (fx > 0) {
      [b, fb] = [x, fx];
      if (side === 1) fa /= 2;
      side = 1;
    } else {
      [a, fa] = [x, fx];
      if (side === -1) fb /= 2;
      side = -1;
    }
  }
  return (a + b) / 2;
}

/**
 * The steady tight turn on a surface of `mu` of dry friction. `frontPerRear` is the surface speed of the front wheels over
 * that of the rear ones, as what joins the axles holds it: 1 for axles tied by gears that suit their tyres.
 * @source drivetrains/designer-turn
 */
export function tightTurn(car: TightTurnCar, mu: number, radiusM: Metres, speedMs: MetresPerS, frontPerRear: number): TightTurn {
  const { tyre, wheelbaseM: L } = car;
  const weight = car.massKg * G;
  const ay = (speedMs * speedMs) / radiusM;
  const a = axleSpeedRatio(L, radiusM);
  const wheel = (axle: TightTurnAxle, share: number, ahead: number, side: number): Wheel => {
    const x = radiusM + (side * axle.trackM) / 2;
    const v = (speedMs * Math.hypot(x, ahead)) / radiusM;
    const fz = (weight * share) / 2 + (side * car.massKg * ay * car.cgHeightM * share) / axle.trackM;
    mfEval(tyre.set, SlipRatio(0), Radians(0), Radians(0), Newtons(fz), 1, mf);
    return {
      v: MetresPerS(v), fz: Newtons(fz), heading: Radians(Math.atan2(ahead, x)), alpha: Radians(0), fx: Newtons(0), fy: Newtons(0),
      dx: longitudinalPeakN(tyre.set, Newtons(fz), 0, mu), dy: lateralPeakN(tyre.set, Newtons(fz), 0, mu),
      kx: mf.kx, ky: Math.abs(mf.ky),
      crawl: v < LOW_SPEED_MS ? 0.5 * (1 + Math.cos((Math.PI * v) / LOW_SPEED_MS)) : 0,
    };
  };
  const pair = (axle: TightTurnAxle, share: number, ahead: number): [Wheel, Wheel] => [wheel(axle, share, ahead, -1), wheel(axle, share, ahead, 1)];
  const front = pair(car.front, car.frontShare, L);
  const rear = pair(car.rear, 1 - car.frontShare, 0);
  /** The axle's force with the middle of it turning its wheels at the surface speed `u`. */
  const axleForce = ([inner, outer]: [Wheel, Wheel], { lock, preloadN }: TightTurnAxle, u: number): number => {
    // The inner wheel's tyre slips forward more: what it gives over the outer one, past what the lock holds.
    const over = (slower: number): number => {
      const i = push(inner, tyre, mu, u - slower);
      const o = push(outer, tyre, mu, u + slower);
      return i - o - lock * Math.abs(i + o) - preloadN;
    };
    if (over(0) > 0) root((s) => -over(s), 0, outer.v - inner.v, 1);
    return inner.fx + outer.fx;
  };
  let steer = Math.atan(L / radiusM);
  let frontN = 0;
  let rearN = 0;
  for (let pass = 0; pass < 8; pass++) {
    for (const w of front) w.alpha = Radians(steer - w.heading);
    root((u) => {
      frontN = axleForce(front, car.front, u * frontPerRear);
      rearN = axleForce(rear, car.rear, u);
      const scrub = front.reduce((s, w) => s + w.fy * Math.sin(w.alpha) * (w.v / speedMs), 0);
      return rearN + a * frontN - car.rollingN - scrub;
    }, 0.7 * speedMs, 1.7 * speedMs, 2);
    // Across the car the front wheels hold their share of the turn, what they lose to their own drag, and the moment of
    // wheels that push unevenly.
    const yaw = ([rear, front] as const).reduce((s, [i, o], k) => s + ((i.fx - o.fx) * (k === 0 ? car.rear.trackM : car.front.trackM * Math.cos(steer))) / 2, 0);
    const need = car.massKg * ay * car.frontShare + yaw / L;
    const has = front.reduce((s, w) => s + w.fy * Math.cos(steer) + w.fx * Math.sin(steer), 0);
    const next = steer + (need - has) / (front.reduce((s, w) => s + w.ky * mu, 0) * 0.6);
    const settled = Math.abs(next - steer) < 2e-4;
    steer = Math.min(1.2, Math.max(0, next));
    if (settled) break;
  }
  return { frontN: Newtons(frontN), rearN: Newtons(rearN), steerRad: Radians(steer) };
}
