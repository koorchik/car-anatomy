// The power-split control (stage K15a, research §12), after Toyota's THS: it sets MG1's and MG2's torques, the engine's
// throttle and whether the engine runs, every step, from the driver's pedal and brake. No DOM and no text: it runs on
// the audio thread inside HybridLoad, with plain data built on the main thread (power-split-car.ts).
//
// The strategy is ours [estimates, docs/gearbox-model.md], built on what the sources say the system does:
// - the pedal asks for a share of the torque the system can give at the output: MG2's torque through its reduction
//   plus the engine's share through the ring, and above that the system's power over the output speed;
// - the engine runs when the driver asks for more than MG2 alone should give, above the speed of electric driving,
//   or when the battery needs charge (Toyota: electric from start-up and below 70 km/h unless the driver asks hard);
//   it starts and stops with MG1 turning it, never a starter (EngineRequest.ignition);
// - when it runs it gives the power at the wheels plus what the battery needs, at the lowest speed at which that is
//   LINE_SHARE of its full-load torque (a petrol engine is most efficient near full load), never so slow that MG1
//   would pass its speed limit backward;
// - MG1 holds that engine speed: its torque is the engine's reaction, 30/108 of the engine torque at the sun, plus a
//   PI term on the speed error (no wind-up while MG1 sits on a limit). Its torque also reaches the output through the
//   ring. When the battery cannot take what MG1 generates beyond the reaction, the engine comes down more slowly;
//   under the brake pedal MG2's recovery gives way instead;
// - MG2 makes up the rest of the asked output torque, within its torque and power and within what the battery can
//   give or take at its state of charge;
// - a road speed cap (the car's limited top speed) takes the asked torque away above the cap, and the brake pedal
//   recovers what MG2 and the battery can take before the friction brakes do the rest. Slowing the car, the engine
//   turns without fuel.
// Every motor torque is applied as a member torque of the solver; the core's members are the gearbox's (S1, S2).

import type { CrankInput } from '../../engine/load.ts';
import { brakeTorque, type EngineTorqueMap } from '../../engine/torque-map.ts';
import type { State } from '../../shared/state.ts';
import {
  type CrankRadPerS, type CrankRpm, type Kilograms, type KilogramSquareMetres, type Metres, type MetresPerS, type NewtonMetres, type RadPerS,
  type Seconds, Watts, type WheelNm,
} from '../../shared/units.ts';
import { WHEELS, type WheelBus } from '../../vehicle/wheel-bus.ts';
import { batteryEnergyJ, chargeLimitW, dischargeLimitW, electricPower, mechanicalPower, type BatteryDef } from '../battery.ts';
import type { SplitKinematics } from '../layouts/power-split.ts';
import type { DrivetrainSolver } from '../solver.ts';

const RPM = 30 / Math.PI;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** A motor's limits, SI: N·m, W, rad/s. */
export interface MotorLimits {
  maxNm: NewtonMetres;
  maxW: Watts;
  maxOmega: RadPerS;
}

export interface ThsSpec {
  kind: 'ths';
  /** Core member indices of MG1's and MG2's rotors and of the output (the differential case). */
  mg1: number;
  mg2: number;
  output: number;
  kin: SplitKinematics;
  mg1Limits: MotorLimits;
  mg2Limits: MotorLimits;
  battery: BatteryDef;
  /** The engine's torque map: full load and the throttle that gives a torque. */
  map: EngineTorqueMap;
  /** Inertia the engine's speed sees with the output held: crank, damper, carrier and MG1 through the set, kg·m². */
  engineInertia: KilogramSquareMetres;
  /** Engine speeds, rad/s: where MG1 lets it light (near idle), the lowest it runs at, the highest. */
  startOmega: CrankRadPerS;
  minOmega: CrankRadPerS;
  maxOmega: CrankRadPerS;
  /** The engine's operating line: power, W, against the speed it runs at for it, rad/s, rising. */
  lineW: Watts[];
  lineOmega: number[];
  /** The system's power, W, and the most torque it gives at the output, N·m (MG2 and the engine's share). */
  systemW: Watts;
  maxOutputNm: NewtonMetres;
  /** Below this road speed it may drive on MG2 alone, m/s. */
  evMaxSpeed: MetresPerS;
  /** The limited top speed, m/s; null for none. */
  vmaxCap: MetresPerS | null;
  /** Driven tyres' rolling radius, m, and the car's mass with the driver, kg. */
  radius: Metres;
  massKg: Kilograms;
  /** Brake torque each wheel holds with the pedal floored, N·m (FL, FR, RL, RR). */
  brakeNm: WheelNm[];
}

/** The engine runs along a line at this share of its full-load torque [estimate]. @source gearboxes/hybrid-control */
export const LINE_SHARE = 0.85;
/** The driver's power request above which the engine joins [estimate: "under hard acceleration"], W. @source gearboxes/hybrid-control */
export const ENGINE_ON_W = Watts(20000);
/** Below this request, for ENGINE_OFF_S, the engine stops again (where the car allows it), W and s. @source gearboxes/hybrid-control */
const ENGINE_OFF_W = 8000;
const ENGINE_OFF_S = 1;
/** Least power the engine gives while it runs, W [estimate]. @source gearboxes/hybrid-control */
const ENGINE_MIN_W = 4000;
/** Charge the engine adds per unit of state of charge below the target, W, and the target. @source gearboxes/hybrid-control */
const CHARGE_W_PER_SOC = 60000;
/** @source gearboxes/hybrid-control */
const SOC_TARGET = 0.6;
/** Below this state of charge the engine runs whatever the driver asks. @source gearboxes/hybrid-control */
const SOC_LOW = 0.45;
/**
 * An engine that began to charge at SOC_LOW goes on to here, so neither it nor its fuel switches at one threshold.
 * @source gearboxes/hybrid-control
 */
const SOC_ENOUGH = SOC_LOW + 0.05;
/** MG1's speed loop: bandwidth, rad/s, and damping [estimate]. @source gearboxes/mg1-speed-loop */
const SPEED_W = 9;
/** @source gearboxes/mg1-speed-loop */
const SPEED_ZETA = 0.9;
/**
 * The engine's speed keeps MG1 within this share of its speed limit [estimate]. The rest is for what comes on top: the
 * speed loop's overshoot, and a floored brake, which slows the ring faster than MG1 can slow the engine: MG1 gains
 * 2.6 rpm for each rpm the ring loses.
 * @source gearboxes/mg1-speed-loop
 */
const MG1_SPEED_SHARE = 0.90;
/**
 * Under the brake, MG1 past these shares of its speed limit pulls the engine down whatever the battery takes [estimate].
 * @source gearboxes/mg1-speed-loop
 */
const SPILL_FROM = 0.93;
/** @source gearboxes/mg1-speed-loop */
const SPILL_FULL = 0.98;
/** Below this engine speed with the engine not wanted, MG1 lets it come to rest, rad/s. @source gearboxes/mg1-speed-loop */
const REST_OMEGA = 5;
/**
 * The cap takes this much output torque away per m/s over it, N·m·s/m [estimate: under 1 km/h of droop at 180 km/h].
 * @source gearboxes/hybrid-coasting
 */
const CAP_GAIN = 2000;
/**
 * Below this road speed recovery fades to nothing and the friction brakes take over, m/s [estimate: hybrids hand the
 * last few km/h to the friction brakes]. Without it the brake pedal asks MG2 for a negative torque at standstill.
 * @source gearboxes/hybrid-coasting
 */
const REGEN_FADE_SPEED = 2;
/**
 * Coasting with the foot off, the control recovers as an engine brake would: this share of the weight [estimate].
 * @source gearboxes/hybrid-coasting
 */
const COAST_G = 0.02;
/** @source gearboxes/numerics */
const G = 9.81;

export type ThsMode = 'ev' | 'starting' | 'hybrid' | 'stopping' | 'standby';

/** What the control asks of the engine for the coming step. */
export interface ThsEngineRequest {
  ignition: boolean;
  throttle: number;
}

/** @source gearboxes/hybrid-control */
export class ThsControl {
  readonly spec: ThsSpec;
  /** The driver's pedal and brake, 0…1. */
  pedal = 0;
  brake = 0;
  /** State of charge, 0…1. */
  soc: number;
  /** The engine is wanted (starting, running or about to). */
  engineOn = false;
  /** False lifts the speed cap: the car's own top speed. */
  capOn = true;
  /** Holds the engine at this speed with this share of its full-load torque, whatever the driver asks (the nomogram, tests); NaN: off. */
  holdOmega = Number.NaN;
  holdShare = 0.4;
  readonly request: ThsEngineRequest = { ignition: false, throttle: 0 };
  /** What the last step set: torques, N·m, speeds, rad/s, battery power, W (positive out of it), the asked output torque, N·m. */
  mg1Nm = 0 as NewtonMetres;
  mg2Nm = 0 as NewtonMetres;
  mg1Omega = 0 as RadPerS;
  mg2Omega = 0 as RadPerS;
  batteryW = 0 as Watts;
  outputNm = 0 as NewtonMetres;
  engineTargetOmega = 0 as CrankRadPerS;
  mode: ThsMode = 'standby';
  /** The battery fell to SOC_LOW and the engine is bringing it back to SOC_ENOUGH. */
  private charging = false;
  private integral = 0;
  private offTime = 0;
  private readonly energy: number;
  private readonly kp: number;
  private readonly ki: number;
  /** All four brakes at a floored pedal, N·m: what the pedal asks of the motors first. */
  private readonly brakeTotal: number;

  constructor(spec: ThsSpec) {
    this.spec = spec;
    this.soc = spec.battery.socStart;
    this.energy = batteryEnergyJ(spec.battery);
    this.kp = 2 * SPEED_ZETA * SPEED_W * spec.engineInertia;
    this.ki = SPEED_W * SPEED_W * spec.engineInertia;
    this.brakeTotal = spec.brakeNm.reduce((a, b) => a + b, 0);
  }

  /** The speed on the operating line for this engine power, rad/s. */
  lineOmegaFor(powerW: Watts): CrankRadPerS {
    const { lineW, lineOmega } = this.spec;
    if (powerW <= lineW[0]!) return lineOmega[0]! as CrankRadPerS;
    for (let i = 1; i < lineW.length; i++) {
      if (powerW <= lineW[i]!) return (lineOmega[i - 1]! + ((lineOmega[i]! - lineOmega[i - 1]!) * (powerW - lineW[i - 1]!)) / (lineW[i]! - lineW[i - 1]!)) as CrankRadPerS;
    }
    return lineOmega[lineOmega.length - 1]! as CrankRadPerS;
  }

  /** Sets both motors' member torques, the wheels' brakes and the engine request for the coming step. */
  step(s: DrivetrainSolver, bus: WheelBus, input: CrankInput, roadSpeed: MetresPerS, dt: Seconds): void {
    const sp = this.spec;
    const k = sp.kin;
    const wo = s.memberSpeed(sp.output);
    const w1 = s.memberSpeed(sp.mg1);
    const w2 = s.memberSpeed(sp.mg2);
    const we = input.omega;
    const running = input.state === 'running';
    this.mg1Omega = w1;
    this.mg2Omega = w2;

    // 1. The asked output torque: a share of what the system gives, power-limited above its corner.
    const available = Math.min(sp.maxOutputNm, sp.systemW / Math.max(wo, 1e-3));
    let demand = this.pedal * available;
    // Recovery only slows the car: it fades out towards standstill, so MG2 never pushes a stopping car backward.
    const recover = clamp(roadSpeed / REGEN_FADE_SPEED, 0, 1);
    if (this.pedal < 0.02) demand = -COAST_G * sp.massKg * G * sp.radius * recover;
    if (this.capOn && sp.vmaxCap !== null) demand = Math.min(demand, Math.max(0, CAP_GAIN * (sp.vmaxCap - roadSpeed)));
    // The brake pedal: MG2 recovers first, the friction brakes do the rest (blended below, once MG2's share is known).
    const brakeNm = this.brake * this.brakeTotal;
    const wanted = brakeNm > 0 ? Math.min(demand, 0) - brakeNm : demand;
    if (brakeNm > 0) demand = Math.min(demand, 0) - brakeNm * recover;
    const asked = this.pedal * sp.systemW;
    // The power the engine is asked for goes by the road speed, not by the output shaft's own: the shaft swings with the
    // halfshafts at a few hertz, and an engine target following that swing would feed it through MG1's reaction.
    const wheelW = Math.max(0, (demand * roadSpeed) / sp.radius);

    // 2. Whether the engine runs. MG1 turns backward ever faster as the car goes with the engine stopped: near its
    // speed limit the engine must turn.
    const mg1Stopped = Math.abs(k.mg1[1] * wo);
    const hold = !Number.isNaN(this.holdOmega);
    this.charging = this.soc < (this.charging ? SOC_ENOUGH : SOC_LOW);
    const must = hold || roadSpeed > sp.evMaxSpeed || this.charging || mg1Stopped > 0.9 * sp.mg1Limits.maxOmega;
    if (!this.engineOn && (must || asked > ENGINE_ON_W)) {
      this.engineOn = true;
      this.integral = 0;
    }
    if (this.engineOn && !must && asked < ENGINE_OFF_W && mg1Stopped < 0.8 * sp.mg1Limits.maxOmega) {
      this.offTime += dt;
      if (this.offTime > ENGINE_OFF_S) {
        this.engineOn = false;
        this.integral = 0;
      }
    } else {
      this.offTime = 0;
    }

    // 3. The engine's speed and torque. MG1's speed limit bounds the engine speed from both sides.
    const mg1Max = MG1_SPEED_SHARE * sp.mg1Limits.maxOmega;
    const floor = (-mg1Max - k.mg1[1] * wo) / k.mg1[0];
    const ceiling = (mg1Max - k.mg1[1] * wo) / k.mg1[0];
    let target = 0;
    let engineNm = 0;
    let fuel = false;
    if (this.engineOn) {
      const charge = clamp(CHARGE_W_PER_SOC * (SOC_TARGET - this.soc), -0.5 * ENGINE_MIN_W, 1000 * sp.battery.maxChargeKw);
      const power = clamp(wheelW + charge, ENGINE_MIN_W, Number.POSITIVE_INFINITY);
      target = hold ? this.holdOmega : this.lineOmegaFor(power as Watts);
      target = clamp(Math.max(target, floor, sp.minOmega), sp.minOmega, Math.min(sp.maxOmega, ceiling));
      if (!running) target = Math.max(sp.startOmega, Math.min(target, sp.startOmega * 1.2));
      const full = brakeTorque(sp.map, (we * RPM) as CrankRpm, 1);
      // Slowing the car, the engine turns without fuel, unless it charges a low battery.
      const dry = demand <= 0 && !this.charging;
      engineNm = hold ? this.holdShare * full : dry ? 0 : Math.min(full, power / Math.max(we, sp.minOmega));
      fuel = hold || !dry;
    }
    this.engineTargetOmega = target as CrankRadPerS;
    this.mode = this.engineOn ? (running ? 'hybrid' : 'starting') : we > REST_OMEGA ? 'stopping' : wo > 0.1 ? 'ev' : 'standby';
    this.request.ignition = this.engineOn;
    this.request.throttle = running && this.engineOn && fuel ? this.throttleFor(engineNm, we) : 0;

    // 4. MG1 holds the engine speed: the engine's reaction at the sun plus the speed loop.
    let t1 = 0;
    let reaction = 0;
    let integralBefore = this.integral;
    if (this.engineOn || we > REST_OMEGA) {
      // The speed MG1's resolver sees: the carrier's, from MG1 and the output. Holding the box side of the damper
      // rather than the crank keeps the loop off the damper's own mode, which the crank's speed would feed back.
      const err = target - (w1 - k.mg1[1] * wo) / k.mg1[0];
      integralBefore = this.integral;
      this.integral = clamp(this.integral + err * dt, -50, 50);
      reaction = -input.engineNm / k.mg1[0];
      t1 = (this.kp * err + this.ki * this.integral) / k.mg1[0] + reaction;
    } else {
      this.integral = 0;
    }
    const asked1 = t1;
    t1 = limitMotor(t1 as NewtonMetres, w1, sp.mg1Limits);
    // Anti-windup: while MG1 sits on a limit, the integral does not push further into it. Otherwise it winds up
    // while MG1 pulls the engine down at full torque and then drives it on through the target, down to a stall.
    if (t1 !== asked1) this.integral = integralBefore;

    // 5. MG2 makes up the asked output torque, within its limits and the battery's.
    const out = dischargeLimitW(sp.battery, this.soc);
    const into = chargeLimitW(sp.battery, this.soc);
    let t2 = limitMotor(((demand - k.mg1[1] * t1) / k.mg2) as NewtonMetres, w2, sp.mg2Limits);
    let p1 = electricPower((t1 * w1) as Watts);
    let pb = p1 + electricPower((t2 * w2) as Watts);
    // More charge than the battery takes, with MG1 generating beyond the engine's reaction (the speed loop pulling
    // the engine down, as when the pedal lifts at high revs): the engine comes down more slowly instead. Otherwise
    // MG2 would have to drive the wheels with what the battery refuses, and the car would surge on a lifted pedal.
    // Under the brake pedal MG1 comes first instead: what MG2 recovers is left out of the count and cut below, and the
    // friction brakes make it up, so the engine still comes down and MG1 does not run away as the ring slows.
    const braking = brakeNm > 0;
    if ((braking ? p1 + Math.max(0, pb - p1) : pb) < -into && p1 < 0) {
      // The battery's power is monotonic in t1 between MG1's torque and the bare reaction (MG2 following to keep the
      // asked output), so a bisection finds the torque at the charge limit; the bare reaction is the most it eases.
      let bad = t1;
      let good = limitMotor(reaction as NewtonMetres, w1, sp.mg1Limits);
      if (this.batteryFor(good, demand, w1, w2, braking) >= -into) {
        for (let i = 0; i < 24; i++) {
          const mid = 0.5 * (bad + good);
          if (this.batteryFor(mid, demand, w1, w2, braking) >= -into) good = mid as NewtonMetres;
          else bad = mid;
        }
      }
      // Close to MG1's speed limit under the brake it pulls the engine down all the same: MG2 burns the surplus against
      // the friction brakes (a full battery and wheels about to lock).
      const near = braking ? clamp((w1 / sp.mg1Limits.maxOmega - SPILL_FROM) / (SPILL_FULL - SPILL_FROM), 0, 1) : 0;
      t1 = good + near * (t1 - good);
      t2 = limitMotor(((demand - k.mg1[1] * t1) / k.mg2) as NewtonMetres, w2, sp.mg2Limits);
      p1 = electricPower((t1 * w1) as Watts);
      pb = p1 + electricPower((t2 * w2) as Watts);
      this.integral = integralBefore;
    }
    if ((pb > out || pb < -into) && Math.abs(w2) > 1e-3) {
      t2 = limitMotor((mechanicalPower((clamp(pb, -into, out) - p1) as Watts) / w2) as NewtonMetres, w2, sp.mg2Limits);
      pb = p1 + electricPower((t2 * w2) as Watts);
    }
    s.memberTorque[sp.mg1] = t1;
    s.memberTorque[sp.mg2] = t2;
    this.mg1Nm = t1 as NewtonMetres;
    this.mg2Nm = t2;
    this.batteryW = pb as Watts;
    this.soc = clamp(this.soc - (pb * dt) / this.energy, 0, 1);
    const delivered = k.mg1[1] * t1 + k.mg2 * t2;
    this.outputNm = delivered as NewtonMetres;

    // 6. Friction brakes for what the motors did not recover.
    // MG1 pulling the engine down pushes the car on through the ring: they hold that too.
    const friction = brakeNm > 0 ? clamp((delivered - wanted) / this.brakeTotal, 0, 1) : 0;
    for (let i = 0; i < WHEELS; i++) bus.brakeNm[i] = friction * sp.brakeNm[i]!;
  }

  /** The battery's power with MG1 at t1 and MG2 making up the asked output torque, W; `braking` leaves out what MG2 recovers. */
  private batteryFor(t1: number, demand: number, w1: number, w2: number, braking: boolean): number {
    const k = this.spec.kin;
    const t2 = limitMotor(((demand - k.mg1[1] * t1) / k.mg2) as NewtonMetres, w2 as RadPerS, this.spec.mg2Limits);
    const p2 = electricPower((t2 * w2) as Watts);
    return electricPower((t1 * w1) as Watts) + (braking ? Math.max(0, p2) : p2);
  }

  /** Throttle that gives this engine torque at this speed: the map's charge, linear between shut and full. */
  private throttleFor(nm: number, omega: number): number {
    const rpm = omega * RPM;
    const shut = brakeTorque(this.spec.map, rpm as CrankRpm, 0);
    const full = brakeTorque(this.spec.map, rpm as CrankRpm, 1);
    return clamp((nm - shut) / Math.max(full - shut, 1e-6), 0, 1);
  }

  carry(state: State): void {
    this.pedal = state.num(this.pedal);
    this.brake = state.num(this.brake);
    this.soc = state.num(this.soc);
    this.engineOn = state.flag(this.engineOn);
    this.capOn = state.flag(this.capOn);
    this.holdOmega = state.num(this.holdOmega);
    this.holdShare = state.num(this.holdShare);
    this.integral = state.num(this.integral);
    this.offTime = state.num(this.offTime);
    this.request.throttle = state.num(this.request.throttle);
    this.charging = state.flag(this.charging);
    if (state.reading) this.request.ignition = this.engineOn;
  }
}

/** A motor torque within its torque and its power at this speed. */
export function limitMotor(nm: NewtonMetres, omega: RadPerS, m: MotorLimits): NewtonMetres {
  const byPower = m.maxW / Math.max(Math.abs(omega), 1e-6);
  const lim = Math.min(m.maxNm, byPower);
  return clamp(nm, -lim, lim) as NewtonMetres;
}
