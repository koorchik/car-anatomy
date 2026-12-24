// Torque steer of a car with driven front wheels (stage V8a): the force on the steering rack over a launch, moment by
// moment from the equations of Ikeda and Toyoshima (Honda R&D Technical Review, April 2019; docs/research/
// drivetrains.md §5.1). Two moments turn a front wheel about its kingpin axis: the halfshaft's torque bends at the outer
// joint (their equations 1 and 2), and the drive force pulls at the wheel's centre, beside the axis (3). On two equal
// halfshafts with equal torques the two sides cancel. They do not when the joints stand at different angles, or when a
// limited-slip differential gives one side more: while the torque rises the softer halfshaft winds up faster, the side
// gears turn against each other (9), the friction holds the faster one back (10, 11) and the stiffer side gets the
// larger torque.
//
// The axle's total torque and the wheels' travel come from a recorded launch (k2-record.ts), whose own drivetrain has
// two equal halfshafts; how the total is split is worked out here. Quasi-static: the hands hold the rack still, and
// nothing that moves the wheels feeds back into the run.
//
// Ours beside the paper: a locked axle splits by the stiffnesses alone, T·(k_l − k_r)/(k_l + k_r), and no differential
// goes past that; the preload adds a constant friction; on overrun the coast side's bias counts.
//
// Pairs go left, right. Moments and the rack force are positive when they turn the wheels to the left, so a car that
// pulls to the right has a negative force, as in the paper. SI. No DOM, no text.

import { seriesStiffness, shaftTorsion } from '../drivetrain/final-drive.ts';
import { KmPerH, Metres, Millimetres, NewtonMetres, Newtons, RadPerS, Seconds } from '../shared/units.ts';
import type { Vec3 } from '../vehicle/car.ts';
import { carChannel, K2_STRIDE, wheelChannel, type K2Record } from './k2-record.ts';

export type Pair = [number, number];

/** What of a car's front axle the scene needs; src/data/torque-steer-car.ts makes it from the site's records. */
export interface SteerAxle {
  /** Radius the drive force acts on, m: the wheel centre's height. */
  readonly wheelRadiusM: Metres;
  /** From the kingpin axis to the wheel's centre at its height, m, positive with the axis inboard (the paper's ζ_z). */
  readonly kingpinOffsetM: Metres;
  /** Cosine of the axis's tilt from the vertical, caster and inclination together (the paper's cos θ_z). */
  readonly axisCos: number;
  /** How far a wheel steers per metre of rack on centre, rad/m. */
  readonly steerPerRackM: number;
  /** The outer joint, on the wheel's axis: its y at design, m, and its height over the design road by the wheel's travel. */
  readonly outerY: Metres;
  readonly outerZ: { readonly fromM: Metres; readonly stepM: Metres; readonly z: readonly number[] };
  /** The inner joints' height and place along the car, m. */
  readonly innerX: Metres;
  readonly innerZ: Metres;
  /** Where the differential's right output is, y, m: a car with an engine across has it left of the middle. */
  readonly rightOutputY: Metres;
  /** The car's halfshaft. */
  readonly halfshaft: { readonly lengthM: Metres; readonly diameterMm: Millimetres };
  /** Where the steering stands, for the picture alone. */
  readonly picture: SteerPicture;
}

/** The left half of the steering at design, points in the car's front-axle frame, m. */
export interface SteerPicture {
  /** The rack's end, which is the tie rod's inner joint, and the tie rod's joint on the knuckle. */
  readonly rackEnd: Vec3;
  readonly knuckle: Vec3;
  /** The point of the kingpin axis at the height of the wheel's centre, and the axis's direction, up. */
  readonly axisAt: Vec3;
  readonly axisUp: Vec3;
  /** +1 when the rack moving left turns the wheels left, −1 when it turns them right. */
  readonly sign: number;
}

/** What the scene's panel sets. The differential is the page's own setup. */
export interface SteerSetup {
  /** The right halfshaft is as long as the car's left one, behind an intermediate shaft from the differential. */
  readonly intermediate: boolean;
  readonly leftLengthMm: Millimetres;
  readonly leftDiameterMm: Millimetres;
  readonly kingpinOffsetMm: Millimetres;
}
export type SteerNumber = Exclude<keyof SteerSetup, 'intermediate'>;

/** @source drivetrains/panel-ranges */
export const STEER_RANGES: Readonly<Record<SteerNumber, { min: number; max: number; step: number }>> = {
  leftLengthMm: { min: 240, max: 400, step: 10 },
  leftDiameterMm: { min: 18, max: 34, step: 0.5 },
  kingpinOffsetMm: { min: 0, max: 80, step: 1 },
};
const NUMBERS = Object.keys(STEER_RANGES) as SteerNumber[];

/** Diameter of the intermediate shaft, mm [estimate: no maker's figure; it is made stiffer than the halfshaft behind it]. @source drivetrains/intermediate-shaft */
export const INTERMEDIATE_MM = Millimetres(35);

/** The car as made. That it has an intermediate shaft is the drivetrain record's estimate. */
export const stockSteer = (axle: SteerAxle): SteerSetup => ({
  intermediate: true,
  leftLengthMm: Millimetres(axle.halfshaft.lengthM * 1000),
  leftDiameterMm: axle.halfshaft.diameterMm,
  kingpinOffsetMm: Millimetres(axle.kingpinOffsetM * 1000),
});

/** The setup with a change, inside the ranges. A slider that comes back within half a step of the car's figure is on it. */
export function editSteer(setup: SteerSetup, change: Partial<SteerSetup>, stock: SteerSetup): SteerSetup {
  const next = { ...setup, ...change, intermediate: Boolean(change.intermediate ?? setup.intermediate) };
  // The same record with its figures as plain numbers, for the loop over them.
  const figures: Record<(typeof NUMBERS)[number], number> = next;
  for (const key of NUMBERS) {
    const { min, max, step } = STEER_RANGES[key];
    const v = Number.isFinite(next[key]) ? Math.min(max, Math.max(min, next[key])) : setup[key];
    figures[key] = Math.abs(v - stock[key]) <= step / 2 ? stock[key] : v;
  }
  return next;
}

export const isStockSteer = (setup: SteerSetup, stock: SteerSetup): boolean => setup.intermediate === stock.intermediate && NUMBERS.every((k) => setup[k] === stock[k]);

/** The two halfshafts of a setup. */
export interface SteerShafts {
  /** Joint to joint across the car, m. */
  spanM: Pair;
  /** The intermediate shaft between the differential and the right halfshaft, m; 0 without one. */
  intermediateM: Metres;
  /** From the side gear to the outer joint, N·m/rad: the right side's with the intermediate shaft in series. */
  stiffness: Pair;
  /** y of the inner joints, m, for the picture. */
  innerY: Pair;
}

export function shaftsOf(axle: SteerAxle, setup: SteerSetup): SteerShafts {
  const { halfshaft, outerY, rightOutputY } = axle;
  const left = setup.leftLengthMm / 1000;
  // Without an intermediate shaft the right halfshaft goes on to the differential in one piece of the car's own bar.
  const right = setup.intermediate ? halfshaft.lengthM : outerY + rightOutputY;
  const between = setup.intermediate ? Math.max(0, outerY + rightOutputY - right) : 0;
  const bar = shaftTorsion(halfshaft.diameterMm, Metres(right));
  return {
    spanM: [left, right],
    intermediateM: Metres(between),
    stiffness: [shaftTorsion(setup.leftDiameterMm, Metres(left)), between > 0 ? seriesStiffness(bar, shaftTorsion(INTERMEDIATE_MM, Metres(between))) : bar],
    innerY: [outerY - left, right - outerY],
  };
}

/** The diameter of the left halfshaft, mm, at which both sides wind up alike. @source drivetrains/numerics */
export function evenDiameterMm(axle: SteerAxle, setup: SteerSetup): Millimetres {
  const { spanM, stiffness } = shaftsOf(axle, setup);
  return Millimetres((stiffness[1] / shaftTorsion(Millimetres(1), Metres(spanM[0]))) ** 0.25);
}

/** The outer joint's height over the design road with its wheel `travelM` into bump, m. */
export function outerHeight({ outerZ: { fromM, stepM, z } }: SteerAxle, travelM: Metres): Metres {
  const at = Math.min(z.length - 1, Math.max(0, (travelM - fromM) / stepM));
  const i = Math.min(z.length - 2, Math.floor(at));
  return (z[i]! + (z[i + 1]! - z[i]!) * (at - i)) as Metres;
}

/** The differential as the split of torques sees it. */
export interface SteerBias {
  /** The most the slower side can have over the faster one, under drive and on overrun (biasRatio): 1 open, Infinity locked. */
  drive: number;
  coast: number;
  preloadNm: NewtonMetres;
}

/**
 * The difference of the side gears' speeds at which the device's friction is fully up, rad/s: 6.4 rpm, read off the
 * paper's Figure 8 (below it the bias grows in proportion). Honda's figure is of one differential on its rig.
 * @source drivetrains/torque-steer-bias
 */
export const FULL_BIAS_RAD_S = RadPerS((6.4 * 2 * Math.PI) / 60);

/** Everything of one moment. */
export interface SteerMoment {
  /** Torque in each halfshaft, N·m. */
  nm: Pair;
  /** The bend of each outer joint in the plane across the car, rad: positive with the wheel's end lower. */
  bend: Pair;
  /** How much faster the left halfshaft winds up than the right one, rad/s. */
  windRadS: RadPerS;
  /** The ratio of the larger torque to the smaller one. */
  bias: number;
  /** Each wheel's two moments about its kingpin axis, N·m. */
  jointNm: Pair;
  pullNm: Pair;
  /** The rack force and its two parts, N: from the joints' bend and from the drive force beside the axis. */
  jointN: Newtons;
  pullN: Newtons;
  rackN: Newtons;
}

export const newSteerMoment = (): SteerMoment => ({ nm: [0, 0], bend: [0, 0], windRadS: RadPerS(0), bias: 1, jointNm: [0, 0], pullNm: [0, 0], jointN: Newtons(0), pullN: Newtons(0), rackN: Newtons(0) });

/** T_left − T_right of an axle carrying `totalNm` whose torque changes by `slope`, N·m/s. @source drivetrains/torque-steer */
export function torqueDifference(totalNm: NewtonMetres, slope: number, [left, right]: Readonly<Pair>, bias: SteerBias): NewtonMetres {
  const locked = (totalNm * (left - right)) / (left + right);
  const ratio = totalNm < 0 ? bias.coast : bias.drive;
  if (ratio === Infinity) return locked as NewtonMetres;
  // (9): the halves of the torque wind the two shafts up at paces set by their stiffnesses. The faster side is the softer.
  const wind = (slope / 2) * (1 / left - 1 / right);
  const share = Math.min(1, Math.abs(wind) / FULL_BIAS_RAD_S);
  const tbr = 1 + (ratio - 1) * share;
  const held = (Math.abs(totalNm) * (tbr - 1)) / (tbr + 1) + bias.preloadNm * share;
  // The side gear that turns slower gets more; the shafts' own twist is all that can feed the difference.
  return (-Math.sign(wind) * Math.min(held, Math.abs(locked))) as NewtonMetres;
}

/** One moment by the paper's equations (1)–(3) and (7)–(11), written into `out`. @source drivetrains/torque-steer */
export function steerAt(axle: SteerAxle, shafts: SteerShafts, bias: SteerBias, offsetM: Metres, totalNm: NewtonMetres, slope: number, travelM: Readonly<Pair>, out: SteerMoment): SteerMoment {
  const difference = torqueDifference(totalNm, slope, shafts.stiffness, bias);
  out.nm[0] = (totalNm + difference) / 2;
  out.nm[1] = (totalNm - difference) / 2;
  out.windRadS = ((slope / 2) * (1 / shafts.stiffness[0] - 1 / shafts.stiffness[1])) as RadPerS;
  const small = Math.min(Math.abs(out.nm[0]), Math.abs(out.nm[1]));
  out.bias = small > 1e-9 ? Math.max(Math.abs(out.nm[0]), Math.abs(out.nm[1])) / small : 1;
  for (let s = 0; s < 2; s++) {
    // Where the wheel's end of the shaft is lower, the torque that turns the wheel forward has a part along the
    // vertical: down on the left, up on the right. The pull is outboard of the axis and turns each wheel inwards.
    const side = s === 0 ? -1 : 1;
    const bend = Math.atan2(axle.innerZ - outerHeight(axle, travelM[s]! as Metres), shafts.spanM[s]!);
    out.bend[s] = bend;
    out.jointNm[s] = side * out.nm[s]! * Math.sin(bend) * axle.axisCos;
    out.pullNm[s] = side * ((out.nm[s]! * Math.cos(bend)) / axle.wheelRadiusM) * offsetM * axle.axisCos;
  }
  // Virtual work: the rack moves by dy while the wheel turns by dφ about its axis, whose vertical part is the steer.
  const perNm = axle.steerPerRackM / axle.axisCos;
  out.jointN = ((out.jointNm[0] + out.jointNm[1]) * perNm) as Newtons;
  out.pullN = ((out.pullNm[0] + out.pullNm[1]) * perNm) as Newtons;
  out.rackN = (out.jointN + out.pullN) as Newtons;
  return out;
}

/** The channels of a run, one number a sample. */
const CHANNELS = ['totalNm', 'slope', 'leftNm', 'rightNm', 'jointN', 'pullN', 'rackN'] as const;
export type SteerChannel = (typeof CHANNELS)[number];

export interface SteerRun extends Readonly<Record<SteerChannel, Float64Array>> {
  readonly sampleS: Seconds;
  /** Up to where the clutch is about to lock (SLIP_LEFT_RAD_S), or all of the record. */
  readonly samples: number;
  /** Travel of the front wheels, m, by sample: left, right. */
  readonly travel: readonly [Float64Array, Float64Array];
  /** The sample of the largest rack force either way, and the one where T·dT/dt is largest while the torque rises. */
  readonly peak: number;
  readonly riseAt: number;
  readonly axle: SteerAxle;
  readonly shafts: SteerShafts;
  readonly bias: SteerBias;
  readonly offsetM: Metres;
}

/** Bias of a device by its two ratios and its preload. */
export const steerBias = (drive: number, coast: number, preloadNm: NewtonMetres): SteerBias => ({ drive, coast, preloadNm });

/**
 * The run ends while the clutch still slips this much, rad/s. Once it locks the driveline swings faster than the samples
 * show, and the slope of the torque, which the whole split hangs on, is noise. The Civic as made locks
 * a little after STEER_LAUNCH ends; one with more weight in front sooner.
 * @source drivetrains/numerics
 */
export const SLIP_LEFT_RAD_S = RadPerS(20);

/** The rack force over a recorded launch. */
export function steerRun(record: K2Record, axle: SteerAxle, setup: SteerSetup, bias: SteerBias): SteerRun {
  const { sampleS, data } = record;
  const slip = carChannel('clutchSlip');
  let samples = 1;
  while (samples < record.samples && Math.abs(data[samples * K2_STRIDE + slip]!) >= SLIP_LEFT_RAD_S) samples++;
  const read = (channel: number): Float64Array => Float64Array.from({ length: samples }, (_, i) => data[i * K2_STRIDE + channel]!);
  const [left, right] = [read(wheelChannel('driveNm', 0)), read(wheelChannel('driveNm', 1))];
  const travel = [read(wheelChannel('travel', 0)), read(wheelChannel('travel', 1))] as const;
  const totalNm = left.map((v, i) => v + right[i]!);
  // Over the two samples round each one, so that one sample's step counts in neither direction more.
  const slope = totalNm.map((_, i) => {
    const [a, b] = [Math.max(0, i - 1), Math.min(samples - 1, i + 1)];
    return b > a ? (totalNm[b]! - totalNm[a]!) / ((b - a) * sampleS) : 0;
  });
  const shafts = shaftsOf(axle, setup);
  const offsetM = setup.kingpinOffsetMm / 1000;
  const out = Object.fromEntries(CHANNELS.map((c) => [c, new Float64Array(samples)])) as Record<SteerChannel, Float64Array>;
  out.totalNm = totalNm;
  out.slope = slope;
  const m = newSteerMoment();
  let peak = 0;
  let riseAt = 0;
  for (let i = 0; i < samples; i++) {
    steerAt(axle, shafts, bias, Metres(offsetM), NewtonMetres(totalNm[i]!), slope[i]!, [travel[0][i]!, travel[1][i]!], m);
    out.leftNm[i] = m.nm[0];
    out.rightNm[i] = m.nm[1];
    out.jointN[i] = m.jointN;
    out.pullN[i] = m.pullN;
    out.rackN[i] = m.rackN;
    if (Math.abs(m.rackN) > Math.abs(out.rackN[peak]!)) peak = i;
    if (totalNm[i]! * slope[i]! > totalNm[riseAt]! * slope[riseAt]!) riseAt = i;
  }
  return { ...out, sampleS, samples, travel, peak, riseAt, axle, shafts, bias, offsetM: Metres(offsetM) };
}

const lerp = (a: Float64Array, i: number, f: number): number => a[i]! + ((a[i + 1] ?? a[i]!) - a[i]!) * f;

const between: Pair = [0, 0];

/** The run at `t` seconds: the same equations on the torque, its slope and the travel between two samples. */
export function sampleSteer(run: SteerRun, t: Seconds, out: SteerMoment): SteerMoment {
  const at = Math.min(run.samples - 1, Math.max(0, t / run.sampleS));
  const i = Math.floor(at);
  const f = at - i;
  between[0] = lerp(run.travel[0], i, f);
  between[1] = lerp(run.travel[1], i, f);
  return steerAt(run.axle, run.shafts, run.bias, run.offsetM, lerp(run.totalNm, i, f) as NewtonMetres, lerp(run.slope, i, f), between, out);
}

/** The launch the scene plays: the clutch bites, the torque rises and settles, before the first gear change. @source drivetrains/numerics */
export const STEER_LAUNCH = Object.freeze({ kind: 'launch' as const, toKmh: KmPerH(200), toM: Metres(0), maxS: Seconds(1.5) });

/** Whether first gear holds through the record: a change of gear jerks the torque faster than the samples show. */
export const oneGear = (record: K2Record): boolean => {
  const at = carChannel('gear');
  for (let i = 0; i < record.samples; i++) if (record.data[i * K2_STRIDE + at]! > 0) return false;
  return true;
};
