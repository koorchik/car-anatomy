// Standing start and top speed of a four-wheel-drive car by the whole core (stage K16b; drivetrain-vehicle 1–3 for the
// four-wheel drives): runs.ts's protocol on four driven wheels. The engine is held at the launch speed while the clutch
// passes what the four tyres take, then full load; at the rev limit the foot comes off, the clutch opens, the next
// sleeve goes in with the engine matched to it, the clutch closes and the torque comes back. The driver eases off when
// the mean slip of the four wheels passes the tyre's peak slip, and behind centre gears with nothing across them asks for
// no more than the weaker axle takes at their split. A coupling car's coupling (control/coupling.ts) is
// stepped with the pedal as its throttle, and an axle with a clutch for each wheel by its own control (control/vectoring.ts),
// which without a turn only shares the drive; a car with a transfer case drives in the high range. A limited car's
// electronics cut the torque above its published top speed (`limitKmh`), the way the Prius's cap does. A dual-clutch box
// (stage W3) starts on the clutch of first gear, with second waiting, and swaps its clutches under load, as runs.ts has it.
//
// The protocol is the one of runs.ts [estimate]; the figures are checked against the maker's 0–100 within ±25 % and
// the EPA cars' top speed within ±7 % (drivetrain-vehicle 3). Scripts and tests only.

import { peakTorque } from '../engine/torque-map.ts';
import { CrankRadPerS, KMH_PER_MPS, KmPerH, MetresPerS, MetresPerS2, NewtonMetres, Newtons, Radians, RPM_PER_RAD_S, Seconds } from '../shared/units.ts';
import type { LongitudinalChassis } from '../vehicle/longitudinal.ts';
import { longitudinalOf } from '../vehicle/tyre.ts';
import type { VehicleStep } from '../vehicle/vehicle-step.ts';
import { FL, FR, RL, RR } from '../vehicle/wheel-bus.ts';
import { awdVehicle, CENTRE_FRONT, CENTRE_HUMP, CENTRE_REAR, couplingIds, freeCentreShare, FRONT, humpOf, overallRatio, primaryRadius, REAR, type AwdDrive } from './awd.ts';
import { dctControlSpecOf, isDualClutch } from './car-model.ts';
import { CouplingControl } from './control/coupling.ts';
import { DCT_TUNING, DctControl } from './control/dct.ts';
import { VectoringControl, vectoringBodyOf, type VectoringInput } from './control/vectoring.ts';
import { ViscousHumpControl } from './control/viscous-hump.ts';
import { CRANK, DISC, elementIndex, memberIndex } from './core.ts';
import { stribeckMu } from './elements.ts';
import { fullLoadTorque, stubTorque } from './engine-stub.ts';
import { stableStep } from './modes.ts';
import { awdRunMasses, drivenWheels } from './launch-spec.ts';
import { RUN, slipFor, type RunResult } from './runs.ts';
import { LOCKED } from './solver.ts';

/** Below this road speed the driver allows the slip of this speed, m/s (runs.ts). @source drivetrains/awd-launch */
const SLIP_SPEED = 3;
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
  const { core } = s;
  const ch = veh.chassis as LongitudinalChassis;
  const dt = o.dt ?? awdStep(ad);
  if (o.surfaceMu !== undefined) ch.surfaceMu.fill(o.surfaceMu);
  const sampleS = o.sampleS ?? Seconds(0.1);
  const result: AwdRunResult = { zeroTo100S: null, zeroTo400mS: null, at400mKmh: null, speeds: [], sampleS, endKmh: KmPerH(0), driftKmh: KmPerH(0), gear: '1' };
  const crank = memberIndex(core, CRANK);
  // The clutch first gear drives through: the one clutch, or a dual-clutch box's odd one.
  const clutch = elementIndex(core, ad.gears[0]!.clutch);
  const dct = isDualClutch(ad.box) ? new DctControl(dctControlSpecOf(ad, core)) : null;
  /** The box asks for the next gear this much before the limit: the swap's torque phase ends so long after it (runs.ts). */
  const swapLead = DCT_TUNING.fillS + DCT_TUNING.torqueS;
  let lastOmega = 0;
  const E = core.elements;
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
  const omegaL = Math.min(peakTorque(ad.map).rpm, RUN.launchShare * ad.map.limitRpm) / RPM_PER_RAD_S;
  const shiftOmega = (ad.map.limitRpm - RUN.shiftMarginRpm) / RPM_PER_RAD_S;
  const m = ch.spec.roadLoad.massKg;
  const peakSlip = slipFor(ad, Newtons(Number.POSITIVE_INFINITY), Newtons((m * 9.81) / 4));
  const spin = (w: number): number => ad.spinLoss.a * Math.sign(w) + ad.spinLoss.b * w;
  /** Input torque for force F at the four tyres in gear g, steady. */
  const inputFor = (g: number, force: number, omegaIn: number): number => {
    const gear = ad.gears[g]!;
    return ((force * r) / (overallRatio(ad, gear.name) * eta) + spin(omegaIn)) / gear.efficiency;
  };
  let phase: 'launch' | 'drive' | 'lift' | 'shift' | 'close' | 'swap' = 'launch';
  let g = 0;
  let shiftT = 0;
  let liftT = 0;
  let backT = Number.NEGATIVE_INFINITY;
  let slipFelt = 0;
  let pedal = 1;
  let feel = 0;
  const masses = awdRunMasses(ad);
  let before = 0;
  let nextSample = 0;
  let steps = 0;
  s.drive[crank] = omegaL;
  core.coords.forEach((id, k) => {
    if (id === CRANK || id === DISC) s.phiDot[k] = omegaL;
  });
  const sleeveN = o.sleeveN ?? RUN.sleeveN;
  s.command[elementIndex(core, ad.gears[0]!.element)] = sleeveN;
  if (dct && ad.gears[1]) s.command[elementIndex(core, ad.gears[1].element)] = dct.spec.sleeveN;
  const maxS = o.maxS ?? 60;
  while (veh.time < maxS) {
    o.observe?.(veh, phase, g);
    const b = veh.bus;
    const wheel = driven.reduce((sum, i) => sum + b.omega[i]! * roll[i]!, 0) / driven.length;
    const slip = wheel * r - ch.v;
    slipFelt += (dt / (RUN.feelS + dt)) * (slip - slipFelt);
    const allowed = peakSlip * Math.max(ch.v, SLIP_SPEED);
    // The tyre peaks at a slip as much smaller as the friction, and the foot eases no faster there. launch-driver.ts, which
    // meets one light wheel behind open gears on a body that sways, eases more gently.
    const surface = driven.reduce((sum, i) => sum + b.surfaceMu[i]!, 0) / driven.length;
    const easing = Math.min(1, Math.max(0, 1 + surface - slipFelt / allowed));
    const peakOf = (i: number): number => tyre.peakMu(b.fz[i]! as Newtons) * b.fz[i]! * b.surfaceMu[i]!;
    const all = driven.reduce((sum, i) => sum + peakOf(i), 0);
    const grip = RUN.gripTarget * (split === null ? all : Math.min(all, (peakOf(FL) + peakOf(FR)) / split, (peakOf(RL) + peakOf(RR)) / (1 - split)));
    const limiter = o.limitKmh === undefined ? 1 : Math.max(0, Math.min(1, (o.limitKmh / KMH_PER_MPS + LIMITER_BAND - ch.v) / LIMITER_BAND));
    const gear = ad.gears[g]!;
    const omegaE = s.memberSpeed(crank);
    const omegaIn = wheel * overallRatio(ad, gear.name);
    feel += (dt / (RUN.feelS + dt)) * (ch.ax - feel);
    // What spins the turning parts up on the way, as runs.ts has it.
    const spinUp = ((phase === 'launch' ? masses.down : masses.locked)[g]! - masses.body) * Math.max(0, feel);
    if (phase === 'launch') {
      const ramp = Math.min(1, veh.time / RUN.launchRampS);
      const want = ramp * easing * Math.min(fullLoadTorque(ad.map, CrankRadPerS(omegaL)), inputFor(g, grip + spinUp, omegaIn));
      const mu = stribeckMu(E.muStatic[clutch]!, E.muKinetic[clutch]!, E.stribeck[clutch]!, s.slip[clutch]!);
      s.command[clutch] = Math.min(1, Math.max(0, want) / (mu * E.scale[clutch]!));
      pedal = 1;
      if (s.state[clutch] === LOCKED) {
        s.drive[crank] = Number.NaN;
        s.command[clutch] = 1;
        phase = 'drive';
        dct?.place(s, 0, ad.gears.length > 1 ? 1 : -1);
      }
    } else if (phase === 'swap') {
      // Under full load; past the torque phase the oncoming clutch carries the drive through the new gear.
      const k = dct!.phase === 'inertia' || dct!.phase === 'finish' ? g + 1 : g;
      const carried = grip + (masses.locked[k]! - masses.body) * Math.max(0, feel);
      const full = fullLoadTorque(ad.map, CrankRadPerS(omegaE));
      const want = easing * limiter * Math.min(full, inputFor(k, carried, wheel * overallRatio(ad, ad.gears[k]!.name)));
      pedal = full > 0 ? want / full : 0;
      dct!.step(s, NewtonMetres(s.memberTorque[crank]!), dt);
      s.memberTorque[crank] = omegaE * RPM_PER_RAD_S > ad.map.limitRpm ? stubTorque(ad.map, CrankRadPerS(omegaE), 1) : Math.min(want, dct!.maxNm);
      if (dct!.phase === 'engaged' && dct!.gear === g + 1) {
        g++;
        phase = 'drive';
      }
    } else if (phase === 'drive' || phase === 'lift') {
      const rising = Math.max(0, (omegaE - lastOmega) / dt);
      // Between shifts the box keeps the next gear waiting on the free side.
      if (dct) dct.step(s, NewtonMetres(s.memberTorque[crank]!), dt);
      if (dct && omegaE + rising * swapLead >= shiftOmega && g < ad.gears.length - 1) {
        dct.request(s, g + 1, NewtonMetres(s.memberTorque[crank]!));
        phase = 'swap';
      } else if (phase === 'drive' && omegaE >= shiftOmega && g < ad.gears.length - 1) {
        phase = 'lift';
        liftT = veh.time;
      }
      if (phase === 'swap') {
        // Asked for above: the swap's first step comes on the next round.
      } else if (phase === 'lift' && veh.time - liftT >= RUN.torqueRampS) {
        phase = 'shift';
        shiftT = veh.time;
        s.memberTorque[crank] = 0;
        s.command[clutch] = 0;
        s.command[elementIndex(core, gear.element)] = 0;
        s.command[elementIndex(core, ad.gears[g + 1]!.element)] = sleeveN;
      } else {
        const ramp = phase === 'lift' ? Math.max(0, 1 - (veh.time - liftT) / RUN.torqueRampS) : Math.min(1, (veh.time - backT) / RUN.torqueRampS);
        const full = fullLoadTorque(ad.map, CrankRadPerS(omegaE));
        const want = ramp * easing * limiter * Math.min(full, inputFor(g, grip + spinUp, omegaIn));
        pedal = full > 0 ? want / full : 0;
        s.memberTorque[crank] = omegaE * RPM_PER_RAD_S > ad.map.limitRpm ? stubTorque(ad.map, CrankRadPerS(omegaE), 1) : want;
      }
    }
    if (phase === 'shift' || phase === 'close') {
      pedal = 0;
      s.drive[crank] = wheel * overallRatio(ad, ad.gears[g + 1]!.name);
      if (phase === 'shift' && veh.time - shiftT >= RUN.shiftS && s.state[elementIndex(core, ad.gears[g + 1]!.element)] === LOCKED) {
        s.command[clutch] = 1;
        phase = 'close';
      }
      if (phase === 'close' && s.state[clutch] === LOCKED) {
        s.drive[crank] = Number.NaN;
        s.memberTorque[crank] = 0;
        g++;
        phase = 'drive';
        backT = veh.time;
      }
    }
    lastOmega = omegaE;
    coupling?.step(s, dt, pedal, 0, ch.v);
    hump?.step(s, dt);
    if (vectoring.length) {
      asked.v = ch.v;
      asked.ax = ch.ax;
      // What the engine brings to the wheels in this gear: at launch through the clutch, whose torque the disc carries.
      const input = phase === 'launch' ? -s.torque[clutch]! : s.memberTorque[crank]!;
      asked.driveNm = NewtonMetres(Math.max(0, input) * overallRatio(ad, ad.gears[g]!.name) * eta);
      for (const c of vectoring) c.step(s, dt, asked);
    }
    const [t0, v0, x0] = [veh.time, ch.v, ch.x];
    veh.step(dt);
    const [t1, v1, x1] = [veh.time, ch.v, ch.x];
    while (nextSample * sampleS <= t1 + 1e-12) {
      const t = nextSample * sampleS;
      result.speeds.push(MetresPerS(t1 > t0 ? v0 + ((v1 - v0) * (t - t0)) / (t1 - t0) : v1));
      nextSample++;
    }
    const mark = 100 / KMH_PER_MPS;
    if (result.zeroTo100S === null && v1 >= mark && v1 > v0) result.zeroTo100S = Seconds(t0 + ((mark - v0) / (v1 - v0)) * (t1 - t0));
    if (result.zeroTo400mS === null && x1 >= 400 && x1 > x0) {
      const k = (400 - x0) / (x1 - x0);
      result.zeroTo400mS = Seconds(t0 + k * (t1 - t0));
      result.at400mKmh = KmPerH((v0 + k * (v1 - v0)) * KMH_PER_MPS);
    }
    if (before === 0 && veh.time >= maxS - 10) before = v1;
    if (o.maxS === undefined && result.zeroTo100S !== null && result.zeroTo400mS !== null) break;
    if (++steps % RUN_SLICE === 0) yield;
  }
  result.endKmh = KmPerH(ch.v * KMH_PER_MPS);
  result.driftKmh = KmPerH((ch.v - before) * KMH_PER_MPS);
  result.gear = ad.gears[g]!.name;
  return result;
}
