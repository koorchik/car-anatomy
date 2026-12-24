// The lap with weight transfer (level L2, stage P10-core). The point lap of the oil page (simulateLap without options)
// asks every wheel for the same μ·F_z; a real axle loses grip when its load moves to one wheel, because a tyre's peak
// force grows slower than its load (the Magic Formula's PDY2, PDX2). Here a chassis turns the lap's accelerations into
// four wheel loads, and the fitted tyre (tyreAt, the same fit as the friction circles: its nominal load the car's mean
// static load per wheel, its peaks there such that the whole car holds the lap's μ on a skidpad and braking straight,
// lapFitted) turns those into each axle's peak forces. simulateLap takes the
// result as a GripModel, so the speed profile, the time and the accelerations the oil and the chassis see all come from
// the same limit.
//
// Wheel loads at a state (v, a_x, a_y, n), FL FR RL RR, a_y > 0 a left turn (the right wheels outer), n the normal
// acceleration (g, the road's vertical curvature and downforce per kilogram):
//   - each axle's static share of m·n (frontShare);
//   - longitudinal transfer (m·a_x·h + F_aero·h_a)/L taken off the front: inertia at the centre of mass, drag at the
//     height it acts at; anti-geometry changes how the load is carried, not how much;
//   - lateral transfer T_k = transferPerAy_k·a_y on axle k, half the difference of its wheel loads: from the chassis'
//     roll model (statics.ts, Milliken's three terms) when the car has one, otherwise the record's total m·h·a_y split
//     by the OptimumG baseline (front share of the roll stiffness = static front weight share + 5 %), an estimate.
// What each axle must make, by the rules of the chassis' prescribed mode (docs/suspension-model.md):
//   - side force m·a_y·share_k, share_k the axle's static weight share (a steady turn has no yaw acceleration);
//   - along the road the lap's tyre force m·a_x + road load: driving on the driven axles, braking on all, each shared
//     between axles and wheels by the grip they have (ABS and EBD on the brakes; on driven axles a differential that
//     sends torque where the grip is, so an open differential's inner-wheel limit is not modelled);
//   - each axle on its own friction ellipse, the sum of its wheels' peaks D_x and D_y.
// No DOM, no three.js, no text (src/suspension/ rules).

import type { Chassis } from './chassis.ts';
import { rollModel } from './statics.ts';
import { AERO_HEIGHT_ESTIMATE_M } from './wheel-forces.ts';
import { fitTyre, sizeFactors } from '../tyres/size.ts';
import {
  BarGauge, G, Metres, Newtons, NewtonS2PerM2, NewtonSecondsPerMetre, type FrictionCoefficient, type Kilograms, type MetresPerS, type MetresPerS2,
  type Radians,
} from '../shared/units.ts';
import { onBothAxles, type AxleSizes, type AxleTyres } from '../vehicle/car-tyre.ts';
import { cgHeightM, type CarBody } from '../vehicle/car.ts';
import { newGripLimit, simulateLap, type AxleGripModel, type GripLimit, type LapLevel, type LapTrace } from '../vehicle/lap.ts';
import { drivingMassKg } from '../vehicle/mass.ts';
import type { Powertrain } from '../vehicle/powertrain.ts';
import { aeroDragN, roadLoadCoeffs, roadLoadN, type RoadLoadCoeffs } from '../vehicle/road-load.ts';
import type { Track } from '../vehicle/track.ts';
import { lateralPeakN, longitudinalPeakN, tyreAt, type Tyre } from '../vehicle/tyre.ts';
import { BRAKING_OVER_CORNERING, tyreVertical } from '../vehicle/tyre-data.ts';
import { FILE_SIZE, loadRatio, type TyreDims } from '../vehicle/tyre-rating.ts';
import { parseTyreSize } from '../vehicle/tyre-size.ts';
import { TYRES, type TyreId, type TyreSpec, type VehicleSpec } from '../vehicle/vehicle.ts';

/** The level of the lap this module computes (src/vehicle/lap.ts, LapLevel): the site's canonical lap since stage C3a. */
export const TRANSFER_LAP_LEVEL: LapLevel = 'L2';

/**
 * How much more of the lateral load transfer the front takes than its share of the weight, when the car has no chassis
 * data: the OptimumG «magic number» baseline (static front weight share + 5 %), defined on roll stiffness and meant for
 * race cars (docs/suspension-research/tire_vehicle_dynamics.md, [V]). An estimate.
 * @source suspension/front-transfer-share
 */
export const ESTIMATED_FRONT_TRANSFER_EXTRA = 0.05;

/** What the lap needs of a chassis to load its wheels. Forces in N, lengths in m. */
export interface GripChassis {
  /** With the driver: the lap's mass. */
  massKg: Kilograms;
  /** Static share of the weight on the front axle; also its share of the side force in a steady turn. */
  frontShare: number;
  cgHeightM: Metres;
  wheelbaseM: Metres;
  /** Between the contact points, front and rear. */
  tracks: readonly [Metres, Metres];
  /** Each axle's lateral load transfer per m/s² of lateral acceleration, N: half the difference of its wheel loads. */
  transferPerAy: readonly [number, number];
  /** Where it comes from: the chassis' roll model, or the record and ESTIMATED_FRONT_TRANSFER_EXTRA. */
  transferFrom: 'roll-model' | 'estimate';
  /** Height the drag acts at. */
  aeroHeightM: Metres;
  roadLoad: RoadLoadCoeffs;
  /** Which axles drive, front and rear. */
  driven: readonly [boolean, boolean];
  /** The lap's μ (TyreSpec.mu): what this chassis holds on a steady skidpad and braking straight, in g (lapFitted). */
  mu: FrictionCoefficient;
  /**
   * The front and the rear tyres. A car as made rides on one tyre, fitted to the mean static wheel load, its peaks there
   * raised over the lap's μ so that the whole car holds the lap's μ on a steady skidpad and braking straight
   * (lapFitted); a build that changes the size or the weight keeps those peaks and moves the load (refitted), and
   * tyres of another size put on an axle read their friction at the load of their width (onSizes).
   */
  tyres: AxleTyres;
}

/** The lap's tyre fitted to a car of mass `massKg`: nominal load m·g/4, peaks across and along at that load (tyreAt). */
const fittedTyre = (id: TyreId, massKg: number, across: number, along: number): Tyre => tyreAt(id, ((massKg * G) / 4) as Newtons, across as FrictionCoefficient, along as FrictionCoefficient);

/** Bisection steps for the skidpad and the braking, and the secant steps of the tyre's peaks that give them.
 *  @source suspension/numerics */
const FIT_BISECTION = 40;
/** @source suspension/numerics */
const FIT_STEPS = 20;

/** The largest a ≤ 4g with a ≤ held(a), by bisection: the fixed point of a limit that falls as the loads it moves grow. */
function heldFixedPoint(held: (a: number) => number): number {
  let lo = 0;
  let hi = 4 * G;
  for (let k = 0; k < FIT_BISECTION; k++) {
    const mid = (lo + hi) / 2;
    if (mid <= held(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** The steady skidpad of a grip chassis, m/s²: the largest a_y it holds with no force along the road, on the level, standing still. */
function skidpadOf(gc: GripChassis): number {
  const model = gripModel(gc);
  const lim = newGripLimit();
  return heldFixedPoint((ay) => {
    model.limit(0 as MetresPerS, 0 as MetresPerS2, ay as MetresPerS2, G, lim);
    return lim.ayMax;
  });
}

/** Its straight-line braking, m/s²: the largest deceleration with no force across, standing still (no drag). */
function brakingOf(gc: GripChassis): number {
  const model = gripModel(gc);
  const lim = newGripLimit();
  return heldFixedPoint((a) => {
    model.limit(0 as MetresPerS, -a as MetresPerS2, 0 as MetresPerS2, G, lim);
    return lim.brakeMax;
  });
}

/**
 * A grip chassis' steady skidpad and straight-line braking, m/s², each at the wheel loads of that very state. The first
 * depends only on the tyre's peak across, the second only on its peak along the road.
 * @source suspension/lap-transfer
 */
export const steadyLimits = (gc: GripChassis): { skidpad: MetresPerS2; braking: MetresPerS2 } => ({ skidpad: skidpadOf(gc) as MetresPerS2, braking: brakingOf(gc) as MetresPerS2 });

/** The peak at which `held(peak)` is `target`: a secant on the logarithms, from the peak `start` and 10 % above it.
 *  @source suspension/lap-transfer */
function fitPeak(start: number, target: number, held: (peak: number) => number): number {
  let x0 = Math.log(start);
  let f0 = Math.log(held(start)) - Math.log(target);
  let x1 = x0 - f0;
  for (let k = 0; k < FIT_STEPS; k++) {
    const f1 = Math.log(held(Math.exp(x1))) - Math.log(target);
    if (Math.abs(f1) < 1e-10 || f1 === f0) break;
    const x2 = x1 - (f1 * (x1 - x0)) / (f1 - f0);
    x0 = x1;
    f0 = f1;
    x1 = x2;
  }
  return Math.exp(x1);
}

/**
 * What the lap's μ means (decided at stage C3a, docs/vehicle-model.md): what the whole car holds on a steady skidpad and
 * braking straight. The μ of each tyre choice comes from tests of whole cars, which already include the weight
 * transfer; a tyre whose peak at the mean wheel load were that μ would count the transfer twice, and the L2 car would
 * hold some 10 % less than the skidpads it is taken from, on the slicks (whose load sensitivity is illustrative) 25–30 %.
 * So the tyre's peaks across and along are raised, by one rule for every car, until the car's own skidpad and braking
 * are μ·g. The friction circles at rest are that much larger than μ·F_z, and the transfer costs or gives the lap only
 * what it does beyond those two steady states: one axle at its limit before the other, the load on the driven wheels,
 * braking and driving in a turn.
 */
function lapFitted(gc: Omit<GripChassis, 'tyres'>, tyre: TyreSpec, braking = 1): GripChassis {
  const target = tyre.mu * G;
  const at = (across: number, along: number): GripChassis => ({ ...gc, tyres: onBothAxles(fittedTyre(tyre.id, gc.massKg, across, along)) });
  const across = fitPeak(tyre.mu, target, (p) => skidpadOf(at(p, tyre.mu)));
  const along = fitPeak(tyre.mu, target * braking, (p) => brakingOf(at(tyre.mu, p)));
  return at(across, along);
}

/**
 * The lap's rule (lapFitted) on one typical car, a front-engined saloon of the site's records (55/45, the centre of mass
 * at its estimate, 1500 kg, the transfer split by the baseline): the peaks across and along its tyre gets. The models
 * whose limit must move with the design (the designer's estimate, the free car) take these peaks for every car
 * (src/vehicle/car-tyre.ts) instead of a fit of their own, which would hand every design the same μ whatever its bars.
 * Braking they hold more than the lap: what a measured tyre has along the road over what it has across it
 * (BRAKING_OVER_CORNERING).
 * @source suspension/lap-transfer
 */
export function typicalPeaks(tyre: TyreSpec): { across: number; along: number } {
  const massKg = 1500;
  const cgHeight = 0.52;
  const track = 1.55;
  const front = 0.55 + ESTIMATED_FRONT_TRANSFER_EXTRA;
  const set = lapFitted({
    massKg: massKg as Kilograms,
    frontShare: 0.55,
    cgHeightM: cgHeight as Metres,
    wheelbaseM: Metres(2.65),
    tracks: [track as Metres, track as Metres],
    transferPerAy: [(front * massKg * cgHeight) / track, ((1 - front) * massKg * cgHeight) / track],
    transferFrom: 'estimate',
    aeroHeightM: AERO_HEIGHT_ESTIMATE_M as Metres,
    roadLoad: { a: Newtons(0), b: NewtonSecondsPerMetre(0), c: NewtonS2PerM2(0), aeroC: NewtonS2PerM2(0), massKg: massKg as Kilograms },
    driven: [true, true],
    mu: tyre.mu,
  }, tyre, BRAKING_OVER_CORNERING[tyre.id]).tyres[0].set;
  return { across: set.PDY1 * set.LMUY, along: set.PDX1 * set.LMUX };
}

/**
 * A car from its shared record alone: mass, centre of mass, wheelbase and tracks from the record (the centre of mass
 * height its estimate where the record has none), the lateral transfer split by the estimated baseline, the drag at
 * the estimated height. The same mass and road load as vehicleSpec(car), so the lap's two levels drive one car. `made`
 * is the car as its maker built it when `car` is a changed copy of it (the car builder's). `sizes` puts tyres of other
 * sizes on the axles in place of the record's own, the lap's fit kept (onSizes).
 * @source suspension/lap-transfer
 */
export function gripChassisFor(car: CarBody, tyre: TyreSpec = TYRES[car.tyre.id], made: CarBody = car, sizes?: AxleSizes): GripChassis {
  if (sizes) return onSizes(gripChassisFor(car, tyre, made), [parseTyreSize(car.tyre.size), parseTyreSize(car.tyre.sizeRear ?? car.tyre.size)], sizes);
  if (made !== car) return refitted(car, tyre, made);
  const m = drivingMassKg(car);
  const h = cgHeightM(car);
  const fs = car.body.frontShare;
  const tracks = [car.body.trackFrontM, car.body.trackRearM] as const;
  const front = Math.min(0.95, fs + ESTIMATED_FRONT_TRANSFER_EXTRA);
  return lapFitted({
    massKg: m,
    frontShare: fs,
    cgHeightM: h,
    wheelbaseM: car.body.wheelbaseM,
    tracks,
    // Σ T_k·t_k = m·h·a_y: the whole car's overturning moment, split between the axles.
    transferPerAy: [(front * m * h) / tracks[0], ((1 - front) * m * h) / tracks[1]],
    transferFrom: 'estimate',
    aeroHeightM: AERO_HEIGHT_ESTIMATE_M as Metres,
    roadLoad: roadLoadCoeffs(car),
    driven: [car.drive !== 'rwd', car.drive !== 'fwd'],
    mu: tyre.mu,
  }, tyre);
}

/**
 * A changed copy of a car on the tyres of the car as made. A fresh fit would hand every build the same μ, whatever the
 * visitor put on it: here the tyre keeps the peaks the lap fitted to the car as made, and its nominal load follows only
 * the size of each axle's tyres (tyre-rating.ts). So wider tyres carry the car nearer the easy end of their curve, more
 * weight takes it the other way, and a wider pair on one axle moves the balance.
 */
function refitted(car: CarBody, tyre: TyreSpec, made: CarBody): GripChassis {
  const [stock] = gripChassisFor(made, tyre).tyres;
  const sizes = (c: CarBody): readonly [string, string] => [c.tyre.size, c.tyre.sizeRear ?? c.tyre.size];
  const at = (k: 0 | 1): Tyre => {
    const ratio = loadRatio(parseTyreSize(sizes(car)[k]), parseTyreSize(sizes(made)[k]));
    return ratio === 1 ? stock : tyreAt(tyre.id, (stock.wheelLoadN * ratio) as Newtons, (stock.set.PDY1 * stock.set.LMUY) as FrictionCoefficient, (stock.set.PDX1 * stock.set.LMUX) as FrictionCoefficient);
  };
  return { ...gripChassisFor(car, tyre), tyres: [at(0), at(1)] };
}

const slippery = (tyre: Tyre, share: number): Tyre => ({ ...tyre, set: { ...tyre.set, LMUX: tyre.set.LMUX * share, LMUY: tyre.set.LMUY * share } });

/**
 * The same tyres on a road with a share of their dry friction (SURFACE_MU, or surfaceShare of a type), as every peak of
 * the shared model takes it. The rear axle's own share is for standing water, which lifts a wider tyre earlier.
 */
export const onSurface = (grip: GripChassis, share: number, rearShare = share): GripChassis => ({
  ...grip,
  tyres: [slippery(grip.tyres[0], share), slippery(grip.tyres[1], rearShare)],
});

/**
 * Tyres of other sizes on a fitted chassis, null for an axle that keeps its own. The zero is the car's `factory` sizes,
 * front and rear apart: the lap's μ was measured on whole cars on their own widths, so the fit has them in it. Pressure
 * moves no peak (src/tyres/size.ts), and the lap reads nothing but peaks, so it has no place here.
 */
function onSizes(gc: GripChassis, factory: readonly [TyreDims, TyreDims], sizes: AxleSizes): GripChassis {
  const at = (k: 0 | 1): Tyre => {
    const [size, own] = [sizes[k], gc.tyres[k]];
    const bar = BarGauge(tyreVertical(own.id).nominalBar);
    return size ? fitTyre(own, sizeFactors(size, factory[k], bar, bar)) : own;
  };
  return { ...gc, tyres: [at(0), at(1)] };
}

/**
 * A chassis of the suspension section: its own roll model splits the transfer, its own drag height and road load.
 * `sizes` as for gripChassisFor, in place of the sizes the chassis names (an axle that names none rides on the tyre
 * file's own).
 */
export function gripChassisOf(chassis: Chassis, tyre: TyreSpec = TYRES[chassis.spec.tyre], sizes?: AxleSizes): GripChassis {
  if (sizes) {
    const file = FILE_SIZE[tyreVertical(chassis.spec.tyre).file];
    return onSizes(gripChassisOf(chassis, tyre), [chassis.spec.front.tyreSize ?? file, chassis.spec.rear.tyreSize ?? file], sizes);
  }
  const roll = rollModel(chassis);
  const lon = chassis.spec.longitudinal;
  return lapFitted({
    massKg: chassis.massKg,
    frontShare: chassis.lateralShare[0],
    cgHeightM: chassis.cgHeightM,
    wheelbaseM: chassis.wheelbaseM,
    tracks: [chassis.tracks[0], chassis.tracks[1]],
    transferPerAy: [roll.transferPerAy[0].total, roll.transferPerAy[1].total],
    transferFrom: 'roll-model',
    aeroHeightM: lon.aeroHeightM,
    roadLoad: lon.roadLoad,
    driven: [chassis.spec.front.axle.driven, chassis.spec.rear.axle.driven],
    mu: tyre.mu,
  }, tyre);
}

/**
 * Wheel loads FL, FR, RL, RR at speed `v`, accelerations `ax`, `ay` and normal acceleration `n`, m/s² (see the header),
 * N. A wheel the transfer would pull below zero carries nothing and its axle's other wheel all of the axle's load; the
 * rest of that axle's share of the overturning moment goes to the other axle (the body is stiff in torsion), so the
 * whole car's moment holds until both inner wheels are off the ground.
 * @source suspension/lap-transfer
 */
export function wheelLoads(gc: GripChassis, v: MetresPerS, ax: MetresPerS2, ay: MetresPerS2, n: number, out: number[]): void {
  const m = gc.massKg;
  const off = (m * ax * gc.cgHeightM + aeroDragN(gc.roadLoad, v) * gc.aeroHeightM) / gc.wheelbaseM;
  const half0 = Math.max(0, m * n * gc.frontShare - off) / 2;
  const half1 = Math.max(0, m * n * (1 - gc.frontShare) + off) / 2;
  const t0 = gc.tracks[0];
  const t1 = gc.tracks[1];
  let tr0 = gc.transferPerAy[0] * ay;
  let tr1 = gc.transferPerAy[1] * ay;
  // Moment one axle cannot carry, N·m, handed to the other one.
  const spill0 = Math.max(0, Math.abs(tr0) - half0) * t0;
  const spill1 = Math.max(0, Math.abs(tr1) - half1) * t1;
  tr0 += (Math.sign(ay) * spill1) / t0;
  tr1 += (Math.sign(ay) * spill0) / t1;
  tr0 = Math.max(-half0, Math.min(half0, tr0));
  tr1 = Math.max(-half1, Math.min(half1, tr1));
  out[0] = half0 - tr0;
  out[1] = half0 + tr0;
  out[2] = half1 - tr1;
  out[3] = half1 + tr1;
}

/** Each axle's peak forces at one state, N, and the wheel loads they come from. */
export interface AxleGrip {
  fz: Newtons[];
  /** Sum of the axle's two peak side forces D_y and peak forces along the road D_x, front and rear. */
  lateralN: [Newtons, Newtons];
  longitudinalN: [Newtons, Newtons];
}

export const newAxleGrip = (): AxleGrip => ({ fz: [0 as Newtons, 0 as Newtons, 0 as Newtons, 0 as Newtons], lateralN: [0 as Newtons, 0 as Newtons], longitudinalN: [0 as Newtons, 0 as Newtons] });

/**
 * The largest force each axle can make at speed `v` and accelerations `ax`, `ay` (normal acceleration `n`, g by
 * default), with the weight transfer of that state and the load sensitivity of the fitted tyre. At rest its sum is
 * μ·m·g less the tyre's convexity (the front and rear wheels carry other loads than the one the tyre is fitted to).
 * @source suspension/lap-transfer
 */
export function axleGripLimit(gc: GripChassis, v: MetresPerS, ax: MetresPerS2, ay: MetresPerS2, n: number = G, out: AxleGrip = newAxleGrip()): AxleGrip {
  const fz = out.fz;
  wheelLoads(gc, v, ax, ay, n, fz);
  return peaksAt(gc, out);
}

const OWN_FRICTION = [1, 1] as const;

/** Each axle's peak forces at the wheel loads already in `out`, the axles' friction at a share of the tyres' own. */
function peaksAt(gc: GripChassis, out: AxleGrip, friction: readonly [number, number] = OWN_FRICTION): AxleGrip {
  const fz = out.fz;
  for (let k = 0; k < 2; k++) {
    const p = gc.tyres[k as 0 | 1].set;
    const mu = friction[k]!;
    out.lateralN[k] = (lateralPeakN(p, fz[2 * k]!, 0, mu) + lateralPeakN(p, fz[2 * k + 1]!, 0, mu)) as Newtons;
    out.longitudinalN[k] = (longitudinalPeakN(p, fz[2 * k]!, 0, mu) + longitudinalPeakN(p, fz[2 * k + 1]!, 0, mu)) as Newtons;
  }
  return out;
}

/** The lap's grip limit from a chassis (src/vehicle/lap.ts, GripModel). @source suspension/lap-transfer */
export function gripModel(gc: GripChassis): AxleGripModel {
  const g = newAxleGrip();
  const m = gc.massKg;
  const friction: [number, number] = [1, 1];
  return {
    friction(front: number, rear: number): void {
      friction[0] = front;
      friction[1] = rear;
    },
    limit(v: number, ax: number, ay: number, n: number, out: GripLimit): void {
      wheelLoads(gc, v as MetresPerS, ax as MetresPerS2, ay as MetresPerS2, n, g.fz);
      peaksAt(gc, g, friction);
      let ayMax = Infinity;
      let brake = 0;
      let drive = 0;
      let overfull = false;
      for (let k = 0; k < 2; k++) {
        const share = k === 0 ? gc.frontShare : 1 - gc.frontShare;
        const dy = g.lateralN[k]!;
        ayMax = Math.min(ayMax, dy / (m * share));
        const lat = dy > 0 ? (m * Math.abs(ay) * share) / dy : Infinity;
        if (lat > 1) {
          overfull = true;
          continue;
        }
        const left = g.longitudinalN[k]! * Math.sqrt(1 - lat * lat);
        brake += left;
        if (gc.driven[k]) drive += left;
      }
      out.ayMax = ayMax as MetresPerS2;
      // An axle past its peak across has no state to brake or drive from: the lap must not get there.
      out.brakeMax = (overfull ? 0 : brake / m) as MetresPerS2;
      out.driveMax = (overfull ? 0 : drive / m) as MetresPerS2;
    },
  };
}

/** How much of its friction ellipse each axle uses at one state of a lap, and the force each must make. */
export interface AxleUsage {
  fz: Newtons[];
  /** Side force and force along the road each axle makes, N (positive: left, forward). */
  fy: [Newtons, Newtons];
  fx: [Newtons, Newtons];
  /** √((F_x/D_x)² + (F_y/D_y)²) of each axle, front and rear: 1 on its friction ellipse. */
  usage: [number, number];
  /** The larger of the two: the limiting axle's. */
  worst: number;
}

export const newAxleUsage = (): AxleUsage => ({ fz: [0 as Newtons, 0 as Newtons, 0 as Newtons, 0 as Newtons], fy: [0 as Newtons, 0 as Newtons], fx: [0 as Newtons, 0 as Newtons], usage: [0, 0], worst: 0 });

/** Force along the road the axles that take part make at a common usage u: Σ D_x·√(u² − lat²) over them, N. */
function alongAt(g: AxleGrip, u: number, lat0: number, lat1: number, takes0: boolean, takes1: boolean): number {
  let s = 0;
  if (takes0 && u > lat0) s += g.longitudinalN[0] * Math.sqrt(u * u - lat0 * lat0);
  if (takes1 && u > lat1) s += g.longitudinalN[1] * Math.sqrt(u * u - lat1 * lat1);
  return s;
}

const usageGrip = newAxleGrip();

/**
 * What a lap asks of each axle at speed `v`, accelerations `ax`, `ay` and normal acceleration `n`, by the rules of the
 * header: the side force by the axles' weight shares, the force along the road (m·a_x plus the road load) on the
 * driven axles or, braking, on all of them, shared so that the largest usage is the least that serves: the axles that
 * take part fill up to one common usage, and an axle already past it across makes nothing along. A point lap asks
 * more than the tyres have in its limit corners; an L2 lap never. Allocates nothing.
 */
export function axleUsage(gc: GripChassis, v: MetresPerS, ax: MetresPerS2, ay: MetresPerS2, n: number = G, out: AxleUsage = newAxleUsage()): AxleUsage {
  return usageOfGrip(gc, axleGripLimit(gc, v, ax, ay, n, usageGrip), v, ax, ay, out);
}

/**
 * The same as axleUsage, with the wheel loads given (FL, FR, RL, RR, N) instead of the quasi-static ones: what the lap's
 * state asks of each axle at the loads a dynamic chassis has at that moment (the car's lap replay, lap-replay.ts).
 * Allocates nothing.
 * @source suspension/lap-transfer
 */
export function axleUsageAtLoads(gc: GripChassis, fz: ArrayLike<number>, v: MetresPerS, ax: MetresPerS2, ay: MetresPerS2, out: AxleUsage = newAxleUsage()): AxleUsage {
  const g = usageGrip;
  for (let i = 0; i < 4; i++) g.fz[i] = Math.max(0, fz[i]!) as Newtons;
  return usageOfGrip(gc, peaksAt(gc, g), v, ax, ay, out);
}

/** What the state asks of each axle with these peak forces (axleUsage's rules). */
function usageOfGrip(gc: GripChassis, g: AxleGrip, v: MetresPerS, ax: MetresPerS2, ay: MetresPerS2, out: AxleUsage): AxleUsage {
  const m = gc.massKg;
  for (let i = 0; i < 4; i++) out.fz[i] = g.fz[i]!;
  out.fy[0] = (m * ay * gc.frontShare) as Newtons;
  out.fy[1] = (m * ay * (1 - gc.frontShare)) as Newtons;
  const lat0 = g.lateralN[0] > 0 ? Math.abs(out.fy[0]) / g.lateralN[0] : Infinity;
  const lat1 = g.lateralN[1] > 0 ? Math.abs(out.fy[1]) / g.lateralN[1] : Infinity;
  const force = m * ax + roadLoadN(gc.roadLoad, v, 0 as Radians);
  const takes0 = force < 0 || gc.driven[0];
  const takes1 = force < 0 || gc.driven[1];
  const need = Math.abs(force);
  // The lowest usage at which a taking axle starts to make force along the road.
  let lo = Math.min(takes0 ? lat0 : Infinity, takes1 ? lat1 : Infinity);
  let u = lo;
  if (need > 0 && Number.isFinite(lo)) {
    let hi = Math.max(lo, 1e-3) * 2;
    for (let k = 0; k < 60 && alongAt(g, hi, lat0, lat1, takes0, takes1) < need; k++) hi *= 2;
    for (let k = 0; k < 60; k++) {
      const mid = (lo + hi) / 2;
      if (alongAt(g, mid, lat0, lat1, takes0, takes1) >= need) hi = mid;
      else lo = mid;
    }
    u = hi;
  }
  const total = need > 0 ? Math.max(need, alongAt(g, u, lat0, lat1, takes0, takes1)) : 1;
  for (let k = 0; k < 2; k++) {
    const lat = k === 0 ? lat0 : lat1;
    const takes = k === 0 ? takes0 : takes1;
    const part = need > 0 && takes && u > lat ? g.longitudinalN[k]! * Math.sqrt(u * u - lat * lat) : 0;
    out.fx[k] = ((Math.sign(force) * part * need) / total) as Newtons;
    out.usage[k] = part > 0 ? Math.sqrt((out.fx[k]! / g.longitudinalN[k]!) ** 2 + lat * lat) : lat;
  }
  out.worst = Math.max(out.usage[0], out.usage[1]);
  return out;
}

/** The limiting axle's usage at every sample of a trace (normal acceleration g plus the trace's vertical one). */
export function traceUsage(gc: GripChassis, trace: LapTrace): Float32Array {
  const n = trace.t.length;
  const out = new Float32Array(n);
  const u = newAxleUsage();
  for (let i = 0; i < n; i++) {
    axleUsage(gc, trace.v[i]! as MetresPerS, trace.ax[i]! as MetresPerS2, trace.ay[i]! as MetresPerS2, G + trace.av[i]!, u);
    out[i] = u.worst;
  }
  return out;
}

/**
 * The lap with weight transfer: simulateLap with this chassis' grip model, on the same car, tyre and powertrain. The
 * chassis must be built for this tyre and this mass, or the trace would carry one tyre's label and another's grip.
 */
export function transferLap(track: Track, car: VehicleSpec, tyre: TyreSpec, pt: Powertrain, gc: GripChassis): LapTrace {
  if (gc.tyres[0].id !== tyre.id || gc.mu !== tyre.mu) throw new Error(`Grip chassis is fitted to ${gc.tyres[0].id} (μ ${gc.mu}), the lap runs on ${tyre.id} (μ ${tyre.mu})`);
  if (Math.abs(gc.massKg - car.massKg) > 1e-6 * car.massKg) throw new Error(`Grip chassis weighs ${gc.massKg} kg, the lap's car ${car.massKg} kg`);
  return simulateLap(track, car, tyre, pt, { grip: gripModel(gc) });
}
