// Standing starts and top speed of a catalogue car, two ways that must agree (drivetrain-vehicle 7):
// - quasi-static: the car as one equivalent mass per gear with the engine's full-load curve through the gears'
//   efficiencies, the traction limit with weight transfer, the tyre's steady slip, and shifts as a pause;
// - dynamic: the whole core stepped on the longitudinal chassis by a scripted driver who does the same things.
// Both follow the protocol of launch-protocol.ts: the engine held at the launch speed while the clutch brings the torque in,
// then all that the engine has and the driven tyres take at RUN.gripTarget of their peak, and at the rev limit an upshift.
// The quasi-static shift is a pause of RUN.shiftS, or longer where the new gear's synchroniser needs it (shift-break.ts);
// the dynamic one waits for the sleeve and the clutch themselves. A dual-clutch box shifts without a break: the quasi-static
// car takes the next gear at once, the dynamic one hands the torque from one clutch to the other (control/dct.ts). The
// dynamic driver also feels the wheels: when the driven tyres slip past their peak slip it eases off, as a driver would; a
// run that keeps it at that is a sign the two models disagree. The protocol is ours [estimate]; the figures it gives are
// checked against the maker's 0–100 within ±25 % (drivetrain-vehicle 3).

import {
  CrankRadPerS, Kilograms, KMH_PER_MPS, KmPerH, MetresPerS, MetresPerS2, NewtonMetres, Newtons, type Radians, RadPerS, RPM_PER_RAD_S, Seconds,
  SlipRatio, WheelRadPerS,
} from '../shared/units.ts';
import { drivingMassKg } from '../vehicle/car.ts';
import { G } from '../vehicle/constants.ts';
import { LongitudinalChassis, longitudinalSpec } from '../vehicle/longitudinal.ts';
import { roadLoadCoeffs, roadLoadN, type RoadLoadCoeffs } from '../vehicle/road-load.ts';
import { longitudinalOf, mfEval, newMfForces } from '../vehicle/tyre.ts';
import type { VehicleStep } from '../vehicle/vehicle-step.ts';
import { FL, FR, RL, RR, WHEELS } from '../vehicle/wheel-bus.ts';
import { carVehicle, CRANK, gearHeld, isDualClutch, modalCore, rigidMass, rollingSpeeds, type CarDrive, type CarGear } from './car-model.ts';
import { elementIndex, memberIndex } from './core.ts';
import { fullLoadTorque, stubTorque } from './engine-stub.ts';
import { DIFF_CASE, HUB_LEFT, HUB_RIGHT, PINION, PROP_FRONT, SIDE_LEFT, SIDE_RIGHT } from './final-drive.ts';
import { CoreLaunch } from './launch-core.ts';
import { allowedSlip, easedSteeply, feel, launchOmega, LaunchProtocol, QUASI_RULES, RUN, shiftOmega, SLIP_SPEED } from './launch-protocol.ts';
import { finalRatio } from './layouts/transaxle.ts';
import { stableStep } from './modes.ts';
import { shiftBreaks } from './shift-break.ts';

/**
 * Step of the whole core, s: its stable step, at most 1 ms (gearbox-model.md, the step). The halfshafts swinging the
 * side gears against the wheels put it below 1 ms on the E30.
 */
export const driveStep = (cd: CarDrive): Seconds => Seconds(Math.min(0.001, stableStep(cd.core)));

/** Radius of the driven wheels, m. */
const drivenRadius = (cd: CarDrive): number => cd.radius[cd.driven[0]]!;
const overall = (cd: CarDrive, g: CarGear): number => g.ratio * cd.axle.ratio;
const spinNm = (cd: CarDrive, omegaIn: number): number => cd.spinLoss.a * Math.sign(omegaIn) + cd.spinLoss.b * omegaIn;

/**
 * Steady force at the driven tyres from torque T at the gearbox input, N: the gear's and the final drive's
 * efficiencies on it and the spin loss at the input speed, as the core applies them.
 */
export const forceFromInput = (cd: CarDrive, g: CarGear, torque: NewtonMetres, omegaIn: RadPerS): Newtons =>
  Newtons((cd.axle.ratio * cd.axle.efficiency * g.ratio * (g.efficiency * torque - spinNm(cd, omegaIn))) / drivenRadius(cd));

/** The input torque that gives force F at the driven tyres in steady drive: forceFromInput inverted. */
export const inputForForce = (cd: CarDrive, g: CarGear, force: Newtons, omegaIn: RadPerS): NewtonMetres =>
  NewtonMetres(((force * drivenRadius(cd)) / (cd.axle.ratio * cd.axle.efficiency * g.ratio) + spinNm(cd, omegaIn)) / g.efficiency);

/** What the driver asks of the driven tyres at these loads and surfaces: RUN.gripTarget of their peak, N. */
export function gripForce(cd: CarDrive, fz: ArrayLike<number>, surfaceMu: ArrayLike<number>): Newtons {
  const tyre = longitudinalOf(cd.tyre);
  return Newtons(cd.driven.reduce((s, i) => s + RUN.gripTarget * tyre.peakMu(fz[i]! as Newtons) * fz[i]! * surfaceMu[i]!, 0));
}

const mf = newMfForces();
const peaks = new WeakMap<object, Map<number, number>>();
/**
 * Steady longitudinal slip at which one tyre at load fz pulls `force` on a dry road; the peak slip if it cannot.
 * @source gearboxes/quasi-static-run
 */
export function slipFor(cd: Pick<CarDrive, 'tyre'>, force: Newtons, fz: Newtons): SlipRatio {
  const set = cd.tyre.set;
  const at = (k: number) => {
    mfEval(set, k as SlipRatio, 0 as Radians, 0 as Radians, fz, 1, mf);
    return mf.fx;
  };
  // The peak slip, by golden section below κ = 0.5 (every set of tyre-data.ts peaks there), cached per 10 N of load.
  let cache = peaks.get(set);
  if (!cache) peaks.set(set, (cache = new Map<number, number>()));
  const key = Math.round(fz / 10);
  let peak = cache.get(key);
  if (peak === undefined) {
    let lo = 0;
    let hi = 0.5;
    for (let i = 0; i < 50; i++) {
      const m1 = hi - 0.618 * (hi - lo);
      const m2 = lo + 0.618 * (hi - lo);
      if (at(m1) < at(m2)) lo = m1;
      else hi = m2;
    }
    peak = (lo + hi) / 2;
    cache.set(key, peak);
  }
  if (force >= at(peak)) return SlipRatio(peak);
  let lo = -0.5;
  let hi = peak;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (at(mid) < force) lo = mid;
    else hi = mid;
  }
  return SlipRatio((lo + hi) / 2);
}

/** Each driven wheel's load at rest on the level, N. */
const staticDrivenLoad = (cd: CarDrive): number => {
  const m = drivingMassKg(cd.car);
  const share = cd.car.drive === 'fwd' ? cd.car.body.frontShare : 1 - cd.car.body.frontShare;
  return (m * G * share) / 2;
};

/**
 * Force at the driven tyres at full load in gear `g` at road speed v, steady, N; null when the engine would be past
 * its rev limit. The engine turns with the wheels and their slip at that force (a fixed point of a few rounds).
 */
export function wheelForceN(cd: CarDrive, g: CarGear, v: MetresPerS): Newtons | null {
  const fz = staticDrivenLoad(cd);
  let kappa = 0;
  let force = 0;
  for (let i = 0; i < 8; i++) {
    const omegaIn = ((v * (1 + kappa)) / drivenRadius(cd)) * overall(cd, g);
    if (omegaIn * RPM_PER_RAD_S > cd.map.limitRpm) return null;
    force = forceFromInput(cd, g, fullLoadTorque(cd.map, CrankRadPerS(omegaIn)), RadPerS(omegaIn));
    kappa = slipFor(cd, Newtons(force / 2), Newtons(fz));
  }
  return Newtons(force);
}

/** The best force any forward gear gives at v, with the gear; null when every gear is past its limit. */
export function bestWheelForce(cd: CarDrive, v: MetresPerS): { force: Newtons; gear: CarGear } | null {
  let best: { force: Newtons; gear: CarGear } | null = null;
  for (const g of cd.gears) {
    const f = wheelForceN(cd, g, v);
    if (f !== null && (!best || f > best.force)) best = { force: f, gear: g };
  }
  return best;
}

/** Steady top speed with this road load, m/s, and the gear it is reached in. @source gearboxes/top-speed */
export function steadyTopSpeed(cd: CarDrive, rl: RoadLoadCoeffs = roadLoadCoeffs(cd.car)): { v: MetresPerS; gear: string } {
  const surplus = (v: number) => (bestWheelForce(cd, MetresPerS(v))?.force ?? 0) - roadLoadN(rl, v as MetresPerS, 0 as Radians);
  let lo = 5;
  let hi = 150;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (surplus(mid) > 0) lo = mid;
    else hi = mid;
  }
  return { v: MetresPerS(lo), gear: bestWheelForce(cd, MetresPerS(lo))?.gear.name ?? '' };
}

export interface RunResult {
  /** Time to 100 km/h and to 400 m, s; null if not reached. */
  zeroTo100S: Seconds | null;
  zeroTo400mS: Seconds | null;
  /** Speed at 400 m, km/h. */
  at400mKmh: KmPerH | null;
  /** Speed every `sampleS`, m/s, from the start. */
  speeds: MetresPerS[];
  sampleS: Seconds;
}

export interface RunOptions {
  /** Called before every step of the dynamic run (probes and tables). */
  observe?: (veh: VehicleStep, phase: string, gear: number) => void;
  /** Step, s: the quasi-static default 1 ms; the dynamic run's default is its stable step, at most 1 ms. */
  dt?: Seconds;
  /** Stop after this long, s. */
  maxS?: Seconds;
  sampleS?: Seconds;
  /** Sleeve force of the dynamic run's shifts, N (default RUN.sleeveN): the gearbox designer's driver has their own. */
  sleeveN?: Newtons;
}

/** Masses of the quasi-static model per gear: everything locked, everything but the engine, and the body alone. */
export function runMasses(cd: CarDrive): { locked: Kilograms[]; down: Kilograms[]; body: Kilograms } {
  const core = modalCore(cd);
  const undriven = [FL, FR, RL, RR].filter((i) => !cd.driven.includes(i));
  return {
    locked: cd.gears.map((_, k) => rigidMass(cd, core, gearHeld(cd, k))),
    down: cd.gears.map((_, k) => rigidMass(cd, core, gearHeld(cd, k, false), [CRANK])),
    body: Kilograms(drivingMassKg(cd.car) + undriven.reduce((s, i) => s + cd.wheelInertia[i]! / cd.radius[i]! ** 2, 0)),
  };
}

/** What a run is asked for, read off its steps. @source gearboxes/standing-start */
export class Recorder {
  readonly result: RunResult;
  private next = 0;
  constructor(sampleS: number) {
    this.result = { zeroTo100S: null, zeroTo400mS: null, at400mKmh: null, speeds: [], sampleS: Seconds(sampleS) };
  }
  /** Records the step from (t0, v0, x0) to (t1, v1, x1); true once both marks are passed. */
  add(t0: number, v0: number, x0: number, t1: number, v1: number, x1: number): boolean {
    const r = this.result;
    while (this.next * r.sampleS <= t1 + 1e-12) {
      const t = this.next * r.sampleS;
      r.speeds.push(MetresPerS(t1 > t0 ? v0 + ((v1 - v0) * (t - t0)) / (t1 - t0) : v1));
      this.next++;
    }
    const mark = 100 / KMH_PER_MPS;
    if (r.zeroTo100S === null && v1 >= mark && v1 > v0) r.zeroTo100S = Seconds(t0 + ((mark - v0) / (v1 - v0)) * (t1 - t0));
    if (r.zeroTo400mS === null && x1 >= 400 && x1 > x0) {
      const s = (400 - x0) / (x1 - x0);
      r.zeroTo400mS = Seconds(t0 + s * (t1 - t0));
      r.at400mKmh = KmPerH((v0 + s * (v1 - v0)) * KMH_PER_MPS);
    }
    return r.zeroTo100S !== null && r.zeroTo400mS !== null;
  }
}

/** The standing start by the quasi-static model. @source gearboxes/quasi-static-run */
export function quasiStaticRun(cd: CarDrive, o: RunOptions = {}): RunResult {
  const dt = o.dt ?? 0.001;
  const rec = new Recorder(o.sampleS ?? 0.1);
  const rl = roadLoadCoeffs(cd.car);
  const chassis = new LongitudinalChassis(longitudinalSpec(cd.car));
  const masses = runMasses(cd);
  const r = drivenRadius(cd);
  const fz = new Float64Array(WHEELS);
  const dry = Float64Array.of(1, 1, 1, 1);
  const shiftAt = shiftOmega(cd);
  const breaks = shiftBreaks(cd, shiftAt, Seconds(RUN.shiftS), Newtons(RUN.sleeveN));
  const gears = cd.gears.map((_, k) => ({ shiftOmega: shiftAt, pauseS: breaks[k] ?? Seconds(0) }));
  const run = new LaunchProtocol({ launchOmega: launchOmega(cd), gears }, isDualClutch(cd.box) ? { ...QUASI_RULES, upshift: 'at-once' } : QUASI_RULES);
  let t = 0;
  let v = 0;
  let x = 0;
  let a = 0;
  while (t < (o.maxS ?? 60)) {
    run.at(t);
    chassis.ax = MetresPerS2(a);
    const { front, rear } = chassis.axleLoads();
    fz.set([front / 2, front / 2, rear / 2, rear / 2]);
    const grip = gripForce(cd, fz, dry);
    const resist = v > 0 ? roadLoadN(rl, v as MetresPerS, 0 as Radians) : 0;
    const gear = cd.gears[run.gear]!;
    // The engine turns with the driven wheels and their slip at the force the tyres pull now.
    const tyreForce = masses.body * a + resist;
    const kappa = v > SLIP_SPEED ? slipFor(cd, Newtons(tyreForce / 2), Newtons(fz[cd.driven[0]]!)) : 0;
    const omegaIn = ((v * (1 + kappa)) / r) * overall(cd, gear);
    run.revs(omegaIn);
    run.footUp();
    const share = run.share();
    if (run.phase === 'launch') {
      const engine = forceFromInput(cd, gear, NewtonMetres(fullLoadTorque(cd.map, run.spec.launchOmega) * share), RadPerS(omegaIn));
      a = Math.max(0, Math.min((engine - resist) / masses.down[run.gear]!, (grip - resist) / masses.body));
      run.met(omegaIn);
    } else if (run.broken) {
      a = -resist / masses.down[run.next]!;
      run.sleeveIn(true);
    } else {
      // On the step a dual-clutch box takes the next gear, the force is still the old one's and the mass the new one's.
      const engine = forceFromInput(cd, gear, NewtonMetres(share * fullLoadTorque(cd.map, CrankRadPerS(omegaIn))), RadPerS(omegaIn));
      a = Math.min((engine - resist) / masses.locked[run.gear]!, (share * grip - resist) / masses.body);
    }
    const v1 = Math.max(0, v + a * dt);
    const x1 = x + v1 * dt;
    const done = rec.add(t, v, x, t + dt, v1, x1);
    t += dt;
    v = v1;
    x = x1;
    if (done && o.maxS === undefined) break;
  }
  return rec.result;
}

/** Sets the car rolling at v in gear `g` with the clutch closed: every member at its rigid speed, the tyres untwisted. */
export function setRolling(cd: CarDrive, veh: VehicleStep, v: MetresPerS, g: CarGear): void {
  const ch = veh.chassis as LongitudinalChassis;
  ch.v = v;
  for (let i = 0; i < WHEELS; i++) veh.bus.omega[i] = v / cd.radius[i]!;
  const wheel = v / drivenRadius(cd);
  if (isDualClutch(cd.box)) {
    // Two input shafts and loose gears on two output shafts: the rigid motion of the core with the gear locked.
    veh.solver.phiDot.set(rollingSpeeds(cd, gearHeld(cd, cd.gears.indexOf(g)), WheelRadPerS(wheel)));
    veh.solver.command[elementIndex(veh.solver.core, g.clutch)] = 1;
    veh.solver.command[elementIndex(veh.solver.core, g.element)] = RUN.sleeveN;
    return;
  }
  // A transaxle's output shaft turns at the case times its final drive; its states' ratios are overall already.
  const output = wheel * (cd.axle.inBox ? finalRatio(cd.box.spec)! * cd.axle.ratio : cd.axle.ratio);
  // The halfshafts and the case; behind hub reductions they turn faster than the wheels.
  const side = wheel * (cd.axle.hubRatio ?? 1);
  const input = wheel * cd.axle.ratio * g.ratio;
  const speeds: Record<string, number> = {
    crank: input, disc: input, 'disc-hub': input, input, output, [PROP_FRONT]: output, [PINION]: output, [DIFF_CASE]: side, [SIDE_LEFT]: side, [SIDE_RIGHT]: side,
    [HUB_LEFT]: wheel, [HUB_RIGHT]: wheel, ...(cd.axle.inBox ? { [cd.box.spec.output]: side } : {}),
  };
  const { core } = veh.solver;
  core.coords.forEach((id, k) => {
    const s = speeds[id];
    if (s === undefined) throw new Error(`setRolling: no speed for coordinate ${id}`);
    veh.solver.phiDot[k] = s;
  });
  veh.solver.command[elementIndex(core, g.clutch)] = 1;
  veh.solver.command[elementIndex(core, g.element)] = RUN.sleeveN;
}

/** The standing start by the whole core on the longitudinal chassis, driven by the protocol at the top. @source gearboxes/standing-start */
export function dynamicRun(cd: CarDrive, o: RunOptions = {}): RunResult {
  const veh = carVehicle(cd);
  const s = veh.solver;
  const ch = veh.chassis as LongitudinalChassis;
  const dt = o.dt ?? driveStep(cd);
  const rec = new Recorder(o.sampleS ?? 0.1);
  const masses = runMasses(cd);
  const hand = new CoreLaunch(cd, s, cd.gears.map((g) => overall(cd, g)), o.sleeveN ?? Newtons(RUN.sleeveN));
  const { run } = hand;
  let felt = 0;
  const peakSlip = slipFor(cd, Newtons(Number.POSITIVE_INFINITY), Newtons(staticDrivenLoad(cd)));
  /**
   * The driver feels the slip through the same lag as the acceleration: read raw, the wheels swinging on the halfshafts
   * (some 25 Hz on the 911) closed a loop through the easing that the car itself does not have, and the run shook the
   * clutch shut.
   */
  let slipFelt = 0;
  const [l, r] = cd.driven;
  while (veh.time < (o.maxS ?? 60)) {
    felt = feel(felt, ch.ax, dt);
    slipFelt = feel(slipFelt, (veh.bus.omega[l]! * cd.radius[l]! + veh.bus.omega[r]! * cd.radius[r]!) / 2 - ch.v, dt);
    // Speeds from the driven wheels, which the body steadies: the shafts between them and the box ring.
    const wheel = WheelRadPerS((veh.bus.omega[l]! + veh.bus.omega[r]!) / 2);
    hand.before(veh.time, dt);
    if (hand.pulls) {
      // What the tyres take with the turning masses accelerating, up to the engine's full load.
      const gear = cd.gears[hand.gear]!;
      const mass = (run.phase === 'launch' ? masses.down : masses.locked)[hand.gear]!;
      const grip = gripForce(cd, veh.bus.fz, veh.bus.surfaceMu) + (mass - masses.body) * felt;
      const most = Math.min(fullLoadTorque(cd.map, hand.omegaE), inputForForce(cd, gear, Newtons(grip), RadPerS(wheel * overall(cd, gear))));
      hand.pull(run.share() * easedSteeply(slipFelt / allowedSlip(peakSlip, ch.v)) * most, dt);
    }
    hand.after(wheel);
    o.observe?.(veh, run.phase, run.gear);
    const [t0, v0, x0] = [veh.time, ch.v, ch.x];
    veh.step(dt);
    const done = rec.add(t0, v0, x0, veh.time, ch.v, ch.x);
    if (done && o.maxS === undefined) break;
  }
  return rec.result;
}

/** Top speed of the whole core: rolling at v0 in gear `g` at full load for `seconds`, the speed it ends at, m/s. */
export function dynamicTopSpeed(cd: CarDrive, g: CarGear, v0: MetresPerS, seconds: Seconds, dt = driveStep(cd)): { v: MetresPerS; drift: number } {
  const veh = carVehicle(cd);
  const s = veh.solver;
  const ch = veh.chassis as LongitudinalChassis;
  setRolling(cd, veh, v0, g);
  const crank = memberIndex(s.core, CRANK);
  let before = 0;
  while (veh.time < seconds) {
    // Full load as the runs and steadyTopSpeed take it (with a turbo's steady boost); past the limit the fuel is cut.
    const omega = s.memberSpeed(crank);
    s.memberTorque[crank] = omega * RPM_PER_RAD_S > cd.map.limitRpm ? stubTorque(cd.map, CrankRadPerS(omega), 1) : fullLoadTorque(cd.map, CrankRadPerS(omega));
    veh.step(dt);
    if (before === 0 && veh.time >= seconds - 1) before = ch.v;
  }
  return { v: ch.v, drift: ch.v - before };
}
