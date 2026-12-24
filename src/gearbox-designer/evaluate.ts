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
// - the clutch: it holds the engine's torque up to its static capacity; past it it slips and passes the kinetic one, at
//   the launch and in every gear after it, until the pedal opens it for the next shift. The top speed, the pull in every
//   gear and the shift points go by the same rule. A catalogue car's clutch never slips in gear.
// On a catalogue car both agree with the whole model within 3 % (tests/drivetrain-vehicle 7).
//
// The shift by type (gearbox plan, the designer's model; stage K10b):
// - layshaft and transaxle: the driver's foot lifts and comes back over RUN.torqueRampS, the clutch stays open for the
//   longer of RUN.shiftS and the synchroniser's time;
// - dual-clutch: the next gear waits pre-selected on the other shaft and the clutches swap, so the drive is never broken:
//   the force falls from i_old·T_e to i_new·T_e at once (the torque phase of research §8), and the synchroniser's time
//   is the pre-selection's, which the run never waits for;
// - dog box: a flat shift with the ignition cut, DOG_SHIFT_S without drive and no foot to lift (dog-layout.ts).

import { staticCapacity } from '../drivetrain/elements.ts';
import { MAX_CUT_SHARE } from '../drivetrain/control/dct.ts';
import { dctSpeedRatio } from '../drivetrain/layouts/dct.ts';
import { speedRatio } from '../drivetrain/layouts/transaxle.ts';
import { RUN } from '../drivetrain/runs.ts';
import type { Gearbox, StateInfo } from '../drivetrain/topology.ts';
import { mapValue, peakPower, peakTorque, powerKw, type EngineTorqueMap } from '../engine/torque-map.ts';
import { CrankNm, CrankRpm, G, KMH_PER_MPS, Metres, MetresPerS, Newtons, Radians, RPM_PER_RAD_S, Seconds, SlipRatio } from '../shared/units.ts';
import { roadLoadN } from '../vehicle/road-load.ts';
import { mfEval, newMfForces } from '../vehicle/tyre.ts';
import type { MfSet } from '../vehicle/tyre-data.ts';
import { clutchFigures, type ClutchFigures } from './clutch.ts';
import { paramRange } from './constraints.ts';
import { axleOutside, type GearboxDesign } from './design.ts';
import { DOG_SHIFT_S, dogFigures, type DogFigures } from './dog-layout.ts';
import { lineModel, type DesignLine } from './line.ts';
import { ownLine } from './line-car.ts';
import { gearboxMass, type MassFigures } from './mass.ts';
import { gearTones, type GearTones } from './mesh-sound.ts';
import { reconstructedPairs } from './reconstructed.ts';
import { gearboxStrength, type GearStrength } from './strength.ts';
import { shiftTime, synchroFigures, type SynchroFigures } from './synchro.ts';
import { designBuild, type DesignLayout, type DesignTeeth } from './to-spec.ts';
import { pickFinal, type PickedPair } from './teeth.ts';
import { limitGradeOf } from '../drivetrain/limit-grade.ts';
import { vmaxCure, type VmaxCure } from './vmax-cure.ts';
import { axleGripN, clutchKineticNm, designClutches, designDifferential, designVehicle, type DesignEngine, type DesignVehicle } from './vehicle.ts';

/** Below this road speed the slip is not in the engine speed: the tyre's low-speed range (runs.ts). @source gearboxes/standing-start */
const SLIP_SPEED = 3;
/** Share of the peak power that counts as the engine's power band [estimate]. @source gearboxes/power-band */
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
  /** The car's mass at the driven tyres in this gear, with the engine, the drive and the wheels that spin up with it, kg. */
  movedKg: number;
  /** Force at the wheels at the engine's peak torque, or at what a weaker clutch passes of it, N. */
  peakForceN: number;
  /** Null: the direct gear. */
  pair: PickedPair | null;
}

export interface ShiftFigures {
  from: number;
  to: number;
  rpmBefore: CrankRpm;
  rpmAfter: CrankRpm;
  /** The engine lands at or above the bottom of its power band. */
  inBand: boolean;
  /** The new gear's synchroniser matching the speeds, s (synchro-math.ts): a dual-clutch box's pre-selection; 0 for dogs. */
  syncS: Seconds;
  /**
   * How long the drive is broken: at the clutch, the driver's RUN.shiftS or the synchroniser, whichever is longer; 0 in
   * a dual-clutch box; the ignition cut of a dog box, s.
   */
  pauseS: Seconds;
}

export interface TractionCurves {
  kmh: number[];
  /** Per forward gear, the force at the wheels at full load, N; null outside idle to the rev limit. */
  gears: Array<Array<number | null>>;
  roadLoadN: number[];
}

/** What stops a start on a steeper grade: the slipping clutch, the driven tyres, or the engine's torque through first. */
export type StartGradeLimit = 'clutch' | 'grip' | 'ratio';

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
  /** On the limiter: the gearing that would let it go faster; null where none would, and off the limiter. */
  vmaxCure: VmaxCure | null;
  topRpmAt100: number;
  topRpmAt120: number;
  /** Steepest grade, per cent, on which first gear pulls the car away, and what stops it on a steeper one. */
  startGradePct: number;
  startGradeLimit: StartGradeLimit;
  /** Steepest grade, per cent, the car climbs with one driven wheel on ice: what the differential is for (limit-grade.ts). */
  iceGradePct: number | null;
  zeroTo100S: number | null;
  zeroTo400mS: number | null;
  at400mKmh: number | null;
  shifts: ShiftFigures[];
  /** Engine speeds where the full-load power is at least BAND_SHARE of its peak. */
  powerBand: [number, number];
  /** Inertia that changes speed with the input shaft while the clutch is open, kg·m². */
  inputInertia: number;
  traction: TractionCurves;
  /** The engine's peak torque at the input, N·m: what the teeth are judged at unless the tyres or the clutch let go first. */
  peakTorqueNm: number;
  /** Per forward gear. */
  strength: GearStrength[];
  /** Per forward gear: its teeth are the site's reconstruction of a real box, not cut from anything measured (reconstructed.ts). */
  reconstructed: boolean[];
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
  /** The capacity of the clutch this gear drives through, N·m: locked, and slipping. */
  holdNm: number;
  slipNm: number;
}

// ---- The tyre's steady slip (as runs.ts, by Newton instead of bisection) ----

const mf = newMfForces();
const peaks = new WeakMap<MfSet, Map<number, { kappa: number; fx: number }>>();

/** The peak of the force along the road at this load, by golden section below κ = 0.5, cached per 10 N of load. @source gearboxes/quasi-static-run */
function peakSlip(set: MfSet, fz: number): { kappa: number; fx: number } {
  let cache = peaks.get(set);
  if (!cache) peaks.set(set, (cache = new Map<number, { kappa: number; fx: number }>()));
  const key = Math.round(fz / 10);
  const hit = cache.get(key);
  if (hit) return hit;
  const at = (k: number) => {
    mfEval(set, SlipRatio(k), Radians(0), Radians(0), Newtons(fz), 1, mf);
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

/** Steady slip at which one tyre at load fz pulls `force`; the peak slip if it cannot. @source gearboxes/quasi-static-run */
export function steadySlip(set: MfSet, force: number, fz: number): number {
  const peak = peakSlip(set, fz);
  if (force >= peak.fx) return peak.kappa;
  let lo = -0.5;
  let hi = peak.kappa;
  let k = 0;
  for (let i = 0; i < 40; i++) {
    mfEval(set, SlipRatio(k), Radians(0), Radians(0), Newtons(fz), 1, mf);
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
  /** A dual-clutch box: its clutches swap under load. */
  dual: boolean;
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
const fullLoadTorque = (map: EngineTorqueMap, omega: number): number => mapValue(map, map.wotNm, CrankRpm(Math.min(omega * RPM_PER_RAD_S, map.limitRpm)));

const spin = (v: DesignVehicle, omegaIn: number): number => v.spinLoss.a * Math.sign(omegaIn) + v.spinLoss.b * omegaIn;

/** What the clutch passes of the engine's torque T in gear g, N·m: all of it up to its static capacity, then it slips. */
const throughClutch = (g: GearModel, torque: number): number => (torque <= g.holdNm ? torque : g.slipNm);

/** Steady force at the driven tyres from torque T at the input, N (runs.ts forceFromInput). */
const forceFrom = (m: Pick<Model, 'v'>, g: GearModel, torque: number, omegaIn: number): number =>
  (g.overall * m.v.axleEfficiency * (g.efficiency * torque - spin(m.v, omegaIn))) / m.v.radius;

/** The torque at the input that gives force F at the driven tyres, N·m: forceFrom turned over. */
const torqueFor = (m: Pick<Model, 'v'>, g: GearModel, force: number, omegaIn: number): number =>
  ((force * m.v.radius) / (g.overall * m.v.axleEfficiency) + spin(m.v, omegaIn)) / g.efficiency;

/**
 * Engine speed at which the driver leaves gear `from` for `to` (gearbox plan, the designer's model): the speed from which
 * on, up to the rev limit, the next gear pulls at least as hard at the same road speed, or the limit if it does not
 * there. An engine whose power holds to the limit (every car of the catalogue) shifts at the limit, as runs.ts does; one
 * whose power falls away before it, such as a diesel or an old long-stroke engine, shifts earlier. Searched down from the
 * limit in 25 rpm steps to where the next gear would land at idle, then halved down to a hundredth of a revolution per
 * minute: a clutch that slips only around the torque peak lets the next gear pull harder there for a while, through the
 * other, stronger clutch of a dual-clutch box, and that is no reason to shift up at a thousand revolutions.
 * @source gearboxes/best-upshift
 */
function upshiftOmega(v: DesignVehicle, from: GearModel, to: GearModel): number {
  const map = v.map;
  const limit = map.limitRpm / RPM_PER_RAD_S;
  const k = to.overall / from.overall;
  const pulls = (omega: number): boolean =>
    forceFrom({ v }, to, throughClutch(to, fullLoadTorque(map, omega * k)), omega * k) >= forceFrom({ v }, from, throughClutch(from, fullLoadTorque(map, omega)), omega);
  const step = 25 / RPM_PER_RAD_S;
  const floor = Math.max(map.idleRpm / RPM_PER_RAD_S, map.idleRpm / RPM_PER_RAD_S / k);
  if (floor >= limit || !pulls(limit)) return limit;
  for (let hi = limit; hi > floor; hi -= step) {
    const lo = Math.max(floor, hi - step);
    if (pulls(lo)) continue;
    let a = lo;
    let b = hi;
    while ((b - a) * RPM_PER_RAD_S > 0.01) {
      const mid = (a + b) / 2;
      if (pulls(mid)) b = mid;
      else a = mid;
    }
    return b;
  }
  return floor;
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
 * How far above the tyres' own grip a full-throttle start loads the teeth: the wheels that break loose also have to be
 * spun up, and the drive takes the clutch with a jerk [estimate].
 * @source gearboxes/start-shock
 */
const GRIP_SHOCK = 1.2;

/**
 * Input torque the teeth of gear g see at full load, N·m: the engine's peak, unless the clutch slips or the driven tyres
 * spin at less. In a low gear of a strong car the tyres decide: they take a half of what the engine gives in first.
 */
function toothTorque({ v }: Model, g: GearModel, peakNm: number): number {
  return Math.min(peakNm, g.holdNm, GRIP_SHOCK * torqueFor({ v }, g, drivenGripN(v, 0), 0));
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
  const engineSide = map.inertia + v.flywheelInertia;
  const clutches = designClutches(d);
  const gears = states.map((s, i): GearModel => {
    // A dual-clutch box drives its even gears through its second clutch.
    const clutch = clutches[i % clutches.length]!;
    const holds = { holdNm: staticCapacity(clutch), slipNm: clutchKineticNm(clutch) };
    if (lined) return { ...lined.gears[i]!, ...holds };
    const overall = Math.abs(s.ratio!) * v.axleRatio;
    let box2 = 0;
    s.speeds!.forEach((w, j) => (box2 += inertia[j]! * w * w));
    // Per unit wheel speed: the box and the clutch disc at the input's speed, the axle beyond it, the driven wheels.
    const down = (box2 + v.discInertia) * overall * overall + v.axleInertia + 2 * v.wheelInertia;
    return {
      overall,
      efficiency: s.efficiency ?? 1,
      mLocked: (down + engineSide * overall * overall) / (r * r) + mBody,
      mDown: down / (r * r) + mBody,
      ...holds,
    };
  });
  // The input side with the clutch open and the output held: the input coordinate's column of P.
  const col = box.basis.indexOf(box.spec.input);
  let inputInertia = v.discInertia;
  box.P.forEach((row, i) => (inputInertia += inertia[i]! * row[col]! ** 2));
  const omegaLimit = map.limitRpm / RPM_PER_RAD_S;
  const omegaLaunch = Math.min(peakTorque(map).rpm, RUN.launchShare * map.limitRpm) / RPM_PER_RAD_S;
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
  return { v, box, teeth, layout, gears, states, mBody, omegaLaunch, omegaLimit, shiftOmegas, pauses, syncs, liftS: foot, rampS: foot, dual: d.type === 'dct', inputInertia };
}

/** Force per unit slip of the driven tyres at rest on the level, N: at road-load forces the slip is linear in the force. */
function slipStiffness(m: Model): number {
  const { count, loadN } = drivenTyres(m.v, 0);
  mfEval(m.v.tyre.set, SlipRatio(0), Radians(0), Radians(0), Newtons(loadN), 1, mf);
  return count * mf.dFxdKappa;
}

/** Road speed at which gear g brings the engine to its rev limit while the tyres pull only the road load, m/s. */
function limiterSpeed(m: Model, g: GearModel, stiffness: number): number {
  const plain = (m.v.map.limitRpm / RPM_PER_RAD_S / g.overall) * m.v.radius;
  let v = plain;
  for (let k = 0; k < 6; k++) v = plain / (1 + roadLoadN(m.v.roadLoad, MetresPerS(v), Radians(0)) / stiffness);
  return v;
}

/** The standing start: times to 100 km/h and over 400 m. @source gearboxes/quasi-static-run */
function standingStart(m: Model): { zeroTo100S: number | null; zeroTo400mS: number | null; at400mKmh: number | null } {
  const { v, gears } = m;
  const map = v.map;
  const rl = v.roadLoad;
  const set = v.tyre.set;
  const r = v.radius;
  const launchNm = Math.min(fullLoadTorque(map, m.omegaLaunch), clutchKineticNm(v.clutch));
  const hold = limiterSpeed(m, gears[gears.length - 1]!, slipStiffness(m));
  const mark = 100 / KMH_PER_MPS;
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
  // The clutch gave way in this gear: it slips until the engine and the input meet again or the pedal opens it for the
  // next shift. Freed of the car the engine races away, and the driver, who shifts by its revs, shifts at once.
  let slipping = false;
  let omegaE = 0;
  // A dual-clutch box does not open the drive for the swap: a clutch too weak to hold the engine drags it down to the new
  // gear's speed only slowly, with the box cutting the torque (control/dct.ts), and until then nothing shifts.
  let dragging = false;
  const engineInertia = map.inertia + v.flywheelInertia;
  const peakNm = peakTorque(map).nm;

  const rampAt = (tt: number): number => (m.rampS > 0 ? Math.min(1, (tt - backT) / m.rampS) : 1);

  /** Slip, input speed and acceleration at (t, vel) with the weight transfer and slip of acceleration `aw`. */
  const state = (tt: number, vv: number, aw: number): { a: number; omegaIn: number; slips: boolean } => {
    const { count, loadN: fz } = drivenTyres(v, aw);
    const grip = RUN.gripTarget * tyreGripN(v, aw, 0, { t: tt, v: vv });
    const resist = vv > 0 ? roadLoadN(rl, MetresPerS(vv), Radians(0)) : 0;
    const gear = gears[g]!;
    const kappa = vv > SLIP_SPEED ? steadySlip(set, (m.mBody * aw + resist) / count, fz) : 0;
    const omegaIn = ((vv * (1 + kappa)) / r) * gear.overall;
    let a: number;
    let gives = false;
    if (phase === 'launch') {
      const engine = forceFrom(m, gear, launchNm * Math.min(1, tt / RUN.launchRampS), omegaIn);
      a = Math.max(0, Math.min((engine - resist) / gear.mDown, (grip - resist) / m.mBody));
    } else if (phase === 'shift') {
      a = -resist / gears[g + 1]!.mDown;
    } else {
      const ramp =
        phase === 'lift' ? (m.liftS > 0 ? Math.max(0, 1 - (tt - liftT) / m.liftS) : 0) : rampAt(tt);
      const asked = ramp * fullLoadTorque(map, omegaIn);
      const free = (ramp * grip - resist) / m.mBody;
      a = Math.min((forceFrom(m, gear, asked, omegaIn) - resist) / gear.mLocked, free);
      // What the locked clutch would carry: the car's pull and the spin-up of everything behind it.
      gives = slipping || (asked > gear.holdNm && torqueFor(m, gear, resist + gear.mDown * a, omegaIn) > gear.holdNm);
      if (gives) a = Math.min((forceFrom(m, gear, Math.min(asked, gear.slipNm), omegaIn) - resist) / gear.mDown, free);
      // The limiter cuts the fuel as often as it takes to hold the speed it allows; past the drag the car slows on its own.
      if (phase === 'limit' && vv >= hold) a = Math.min(a, 0);
    }
    return { a, omegaIn, slips: gives };
  };

  /** Road speed at which the input reaches omega in the present gear with this slip. */
  const speedAt = (omega: number, omegaIn: number): number => (omegaIn > 0 ? (vel * omega) / omegaIn : Infinity);

  while (t < 60) {
    const now = state(t, vel, aPrev);
    const was = phase;
    const gWas = g;
    // Phase changes, checked at the start of each step as runs.ts does.
    if (phase === 'launch' && now.omegaIn >= m.omegaLaunch * (1 - 1e-9)) phase = 'drive';
    const revs = slipping ? omegaE : now.omegaIn;
    if (phase === 'drive' && !dragging && revs >= (m.shiftOmegas[g] ?? m.omegaLimit) * (1 - 1e-9)) {
      if (g < gears.length - 1) {
        phase = 'lift';
        liftT = t;
      } else if (!slipping) phase = 'limit';
    }
    if (phase === 'lift' && t - liftT >= m.liftS - 1e-12) {
      phase = 'shift';
      shiftT = t;
    }
    if (phase === 'shift' && t - shiftT >= m.pauses[g]! - 1e-12) {
      g++;
      dragging = m.dual && peakNm > gears[g]!.holdNm;
      slipping = dragging;
      omegaE = revs;
      phase = 'drive';
      backT = t;
    }
    const k1 = phase === was && g === gWas ? now : state(t, vel, aPrev);
    if (phase === 'drive' && !slipping && k1.slips) {
      slipping = true;
      omegaE = k1.omegaIn;
    }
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
      if (slipping && phase === 'drive' && (dragging || g < gears.length - 1)) dt = Math.min(dt, 0.015);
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
      at400 = (vel + s * (v1 - vel)) * KMH_PER_MPS;
    }
    if (slipping && phase === 'drive') {
      const asked = (dragging ? 1 - MAX_CUT_SHARE : rampAt(t)) * fullLoadTorque(map, omegaE);
      omegaE = Math.min(m.omegaLimit, omegaE + ((asked - gears[g]!.slipNm) / engineInertia) * dt);
      if (omegaE < k1.omegaIn) slipping = dragging = false;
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
  const omegaMax = m.v.map.limitRpm / RPM_PER_RAD_S;
  let kappa = 0;
  let force = 0;
  for (let i = 0; i < 4; i++) {
    const omegaIn = Math.min(omegaMax, ((vel * (1 + kappa)) / m.v.radius) * g.overall);
    force = forceFrom(m, g, throughClutch(g, fullLoadTorque(m.v.map, omegaIn)), omegaIn);
    kappa = force / slipStiffness;
  }
  return force;
}

/**
 * Top speed on the level, its gear and whether the rev limiter sets it (runs.ts steadyTopSpeed, the slip linear in
 * the force at these small forces). Each gear tops out where its full-load force meets the road load, or at the speed
 * where the engine reaches the limit while the tyres pull only the road load, whichever is lower; the best gear wins.
 * @source gearboxes/top-speed
 */
function topSpeed(m: Model, stiffness: number): { v: number; gear: number; atLimiter: boolean } {
  let best = { v: 0, gear: m.gears.length, atLimiter: false };
  m.gears.forEach((g, i) => {
    const top = gearTopSpeed(m, g, stiffness);
    if (top.v > best.v) best = { ...top, gear: i + 1 };
  });
  return best;
}

/** The top speed one gear gives. @source gearboxes/top-speed */
function gearTopSpeed(m: Model, g: GearModel, stiffness: number): { v: number; atLimiter: boolean } {
  const rl = m.v.roadLoad;
  const limit = limiterSpeed(m, g, stiffness);
  const surplus = (vel: number) => wheelForce(m, g, vel, stiffness) - roadLoadN(rl, MetresPerS(vel), Radians(0));
  if (surplus(limit) > 0) return { v: limit, atLimiter: true };
  let lo = 0;
  let hi = limit;
  // A clutch that lets go somewhere below the limit drops the pull at once: the car stops gaining at the first speed
  // where nothing is left over, so the bisection starts from there.
  if (peakTorque(m.v.map).nm > g.holdNm) {
    const step = limit / 200;
    for (hi = step; hi < limit && surplus(hi) > 0; hi += step) lo = hi;
    hi = Math.min(hi, limit);
  }
  for (let k = 0; k < 40; k++) {
    const mid = (lo + hi) / 2;
    if (surplus(mid) > 0) lo = mid;
    else hi = mid;
  }
  return { v: lo, atLimiter: false };
}

/**
 * Steepest grade first gear pulls away on: the engine's peak torque through the slipping clutch, or the grip; and which stops it.
 * @source gearboxes/start-grade
 */
function startGrade(m: Model): { pct: number; limit: StartGradeLimit } {
  const v = m.v;
  const first = m.gears[0]!;
  const peakNm = peakTorque(v.map).nm;
  const torque = Math.min(peakNm, first.slipNm);
  const engine = forceFrom(m, first, torque, 0);
  const gripAt = (theta: number): number => tyreGripN(v, 0, theta);
  const limitAt = (theta: number): StartGradeLimit => (gripAt(theta) < engine ? 'grip' : first.slipNm < peakNm ? 'clutch' : 'ratio');
  const pulls = (theta: number): boolean => {
    const grip = gripAt(theta);
    // Rolling resistance presses with the weight's share normal to the road.
    return Math.min(engine, grip) >= v.massKg * G * Math.sin(theta) + v.roadLoad.a * Math.cos(theta);
  };
  if (!pulls(0)) return { pct: 0, limit: limitAt(0) };
  let lo = 0;
  let hi = Math.PI / 3;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (pulls(mid)) lo = mid;
    else hi = mid;
  }
  return { pct: 100 * Math.tan(lo), limit: limitAt(lo) };
}

/** @source gearboxes/power-band */
function powerBand(m: Model): [number, number] {
  const map = m.v.map;
  const top = peakPower(map);
  const at = (rpm: number) => powerKw(CrankNm(mapValue(map, map.wotNm, CrankRpm(rpm))), CrankRpm(rpm));
  let lo = top.rpm;
  while (lo - 50 >= map.rpm[0]! && at(lo - 50) >= BAND_SHARE * top.kw) lo = CrankRpm(lo - 50);
  let hi = top.rpm;
  while (hi + 50 <= map.limitRpm && at(hi + 50) >= BAND_SHARE * top.kw) hi = CrankRpm(hi + 50);
  return [lo, hi];
}

/** @source gearboxes/power-band */
function traction(m: Model, vTop: number): TractionCurves {
  const map = m.v.map;
  const kmh: number[] = [];
  const steps = 48;
  const vEnd = Math.max(vTop, ...m.gears.map((g) => (map.limitRpm / RPM_PER_RAD_S / g.overall) * m.v.radius));
  for (let i = 0; i <= steps; i++) kmh.push(((vEnd * i) / steps) * KMH_PER_MPS);
  const gears = m.gears.map((g) =>
    kmh.map((k) => {
      const omegaIn = ((k / KMH_PER_MPS) / m.v.radius) * g.overall;
      const rpm = omegaIn * RPM_PER_RAD_S;
      return rpm < map.idleRpm || rpm > map.limitRpm ? null : forceFrom(m, g, throughClutch(g, fullLoadTorque(map, omegaIn)), omegaIn);
    }),
  );
  return { kmh, gears, roadLoadN: kmh.map((k) => roadLoadN(m.v.roadLoad, MetresPerS(k / KMH_PER_MPS), Radians(0))) };
}

/**
 * With one driven wheel on ice, per cent: by the differential, and never steeper than the car pulls away on dry road.
 * Null on a driveline that drives both axles: there the centre decides too, and the drivetrain designer works it out.
 */
function iceGrade(d: GearboxDesign, v: DesignVehicle, startPct: number): number | null {
  if (v.both) return null;
  const front = v.drive === 'fwd';
  const chassis = {
    roadLoad: v.roadLoad, frontShare: v.frontShare, cgHeightM: Metres(v.cgHeightM), wheelbaseM: Metres(v.wheelbaseM),
    radiusFront: Metres(front ? v.radius : v.otherRadius), radiusRear: Metres(front ? v.otherRadius : v.radius),
  };
  const { grade } = limitGradeOf({ chassis, tyre: v.tyre, drive: v.drive }, designDifferential(d));
  return Math.min(startPct, Math.max(0, 100 * grade));
}

/**
 * Everything the designer shows of a resolved design; `engine` drives it with an engine of the engine designer
 * (vehicle.ts), `line` on other axles than its car's own (line.ts).
 * @source gearboxes/start-shock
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
  const kmhAt = (rpm: number, overall: number) => ((rpm / RPM_PER_RAD_S / overall) * v.radius) * KMH_PER_MPS;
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
      movedKg: g.mLocked,
      peakForceN: forceFrom(m, g, throughClutch(g, peakNm), 0),
      pair: teeth.speeds[i] ?? null,
    };
  });
  const rev = box.states.find((s) => s.name === 'R');
  const stiffness = slipStiffness(m);
  const top = topSpeed(m, stiffness);
  const topGear = m.gears[m.gears.length - 1]!;
  const band = powerBand(m);
  const grade = startGrade(m);
  const shifts = m.syncs.map((syncS, k): ShiftFigures => {
    const rpmBefore = CrankRpm(m.shiftOmegas[k]! * RPM_PER_RAD_S);
    const rpmAfter = CrankRpm((rpmBefore * m.gears[k + 1]!.overall) / m.gears[k]!.overall);
    return { from: k + 1, to: k + 2, rpmBefore, rpmAfter, inBand: rpmAfter >= band[0], syncS: Seconds(syncS), pauseS: Seconds(m.pauses[k]!) };
  });
  const cased = axleOutside(d.type) ? null : teeth.final!;
  const finalDrive = cased ? cased.ratio : d.finalDrive;
  return {
    gears,
    reverse: rev && teeth.reverse ? { ratio: Math.abs(own(rev)), overall: Math.abs(rev.ratio! * (v.both ? m.gears[0]!.overall / m.states[0]!.ratio! : v.axleRatio)), teeth: teeth.reverse.teeth } : null,
    mainRatio: d.type === 'layshaft' ? teeth.mainRatio : null,
    finalDrive,
    range: gears[0]!.ratio / gears[gears.length - 1]!.ratio,
    vmaxKmh: top.v * KMH_PER_MPS,
    vmaxGear: top.gear,
    vmaxAtLimiter: top.atLimiter,
    vmaxCure: top.atLimiter
      ? vmaxCure({
          gears, directGear: d.directGear, finalDrive, finalRange: paramRange(d, 'finalDrive'), vmaxKmh: top.v * KMH_PER_MPS, vmaxGear: top.gear,
          cutFinal: (ratio) => (cased ? pickFinal(cased.kind, ratio, cased.module, cased.helix, cased.faceWidth, d.pressureAngle).ratio : ratio),
          topKmh: (i, overall) => gearTopSpeed(m, { ...m.gears[i]!, overall }, stiffness).v * KMH_PER_MPS,
        })
      : null,
    topRpmAt100: ((100 / KMH_PER_MPS / v.radius) * topGear.overall) * RPM_PER_RAD_S,
    topRpmAt120: ((120 / KMH_PER_MPS / v.radius) * topGear.overall) * RPM_PER_RAD_S,
    startGradePct: grade.pct,
    startGradeLimit: grade.limit,
    iceGradePct: iceGrade(d, v, grade.pct),
    ...standingStart(m),
    shifts,
    powerBand: band,
    inputInertia: m.inputInertia,
    traction: traction(m, top.v),
    peakTorqueNm: peakNm,
    strength: gearboxStrength(box, d.gears, m.gears.map((g) => toothTorque(m, g, peakNm))),
    reconstructed: reconstructedPairs(d),
    synchro: synchroFigures(d, box, m.gears.map((g) => g.overall), m.shiftOmegas, m.omegaLimit, m.inputInertia, v),
    clutch: clutchFigures(d, v, m.gears[0]!, m.inputInertia, v.firingPerRev),
    tones: gearTones(box, d.gears),
    mass: gearboxMass(d, box.spec),
    dogs: d.type === 'dog' ? dogFigures(d, peakNm, gears[0]!.ratio) : null,
  };
}
