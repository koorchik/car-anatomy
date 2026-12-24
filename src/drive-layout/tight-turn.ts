// The scene 'Tight turn' in numbers (stage V7d): a recorded K2 run of a car going round a small circle in first gear
// with its two axles tied together or not, and what the page draws and says at a moment of it. The run is
// k2-runs.ts's; the ratio of the axles' speeds and the most the tyres let the shafts hold are windup.ts's closed forms;
// the torque itself comes out of the model. Half way the driver takes the car out of gear and lets it roll: tied axles
// brake it by themselves. No DOM, no three.js, no text.
//
// Which way the forces go: on one speed of the shafts the front wheels are too slow for their longer way and drag, the
// rear ones too fast and push.

import { type Joules, type Metres, type NewtonMetres, type NewtonMetresPerRad, type Newtons, type Radians, Seconds } from '../shared/units.ts';
import type { DrivelineGround, DrivelineFrame } from './driveline-frame.ts';
import type { AxleName } from '../drivetrain/driveline-record.ts';
import type { TwoAxleDrive } from '../drivetrain/driveline.ts';
import { SURFACE_MU } from '../vehicle/surface.ts';
import { lateralPeakN, longitudinalPeakN } from '../vehicle/tyre.ts';
import { WHEELS } from '../vehicle/wheel-bus.ts';
import { fourShaftScales } from './awd-flow.ts';
import { carChannel, K2_STRIDE, waySlip, wheelChannel, type K2Moment, type K2Record } from './k2-record.ts';
import { PeakSlip, twistEnergyJ, type OverlayFrame } from './overlay-frame.ts';
import { windupLimitNm } from './windup.ts';

export type TurnSurface = 'dry' | 'gravel' | 'snow';
export const TURN_SURFACES: readonly TurnSurface[] = ['dry', 'gravel', 'snow'];

/**
 * Grip as a share of the same tyre's on dry asphalt. Gravel is this scene's own, an estimate from textbook tables that
 * give a tyre some 0.6 at its peak on gravel and 0.8-0.9 on dry asphalt; loose stones also give way under the tyre,
 * which the model does not know.
 * @source drivetrains/turn-scene
 */
export const TURN_MU: Readonly<Record<TurnSurface, number>> = { dry: SURFACE_MU.dry, gravel: 0.7, snow: SURFACE_MU.snow };

/** When the driver takes it out of gear, and how long the scene follows the car at most, s. @source drivetrains/turn-scene */
export const TURN_COAST_S = Seconds(5);
/** @source drivetrains/turn-scene */
export const TURN_MAX_S = Seconds(12);
/** The backlash the run has: a usual driveline's (lashOf). */
export const TURN_LASH = 1;
/** The car counts as standing below this speed, m/s, once it rolls. @source drivetrains/numerics */
const STANDS_MS = 0.1;
/** The clutch has pulled the car up to its pace: what is steady is read from here, s. @source drivetrains/turn-scene */
const STEADY_FROM_S = 3;

/** Radius of the rear axle's middle at full lock, from the turning circle's radius at the outer front wheel, m. */
export const fullLockRadiusM = (outerFrontM: Metres, wheelbaseM: Metres, trackFrontM: Metres): Metres =>
  (Math.sqrt(outerFrontM ** 2 - wheelbaseM ** 2) - trackFrontM / 2) as Metres;

/** What of the car the pictures and the figures need. */
export interface TurnCar {
  readonly drive: TwoAxleDrive;
  readonly peak: PeakSlip;
  /** The shafts the overlays draw after the halfshafts, in their order. */
  readonly props: readonly AxleName[];
  /** Stored energy that lights a halfshaft and a propshaft fully as the page built its overlays, J. */
  readonly pageFullJ: { readonly half: Joules; readonly prop: Joules };
  /** Stored energy that lights any shaft fully here, J: what the softer propshaft keeps at the most torque dry tyres allow. */
  readonly fullJ: Joules;
}

/** The most torque the tyres let the tied axles hold against each other, N·m in the shafts to the axles (windup.ts), for these wheel loads. */
export function turnCapNm(drive: TwoAxleDrive, fz: ArrayLike<number>, mu: number): NewtonMetres {
  const axle = (left: number, ratio: number): { gripN: Newtons; radiusM: Metres } => ({
    gripN: (longitudinalPeakN(drive.tyre.set, Math.max(0, fz[left]!) as Newtons, 0, mu) + longitudinalPeakN(drive.tyre.set, Math.max(0, fz[left + 1]!) as Newtons, 0, mu)) as Newtons,
    radiusM: (drive.radius[left]! / ratio) as Metres,
  });
  return windupLimitNm(axle(0, drive.front.ratio), axle(2, drive.rear.ratio));
}

export function turnCarOf(drive: TwoAxleDrive, props: readonly AxleName[], restN: readonly [Newtons, Newtons]): TurnCar {
  const { fullNm, stiffness } = fourShaftScales(drive);
  const softer = Math.min(drive.front.propshaft!.stiffness, drive.rear.propshaft!.stiffness);
  const [front, rear] = [restN[0] / 2, restN[1] / 2];
  return {
    drive, peak: new PeakSlip(drive.tyre.set), props,
    pageFullJ: { half: twistEnergyJ(fullNm.half, stiffness.half), prop: twistEnergyJ(fullNm.prop, stiffness.prop) },
    fullJ: twistEnergyJ(turnCapNm(drive, [front, front, rear, rear], TURN_MU.dry), softer as NewtonMetresPerRad),
  };
}

/** A run with what the pictures need besides its samples: the ways the wheels and the shafts have gone, and what to say of it. */
export interface TurnRun {
  readonly record: K2Record;
  readonly surface: TurnSurface;
  readonly tied: boolean;
  /** Along each wheel's own heading, m (WHEELS a sample), and the turns of the shafts to both axles, rad (two a sample). */
  readonly ways: Float64Array;
  readonly shafts: Float64Array;
  /** The wind-up torque and the most the tyres let it be, N·m in the shafts, and the speed, km/h, a number a sample. */
  readonly windupNm: Float64Array;
  readonly capNm: Float64Array;
  readonly speedKmh: Float64Array;
  /** Means over the steady part under gas: the wind-up, the most the tyres allow, the energy, J, and the engine's torque at the crank, N·m. */
  readonly steady: { readonly windupNm: NewtonMetres; readonly capNm: NewtonMetres; readonly windupJ: Joules; readonly crankNm: NewtonMetres; readonly ratio: number };
  /** After the driver took it out of gear: how far it rolled, m, and when it stood, s into the run; null while it still rolls at the end. */
  readonly rolledM: Metres;
  readonly stoodS: Seconds | null;
}

export function turnRunOf(record: K2Record, drive: TwoAxleDrive, surface: TurnSurface, tied: boolean): TurnRun {
  const { data, samples, sampleS } = record;
  const read = (i: number, at: number): number => data[i * K2_STRIDE + at]!;
  const ways = new Float64Array(samples * WHEELS);
  const shafts = new Float64Array(samples * 2);
  const [windupNm, capNm, speedKmh] = [0, 1, 2].map(() => new Float64Array(samples)) as [Float64Array, Float64Array, Float64Array];
  const [vx, fz, v] = [wheelChannel('vx', 0), wheelChannel('fz', 0), carChannel('v')];
  const speeds = [carChannel('shaftFrontRad'), carChannel('shaftRearRad')] as const;
  const load = [0, 0, 0, 0];
  let rolledM = 0;
  let stoodS: number | null = null;
  const sum = { windupNm: 0, capNm: 0, windupJ: 0, crankNm: 0, ratio: 0 };
  let steady = 0;
  for (let i = 0; i < samples; i++) {
    for (let w = 0; w < WHEELS; w++) {
      load[w] = read(i, fz + w);
      if (i > 0) ways[i * WHEELS + w] = ways[(i - 1) * WHEELS + w]! + ((read(i, vx + w) + read(i - 1, vx + w)) / 2) * sampleS;
    }
    if (i > 0) for (const a of [0, 1] as const) shafts[2 * i + a] = shafts[2 * i - 2 + a]! + ((read(i, speeds[a]) + read(i - 1, speeds[a])) / 2) * sampleS;
    windupNm[i] = read(i, carChannel('windupNm'));
    capNm[i] = turnCapNm(drive, load, TURN_MU[surface]);
    speedKmh[i] = 3.6 * read(i, v);
    const t = i * sampleS;
    if (t >= STEADY_FROM_S && t < TURN_COAST_S) {
      steady++;
      sum.windupNm += windupNm[i]!;
      sum.capNm += capNm[i]!;
      sum.windupJ += read(i, carChannel('windupJ'));
      sum.crankNm += read(i, carChannel('crankNm'));
      sum.ratio += read(i, speeds[0]) / read(i, speeds[1]);
    }
    if (t > TURN_COAST_S && stoodS === null) {
      rolledM += Math.max(0, read(i, v)) * sampleS;
      if (read(i, v) < STANDS_MS) stoodS = t;
    }
  }
  const mean = (x: number): number => (steady ? x / steady : 0);
  return {
    record, surface, tied, ways, shafts, windupNm, capNm, speedKmh, rolledM: rolledM as Metres, stoodS: stoodS as Seconds | null,
    steady: { windupNm: mean(sum.windupNm) as NewtonMetres, capNm: mean(sum.capNm) as NewtonMetres, windupJ: mean(sum.windupJ) as Joules, crankNm: mean(sum.crankNm) as NewtonMetres, ratio: mean(sum.ratio) },
  };
}

/** How many times longer the front wheels' way is than the rear ones' at this moment; 1 while the car hardly moves. */
export function wayRatio(m: K2Moment): number {
  const [front, rear] = [m.vx[0]! + m.vx[1]!, m.vx[2]! + m.vx[3]!];
  return rear > 2 * STANDS_MS ? front / rear : 1;
}

/** Mean slip of an axle's two tyres over their way, − dragging, + pushing (waySlip); 0 while the car hardly moves. */
export const axleSlip = (m: K2Moment, axle: 0 | 1): number => (Math.abs(m.v) > STANDS_MS ? (waySlip(m, 2 * axle) + waySlip(m, 2 * axle + 1)) / 2 : 0);

/** By how much the wind-up torque has twisted the two shafts against each other, rad: its energy over half the torque. */
export const windupTwist = (m: K2Moment): Radians => (Math.abs(m.windupNm) > 1 ? ((2 * m.windupJ) / m.windupNm) as Radians : 0 as Radians);

const at = (values: Float64Array, stride: number, k: number, i: number, f: number): number => {
  const last = values.length / stride - 1;
  const a = values[Math.min(i, last) * stride + k]!;
  return a + (values[Math.min(i + 1, last) * stride + k]! - a) * f;
};

/** The car at `t` s of the run, `m` being its moment there. The shafts glow by their wind-up alone (turnOverlay), so none shows power. */
export function turnFrame(run: TurnRun, t: Seconds, m: K2Moment, car: TurnCar, out: DrivelineFrame): void {
  const x = Math.min(Math.max(t / run.record.sampleS, 0), run.record.samples - 1);
  const [i, f] = [Math.floor(x), x - Math.floor(x)];
  const { angles } = out;
  const { drive } = car;
  for (let w = 0; w < WHEELS; w++) {
    angles.wheels[w] = m.angle[w]! as Radians;
    angles.roads[w] = at(run.ways, WHEELS, w, i, f) as Metres;
  }
  for (const a of [0, 1] as const) {
    const o = angles.axles[a]!;
    const axle = a ? drive.rear : drive.front;
    const hub = axle.hubRatio ?? 1;
    o.sides[0] = (m.angle[2 * a]! * hub) as Radians;
    o.sides[1] = (m.angle[2 * a + 1]! * hub) as Radians;
    o.diffCase = ((o.sides[0] + o.sides[1]) / 2) as Radians;
    o.prop = at(run.shafts, 2, a, i, f) as Radians;
    o.pinion = ((o.diffCase * axle.ratio) / hub) as Radians;
  }
  // Behind a dog the share is 0 or 1, and the case is the axle that is always driven.
  const { frontShare } = drive.centre;
  angles.centreCase = (frontShare * angles.axles[0]!.prop + (1 - frontShare) * angles.axles[1]!.prop) as Radians;
  const { transfer } = drive.awd;
  angles.rangeHigh = angles.centreCase;
  angles.rangeLow = (transfer ? (angles.centreCase * transfer.high) / transfer.low : angles.centreCase) as Radians;
  (out.grounds as DrivelineGround[]).fill(run.surface);
  out.mode = run.tied ? 'locked' : 'open';
  out.locked = run.tied;
  const steer = (out.steer ??= [0 as Radians, 0 as Radians]) as [Radians, Radians];
  steer[0] = steer[1] = m.steer;
}

/** Forces, slips, loads and the shafts at the moment, for DrivelineOverlays. */
export function turnOverlay(run: TurnRun, m: K2Moment, car: TurnCar, out: OverlayFrame): void {
  const { drive, peak, props, pageFullJ, fullJ } = car;
  const mu = TURN_MU[run.surface];
  const { set } = drive.tyre;
  for (let w = 0; w < WHEELS; w++) {
    const fz = Math.max(0, m.fz[w]!);
    out.fz[w] = fz;
    out.fx[w] = m.fx[w]!;
    out.fy[w] = m.fy[w]!;
    out.dx[w] = longitudinalPeakN(set, fz as Newtons, 0, mu);
    out.dy[w] = lateralPeakN(set, fz as Newtons, 0, mu);
    out.kappa[w] = Math.abs(m.v) > STANDS_MS ? waySlip(m, w) : 0;
    out.kappaPeak[w] = peak.at(fz as Newtons, mu);
    out.steer[w] = w < 2 ? m.steer : 0;
    const axle = w < 2 ? drive.front : drive.rear;
    // The record has the torque on the hub: ahead of a reduction the halfshaft carries that much less.
    const nm = m.driveNm[w]! / (axle.hubRatio ?? 1);
    out.shaftNm[w] = nm;
    out.shaftJ[w] = (twistEnergyJ(nm as NewtonMetres, axle.halfshaftStiffness) * pageFullJ.half) / fullJ;
  }
  props.forEach((axle, k) => {
    const nm = axle === 'front' ? m.shaftFrontNm : m.shaftRearNm;
    out.shaftNm[WHEELS + k] = nm;
    out.shaftJ[WHEELS + k] = (twistEnergyJ(nm, drive[axle].propshaft!.stiffness) * pageFullJ.prop) / fullJ;
  });
}
