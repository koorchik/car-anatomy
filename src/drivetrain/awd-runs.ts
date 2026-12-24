// Standing start and top speed of a four-wheel-drive car by the whole core (stage K16b; drivetrain-vehicle 1–3 for the
// four-wheel drives): the protocol of launch-protocol.ts by the hand of launch-core.ts, as runs.ts's dynamic run has it, on
// four driven wheels. The driver eases off when the mean slip of the four wheels passes the tyre's peak slip, and behind
// centre gears with nothing across them asks for no more than the weaker axle takes at their split. A coupling car's
// coupling (control/coupling.ts) is stepped with the pedal as its throttle, and an axle with a clutch for each wheel by its own control (control/vectoring.ts),
// which without a turn only shares the drive; a car with a transfer case drives in the high range. A limited car's
// electronics cut the torque above its published top speed (`limitKmh`), the way the Prius's cap does.
//
// The protocol is an estimate; the figures are checked against the maker's 0–100 within ±25 % and
// the EPA cars' top speed within ±7 % (drivetrain-vehicle 3). Scripts and tests only.

import { KMH_PER_MPS, KmPerH, MetresPerS, MetresPerS2, NewtonMetres, Newtons, Radians, Seconds, WheelRadPerS } from '../shared/units.ts';
import type { LongitudinalChassis } from '../vehicle/longitudinal.ts';
import { longitudinalOf } from '../vehicle/tyre.ts';
import type { VehicleStep } from '../vehicle/vehicle-step.ts';
import { FL, FR, RL, RR } from '../vehicle/wheel-bus.ts';
import { awdVehicle, CENTRE_FRONT, CENTRE_HUMP, CENTRE_REAR, couplingIds, freeCentreShare, FRONT, humpOf, overallRatio, primaryRadius, REAR, type AwdDrive } from './awd.ts';
import { CouplingControl } from './control/coupling.ts';
import { VectoringControl, vectoringBodyOf, type VectoringInput } from './control/vectoring.ts';
import { ViscousHumpControl } from './control/viscous-hump.ts';
import { fullLoadTorque } from './engine-stub.ts';
import { CoreLaunch } from './launch-core.ts';
import { allowedSlip, easedSteeply, feel, RUN } from './launch-protocol.ts';
import { stableStep } from './modes.ts';
import { awdRunMasses, drivenWheels } from './launch-spec.ts';
import { Recorder, slipFor, type RunResult } from './runs.ts';

/** Above the limit the electronics cut the torque to nothing over this much speed, m/s [estimate]. @source drivetrains/awd-launch */
const LIMITER_BAND = 0.2;
const WHEELS4: readonly number[] = [FL, FR, RL, RR];

export interface AwdRunOptions {
  /** Called before every step, as runs.ts's (RunOptions). */
  observe?: (veh: VehicleStep, phase: string, gear: number) => void;
  /** Sleeve force of the shifts, N (default RUN.sleeveN). */
  sleeveN?: Newtons;
  /** Run this long, s; without it the run stops once 100 km/h and 400 m are passed. */
  maxS?: Seconds;
  /** The electronics' top speed, km/h: the torque is cut above it. */
  limitKmh?: KmPerH;
  sampleS?: Seconds;
  dt?: Seconds;
  /** Every wheel's surface as a share of dry friction (SURFACE_MU, vehicle/surface.ts); dry by default. */
  surfaceMu?: number;
}

export interface AwdRunResult extends RunResult {
  /** Speed at the end, km/h, and what it gained over the last 10 s, km/h. */
  endKmh: KmPerH;
  driftKmh: KmPerH;
  /** The forward gear the run ended in. */
  gear: string;
}

/** Step of the whole AWD core: its stable step, at most 1 ms. */
export const awdStep = (ad: AwdDrive): Seconds => Seconds(Math.min(0.001, stableStep(ad.core)));

/** Mean efficiency of the two final drives on the shares of the case torque their axles get. */
const axleEfficiency = (ad: AwdDrive): number => {
  const s = ad.centre.device.kind === 'coupling' ? 0.5 : ad.centre.frontShare;
  return s * ad.front.efficiency + (1 - s) * ad.rear.efficiency;
};

/** Steps of the core between the yields of awdRunSteps: a few milliseconds of work. @source drivetrains/numerics */
const RUN_SLICE = 250;

/** The standing start and the run on to `maxS`, by the whole core on the longitudinal chassis. */
export function awdDynamicRun(ad: AwdDrive, o: AwdRunOptions = {}): AwdRunResult {
  const steps = awdRunSteps(ad, o);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

/** awdDynamicRun in portions, for a page that spreads it over frames; the figures do not depend on where it stops. @source drivetrains/awd-launch */
export function* awdRunSteps(ad: AwdDrive, o: AwdRunOptions = {}): Generator<void, AwdRunResult, void> {
  const veh = awdVehicle(ad);
  const s = veh.solver;
  const ch = veh.chassis as LongitudinalChassis;
  const dt = o.dt ?? awdStep(ad);
  if (o.surfaceMu !== undefined) ch.surfaceMu.fill(o.surfaceMu);
  const rec = new Recorder(o.sampleS ?? 0.1);
  const hand = new CoreLaunch(ad, s, ad.gears.map((g) => overallRatio(ad, g.name)), o.sleeveN ?? Newtons(RUN.sleeveN));
  const { run } = hand;
  const r = primaryRadius(ad);
  const driven = drivenWheels(ad);
  const split = freeCentreShare(ad.centre);
  /** Each wheel's speed over that of a wheel of radius r on the same road: 1 on a car with four alike tyres. */
  const roll = WHEELS4.map((i) => ad.radius[i]! / r);
  const tyre = longitudinalOf(ad.tyre);
  const eta = axleEfficiency(ad);
  const coupling = ad.centre.device.kind === 'coupling' ? new CouplingControl(s, ad.centre.device, couplingIds(ad)) : null;
  const hot = humpOf(ad.centre);
  const hump = hot && new ViscousHumpControl(s, hot, { element: CENTRE_HUMP, front: CENTRE_FRONT, rear: CENTRE_REAR });
  const vectoring = ([[ad.front, 'front', FRONT], [ad.rear, 'rear', REAR]] as const).flatMap(([axle, name, prefix]) =>
    axle.vectoring ? [new VectoringControl(s, axle.vectoring, vectoringBodyOf(ad.car, name), prefix)] : []);
  const asked: VectoringInput = { v: MetresPerS(0), ax: MetresPerS2(0), ay: MetresPerS2(0), steerRad: Radians(0), driveNm: NewtonMetres(0) };
  const m = ch.spec.roadLoad.massKg;
  const peakSlip = slipFor(ad, Newtons(Number.POSITIVE_INFINITY), Newtons((m * 9.81) / 4));
  const spin = (w: number): number => ad.spinLoss.a * Math.sign(w) + ad.spinLoss.b * w;
  /** Input torque for force F at the four tyres in gear g, steady. */
  const inputFor = (g: number, force: number, omegaIn: number): number => {
    const gear = ad.gears[g]!;
    return ((force * r) / (overallRatio(ad, gear.name) * eta) + spin(omegaIn)) / gear.efficiency;
  };
  let slipFelt = 0;
  let pedal = 1;
  let felt = 0;
  const masses = awdRunMasses(ad);
  let before = 0;
  let steps = 0;
  const maxS = o.maxS ?? 60;
  while (veh.time < maxS) {
    o.observe?.(veh, run.phase, run.gear);
    const b = veh.bus;
    const wheel = driven.reduce((sum, i) => sum + b.omega[i]! * roll[i]!, 0) / driven.length;
    slipFelt = feel(slipFelt, wheel * r - ch.v, dt);
    // The tyre peaks at a slip as much smaller as the friction, and the foot eases no faster there. launch-driver.ts, which
    // meets one light wheel behind open gears on a body that sways, eases more gently.
    const surface = driven.reduce((sum, i) => sum + b.surfaceMu[i]!, 0) / driven.length;
    const easing = easedSteeply(slipFelt / allowedSlip(peakSlip, ch.v), surface);
    const peakOf = (i: number): number => tyre.peakMu(b.fz[i]! as Newtons) * b.fz[i]! * b.surfaceMu[i]!;
    const all = driven.reduce((sum, i) => sum + peakOf(i), 0);
    const grip = RUN.gripTarget * (split === null ? all : Math.min(all, (peakOf(FL) + peakOf(FR)) / split, (peakOf(RL) + peakOf(RR)) / (1 - split)));
    const limiter = o.limitKmh === undefined ? 1 : Math.max(0, Math.min(1, (o.limitKmh / KMH_PER_MPS + LIMITER_BAND - ch.v) / LIMITER_BAND));
    felt = feel(felt, ch.ax, dt);
    hand.before(veh.time, dt);
    if (run.broken) pedal = 0;
    else if (hand.pulls) {
      // What the tyres take and what spins the turning parts up on the way, as runs.ts has it.
      const g = hand.gear;
      const spinUp = ((run.phase === 'launch' ? masses.down : masses.locked)[g]! - masses.body) * Math.max(0, felt);
      const full = fullLoadTorque(ad.map, hand.omegaE);
      const want = run.share() * easing * limiter * Math.min(full, inputFor(g, grip + spinUp, wheel * overallRatio(ad, ad.gears[g]!.name)));
      pedal = run.phase === 'launch' ? 1 : full > 0 ? want / full : 0;
      hand.pull(want, dt);
    }
    hand.after(WheelRadPerS(wheel));
    coupling?.step(s, dt, pedal, 0, ch.v);
    hump?.step(s, dt);
    if (vectoring.length) {
      asked.v = ch.v;
      asked.ax = ch.ax;
      // What the engine brings to the wheels in this gear.
      asked.driveNm = NewtonMetres(Math.max(0, hand.inputNm) * overallRatio(ad, ad.gears[run.gear]!.name) * eta);
      for (const c of vectoring) c.step(s, dt, asked);
    }
    const [t0, v0, x0] = [veh.time, ch.v, ch.x];
    veh.step(dt);
    const done = rec.add(t0, v0, x0, veh.time, ch.v, ch.x);
    if (before === 0 && veh.time >= maxS - 10) before = ch.v;
    if (done && o.maxS === undefined) break;
    if (++steps % RUN_SLICE === 0) yield;
  }
  return { ...rec.result, endKmh: KmPerH(ch.v * KMH_PER_MPS), driftKmh: KmPerH((ch.v - before) * KMH_PER_MPS), gear: ad.gears[run.gear]!.name };
}
