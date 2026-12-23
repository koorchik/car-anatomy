// The gearbox designer's model (gearbox plan, the designer's model): ratios, steps and range, traction of every gear
// against the road load, v_max and its gear, revs at 100 and 120 km/h in top, the drop on every upshift and whether
// the engine stays in its power band, the steepest grade first gear pulls away on, and the standing start to 100 km/h
// and over 400 m with the synchroniser's time on every shift, and each gear's efficiency (stage K9a); the teeth's
// strength (strength.ts), the synchronisers' hard shifts (synchro.ts), the clutch and damper (clutch.ts), the mesh
// tones (mesh-sound.ts) and the mass (mass.ts) (stage K9b).
//
// Quasi-static: the sensitivity checks run the model twice per control, and the plan wants it inside 15 ms on the
// heaviest box (tests/gearbox-designer 7), where the whole core would need about 20 000 steps. The standing start
// follows the protocol of src/drivetrain/runs.ts step for step (the launch at a held engine speed with the clutch's
// torque rising, full load after it locks, the driver keeping the driven tyres at GRIP_TARGET of their peak with weight
// transfer, the tyre's steady slip in the engine speed, upshifts with the torque going and coming back), on the same
// masses, efficiencies, tyre and road load, but with steps sized by speed instead of 1 ms. Three things are the
// designer's own:
// - the shift point: the plan's driver shifts where the next gear pulls at least as hard, or at the rev limit
//   (upshiftOmega). On every car of the catalogue that point lies past the limit, so it is runs.ts's shift at the limit;
// - the synchroniser: the clutch stays open for the driver's RUN.shiftS or until the synchroniser of the new gear has
//   matched the speeds (synchro-math.ts, with the design's cones, lining, cone angle and the driver's force), whichever
//   is longer, as the whole model's driver waits for the sleeve to lock;
// - the clutch: at the launch it passes no more than its kinetic capacity.
// On a catalogue car both agree with the whole model within 3 % (tests/drivetrain-vehicle 7).
//
// The shift by type (gearbox plan, the designer's model; stage K10b):
// - layshaft and transaxle: the driver's foot lifts and comes back over RUN.torqueRampS, the clutch stays open for the
//   longer of RUN.shiftS and the synchroniser's time;
// - dual-clutch: the next gear waits pre-selected on the other shaft and the clutches swap, so the drive is never broken:
//   the force falls from i_old·T_e to i_new·T_e at once (the torque phase of research §8), and the synchroniser's time
//   is the pre-selection's, which the run never waits for;
// - dog box: a flat shift with the ignition cut, DOG_SHIFT_S without drive and no foot to lift (dog-layout.ts).

import { DISC_HUB } from '../drivetrain/elements.ts';
import { dctSpeedRatio } from '../drivetrain/layouts/dct.ts';
import { speedRatio } from '../drivetrain/layouts/transaxle.ts';
import { RUN } from '../drivetrain/runs.ts';
import type { Gearbox, StateInfo } from '../drivetrain/topology.ts';
import { mapValue, peakPower, peakTorque, powerKw, type EngineTorqueMap } from '../engine/torque-map.ts';
import { G } from '../vehicle/constants.ts';
import { roadLoadN } from '../vehicle/road-load.ts';
import { mfEval, newMfForces } from '../vehicle/tyre.ts';
import type { MfSet } from '../vehicle/tyre-data.ts';
import { clutchFigures, type ClutchFigures } from './clutch.ts';
import { axleOutside, type GearboxDesign } from './design.ts';
import { DOG_SHIFT_S, dogFigures, type DogFigures } from './dog-layout.ts';
import { lineModel, type DesignLine } from './line.ts';
import { ownLine } from './line-car.ts';
import { gearboxMass, type MassFigures } from './mass.ts';
import { gearTones, type GearTones } from './mesh-sound.ts';
import { gearboxStrength, type GearStrength } from './strength.ts';
import { shiftTime, synchroFigures, type SynchroFigures } from './synchro.ts';
import { designBuild, type DesignLayout, type DesignTeeth } from './to-spec.ts';
import type { PickedPair } from './teeth.ts';
import { axleGripN, clutchKineticNm, designVehicle, type DesignEngine, type DesignVehicle } from './vehicle.ts';

const RPM = 30 / Math.PI;
const KMH = 3.6;
/** Below this road speed the slip is not in the engine speed: the tyre's low-speed range (runs.ts). */
const SLIP_SPEED = 3;
/** Share of the peak power that counts as the engine's power band [estimate]. */
export const BAND_SHARE = 0.85;

export interface GearFigures {
  gear: number;
  /** The gear's own ratio, input over output shaft (what makers publish), and with the final drive. */
  ratio: number;
  overall: number;
  /** What the ladder or the visitor asked for. */
  target: number;
  /** i_k/i_{k+1}; null in top. */
  step: number | null;
  /** The gear's power path with the final drive. */
  efficiency: number;
  kmhPer1000: number;
  kmhAtLimit: number;
  /** Force at the wheels at the engine's peak torque, N. */
  peakForceN: number;
  /** Null: the direct gear. */
  pair: PickedPair | null;
}

export interface ShiftFigures {
  from: number;
  to: number;
  rpmBefore: number;
  rpmAfter: number;
  /** The engine lands at or above the bottom of its power band. */
  inBand: boolean;
  /** The new gear's synchroniser matching the speeds, s (synchro-math.ts): a dual-clutch box's pre-selection; 0 for dogs. */
  syncS: number;
  /**
   * How long the drive is broken: at the clutch, the driver's RUN.shiftS or the synchroniser, whichever is longer; 0 in
   * a dual-clutch box; the ignition cut of a dog box, s.
   */
  pauseS: number;
}

export interface TractionCurves {
  kmh: number[];
  /** Per forward gear, the force at the wheels at full load, N; null outside idle to the rev limit. */
  gears: Array<Array<number | null>>;
  roadLoadN: number[];
}

export interface GearboxPerformance {
  gears: GearFigures[];
  /** Null: a dog box has no reverse. */
  reverse: { ratio: number; overall: number; teeth: number[] } | null;
  /** Layshaft: the constant-mesh pair's ratio. */
  mainRatio: number | null;
  /** The final drive: a transaxle's from its teeth. */
  finalDrive: number;
  /** First over top. */
  range: number;
  vmaxKmh: number;
  vmaxGear: number;
  /** v_max is where the rev limiter stops the car, not the drag. */
  vmaxAtLimiter: boolean;
  topRpmAt100: number;
  topRpmAt120: number;
  /** Steepest grade, per cent, on which first gear pulls the car away. */
  startGradePct: number;
  zeroTo100S: number | null;
  zeroTo400mS: number | null;
  at400mKmh: number | null;
  shifts: ShiftFigures[];
  /** Engine speeds where the full-load power is at least BAND_SHARE of its peak. */
  powerBand: [number, number];
  /** Inertia that changes speed with the input shaft while the clutch is open, kg·m². */
  inputInertia: number;
  traction: TractionCurves;
  /** The engine's peak torque at the input, N·m: what the teeth are judged at. */
  peakTorqueNm: number;
  /** Per forward gear. */
  strength: GearStrength[];
  synchro: SynchroFigures;
  clutch: ClutchFigures;
  tones: GearTones[];
  mass: MassFigures;
  /** A dog box's dogs; null for the other types. */
  dogs: DogFigures | null;
}

/** A forward gear as the quasi-static model drives it. */
interface GearModel {
  /** Input speed per wheel speed. */
  overall: number;
  /** The box's own efficiency in this gear (the final drive's is the vehicle's axleEfficiency). */
  efficiency: number;
  /** Equivalent masses at the driven tyres: everything locked, and with the engine side standing (clutch open). */
  mLocked: number;
  mDown: number;
}

// ---- The tyre's steady slip (as runs.ts, by Newton instead of bisection) ----

const mf = newMfForces();
const peaks = new WeakMap<MfSet, Map<number, { kappa: number; fx: number }>>();

/** The peak of the force along the road at this load, by golden section below κ = 0.5, cached per 10 N of load. */
function peakSlip(set: MfSet, fz: number): { kappa: number; fx: number } {
  let cache = peaks.get(set);
  if (!cache) peaks.set(set, (cache = new Map()));
  const key = Math.round(fz / 10);
  const hit = cache.get(key);
  if (hit) return hit;
  const at = (k: number) => {
    mfEval(set, k, 0, 0, fz, 1, mf);
    return mf.fx;
  };
  let lo = 0;
  let hi = 0.5;
  for (let i = 0; i < 50; i++) {
    const m1 = hi - 0.618 * (hi - lo);
    const m2 = lo + 0.618 * (hi - lo);
    if (at(m1) < at(m2)) lo = m1;
    else hi = m2;
  }
  const kappa = (lo + hi) / 2;
  const peak = { kappa, fx: at(kappa) };
  cache.set(key, peak);
  return peak;
}

/** Steady slip at which one tyre at load fz pulls `force`; the peak slip if it cannot. */
export function steadySlip(set: MfSet, force: number, fz: number): number {
  const peak = peakSlip(set, fz);
  if (force >= peak.fx) return peak.kappa;
  let lo = -0.5;
  let hi = peak.kappa;
  let k = 0;
  for (let i = 0; i < 40; i++) {
    mfEval(set, k, 0, 0, fz, 1, mf);
    const f = mf.fx - force;
    if (Math.abs(f) < 1e-7 * fz) return k;
    if (f < 0) lo = k;
    else hi = k;
    const next = k - f / mf.dFxdKappa;
    k = mf.dFxdKappa > 0 && next > lo && next < hi ? next : (lo + hi) / 2;
  }
  return k;
}

// ---- The model ----

interface Model {
  v: DesignVehicle;
  box: Gearbox;
  teeth: DesignTeeth;
  layout: DesignLayout;
  gears: GearModel[];
  states: StateInfo[];
  /** Body mass with the undriven wheels, kg. */
  mBody: number;
  /** Engine speed of the launch and the rev limit, rad/s. */
  omegaLaunch: number;
  omegaLimit: number;
  /** Engine speed of each upshift k → k+1, rad/s (upshiftOmega). */
  shiftOmegas: number[];
  /** Time without drive on each upshift k → k+1, s. */
  pauses: number[];
  syncs: number[];
  /** The foot's lift before an upshift and its return after it, s; 0 where there is no foot to lift. */
  liftS: number;
  rampS: number;
  inputInertia: number;
}

/** The forward gears' states, first first: a dog box's turn the output backwards, which the axle does not mind. */
export const forwardStates = (box: Gearbox): StateInfo[] =>
  box.states.filter((s) => s.kind === 'gear' && /^\d+$/.test(s.name) && s.ratio !== null && s.ratio !== 0).sort((a, b) => Number(a.name) - Number(b.name));

/**
 * Full-load torque at input speed ω, N·m: the map's steady full load with the boost a turbo holds at that speed. The
 * engine stub the runs of runs.ts step with (engine-stub.ts) asks for an atmospheric charge, which is the same on an
 * engine without a turbo; turbo lag is not in a quasi-static run.
 */
const fullLoadTorque = (map: EngineTorqueMap, omega: number): number => mapValue(map, map.wotNm, Math.min(omega * RPM, map.limitRpm));

const spin = (v: DesignVehicle, omegaIn: number): number => v.spinLoss.a * Math.sign(omegaIn) + v.spinLoss.b * omegaIn;

/** Steady force at the driven tyres from torque T at the input, N (runs.ts forceFromInput). */
const forceFrom = (m: Pick<Model, 'v'>, g: GearModel, torque: number, omegaIn: number): number =>
  (g.overall * m.v.axleEfficiency * (g.efficiency * torque - spin(m.v, omegaIn))) / m.v.radius;

/**
 * Engine speed at which the driver leaves gear `from` for `to` (gearbox plan, the designer's model): the lowest speed
 * at which the next gear pulls at least as hard at the same road speed, or the rev limit if it never does below it.
 * An engine whose power holds to the limit (every car of the catalogue) shifts at the limit, as runs.ts does; one whose
 * power falls away before it, such as a diesel or an old long-stroke engine, shifts earlier. Searched in 25 rpm steps
 * from where the next gear would land at idle, then halved down to a hundredth of a revolution per minute.
 */
function upshiftOmega(v: DesignVehicle, from: GearModel, to: GearModel): number {
  const map = v.map;
  const limit = map.limitRpm / RPM;
  const k = to.overall / from.overall;
  const pulls = (omega: number): boolean =>
    forceFrom({ v }, to, fullLoadTorque(map, omega * k), omega * k) >= forceFrom({ v }, from, fullLoadTorque(map, omega), omega);
  const step = 25 / RPM;
  let lo = Math.max(map.idleRpm / RPM, map.idleRpm / RPM / k);
  if (lo >= limit) return limit;
  if (pulls(lo)) return lo;
  for (let hi = lo + step; lo < limit; lo = hi, hi += step) {
    hi = Math.min(hi, limit);
    if (!pulls(hi)) continue;
    let a = lo;
    let b = hi;
    while ((b - a) * RPM > 0.01) {
      const mid = (a + b) / 2;
      if (pulls(mid)) b = mid;
      else a = mid;
    }
    return b;
  }
  return limit;
}

/** Axle loads at acceleration ax on a grade, N (longitudinal.ts). */
function axleLoads(v: DesignVehicle, ax: number, grade = 0): { front: number; rear: number } {
  const m = v.massKg;
  const a = v.wheelbaseM * (1 - v.frontShare);
  const rear = (m * G * (a * Math.cos(grade) + v.cgHeightM * Math.sin(grade))) / v.wheelbaseM + (m * ax * v.cgHeightM) / v.wheelbaseM;
  return { front: m * G * Math.cos(grade) - rear, rear };
}

/** The most the driven tyres pull at this acceleration and on this grade, N (axleGripN). */
function tyreGripN(v: DesignVehicle, ax: number, grade = 0, at?: { t: number; v: number }): number {
  const { front, rear } = axleLoads(v, ax, grade);
  return axleGripN(v, front, rear, at);
}

/** The driven tyres as one slip has them: how many, and the load on each, the mean one where both axles pull. */
function drivenTyres(v: DesignVehicle, ax: number): { count: number; loadN: number } {
  const { front, rear } = axleLoads(v, ax);
  return v.both ? { count: 4, loadN: (front + rear) / 4 } : { count: 2, loadN: (v.drive === 'rwd' ? rear : front) / 2 };
}

/**
 * The most the driven tyres pull, N: their peak force under the weight transfer of the acceleration it gives against a
 * road load `resistN`, with the tyre and axle loads of the standing start but without its careful driver's margin. The
 * car builder (stage C4) reads it for wheelspin and for elasticity, so its grip is this model's.
 */
export function drivenGripN(v: DesignVehicle, resistN: number): number {
  const peak = (ax: number): number => tyreGripN(v, ax);
  let f = peak(0);
  for (let k = 0; k < 8; k++) f = peak(Math.max(0, (f - resistN) / v.massKg));
  return f;
}

/**
 * The design's vehicle as the model drives it: on its own axle, or on a driveline (line.ts). A car whose engine turns
 * both axles always takes its own.
 */
export function modelVehicle(d: GearboxDesign, own?: DesignEngine, line?: DesignLine | null): DesignVehicle {
  const on = lineOf(d, line);
  return on ? lineModel(d, on, own).v : designVehicle(d, own);
}

const lineOf = (d: GearboxDesign, line?: DesignLine | null): DesignLine | null => {
  if (line) return line;
  const driveline = ownLine(d.car);
  return driveline && { driveline };
};

function buildModel(d: GearboxDesign, own?: DesignEngine, line?: DesignLine | null): Model {
  const { box, teeth, layout } = designBuild(d);
  const on = lineOf(d, line);
  const lined = on && lineModel(d, on, own);
  const v = lined ? lined.v : designVehicle(d, own);
  const map = v.map;
  const states = forwardStates(box);
  const inertia = box.inertia;
  const r = v.radius;
  const mBody = lined ? lined.mBody : v.massKg + (2 * v.wheelInertia) / v.otherRadius ** 2;
  const engineSide = map.inertia + v.damper.inertia;
  const gears = states.map((s, k): GearModel => {
    if (lined) return lined.gears[k]!;
    const overall = Math.abs(s.ratio!) * v.axleRatio;
    let box2 = 0;
    s.speeds!.forEach((w, i) => (box2 += inertia[i]! * w * w));
    // Per unit wheel speed: the box and the disc hub at the input's speed, the axle beyond it, the driven wheels.
    const down = (box2 + DISC_HUB) * overall * overall + v.axleInertia + 2 * v.wheelInertia;
    return {
      overall,
      efficiency: s.efficiency ?? 1,
      mLocked: (down + engineSide * overall * overall) / (r * r) + mBody,
      mDown: down / (r * r) + mBody,
    };
  });
  // The input side with the clutch open and the output held: the input coordinate's column of P.
  const col = box.basis.indexOf(box.spec.input);
  let inputInertia = DISC_HUB;
  box.P.forEach((row, i) => (inputInertia += inertia[i]! * row[col]! ** 2));
  const omegaLimit = map.limitRpm / RPM;
  const omegaLaunch = Math.min(peakTorque(map).rpm, RUN.launchShare * map.limitRpm) / RPM;
  const syncs: number[] = [];
  const pauses: number[] = [];
  const shiftOmegas: number[] = [];
  for (let k = 0; k + 1 < gears.length; k++) {
    const omega = upshiftOmega(v, gears[k]!, gears[k + 1]!);
    const t = shiftTime(d, box, k + 2, gears[k]!.overall, gears[k + 1]!.overall, omega, inputInertia, v);
    shiftOmegas.push(omega);
    syncs.push(t);
    pauses.push(d.type === 'dct' ? 0 : d.type === 'dog' ? DOG_SHIFT_S : Math.max(RUN.shiftS, t));
  }
  const foot = d.type === 'layshaft' || d.type === 'transaxle' ? RUN.torqueRampS : 0;
  return { v, box, teeth, layout, gears, states, mBody, omegaLaunch, omegaLimit, shiftOmegas, pauses, syncs, liftS: foot, rampS: foot, inputInertia };
}

/** Force per unit slip of the driven tyres at rest on the level, N: at road-load forces the slip is linear in the force. */
function slipStiffness(m: Model): number {
  const { count, loadN } = drivenTyres(m.v, 0);
  mfEval(m.v.tyre.set, 0, 0, 0, loadN, 1, mf);
  return count * mf.dFxdKappa;
}

/** Road speed at which gear g brings the engine to its rev limit while the tyres pull only the road load, m/s. */
function limiterSpeed(m: Model, g: GearModel, stiffness: number): number {
  const plain = (m.v.map.limitRpm / RPM / g.overall) * m.v.radius;
  let v = plain;
  for (let k = 0; k < 6; k++) v = plain / (1 + roadLoadN(m.v.roadLoad, v, 0) / stiffness);
  return v;
}

/** The standing start: times to 100 km/h and over 400 m. */
function standingStart(m: Model): { zeroTo100S: number | null; zeroTo400mS: number | null; at400mKmh: number | null } {
  const { v, gears } = m;
  const map = v.map;
  const rl = v.roadLoad;
  const set = v.tyre.set;
  const r = v.radius;
  const launchNm = Math.min(fullLoadTorque(map, m.omegaLaunch), clutchKineticNm(v.clutch));
  const hold = limiterSpeed(m, gears[gears.length - 1]!, slipStiffness(m));
  const mark = 100 / KMH;
  let z100: number | null = null;
  let z400: number | null = null;
  let at400: number | null = null;
  // 'limit': top gear at the rev limit, where the limiter holds the car (runs.ts never gets there on a catalogue car).
  let phase: 'launch' | 'drive' | 'lift' | 'shift' | 'limit' = 'launch';
  let g = 0;
  let liftT = 0;
  let shiftT = 0;
  let backT = Number.NEGATIVE_INFINITY;
  let t = 0;
  let vel = 0;
  let x = 0;
  let aPrev = 0;

  /** Slip, input speed and acceleration at (t, vel) with the weight transfer and slip of acceleration `aw`. */
  const state = (tt: number, vv: number, aw: number): { a: number; omegaIn: number } => {
    const { count, loadN: fz } = drivenTyres(v, aw);
    const grip = RUN.gripTarget * tyreGripN(v, aw, 0, { t: tt, v: vv });
    const resist = vv > 0 ? roadLoadN(rl, vv, 0) : 0;
    const gear = gears[g]!;
    const kappa = vv > SLIP_SPEED ? steadySlip(set, (m.mBody * aw + resist) / count, fz) : 0;
    const omegaIn = ((vv * (1 + kappa)) / r) * gear.overall;
    let a: number;
    if (phase === 'launch') {
      const engine = forceFrom(m, gear, launchNm * Math.min(1, tt / RUN.launchRampS), omegaIn);
      a = Math.max(0, Math.min((engine - resist) / gear.mDown, (grip - resist) / m.mBody));
    } else if (phase === 'shift') {
      a = -resist / gears[g + 1]!.mDown;
    } else {
      const ramp =
        phase === 'lift' ? (m.liftS > 0 ? Math.max(0, 1 - (tt - liftT) / m.liftS) : 0) : m.rampS > 0 ? Math.min(1, (tt - backT) / m.rampS) : 1;
      const engine = forceFrom(m, gear, ramp * fullLoadTorque(map, omegaIn), omegaIn);
      a = Math.min((engine - resist) / gear.mLocked, (ramp * grip - resist) / m.mBody);
      // The limiter cuts the fuel as often as it takes to hold the speed it allows; past the drag the car slows on its own.
      if (phase === 'limit' && vv >= hold) a = Math.min(a, 0);
    }
    return { a, omegaIn };
  };

  /** Road speed at which the input reaches omega in the present gear with this slip. */
  const speedAt = (omega: number, omegaIn: number): number => (omegaIn > 0 ? (vel * omega) / omegaIn : Infinity);

  while (t < 60) {
    const now = state(t, vel, aPrev);
    const was = phase;
    const gWas = g;
    // Phase changes, checked at the start of each step as runs.ts does.
    if (phase === 'launch' && now.omegaIn >= m.omegaLaunch * (1 - 1e-9)) phase = 'drive';
    if (phase === 'drive' && now.omegaIn >= (m.shiftOmegas[g] ?? m.omegaLimit) * (1 - 1e-9)) {
      if (g < gears.length - 1) {
        phase = 'lift';
        liftT = t;
      } else phase = 'limit';
    }
    if (phase === 'lift' && t - liftT >= m.liftS - 1e-12) {
      phase = 'shift';
      shiftT = t;
    }
    if (phase === 'shift' && t - shiftT >= m.pauses[g]! - 1e-12) {
      g++;
      phase = 'drive';
      backT = t;
    }
    const k1 = phase === was && g === gWas ? now : state(t, vel, aPrev);
    // The step: short in the ramps, else sized so that the speed changes by about 0.3 m/s; landing on the next event.
    let dt: number;
    if (phase === 'lift') dt = Math.min(0.015, liftT + m.liftS - t);
    else if (phase === 'shift') dt = Math.min(0.05, shiftT + m.pauses[g]! - t);
    else {
      // A car that has nearly stopped gaining speed takes long steps: nothing happens there but the slow approach.
      dt = Math.min(0.25, 0.3 / Math.max(Math.abs(k1.a), 0.1));
      if (phase === 'launch' && t < RUN.launchRampS) dt = Math.min(dt, 0.01, RUN.launchRampS - t);
      if (phase === 'drive' && t - backT < m.rampS) dt = Math.min(dt, 0.015, backT + m.rampS - t);
      const target = phase === 'launch' ? m.omegaLaunch : phase === 'drive' ? (m.shiftOmegas[g] ?? m.omegaLimit) : Infinity;
      const reach = speedAt(target, k1.omegaIn);
      if (k1.a > 0 && Number.isFinite(reach)) dt = Math.min(dt, Math.max(1e-4, ((reach - vel) / k1.a) * 1.0005));
      if (phase === 'limit' && k1.a > 0 && vel < hold) dt = Math.min(dt, Math.max(1e-4, ((hold - vel) / k1.a) * 1.0005));
    }
    dt = Math.max(dt, 1e-5);
    const half = state(t + dt / 2, Math.max(0, vel + (k1.a * dt) / 2), k1.a);
    const free = Math.max(0, vel + half.a * dt);
    const v1 = phase === 'limit' && vel <= hold ? Math.min(hold, free) : free;
    const x1 = x + ((vel + v1) / 2) * dt;
    if (z100 === null && v1 >= mark && v1 > vel) z100 = t + ((mark - vel) / (v1 - vel)) * dt;
    if (z400 === null && x1 >= 400 && x1 > x) {
      const s = (400 - x) / (x1 - x);
      z400 = t + s * dt;
      at400 = (vel + s * (v1 - vel)) * KMH;
    }
    aPrev = half.a;
    t += dt;
    vel = v1;
    x = x1;
    if (z100 !== null && z400 !== null) break;
  }
  return { zeroTo100S: z100, zeroTo400mS: z400, at400mKmh: at400 };
}

/**
 * Steady force at the driven tyres at full load in gear g at speed vel, N, with the tyre's small slip at that force; the
 * engine's torque is the limit's where that slip would take it past the limit.
 */
function wheelForce(m: Model, g: GearModel, vel: number, slipStiffness: number): number {
  const omegaMax = m.v.map.limitRpm / RPM;
  let kappa = 0;
  let force = 0;
  for (let i = 0; i < 4; i++) {
    const omegaIn = Math.min(omegaMax, ((vel * (1 + kappa)) / m.v.radius) * g.overall);
    force = forceFrom(m, g, fullLoadTorque(m.v.map, omegaIn), omegaIn);
    kappa = force / slipStiffness;
  }
  return force;
}

/**
 * Top speed on the level, its gear and whether the rev limiter sets it (runs.ts steadyTopSpeed, the slip linear in
 * the force at these small forces). Each gear tops out where its full-load force meets the road load, or at the speed
 * where the engine reaches the limit while the tyres pull only the road load, whichever is lower; the best gear wins.
 */
function topSpeed(m: Model): { v: number; gear: number; atLimiter: boolean } {
  const stiffness = slipStiffness(m);
  const rl = m.v.roadLoad;
  let best = { v: 0, gear: m.gears.length, atLimiter: false };
  m.gears.forEach((g, i) => {
    const limit = limiterSpeed(m, g, stiffness);
    const surplus = (vel: number) => wheelForce(m, g, vel, stiffness) - roadLoadN(rl, vel, 0);
    let top = { v: limit, atLimiter: true };
    if (!(surplus(limit) > 0)) {
      let lo = 0;
      let hi = limit;
      for (let k = 0; k < 40; k++) {
        const mid = (lo + hi) / 2;
        if (surplus(mid) > 0) lo = mid;
        else hi = mid;
      }
      top = { v: lo, atLimiter: false };
    }
    if (top.v > best.v) best = { ...top, gear: i + 1 };
  });
  return best;
}

/** Steepest grade first gear pulls away on: the engine's peak torque through the slipping clutch, or the grip. */
function startGrade(m: Model): number {
  const v = m.v;
  const first = m.gears[0]!;
  const torque = Math.min(peakTorque(v.map).nm, clutchKineticNm(v.clutch));
  const engine = forceFrom(m, first, torque, 0);
  const pulls = (theta: number): boolean => {
    const grip = tyreGripN(v, 0, theta);
    // Rolling resistance presses with the weight's share normal to the road.
    return Math.min(engine, grip) >= v.massKg * G * Math.sin(theta) + v.roadLoad.a * Math.cos(theta);
  };
  if (!pulls(0)) return 0;
  let lo = 0;
  let hi = Math.PI / 3;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (pulls(mid)) lo = mid;
    else hi = mid;
  }
  return 100 * Math.tan(lo);
}

function powerBand(m: Model): [number, number] {
  const map = m.v.map;
  const top = peakPower(map);
  const at = (rpm: number) => powerKw(mapValue(map, map.wotNm, rpm), rpm);
  let lo = top.rpm;
  while (lo - 50 >= map.rpm[0]! && at(lo - 50) >= BAND_SHARE * top.kw) lo -= 50;
  let hi = top.rpm;
  while (hi + 50 <= map.limitRpm && at(hi + 50) >= BAND_SHARE * top.kw) hi += 50;
  return [lo, hi];
}

function traction(m: Model, vTop: number): TractionCurves {
  const map = m.v.map;
  const kmh: number[] = [];
  const steps = 48;
  const vEnd = Math.max(vTop, ...m.gears.map((g) => (map.limitRpm / RPM / g.overall) * m.v.radius));
  for (let i = 0; i <= steps; i++) kmh.push(((vEnd * i) / steps) * KMH);
  const gears = m.gears.map((g) =>
    kmh.map((k) => {
      const omegaIn = ((k / KMH) / m.v.radius) * g.overall;
      const rpm = omegaIn * RPM;
      return rpm < map.idleRpm || rpm > map.limitRpm ? null : forceFrom(m, g, fullLoadTorque(map, omegaIn), omegaIn);
    }),
  );
  return { kmh, gears, roadLoadN: kmh.map((k) => roadLoadN(m.v.roadLoad, k / KMH, 0)) };
}

/**
 * Everything the designer shows of a resolved design; `engine` drives it with an engine of the engine designer
 * (vehicle.ts), `line` on other axles than its car's own (line.ts).
 */
export function evaluateGearbox(d: GearboxDesign, engine?: DesignEngine, line?: DesignLine | null): GearboxPerformance {
  const m = buildModel(d, engine, line);
  const { v, box, teeth, layout } = m;
  const map = v.map;
  const peakNm = peakTorque(map).nm;
  // A transaxle's output shaft turns against the input (one mesh): its own ratio is published as a magnitude. A
  // dual-clutch box's is input over the output shaft its speed leaves on.
  const own = (s: StateInfo): number =>
    Math.abs((layout.kind === 'dct' ? dctSpeedRatio(box, layout.desc, s, s.name === 'R' ? 'R' : Number(s.name)) : speedRatio(box, s))!);
  const kmhAt = (rpm: number, overall: number) => ((rpm / RPM / overall) * v.radius) * KMH;
  const gears = m.gears.map((g, i): GearFigures => {
    const s = m.states[i]!;
    const next = m.states[i + 1];
    return {
      gear: i + 1,
      ratio: own(s),
      overall: g.overall,
      target: teeth.targets[i]!,
      step: next ? own(s) / own(next) : null,
      efficiency: g.efficiency * v.axleEfficiency,
      kmhPer1000: kmhAt(1000, g.overall),
      kmhAtLimit: kmhAt(map.limitRpm, g.overall),
      peakForceN: forceFrom(m, g, peakNm, 0),
      pair: teeth.speeds[i] ?? null,
    };
  });
  const rev = box.states.find((s) => s.name === 'R');
  const top = topSpeed(m);
  const topGear = m.gears[m.gears.length - 1]!;
  const band = powerBand(m);
  const shifts = m.syncs.map((syncS, k): ShiftFigures => {
    const rpmBefore = m.shiftOmegas[k]! * RPM;
    const rpmAfter = (rpmBefore * m.gears[k + 1]!.overall) / m.gears[k]!.overall;
    return { from: k + 1, to: k + 2, rpmBefore, rpmAfter, inBand: rpmAfter >= band[0], syncS, pauseS: m.pauses[k]! };
  });
  return {
    gears,
    reverse: rev && teeth.reverse ? { ratio: Math.abs(own(rev)), overall: Math.abs(rev.ratio! * (v.both ? m.gears[0]!.overall / m.states[0]!.ratio! : v.axleRatio)), teeth: teeth.reverse.teeth } : null,
    mainRatio: d.type === 'layshaft' ? teeth.mainRatio : null,
    finalDrive: axleOutside(d.type) ? d.finalDrive : teeth.final!.ratio,
    range: gears[0]!.ratio / gears[gears.length - 1]!.ratio,
    vmaxKmh: top.v * KMH,
    vmaxGear: top.gear,
    vmaxAtLimiter: top.atLimiter,
    topRpmAt100: ((100 / KMH / v.radius) * topGear.overall) * RPM,
    topRpmAt120: ((120 / KMH / v.radius) * topGear.overall) * RPM,
    startGradePct: startGrade(m),
    ...standingStart(m),
    shifts,
    powerBand: band,
    inputInertia: m.inputInertia,
    traction: traction(m, top.v),
    peakTorqueNm: peakNm,
    strength: gearboxStrength(box, d.gears, peakNm),
    synchro: synchroFigures(d, box, m.gears.map((g) => g.overall), m.shiftOmegas, m.omegaLimit, m.inputInertia, v),
    clutch: clutchFigures(d, v, m.gears[0]!, m.inputInertia, v.firingPerRev),
    tones: gearTones(box, d.gears),
    mass: gearboxMass(d, box.spec),
    dogs: d.type === 'dog' ? dogFigures(d, peakNm, gears[0]!.ratio) : null,
  };
}
