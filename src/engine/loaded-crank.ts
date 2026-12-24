// The engine with a load on its crank, in newton-metres: (J_engine + J_load) dω/dt = M_engine − M_load.
// EngineSim hands it each step; while the load only adds inertia, the engine keeps its free path instead.
//
// Engine torque comes from the absolute map: full load from the performance model, part load on the Willans line,
// boost held back by the turbo's spool. Idle control, the rev limiter and the overrun fuel cut work as on the free
// path. A load can also cut fuel, cap the torque, stall the engine or drag it while it is stopping.
//
// A load that wants it (CrankLoad.wantsRipple) gets the torque of each firing and of the pistons' inertia on top of the
// mean (torque-ripple.ts): the crank then speeds up and slows down within the cycle by itself, and EngineSim leaves out
// the made-up ripple it otherwise gives the angle.

import { type BarGauge, type CrankDegrees, CrankNm, CrankRadPerS, type CrankRpm, RAD_S_PER_RPM, type Seconds } from '../shared/units.ts';
import type { AnyLoadReadings, CrankLoad, EngineRequest, LoadSnapshot } from './load.ts';
import type { EngineSim } from './sim.ts';
import {
  brakeTorque,
  chargeLimit,
  holdCharge,
  leakCharge,
  manifoldBar,
  mapValue,
  motoringTorque,
  pressureForShaft,
  spoolTime,
  turboShaft,
  type EngineTorqueMap,
} from './torque-map.ts';
import type { LoadReadings } from './load.ts';
import { rippleTorque, type RippleLoad, type RippleTable } from './torque-ripple.ts';

export interface CrankReadings<R extends AnyLoadReadings = LoadReadings> {
  /** Steps averaged. */
  samples: number;
  /** True while the load set its own torque; false while the engine ran free with the load's inertia added. */
  coupled: boolean;
  /** Engine brake torque, N·m. Only meaningful while coupled. */
  engineNm: CrankNm;
  /** Manifold pressure over atmospheric, bar. */
  manifoldBar: BarGauge;
  /** Share of the steady boost the turbo gives. */
  spool: number;
  /** The turbo's time constant at the current speed, s. */
  spoolS: Seconds;
  load: R;
}

/** The engine's own state on its load, with the load's, for the hand-over (EngineSnapshot). */
export interface CrankSnapshot {
  pressure: number;
  idleCharge: number;
  idleIntegral: number;
  limiter: boolean;
  stallTime: Seconds;
  stoodTime: Seconds;
  engaged: boolean;
  caught: boolean;
  engineNm: CrankNm;
  charge: number;
  /** Null for a load that hands nothing over. */
  load: LoadSnapshot | null;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Idle governor: closed-loop bandwidth, rad/s, and damping. @source engines/idle-governor */
const IDLE_W = 4;
/** @source engines/idle-governor */
const IDLE_ZETA = 0.9;
/** Manifold filling lag on the idle governor's charge, per second. @source engines/idle-governor */
const IDLE_FILL = 12;
/** @source engines/idle-governor */
const IDLE_MAX = 0.55;
/** Below this share of idle speed with fuel on, for this long, the engine stalls. @source engines/idle-governor */
const STALL_SHARE = 0.5;
/** @source engines/idle-governor */
const STALL_S = 0.3;
/** A crank held at a stand for this long has stalled whatever the driveline does to it next, s. @source engines/idle-governor */
const STOOD_S = 0.05;
/**
 * A start runs on the free path, with its catch flare, until the engine is this close to idle: an engine that has only
 * just fired cannot yet hold a load, and the stall rule would stop it before the idle governor lifted the flywheel.
 * @source engines/idle-governor
 */
const CAUGHT_SHARE = 0.9;

/** @source engines/crank-balance */
export class LoadedCrank<R extends AnyLoadReadings = LoadReadings> {
  map: EngineTorqueMap;
  readonly load: CrankLoad<R>;
  /** Manifold pressure ratio the turbo gives right now. */
  private pressure = 1;
  private idleCharge = 0;
  private idleIntegral = 0;
  private limiter = false;
  private stallTime = 0;
  private stoodTime = 0;
  private engaged = false;
  /** The engine has started and come up to idle since the last time the starter turned it. */
  private caught = false;
  private engineNm = 0;
  private request: EngineRequest | null = null;
  private charge = 0;
  private readonly rippleLoad: RippleLoad = { charge: 1, air: 1, burnNm: CrankNm(0), omega: CrankRadPerS(0) };
  private sum = { samples: 0, coupled: 0, engineNm: 0, manifold: 0, spool: 0, spoolS: 0 };

  constructor(map: EngineTorqueMap, load: CrankLoad<R>) {
    this.map = map;
    this.load = load;
  }

  setMap(map: EngineTorqueMap): void {
    this.map = map;
  }

  snapshot(): CrankSnapshot {
    return {
      pressure: this.pressure,
      idleCharge: this.idleCharge,
      idleIntegral: this.idleIntegral,
      limiter: this.limiter,
      stallTime: this.stallTime as Seconds,
      stoodTime: this.stoodTime as Seconds,
      engaged: this.engaged,
      caught: this.caught,
      engineNm: this.engineNm as CrankNm,
      charge: this.charge,
      load: this.load.snapshot?.() ?? null,
    };
  }

  /** Goes on from the other copy of this crank, with the load. A load without a state of its own is engaged anew. */
  restore(s: CrankSnapshot): void {
    this.pressure = s.pressure;
    this.idleCharge = s.idleCharge;
    this.idleIntegral = s.idleIntegral;
    this.limiter = s.limiter;
    this.stallTime = s.stallTime;
    this.stoodTime = s.stoodTime;
    this.engaged = s.engaged && s.load !== null;
    this.caught = s.caught;
    this.engineNm = s.engineNm;
    this.charge = s.charge;
    if (s.load) this.load.restore?.(s.load);
  }

  /** Throttle for this step: what the load asks for, or the driver's pedal. */
  pedal(sim: EngineSim): number {
    this.request = this.load.engineRequest();
    return this.request?.throttle ?? sim.pedal;
  }

  /** Moves the crank when the load is active and says so. Otherwise sets the inertia share for the free path. */
  step(sim: EngineSim, dt: Seconds): boolean {
    const map = this.map;
    const load = this.load;
    const omega = (sim.rpm * Math.PI) / 30;
    // A load that runs the engine (EngineRequest.ignition) has no starter to wait for: it lights the engine once it has
    // turned it up to near idle, and stops it by taking the fuel away. Without the field nothing here happens.
    const ignition = load.active() ? this.request?.ignition : undefined;
    if (ignition !== undefined) {
      if (sim.state === 'cranking' || (!ignition && sim.state === 'running')) sim.stop();
      if (ignition && sim.state !== 'running' && sim.rpm >= CAUGHT_SHARE * Math.min(map.idleRpm, sim.params.idleRpm)) {
        sim.ignite();
        this.caught = true;
      }
    }
    if (sim.state === 'cranking') this.caught = false;
    else if (sim.state === 'running' && sim.rpm >= CAUGHT_SHARE * Math.min(map.idleRpm, sim.params.idleRpm)) this.caught = true;
    // Once it has caught, the load stays on through a stall and while the engine runs down or stands.
    const active = load.active() && sim.state !== 'cranking' && (this.caught || sim.state !== 'running');
    if (!active) {
      sim.inertiaShare = map.inertia / (map.inertia + load.inertia());
      this.engaged = false;
      load.step({ omega: omega as CrankRadPerS, pedal: sim.pedal, engineNm: 0 as CrankNm, engineInertia: map.inertia, state: sim.state }, dt);
      // The free path has no charge of its own: its load is close enough for a readout.
      const pressure = pressureForShaft(map, sim.boost);
      this.accumulate(false, 0, this.manifold(sim, Math.max(sim.load, leakCharge(map, sim.rpm)), pressure), pressure, sim.rpm);
      return false;
    }
    sim.inertiaShare = 1;
    const rpm = sim.rpm;
    const pressureRatio = map.boostKind === 'none' ? 1 : mapValue(map, map.pressureRatio, rpm);
    if (!this.engaged) this.engage(sim, pressureRatio);

    const request = this.request;
    const running = sim.state === 'running';
    // Pedal asks for torque, as an electronic throttle does: full travel is full boost.
    const demand = sim.throttle * pressureRatio;

    if (rpm >= map.limitRpm) this.limiter = true;
    else if (rpm < map.limitRpm - 180) this.limiter = false;
    const idleRpm = request?.idleRpm ?? map.idleRpm;
    const overrun = sim.throttle < 0.02 && rpm > idleRpm * 1.25;
    const fuelOn = running && !this.limiter && !overrun && !request?.cutFuel;

    // Idle governor, with gains set by this engine's inertia and how much torque a unit of charge makes at idle.
    const inertia = map.inertia + load.inertia();
    const idleOmega = idleRpm * RAD_S_PER_RPM;
    const slope = Math.max(mapValue(map, map.baseNm, idleRpm) + mapValue(map, map.interceptNm, idleRpm), 1);
    const kp = (2 * IDLE_ZETA * IDLE_W * inertia) / slope;
    const ki = (IDLE_W * IDLE_W * inertia) / slope;
    let idleTarget = 0;
    if (running) {
      const error = idleOmega - omega;
      // No wind-up into a saturated output: far above idle the governor asks for nothing, and a car that ran for a
      // minute above idle would otherwise come back with the integral at its floor and sag far below idle.
      const raw = holdCharge(map, idleRpm) + kp * error + this.idleIntegral;
      if (!(raw <= 0 && error < 0) && !(raw >= IDLE_MAX && error > 0)) this.idleIntegral = clamp(this.idleIntegral + ki * error * dt, -0.2, 0.3);
      idleTarget = clamp(holdCharge(map, idleRpm) + kp * error + this.idleIntegral, 0, IDLE_MAX);
    } else {
      this.idleIntegral = 0;
    }
    this.idleCharge += (idleTarget - this.idleCharge) * Math.min(1, IDLE_FILL * dt);

    // Turbo: the manifold pressure it gives follows what the pedal asks of it at this speed, with the spool lag.
    // Its state is the pressure itself, so on a sweep it falls behind the rising steady boost as a real one does.
    if (map.boostKind === 'turbo') {
      const share = fuelOn ? clamp((demand - 1) / Math.max(pressureRatio - 1, 1e-6), 0, 1) : 0;
      const target = 1 + (pressureRatio - 1) * share;
      const tau = spoolTime(map, rpm, target > this.pressure);
      this.pressure += (target - this.pressure) * Math.min(1, dt / tau);
    } else {
      this.pressure = pressureRatio;
    }

    let charge = Math.max(demand, this.idleCharge, leakCharge(map, rpm));
    // Resting cylinders take no charge: those still firing hold at most their share of the full-load charge.
    // The valve controller wakes them as soon as the load passes its threshold, which sits below that share.
    charge = Math.min(charge, chargeLimit(map, rpm, this.pressure) * sim.valves.state.active);
    this.charge = charge;

    let engineNm = fuelOn ? brakeTorque(map, rpm, charge) : -motoringTorque(map, rpm, charge);
    if (fuelOn && request?.maxNm !== undefined) engineNm = Math.min(engineNm, request.maxNm);

    const table = map.ripple && load.wantsRipple?.() === true ? map.ripple : null;
    const ripple = table ? this.rippleNm(table, sim, omega, dt, fuelOn ? engineNm : null, charge) : 0;
    sim.physicalRipple = table !== null;

    const torque = load.step({ omega: omega as CrankRadPerS, pedal: sim.pedal, engineNm: this.engineNm as CrankNm, engineInertia: map.inertia, state: sim.state }, dt);
    const next = omega + (dt * (engineNm + ripple - torque.torqueNm)) / (inertia + dt * Math.max(0, torque.dTorque));
    sim.rpm = (Math.max(0, next) / RAD_S_PER_RPM) as CrankRpm;
    this.engineNm = engineNm;

    // A load that drags the engine far below idle stalls it, and one that holds the crank still does so sooner: the
    // swing of the driveline may throw it forward again, but nothing fires in an engine that is not turning.
    this.stallTime = running && fuelOn && sim.rpm < STALL_SHARE * map.idleRpm ? this.stallTime + dt : 0;
    this.stoodTime = running && fuelOn && sim.rpm === 0 ? this.stoodTime + dt : 0;
    if (this.stallTime > STALL_S || this.stoodTime > STOOD_S) {
      this.stallTime = 0;
      this.stoodTime = 0;
      sim.stop();
    }
    if (sim.state === 'stopping' && sim.rpm < 40 && engineNm - torque.torqueNm <= 0) {
      sim.rpm = 0 as CrankRpm;
      sim.state = 'off';
    }

    sim.fuelCut = !fuelOn;
    const targetLoad = fuelOn ? clamp(charge, 0, 1) : 0;
    sim.load += (targetLoad - sim.load) * Math.min(1, 14 * dt);
    sim.charge += ((fuelOn ? charge : 0) - sim.charge) * Math.min(1, 14 * dt);
    sim.boost = turboShaft(map, this.pressure);
    this.accumulate(true, engineNm, this.manifold(sim, charge, this.pressure), this.pressure, sim.rpm);
    return true;
  }

  /**
   * The crank torque over the mean on this step, N·m: the cylinders' gas at the manifold's charge (or a diesel's boost), a
   * fire that gives the map's gross torque, brake plus motoring at this charge (none with the fuel off), and the pistons'
   * inertia, averaged over the angle the crank covers in the step.
   */
  private rippleNm(table: RippleTable, sim: EngineSim, omega: number, dt: number, engineNm: number | null, charge: number): number {
    const map = this.map;
    const r = this.rippleLoad;
    r.charge = Math.max(charge, 0.05);
    r.air = map.diesel ? chargeLimit(map, sim.rpm, this.pressure) : r.charge;
    r.burnNm = (engineNm === null ? 0 : Math.max(0, engineNm + motoringTorque(map, sim.rpm, charge))) as CrankNm;
    r.omega = omega as CrankRadPerS;
    return rippleTorque(table, sim.angle, (sim.angle + (omega * dt * 180) / Math.PI) as CrankDegrees, r);
  }

  /** Takes over from the free path without a jolt: the charge that held the engine, the boost it had. */
  private engage(sim: EngineSim, pressureRatio: number): void {
    const map = this.map;
    const throttle = clamp(holdCharge(map, sim.rpm) / pressureRatio, 0, 1);
    sim.throttle = throttle;
    this.pressure = map.boostKind === 'turbo' ? pressureForShaft(map, sim.boost) : pressureRatio;
    this.idleIntegral = 0;
    this.idleCharge = 0;
    this.stallTime = 0;
    this.limiter = false;
    this.engineNm = 0;
    this.load.engage({ omega: (sim.rpm * RAD_S_PER_RPM) as CrankRadPerS, engineNm: 0 as CrankNm, throttle });
    this.engaged = true;
  }

  /** Manifold pressure over atmospheric, bar. An engine switched off soon fills its manifold to atmospheric. */
  private manifold(sim: EngineSim, charge: number, pressure: number): number {
    return sim.state === 'off' || sim.rpm < 1 ? 0 : manifoldBar(this.map, sim.rpm, charge, pressure);
  }

  private accumulate(coupled: boolean, engineNm: number, manifold: number, pressure: number, rpm: number): void {
    const s = this.sum;
    const steady = this.map.boostKind === 'none' ? 1 : mapValue(this.map, this.map.pressureRatio, rpm as CrankRpm);
    s.samples += 1;
    s.coupled += coupled ? 1 : 0;
    s.engineNm += engineNm;
    s.manifold += manifold;
    s.spool += steady > 1.001 ? clamp((pressure - 1) / (steady - 1), 0, 1) : 1;
    s.spoolS += this.map.boostKind === 'turbo' ? spoolTime(this.map, rpm as CrankRpm, true) : 0;
  }

  /** The charge applied on the last coupled step, relative to a full atmospheric one. */
  get lastCharge(): number {
    return this.charge;
  }

  readings(): CrankReadings<R> {
    const s = this.sum;
    const n = Math.max(1, s.samples);
    const reading: CrankReadings<R> = {
      samples: s.samples,
      coupled: s.coupled * 2 > s.samples,
      engineNm: (s.engineNm / Math.max(1, s.coupled)) as CrankNm,
      manifoldBar: (s.manifold / n) as BarGauge,
      spool: s.spool / n,
      spoolS: (s.spoolS / n) as Seconds,
      load: this.load.readings(),
    };
    this.sum = { samples: 0, coupled: 0, engineNm: 0, manifold: 0, spool: 0, spoolS: 0 };
    return reading;
  }
}
