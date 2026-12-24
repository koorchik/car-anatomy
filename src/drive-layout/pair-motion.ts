// Two cars set against each other on the move (the pair page's scenes, stage W8), without the page: what is asked of each
// car's own K2 run (k2-runs.ts), and what is read off a pair of records. Nothing here knows which car is meant to win.
//
// A tyre slips once its slip is past the peak of its curve at the load on it (PeakSlip): from there more torque gives
// less thrust. A coupling is half in once its plates can hold half of what they ever do. Times are of the record's clock,
// which starts as the car does: a coupling that follows the pedal is pressed before that, and its time is then 0.
//
// Wheels go FL, FR, RL, RR; pairs of numbers go front, rear. No DOM, no three.js, no text.

import { Degrees, Metres, type NewtonMetres, type Newtons, Seconds } from '../shared/units.ts';
import { longitudinalPeakN } from '../vehicle/tyre.ts';
import type { MfSet } from '../vehicle/tyre-data.ts';
import { ANSWER_S, GAS_S, understeerChange } from './corner.ts';
import { carChannel, K2_STRIDE, k2Duration, newK2Moment, sampleK2, type K2Record } from './k2-record.ts';
import { PeakSlip } from './overlay-frame.ts';

/** How far a slippery start goes, m. */
export const START_M = Metres(100);
/** Two starts nearer than this over the 100 m are no clear difference, s [our choice: what a driver's own start differs by from one try to the next is more]. @source drivetrains/pair-motion */
export const EVEN_S = Seconds(0.1);
/** Nor are two answers to the gas nearer than this, degrees [our choice, as the corner scene has it: less than a driver would name]. @source drivetrains/pair-motion */
export const EVEN_DEG = Degrees(0.3);
/** Two axles that let go within this let go together, s. @source drivetrains/pair-motion */
export const TOGETHER_S = Seconds(0.05);
/** An axle with less than this share of the thrust pulls next to nothing. @source drivetrains/pair-motion */
export const HARDLY_PULLS = 0.1;

const DEG = 180 / Math.PI;

/** What a car's two axles do over a record: a number a sample, the larger of the axle's two wheels. */
export interface SlipHistory {
  readonly sampleS: Seconds;
  /** Slip as a share of the tyre's at its peak; over 1 the axle slips. */
  readonly front: Float32Array;
  readonly rear: Float32Array;
}

export function slipHistory(record: K2Record, tyre: MfSet, mu: number): SlipHistory {
  const peak = new PeakSlip(tyre);
  const m = newK2Moment();
  const [front, rear] = [new Float32Array(record.samples), new Float32Array(record.samples)];
  for (let i = 0; i < record.samples; i++) {
    sampleK2(record, (i * record.sampleS) as Seconds, m);
    for (const [a, out] of [front, rear].entries()) {
      for (const k of [2 * a, 2 * a + 1]) out[i] = Math.max(out[i]!, m.kappa[k]! / peak.at(Math.max(0, m.fz[k]!) as Newtons, mu));
    }
  }
  return { sampleS: record.sampleS, front, rear };
}

/** When each axle first slips, s; null for one that never does. */
export function firstSlips({ sampleS, front, rear }: SlipHistory): readonly [Seconds | null, Seconds | null] {
  const first = (of: Float32Array): Seconds | null => {
    const i = of.findIndex((v) => v > 1);
    return i < 0 ? null : (i * sampleS) as Seconds;
  };
  return [first(front), first(rear)];
}

/** A wheel that holds for less than this between two slips has not stopped slipping, s [our choice]. @source drivetrains/pair-motion */
const REST_S = 0.2;
/** How long each axle's first slip lasts, s: as the clutch bites, a wheel may let go for a moment and roll on; null for an axle that never slips. */
export function firstSlipLasts({ sampleS, front, rear }: SlipHistory): readonly [Seconds | null, Seconds | null] {
  const lasts = (of: Float32Array): Seconds | null => {
    const from = of.findIndex((v) => v > 1);
    if (from < 0) return null;
    let last = from;
    for (let i = from; i < of.length && (i - last) * sampleS < REST_S; i++) if (of[i]! > 1) last = i;
    return ((last + 1 - from) * sampleS) as Seconds;
  };
  return [lasts(front), lasts(rear)];
}

export type FirstAxle = 'front' | 'rear' | 'both' | 'none';
export function firstAxle([front, rear]: readonly [number | null, number | null]): FirstAxle {
  if (front === null) return rear === null ? 'none' : 'rear';
  if (rear === null) return 'front';
  // The samples stand 1/60 s apart, and their times are not whole numbers.
  return Math.abs(front - rear) < TOGETHER_S - 1e-9 ? 'both' : front < rear ? 'front' : 'rear';
}

/** When the coupling between the axles can first hold half of `maxNm`, s: 0 when it is pressed before the car starts, null when it never can. */
export function halfInS(record: K2Record, maxNm: NewtonMetres, fromS = 0): Seconds | null {
  const at = carChannel('couplingNm');
  for (let i = Math.max(0, Math.ceil(fromS / record.sampleS - 1e-9)); i < record.samples; i++) if (record.data[i * K2_STRIDE + at]! >= maxNm / 2) return (i * record.sampleS - fromS) as Seconds;
  return null;
}

/** The front axle's share of the thrust between two moments, 0–1. */
export function frontThrust(record: K2Record, fromS: Seconds, toS: Seconds): number {
  const m = newK2Moment();
  let [front, all] = [0, 0];
  for (let t = fromS; t <= Math.min(toS, k2Duration(record)) + 1e-9; t = (t + record.sampleS) as Seconds) {
    const { fx } = sampleK2(record, t, m);
    front += fx[0]! + fx[1]!;
    all += fx[0]! + fx[1]! + fx[2]! + fx[3]!;
  }
  return all > 0 ? Math.min(1, Math.max(0, front / all)) : 0;
}

// ---- The slippery start ----

export interface StartResult {
  /** The time over START_M, s; null for a car that never got there. */
  readonly wayS: Seconds | null;
  readonly slips: readonly [Seconds | null, Seconds | null];
  /** How long each of those slips lasts, s. */
  readonly lasts: readonly [Seconds | null, Seconds | null];
  readonly first: FirstAxle;
  /** halfInS of a car with a coupling; undefined for one without. */
  readonly halfS: Seconds | null | undefined;
  /** The front axle's share of the thrust once the car is under way. */
  readonly frontShare: number;
  /** How much of the most its tyres could give each axle gives then, 0–1. */
  readonly use: readonly [number, number];
}

/** The thrust of each axle between two moments as a share of what its tyres can give at the loads on them. */
export function gripUse(record: K2Record, tyre: MfSet, mu: number, fromS: Seconds, toS: Seconds): readonly [number, number] {
  const m = newK2Moment();
  const [given, most] = [[0, 0], [0, 0]];
  for (let t = fromS; t <= Math.min(toS, k2Duration(record)) + 1e-9; t = (t + record.sampleS) as Seconds) {
    const { fx, fz } = sampleK2(record, t, m);
    for (let k = 0; k < 4; k++) {
      given[k >> 1]! += fx[k]!;
      most[k >> 1]! += mu * longitudinalPeakN(tyre, Math.max(0, fz[k]!) as Newtons);
    }
  }
  return [0, 1].map((a) => (most[a]! > 0 ? Math.min(1, Math.max(0, given[a]! / most[a]!)) : 0)) as [number, number];
}

/** An axle that gives this share of its grip is at its limit; a car whose other axle gives less than IDLE_USE of that has grip to spare there [our choices]. @source drivetrains/pair-motion */
const FULL_USE = 0.8;
/** @source drivetrains/pair-motion */
const IDLE_USE = 0.75;
/** The axle that leaves grip unused while the other one is at its limit; null when both pull alike or neither is there. */
export function idleAxle({ use: [front, rear] }: Pick<StartResult, 'use'>): 'front' | 'rear' | null {
  const most = Math.max(front, rear);
  if (most < FULL_USE || Math.min(front, rear) > IDLE_USE * most) return null;
  return front < rear ? 'front' : 'rear';
}

/** The clutch is in and the first jolt is over by then, s. @source drivetrains/pair-motion */
const UNDER_WAY_S = 0.5;

/** @param couplingNm The most the car's coupling holds, N·m; null: it has none. */
export function startResult(record: K2Record, tyre: MfSet, mu: number, couplingNm: NewtonMetres | null): StartResult {
  const history = slipHistory(record, tyre, mu);
  const slips = firstSlips(history);
  const end = record.to100MS ?? k2Duration(record);
  return {
    wayS: record.to100MS ?? null, slips, lasts: firstSlipLasts(history), first: firstAxle(slips),
    halfS: couplingNm === null ? undefined : halfInS(record, couplingNm),
    frontShare: frontThrust(record, UNDER_WAY_S as Seconds, end), use: gripUse(record, tyre, mu, UNDER_WAY_S as Seconds, end),
  };
}

/** How the two came out: whose car is ahead at the end of START_M and by how much, or that nobody clearly is. */
export interface StartVerdict {
  readonly ahead: 0 | 1 | null;
  /** How much sooner the quicker one is, s, and how far the other still is from the line then, m. */
  readonly gapS: Seconds;
  readonly gapM: Metres;
}

export function startVerdict(records: readonly [K2Record, K2Record]): StartVerdict | null {
  const [a, b] = records.map((r) => r.to100MS ?? null);
  if (a === null || b === null || a === undefined || b === undefined) return null;
  const quicker = a <= b ? 0 : 1;
  const gapS = Math.abs(a - b);
  const gapM = START_M - sampleK2(records[1 - quicker]!, Math.min(a, b) as Seconds, newK2Moment()).x;
  return { ahead: gapS < EVEN_S ? null : quicker, gapS: gapS as Seconds, gapM: gapM as Metres };
}

// ---- The gas in a turn ----

export interface GasResult {
  /** The change of the understeer angle ANSWER_S after the gas, degrees: positive runs wide. */
  readonly changeDeg: Degrees;
  /** How far outside its circle the car is at the end of the time both records have, m; negative: inside. */
  readonly offsetM: Metres;
  /** The thrust of each axle ANSWER_S after the gas, N. */
  readonly thrustN: readonly [Newtons, Newtons];
  readonly frontShare: number;
  /** Before the gas: the front axle's share of the thrust, and whether a dog holds the axle behind the coupling cut off. */
  readonly before: { readonly frontShare: number; readonly apart: boolean };
  /** The load the gas took off the front axle by then, N. */
  readonly frontLostN: Newtons;
  readonly halfS: Seconds | null | undefined;
}

/** The last moment every record has. */
export const sharedEndS = (records: readonly K2Record[]): Seconds => Math.min(...records.map(k2Duration)) as Seconds;

export function gasResult(record: K2Record, couplingNm: NewtonMetres | null, endS: Seconds): GasResult {
  const m = sampleK2(record, (GAS_S + ANSWER_S) as Seconds, newK2Moment());
  const steady = sampleK2(record, GAS_S, newK2Moment());
  const thrustN = [(m.fx[0]! + m.fx[1]!) as Newtons, (m.fx[2]! + m.fx[3]!) as Newtons] as const;
  const all = thrustN[0] + thrustN[1];
  return {
    changeDeg: (understeerChange(record) * DEG) as Degrees,
    offsetM: (sampleK2(record, endS, newK2Moment()).offset - steady.offset) as Metres,
    thrustN,
    frontShare: all > 0 ? Math.min(1, Math.max(0, thrustN[0] / all)) : 0,
    before: { frontShare: frontThrust(record, 0 as Seconds, (GAS_S - record.sampleS) as Seconds), apart: steady.apart > 0 },
    frontLostN: (steady.fz[0]! + steady.fz[1]! - m.fz[0]! - m.fz[1]!) as Newtons,
    halfS: couplingNm === null ? undefined : halfInS(record, couplingNm, GAS_S),
  };
}

/**
 * What two tyre sizes of its own make of the difference between a car and the other one, from the three answers in degrees:
 * the car on its own tyres, the same car on the other one's, and the other car. `partDeg` is how much of the difference goes
 * away with them; negative: the difference grows, its own tyres hide some of it.
 *   'none': no clear difference either way; 'hidden': there is one only on alike tyres; 'share': the tyres make a part of it;
 *   'less': they make it smaller; 'all': without them nothing clear is left on that side, 'turned': the other car turns less then.
 */
export interface TyrePart {
  readonly kind: 'none' | 'hidden' | 'share' | 'less' | 'all' | 'turned';
  readonly partDeg: Degrees;
}
export function tyrePart(ownDeg: Degrees, alikeDeg: Degrees, otherDeg: Degrees): TyrePart {
  const [was, now] = [ownDeg - otherDeg, alikeDeg - otherDeg];
  const partDeg = (was < 0 ? -1 : 1) * (was - now);
  const clear = (d: number): boolean => Math.abs(d) >= EVEN_DEG;
  if (!clear(was)) return { kind: clear(now) ? 'hidden' : 'none', partDeg: partDeg as Degrees };
  if (was * now <= 0) return { kind: clear(now) ? 'turned' : 'all', partDeg: partDeg as Degrees };
  return { kind: partDeg < 0 ? 'less' : 'share', partDeg: partDeg as Degrees };
}

export interface GasVerdict {
  /** The car that turns less than the other one does, or null when nobody clearly does. */
  readonly wider: 0 | 1 | null;
  readonly gapDeg: Degrees;
}

export function gasVerdict(results: readonly [Pick<GasResult, 'changeDeg'>, Pick<GasResult, 'changeDeg'>]): GasVerdict {
  const gapDeg = Math.abs(results[0].changeDeg - results[1].changeDeg);
  return { wider: gapDeg < EVEN_DEG ? null : results[0].changeDeg > results[1].changeDeg ? 0 : 1, gapDeg: gapDeg as Degrees };
}
