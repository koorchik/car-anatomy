// Vectoring in a turn (stage V8c) without the page: what the visitor sets, the circle every lane goes round, and the yaw
// moment by the formula, with no tyre slipping, to set beside the runs. The runs are K2's circle (k2-runs.ts): the car
// goes round steadily, then the gas goes down to a thrust that is a share of its weight, so that circles of every radius
// compare at the same pull, and the hands hold the steering.
//
// The formulas take the control's own band (vectoring.ts LEAD_BAND): a clutch gives all it is asked to once its input
// leads the road by so much, and nothing where it falls behind. Where the visitor has the clutch held all the same, it
// brakes its wheel by as much as it would have driven it: an upper bound, since a tyre that is dragged by a per cent or
// less gives less than the clutch can hold, and the runs show how much.
//
// Signs as in corner.ts: the turn is to the left, a positive yaw moment turns the car into it, the right wheel is the
// outer one. No DOM, no three.js, no text.

import { BRAKE_YAW_PER_TURN } from '../drivetrain/control/brakes.ts';
import { LEAD_BAND, YAW_PER_TURN, type VectoringSplit } from '../drivetrain/control/vectoring.ts';
import { type Joules, type Kilograms, type KmPerH, Metres, type MetresPerS, type NewtonMetres, type Radians, Seconds } from '../shared/units.ts';
import type { DriverParams } from '../suspension/driver.ts';
import { G } from '../vehicle/constants.ts';
import { CORNER_DRIVER, GAS_S } from './corner.ts';
import { carChannel, K2_STRIDE, k2Duration, newK2Moment, sampleK2, wheelChannel, type K2Record } from './k2-record.ts';
import type { CircleRun } from './k2-runs.ts';
import { driveYawNm } from './overlay-frame.ts';
import { TIGHT_DRIVER } from './turn-driver.ts';
import { twinClutchMargin, type TwinClutchGeometry } from './vectoring-limits.ts';

// ---- What the visitor sets ----

export interface VectorSetup {
  /** Radius of the circle, m, and the thrust the gas asks for, as a share of the car's weight. */
  readonly radiusM: Metres;
  readonly pullG: number;
  /** The twin clutch stays closed where its wheel outruns the housing, in place of letting go. */
  readonly hold: boolean;
}
export type VectorNumber = 'radiusM' | 'pullG';

/** @source drivetrains/panel-ranges */
export const VECTOR_RANGES: Readonly<Record<VectorNumber, { min: number; max: number; step: number }>> = {
  radiusM: { min: 4, max: 100, step: 0.5 },
  pullG: { min: 0.05, max: 0.3, step: 0.05 },
};

/** A wide turn on light gas: there the clutches push the outer wheel. @source drivetrains/vector-scene */
export const VECTOR_STOCK: VectorSetup = Object.freeze({ radiusM: Metres(50), pullG: 0.1, hold: false });

/** Lateral acceleration of the steady turn, a share of g, the same on every radius [our choice: a brisk turn every road tyre holds]. @source drivetrains/vector-scene */
export const VECTOR_LATERAL_G = 0.4;

/** Ford's own example of a left turn (infographic of February 2015): 55 % to the rear axle, 90 % of that to the outer wheel. @source drivetrains/ford-example */
export const FORD_SPLIT = { share: 0.55, outer: 0.9 } as const;

/** On circles tighter than this the hands look nearer and turn further, m. @source drivetrains/vector-scene */
const TIGHT_FROM_M = 10;
/** How long the record goes on after the gas, s. @source drivetrains/vector-scene */
const AFTER_S = 2;

export const vectorSpeedKmh = (radiusM: Metres): KmPerH => (3.6 * Math.sqrt(VECTOR_LATERAL_G * G * radiusM)) as KmPerH;

export function editVector(setup: VectorSetup, change: Partial<VectorSetup>): VectorSetup {
  const within = (key: VectorNumber): number => {
    const { min, max, step } = VECTOR_RANGES[key];
    const v = change[key];
    if (v === undefined || !Number.isFinite(v)) return setup[key];
    return Number((Math.round(Math.min(max, Math.max(min, v)) / step) * step).toFixed(6));
  };
  return { radiusM: within('radiusM') as Metres, pullG: within('pullG'), hold: typeof change.hold === 'boolean' ? change.hold : setup.hold };
}

export const isStockVector = (s: VectorSetup): boolean => s.radiusM === VECTOR_STOCK.radiusM && s.pullG === VECTOR_STOCK.pullG && s.hold === VECTOR_STOCK.hold;

export function vectorRun({ radiusM, pullG }: VectorSetup): { kind: 'circle' } & Partial<CircleRun> {
  const driver: DriverParams = radiusM < TIGHT_FROM_M ? TIGHT_DRIVER : CORNER_DRIVER;
  // `pullG` stands in the place of the pedal: full gas would be asked for without it.
  return { kind: 'circle', radiusM, speedKmh: vectorSpeedKmh(radiusM), step: { atS: GAS_S, pedal: 1, pullG, hands: 'held' }, maxS: (GAS_S + AFTER_S) as Seconds, driver };
}

export const fordSplit = (hold: boolean): VectoringSplit => ({ ...FORD_SPLIT, hold });

// ---- The formula ----

export interface VectorCar {
  massKg: Kilograms;
  wheelbaseM: Metres;
  /** Track and rolling radius of the axle with the unit, m. */
  trackM: Metres;
  radiusM: Metres;
}

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

/** Yaw moment of the twin clutch on a circle, N·m: Ford's split of the thrust, as far as the housing leads the outer wheel. */
export function twinClutchYawNm(car: VectorCar, geometry: TwinClutchGeometry, s: VectorSetup, atRadiusM = s.radiusM): NewtonMetres {
  const lead = clamp(twinClutchMargin(geometry, atRadiusM) / (atRadiusM * LEAD_BAND), s.hold ? -1 : 0, 1);
  const axleN = FORD_SPLIT.share * s.pullG * car.massKg * G;
  const outer = FORD_SPLIT.outer * lead;
  // The inner wheel is always slower than the housing. Let go, the outer clutch takes the inner one's torque with it.
  const inner = s.hold ? 1 - FORD_SPLIT.outer : Math.min(1 - FORD_SPLIT.outer, outer);
  return (((outer - inner) * axleN * car.trackM) / 2) as NewtonMetres;
}

/** The same of a superposition stage `ratio` faster than the differential's case, no more than `maxDeltaNm` between the wheels. */
export function superpositionYawNm(car: VectorCar, unit: { ratio: number; maxDeltaNm: NewtonMetres }, atRadiusM: Metres): NewtonMetres {
  const lead = clamp((unit.ratio - car.trackM / (2 * atRadiusM)) / LEAD_BAND, 0, 1);
  return (lead * Math.min(car.massKg * car.wheelbaseM * YAW_PER_TURN * VECTOR_LATERAL_G * G, (unit.maxDeltaNm * car.trackM) / (2 * car.radiusM))) as NewtonMetres;
}

/** And of the brake on the inner wheel: it needs no lead, so it is the same on every radius. */
export const brakeYawNm = (car: VectorCar): NewtonMetres => (car.massKg * car.wheelbaseM * BRAKE_YAW_PER_TURN * VECTOR_LATERAL_G * G) as NewtonMetres;

// ---- What the figures are made of ----

/** The window of the figures, s after the gas: the clutches and the tyres have answered, and the speed has hardly changed. @source drivetrains/vector-scene */
export const VECTOR_FROM_S = Seconds(0.3);
/** @source drivetrains/vector-scene */
export const VECTOR_TO_S = Seconds(1.5);

export interface VectorFigures {
  /** Mean yaw moment of the wheels' thrust over the window, N·m, and the mean understeer angle, rad. */
  yawNm: NewtonMetres;
  understeer: Radians;
  /** Speed once the car has gone `arcM` from the gas on, m/s. */
  speedMs: MetresPerS;
  /** Heat of the brakes and of the wheels' clutches from the gas on over the same way, J. */
  brakeJ: Joules;
  clutchJ: Joules;
}

/** How far a car goes in its record from the gas on, m. */
export function arcOf(record: K2Record): Metres {
  const v = carChannel('v');
  let arc = 0;
  for (let i = Math.round(GAS_S / record.sampleS); i < record.samples - 1; i++) arc += record.data[i * K2_STRIDE + v]! * record.sampleS;
  return arc as Metres;
}

/** The figures of a lane over the way every lane has gone (`arcM`, the shortest of arcOf). */
export function vectorFigures(record: K2Record, tracksM: readonly [Metres, Metres], arcM: Metres): VectorFigures {
  const m = newK2Moment();
  const out: VectorFigures = { yawNm: 0 as NewtonMetres, understeer: 0 as Radians, speedMs: 0 as MetresPerS, brakeJ: 0 as Joules, clutchJ: 0 as Joules };
  let n = 0;
  for (let t = GAS_S + VECTOR_FROM_S; t <= Math.min(k2Duration(record), GAS_S + VECTOR_TO_S) + 1e-9; t += record.sampleS) {
    sampleK2(record, t as Seconds, m);
    out.yawNm = (out.yawNm + driveYawNm(m.fx, tracksM)) as NewtonMetres;
    out.understeer = (out.understeer + m.understeer) as Radians;
    n++;
  }
  out.yawNm = (out.yawNm / Math.max(1, n)) as NewtonMetres;
  out.understeer = (out.understeer / Math.max(1, n)) as Radians;
  const { data, sampleS } = record;
  const from = Math.round(GAS_S / sampleS);
  const read = (i: number, channel: number): number => data[i * K2_STRIDE + channel]!;
  const all = (i: number, name: 'brakeJ' | 'sideW'): number => [0, 1, 2, 3].reduce((s, k) => s + read(i, wheelChannel(name, k)), 0);
  let arc = 0;
  let i = from;
  for (; i < record.samples - 1 && arc < arcM - 1e-6; i++) {
    arc += read(i, carChannel('v')) * sampleS;
    out.clutchJ = (out.clutchJ + all(i, 'sideW') * sampleS) as Joules;
  }
  out.speedMs = read(i, carChannel('v')) as MetresPerS;
  out.brakeJ = (all(i, 'brakeJ') - all(from, 'brakeJ')) as Joules;
  return out;
}
