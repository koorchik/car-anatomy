// The standing start of any drive in a few milliseconds (stage V9a): quasiStaticRun of runs.ts, the gearbox section's
// 0–100, taken to both axles, to a slippery road and to motors, for the designer to run on every change. It follows the
// protocol of the K2 launch (k2-runs.ts), which is that of runs.ts and awd-runs.ts: the engine held at the launch speed
// while the clutch brings its torque in over RUN.launchRampS, 98 % of what the driven tyres hold, a pause with the clutch
// open at each shift, or none behind a dual-clutch box. With motors it is k2-electric.ts's: the foot goes down in
// FOOT_S, each axle follows its load and its control keeps the slip.
//
// The car is one mass per gear on a pitch balance; the wheels turn faster than the road by the steady slip of the force
// they pull. What differs from the site's own quasi-static run is only its speed: a longer step and a table of the
// tyre's curve instead of a search on every step. tests/drivetrain-designer.test.ts holds one to the other, and both to
// the whole car of K2. No DOM, no text.

import { fullLoadTorque } from '../../drivetrain/engine-stub.ts';
import { SLIP_FLOOR_MS, SLIP_TARGET } from '../../drivetrain/control/motors.ts';
import type { CarGear } from '../../drivetrain/car-model.ts';
import { RUN } from '../../drivetrain/runs.ts';
import type { SpinLossDef } from '../../drivetrain/spec.ts';
import type { EngineTorqueMap } from '../../engine/torque-map.ts';
import { CrankRadPerS, type Kilograms, KmPerH, type Metres, MetresPerS, NewtonMetres, Newtons, Radians, RadPerS, RPM_PER_RAD_S, Seconds, SlipRatio } from '../../shared/units.ts';
import { G } from '../../vehicle/constants.ts';
import { roadLoadN, type RoadLoadCoeffs } from '../../vehicle/road-load.ts';
import { longitudinalPeakN, mfEval, newMfForces, type Tyre } from '../../vehicle/tyre.ts';
import { FOOT_S } from '../k2-electric.ts';
import { frontForceN, mostThrustN, type LinkLaw } from './link-law.ts';

const HUNDRED = 100 / 3.6;
/** Step of the run, s: every time of the protocol is a whole number of them. @source drivetrains/numerics */
const STEP_S = 0.01;
/** Below this road speed the wheels count as turning with the road, m/s (runs.ts). @source drivetrains/designer-launch */
const SLIP_FROM_MS = 3;
/** Points of the tyre's tables: over the load, and over the share of the peak force. @source drivetrains/numerics */
const LOADS = 48;
/** @source drivetrains/numerics */
const SHARES = 96;

/** The tyre along the road by tables: what the run asks of it thousands of times. */
export interface TyreTable {
  /** Peak force of one tyre on a dry road, N. */
  peakN(loadN: Newtons): Newtons;
  /** Slip at which a tyre pulls this share of its peak, dry; the peak's own slip at 1 and over. */
  slipAt(share: number): number;
  /** Share of its peak a tyre pulls at this slip, dry. */
  shareAt(slip: number): number;
}

const tables = new WeakMap<Tyre, TyreTable>();

/** The slip curve is taken at one load, the car's own mean: its shape hardly moves with the load. @source drivetrains/numerics */
export function tyreTable(tyre: Tyre, meanLoadN: Newtons): TyreTable {
  const known = tables.get(tyre);
  if (known) return known;
  const top = 6 * meanLoadN;
  const peaks = Float64Array.from({ length: LOADS + 1 }, (_, i) => (i === 0 ? 0 : longitudinalPeakN(tyre.set, Newtons((top * i) / LOADS))));
  const mf = newMfForces();
  const force = (k: number): number => {
    mfEval(tyre.set, SlipRatio(k), Radians(0), Radians(0), meanLoadN, 1, mf);
    return mf.fx;
  };
  let peakSlip = 0;
  let most = 0;
  for (let k = 0.002; k < 0.5; k += 0.002) {
    const f = force(k);
    if (f > most) [most, peakSlip] = [f, k];
  }
  const slips = Float64Array.from({ length: SHARES + 1 }, (_, i) => {
    if (i === SHARES) return peakSlip;
    // A tyre that pulls nothing turns a hair slower than the road: the set's own shift.
    let lo = -peakSlip;
    let hi = peakSlip;
    for (let n = 0; n < 30; n++) {
      const mid = (lo + hi) / 2;
      if (force(mid) / most < i / SHARES) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  });
  const read = (t: Float64Array, at: number): number => {
    const n = t.length - 1;
    const x = Math.min(n, Math.max(0, at));
    const i = Math.min(n - 1, Math.floor(x));
    return t[i]! + (t[i + 1]! - t[i]!) * (x - i);
  };
  const table: TyreTable = {
    peakN: (loadN) => Newtons(read(peaks, (loadN / top) * LOADS)),
    slipAt: (share) => read(slips, share * SHARES),
    shareAt: (slip) => force(slip) / most,
  };
  tables.set(tyre, table);
  return table;
}

/** The body on its wheels, SI. */
export interface QuasiBody {
  massKg: Kilograms;
  frontShare: number;
  cgHeightM: Metres;
  wheelbaseM: Metres;
  roadLoad: RoadLoadCoeffs;
  tyre: TyreTable;
}

/** An engine with its gearbox, down to the driven wheels. */
export interface GearedPower {
  kind: 'engine';
  map: EngineTorqueMap;
  launchOmega: CrankRadPerS;
  spinLoss: SpinLossDef;
  gears: readonly CarGear[];
  /** Behind the gearbox output: every ratio down to the wheel, and the losses on it. */
  outside: number;
  outsideEfficiency: number;
  /** Rolling radius of the wheels `outside` turns, and whether they are the front ones. */
  radiusM: Metres;
  byFront: boolean;
  /** Mass at the tyres in each gear, with the engine and without it, and with nothing that the drive turns, kg. */
  masses: { locked: readonly Kilograms[]; down: readonly Kilograms[]; body: Kilograms };
  powerShift: boolean;
  /** How long each upshift leaves the car without drive, s (shift-break.ts). */
  breaks: readonly Seconds[];
}

/** A motor on an axle: the force it has for the tyres at a road speed, N. */
export interface MotorPower {
  kind: 'motors';
  frontN(v: MetresPerS): Newtons;
  rearN(v: MetresPerS): Newtons;
  /** Mass at the tyres of what each motor turns, and the body's with the wheels no motor turns, kg. */
  spinning: { front: Kilograms; rear: Kilograms; body: Kilograms };
}

export interface QuasiLaunch {
  /** 0–100 km/h, s; null when the car does not get there. */
  toHundredS: Seconds | null;
  /** The highest speed of the run, km/h, and the speed at 5 s: what a car that never reaches 100 is compared by. */
  topKmh: KmPerH;
  at5sKmh: KmPerH;
  /** Share of the run to 100 km/h (or to its end) spent with the tyres as the limit. */
  gripShare: number;
}

const MAX_S = 60;
/** Acceleration below which a car in its top gear has all the speed it will get, m/s². @source drivetrains/numerics */
const SETTLED_MS2 = 0.005;

/** Force at the driven tyres from a torque at the gearbox input, N (runs.ts forceFromInput). */
export function gearedForceN(p: GearedPower, gear: CarGear, nm: NewtonMetres, omegaIn: RadPerS): Newtons {
  const spin = p.spinLoss.a * Math.sign(omegaIn) + p.spinLoss.b * omegaIn;
  return Newtons((p.outside * p.outsideEfficiency * gear.ratio * (gear.efficiency * nm - spin)) / p.radiusM);
}

/**
 * The launch. `lawAt` gives the link's bounds `t` seconds into it at the speed `v`: a coupling needs time to close. `mu`
 * is every wheel's surface as a share of dry friction.
 * @source drivetrains/designer-launch
 */
export function quasiLaunch(car: QuasiBody, power: GearedPower | MotorPower, lawAt: (t: Seconds, v: MetresPerS) => LinkLaw, mu: number): QuasiLaunch {
  const { massKg: m, tyre, roadLoad } = car;
  const weight = m * G;
  const lever = car.cgHeightM / car.wheelbaseM;
  const shift = power.kind === 'engine' ? (power.map.limitRpm - RUN.shiftMarginRpm) / RPM_PER_RAD_S : 0;
  const limit = power.kind === 'engine' ? power.map.limitRpm / RPM_PER_RAD_S : Number.POSITIVE_INFINITY;
  const topGear = power.kind === 'engine' ? power.gears.length - 1 : 0;
  let phase: 'launch' | 'drive' | 'lift' | 'shift' = 'launch';
  let g = 0;
  let since = 0;
  let back = Number.NEGATIVE_INFINITY;
  let v = 0;
  let a = 0;
  let toHundredS: number | null = null;
  let topKmh = 0;
  let at5sKmh = 0;
  let gripped = 0;
  let driven = 0;
  let steps = 0;
  for (; steps * STEP_S < MAX_S; steps++) {
    const t = steps * STEP_S;
    const loadR = Math.min(weight, (1 - car.frontShare) * weight + m * a * lever);
    const loadF = weight - loadR;
    const peakF = 2 * mu * tyre.peakN(Newtons(loadF / 2));
    const peakR = 2 * mu * tyre.peakN(Newtons(loadR / 2));
    const resist = v > 0 ? roadLoadN(roadLoad, MetresPerS(v), Radians(0)) : 0;
    const law = lawAt(Seconds(t), MetresPerS(v));
    let onGrip = false;
    if (power.kind === 'motors') {
      // The control lets each axle slip by SLIP_TARGET, or by SLIP_FLOOR_MS near standstill.
      const kept = tyre.shareAt(Math.max(SLIP_TARGET, SLIP_FLOOR_MS / Math.max(v, SLIP_FROM_MS)) / mu);
      const foot = Math.min(1, t / FOOT_S);
      // What spins the axle up never reaches its tyres; on the slip limit it is the motor's own business.
      const { spinning } = power;
      const front = foot * power.frontN(MetresPerS(v)) - spinning.front * a;
      const rear = foot * power.rearN(MetresPerS(v)) - spinning.rear * a;
      onGrip = front > kept * peakF || rear > kept * peakR;
      a = Math.max(0, Math.min(front, kept * peakF) + Math.min(rear, kept * peakR) - resist) / spinning.body;
    } else {
      const { masses } = power;
      const hold = mostThrustN(law, Newtons(RUN.gripTarget * peakF), Newtons(RUN.gripTarget * peakR));
      const thrust = Math.max(0, masses.body * a + resist);
      let slip = 0;
      if (v > SLIP_FROM_MS) {
        const front = frontForceN(law, Newtons(Math.min(thrust, hold)), Newtons(peakF), Newtons(peakR), peakF / (peakF + peakR));
        const share = power.byFront ? front / peakF : (thrust - front) / peakR;
        slip = tyre.slipAt(Math.min(share, 1)) * mu;
      }
      const gear = power.gears[g]!;
      const omegaIn = ((v * (1 + slip)) / power.radiusM) * power.outside * gear.ratio;
      if (phase === 'launch') {
        const engine = gearedForceN(power, gear, NewtonMetres(fullLoadTorque(power.map, power.launchOmega) * Math.min(1, t / RUN.launchRampS)), RadPerS(omegaIn));
        const [byEngine, byGrip] = [(engine - resist) / masses.down[g]!, (hold - resist) / masses.body];
        onGrip = byGrip < byEngine;
        a = Math.max(0, Math.min(byEngine, byGrip));
        if (omegaIn >= power.launchOmega) phase = 'drive';
      } else if (phase !== 'shift') {
        if (phase === 'drive' && omegaIn >= shift && g < power.gears.length - 1) {
          if (power.powerShift) g++;
          else {
            phase = 'lift';
            since = t;
          }
        }
        const ramp = phase === 'lift' ? Math.max(0, 1 - (t - since) / RUN.torqueRampS) : Math.min(1, (t - back) / RUN.torqueRampS);
        // Past the last gear there is no shift, and on the limiter the engine gives nothing more.
        const nm = g === topGear && omegaIn >= limit ? 0 : fullLoadTorque(power.map, CrankRadPerS(omegaIn));
        const engine = gearedForceN(power, gear, NewtonMetres(ramp * nm), RadPerS(omegaIn));
        const [byEngine, byGrip] = [(engine - resist) / masses.locked[g]!, (ramp * hold - resist) / masses.body];
        onGrip = phase === 'drive' && byGrip < byEngine;
        a = Math.min(byEngine, byGrip);
        if (phase === 'lift' && t - since >= RUN.torqueRampS - 1e-9) {
          phase = 'shift';
          since = t;
        }
      }
      if (phase === 'shift') {
        a = -resist / masses.down[g + 1]!;
        if (t - since >= power.breaks[g]! - 1e-9) {
          g++;
          phase = 'drive';
          back = t;
        }
      }
    }
    const next = Math.max(0, v + a * STEP_S);
    if (toHundredS === null) {
      driven++;
      if (onGrip) gripped++;
    }
    if (toHundredS === null && next >= HUNDRED) toHundredS = t + (STEP_S * (HUNDRED - v)) / (next - v);
    v = next;
    topKmh = Math.max(topKmh, v * 3.6);
    if (t < 5) at5sKmh = v * 3.6;
    if (toHundredS !== null && t >= 5) break;
    // The hill of its own resistance: the car goes no faster than this. An engine whose torque is only coming back after a
    // shift says nothing of the kind: the gear has not pulled yet.
    if (t >= 5 && a < SETTLED_MS2 && phase === 'drive' && g === topGear && t - back >= RUN.torqueRampS) break;
  }
  return { toHundredS: toHundredS as Seconds | null, topKmh: KmPerH(topKmh), at5sKmh: KmPerH(at5sKmh), gripShare: gripped / Math.max(1, driven) };
}
