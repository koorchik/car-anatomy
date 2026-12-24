// The gas in a turn (stage V5d) without the page: what the visitor sets, the same circle for every lane, and what the
// scene's figures are made of. The runs are K2's circle (k2-runs.ts): the car goes round steadily, then the gas goes down
// with the steering held where it was, and the record shows where the car goes from there.
//
// The plane is the record's (k2-record.ts): x forward at the start, y left, the circle's centre at (0, R), so every turn
// here is to the left, a positive yaw moment turns the car into it, and a positive change of the understeer angle runs it
// wide. Wheels go FL, FR, RL, RR. No DOM, no three.js, no text.

import { type KmPerH, type Metres, type NewtonMetres, type Newtons, type Radians, Seconds } from '../shared/units.ts';
import type { DriverParams } from '../suspension/driver.ts';
import { G } from '../vehicle/constants.ts';
import { carChannel, K2_STRIDE, k2Duration, newK2Moment, sampleK2, type K2Record } from './k2-record.ts';
import { CIRCLE_RUN, type CircleRun } from './k2-runs.ts';
import { LaunchPose } from './launch-pose.ts';
import { driveYawNm, PeakSlip, type OverlayFrame } from './overlay-frame.ts';
import { CIRCLE_DRIVER } from './turn-driver.ts';
import { lateralPeakN, longitudinalPeakN } from '../vehicle/tyre.ts';
import type { MfSet } from '../vehicle/tyre-data.ts';

// ---- What the visitor sets ----

export interface CornerSetup {
  /** Radius of the circle, m, the steady speed on it, km/h, and how far the gas goes down, 0 to 1. */
  readonly radiusM: Metres;
  readonly speedKmh: KmPerH;
  readonly pedal: number;
}
export type CornerNumber = keyof CornerSetup;

/** @source drivetrains/panel-ranges */
export const CORNER_RANGES: Readonly<Record<CornerNumber, { min: number; max: number; step: number }>> = {
  radiusM: { min: 4, max: 100, step: 1 },
  speedKmh: { min: 10, max: 115, step: 1 },
  pedal: { min: 0.1, max: 1, step: 0.05 },
};

export const CORNER_STOCK: CornerSetup = Object.freeze({ radiusM: CIRCLE_RUN.radiusM, speedKmh: CIRCLE_RUN.speedKmh, pedal: CIRCLE_RUN.step!.pedal });

/** The hardest steady turn the speed's slider asks for, g [our choice]: what the Cayman still holds on any circle. The
 *  others leave a wide one earlier, the E30 and the Land Cruiser from some 0.55 g on, and the scene says so. @source drivetrains/corner-scene */
const MOST_G = 0.7;

/**
 * The hands on the scene's circles [our choice]: those of the K2 circle, quicker to catch up with the yaw rate. With the
 * slower ones the E30 and the Land Cruiser weave ever wider at 79 km/h on 100 m, at half a g their tyres hold on 40 m.
 * @source drivetrains/corner-scene
 */
export const CORNER_DRIVER: DriverParams = Object.freeze({ ...CIRCLE_DRIVER, yawIntegral: 0.9 });

/** Lateral acceleration of the steady turn, as a share of g. */
export const lateralG = ({ radiusM, speedKmh }: Pick<CornerSetup, 'radiusM' | 'speedKmh'>): number => (speedKmh / 3.6) ** 2 / radiusM / G;

/** The fastest a circle of this radius is offered at, km/h. */
export const topSpeedKmh = (radiusM: Metres): KmPerH => Math.min(CORNER_RANGES.speedKmh.max, Math.floor(3.6 * Math.sqrt(MOST_G * G * radiusM))) as KmPerH;

/** The setup with a change made, inside the ranges. Another radius keeps the lateral acceleration, so the turn stays as hard. */
export function editCorner(setup: CornerSetup, change: Partial<CornerSetup>): CornerSetup {
  const within = (key: CornerNumber, v: number | undefined, was: number): number => {
    const { min, max, step } = CORNER_RANGES[key];
    if (v === undefined || !Number.isFinite(v)) return was;
    // Whole steps, without the tail 0.15 * 20 leaves.
    return Number((Math.round(Math.min(max, Math.max(min, v)) / step) * step).toFixed(6));
  };
  const radiusM = within('radiusM', change.radiusM, setup.radiusM);
  const speed = change.speedKmh ?? (radiusM === setup.radiusM ? setup.speedKmh : setup.speedKmh * Math.sqrt(radiusM / setup.radiusM));
  return { radiusM: radiusM as Metres, speedKmh: Math.min(topSpeedKmh(radiusM as Metres), within('speedKmh', speed, setup.speedKmh)) as KmPerH, pedal: within('pedal', change.pedal, setup.pedal) };
}

export const isStockCorner = (s: CornerSetup): boolean => (Object.keys(CORNER_STOCK) as CornerNumber[]).every((k) => s[k] === CORNER_STOCK[k]);

/** When the gas goes down in the record, s, and how long the record goes on. */
export const GAS_S = CIRCLE_RUN.step!.atS;

export const cornerRun = ({ radiusM, speedKmh, pedal }: CornerSetup): Pick<CircleRun, 'kind' | 'radiusM' | 'speedKmh' | 'step' | 'driver'> => ({ kind: 'circle', radiusM, speedKmh, step: { atS: GAS_S, pedal, hands: 'held' }, driver: CORNER_DRIVER });

/** Front share of the all-wheel drive a car with one driven axle is measured against: the WRX STI's 41:59. @source drivetrains/corner-scene */
export const CORNER_SPLIT = 0.41;

// ---- One circle for all ----

/** Where a car stands on the plane, m, and its heading, rad. */
export interface PlanePose {
  x: Metres;
  y: Metres;
  yaw: Radians;
}

/**
 * The lanes' records begin wherever each car was once it went round steadily. This turns one about the circle's centre, so
 * that the gas goes down at the same place in all of them: due south of the centre, where the circle heads along x.
 */
export class CornerPlace {
  readonly radiusM: Metres;
  private readonly turn: number;
  private readonly cos: number;
  private readonly sin: number;

  constructor(record: K2Record, radiusM: Metres) {
    const m = sampleK2(record, GAS_S, newK2Moment());
    this.radiusM = radiusM;
    this.turn = -Math.PI / 2 - Math.atan2(m.y - radiusM, m.x);
    this.cos = Math.cos(this.turn);
    this.sin = Math.sin(this.turn);
  }

  /** The record's place `x`, `y`, `yaw` on the shared plane; `forward` and `left` of it in the car, m. */
  at(from: PlanePose, out: PlanePose, forward = 0, left = 0): PlanePose {
    const [c, s] = [Math.cos(from.yaw), Math.sin(from.yaw)];
    const x = from.x + forward * c - left * s;
    const y = from.y + forward * s + left * c - this.radiusM;
    out.x = (x * this.cos - y * this.sin) as Metres;
    out.y = (x * this.sin + y * this.cos + this.radiusM) as Metres;
    out.yaw = (from.yaw + this.turn) as Radians;
    return out;
  }
}

/** The way a point of the car drew on the plane, `x, y` a sample; `forward` and `left` of the centre of mass, m. */
export function pathOf(record: K2Record, place: CornerPlace, forward: Metres, left: Metres): Float32Array {
  const out = new Float32Array(2 * record.samples);
  const p: PlanePose = { x: 0 as Metres, y: 0 as Metres, yaw: 0 as Radians };
  const [x, y, yaw] = [carChannel('x'), carChannel('y'), carChannel('yaw')];
  for (let i = 0; i < record.samples; i++) {
    const row = i * K2_STRIDE;
    place.at({ x: record.data[row + x]! as Metres, y: record.data[row + y]! as Metres, yaw: record.data[row + yaw]! as Radians }, p, forward, left);
    out[2 * i] = p.x;
    out[2 * i + 1] = p.y;
  }
  return out;
}

// ---- What the figures are made of ----

/** The window after the gas the figures compare the lanes in, s: the driven tyres have come to their limit and the car has
 *  answered, and none has spun yet. At half of it all the drives still answer alike. @source drivetrains/corner-scene */
export const ANSWER_S = Seconds(1);

/** The understeer angle against the one just before the gas, `afterS` after it, rad: positive runs wide, negative turns in.
 *  Past the end of a record it is the last one. */
export function understeerChange(record: K2Record, afterS = ANSWER_S): Radians {
  const m = newK2Moment();
  const before = sampleK2(record, GAS_S, m).understeer;
  return (sampleK2(record, (GAS_S + afterS) as Seconds, m).understeer - before) as Radians;
}

/** Outside the circle by more than this, m, the car was leaving it when the record began. */
const OFF_CIRCLE_M = 1;
/** The scene asks each frame, so the sample is kept. */
const START = newK2Moment();

/** How the car went round before the gas: steadily, not steadily but still on the circle, or it had left it. */
export type CircleStart = 'steady' | 'uneven' | 'left';
export function circleStart(record: K2Record): CircleStart {
  if (record.steady) return 'steady';
  if (k2Duration(record) < GAS_S) return 'left';
  return Math.abs(sampleK2(record, 0 as Seconds, START).offset) > OFF_CIRCLE_M ? 'left' : 'uneven';
}

/** Whether an inner wheel (0 front, 1 rear axle; the turn is to the left) spins `t` seconds into a record on a road that holds `share` of the tyre's dry friction: its slip is past the tyre's peak. */
export function innerSpins(record: K2Record, t: Seconds, tyre: MfSet, axle: 0 | 1, share = 1): boolean {
  const { fz, kappa } = sampleK2(record, t, newK2Moment());
  return kappa[2 * axle]! > new PeakSlip(tyre).at(Math.max(0, fz[2 * axle]!) as Newtons, share);
}

/** Mean yaw moment of the drive forces over the first `forS` after the gas, N·m: positive turns the car into the turn. @source drivetrains/wheel-yaw */
export function meanDriveYawNm(record: K2Record, tracksM: readonly [Metres, Metres], forS = ANSWER_S): NewtonMetres {
  const m = newK2Moment();
  const end = Math.min(k2Duration(record), GAS_S + forS);
  let sum = 0;
  let n = 0;
  for (let t = GAS_S; t <= end + 1e-9; t = (t + record.sampleS) as Seconds) {
    sum += driveYawNm(sampleK2(record, t, m).fx, tracksM);
    n++;
  }
  return (sum / Math.max(1, n)) as NewtonMetres;
}

/** What the drive takes of an axle's lateral grip. */
export interface AxleGrip {
  /** The side force the axle's tyres give now, N, the most they could without any drive, and what the drive leaves of it. */
  sideN: Newtons;
  mostN: Newtons;
  leftN: Newtons;
}
export const newAxleGrip = (): AxleGrip => ({ sideN: 0 as Newtons, mostN: 0 as Newtons, leftN: 0 as Newtons });

/** The friction ellipse (research §3.3): F_y,max = D_y·√(1 − (F_x/D_x)²), wheel by wheel, summed over the axle (0 front, 1 rear). */
export function axleGrip(f: Pick<OverlayFrame, 'fx' | 'fy' | 'dx' | 'dy'>, axle: 0 | 1, out: AxleGrip): AxleGrip {
  out.sideN = out.mostN = out.leftN = 0 as Newtons;
  for (const k of [2 * axle, 2 * axle + 1]) {
    const used = f.dx[k]! > 0 ? Math.min(1, Math.abs(f.fx[k]!) / f.dx[k]!) : 0;
    out.sideN = (out.sideN + Math.abs(f.fy[k]!)) as Newtons;
    out.mostN = (out.mostN + f.dy[k]!) as Newtons;
    out.leftN = (out.leftN + f.dy[k]! * Math.sqrt(1 - used * used)) as Newtons;
  }
  return out;
}

/** The share of an axle's lateral grip the drive takes `t` seconds into a record, 0 to 1, on a road that holds `share` of the tyre's dry friction. */
export function gripTaken(record: K2Record, t: Seconds, tyre: MfSet, axle: 0 | 1, share = 1): number {
  const { fz, fx, fy } = sampleK2(record, t, newK2Moment());
  const peaks = (peak: typeof lateralPeakN): Float64Array => fz.map((n) => peak(tyre, Math.max(0, n) as Newtons, 0, share));
  const { mostN, leftN } = axleGrip({ fx, fy, dx: peaks(longitudinalPeakN), dy: peaks(lateralPeakN) }, axle, newAxleGrip());
  return mostN > 0 ? 1 - leftN / mostN : 0;
}

// ---- The frame ----

/** A recorded turn as the frames of the 3D: the launch's (launch-pose.ts) with the steering, and the body as it stands. */
export class CornerPose extends LaunchPose {
  /** The body's lean from level: up, m, nose down and left side up, rad. */
  override body(): { heaveM: Metres; pitch: Radians; roll: Radians } {
    const { heave, pitch, roll } = this.moment;
    return { heaveM: heave, pitch: pitch, roll: roll };
  }

  override overlay(out: OverlayFrame): void {
    super.overlay(out);
    out.steer[0] = out.steer[1] = this.moment.steer;
  }

  get steer(): Radians {
    return this.moment.steer;
  }
}

