// A dynamometer absorber on the crank: eddy-current or water brake, its speed controller, the cell's throttle
// actuator and the sweep sequence. Runs on the audio thread and in the main-thread copy alike.
//
// Envelopes after Martyr & Plint, Engine Testing (through the University of Sussex lecture notes "Engine Testing and
// Instrumentation"): an eddy-current brake is limited at low speed by its field current, then by shaft torque, then
// by the power its cooling water can carry away. A water brake full of water holds torque as the square of speed.
// Sizes and rotor inertias follow the Horiba WT and DT ranges. Shape factors and time constants are estimates.

import {
  type CrankNm, type CrankRadPerS, CrankRpm, type KilogramSquareMetres, type Kilowatts, type NewtonMetreSecondsPerRad, RAD_S_PER_RPM, RadPerS,
  type RadPerS2, RpmPerS, type Seconds,
} from '../shared/units.ts';
import type { CrankInput, CrankLoad, EngineRequest, Engagement, LoadSnapshot, LoadTorque } from './load.ts';
import { HoldRegulator, type RegulatorState } from './hold-regulator.ts';
import { mapValue, peakPower, peakTorque, type EngineTorqueMap } from './torque-map.ts';

export type AbsorberKind = 'eddy' | 'water';

export interface DynoSpec {
  kind: 'dyno';
  absorber: AbsorberKind;
  ratedNm: CrankNm;
  ratedKw: Kilowatts;
  maxRpm: CrankRpm;
  /** Absorber rotor, kg·m². */
  inertia: KilogramSquareMetres;
  /** Engine's own inertia, for the controller gains. */
  engineInertia: KilogramSquareMetres;
  idleRpm: CrankRpm;
  limitRpm: CrankRpm;
}

export type DynoCommand =
  | { kind: 'dyno'; action: 'off' }
  | { kind: 'dyno'; action: 'hold'; rpm: CrankRpm; throttle: number | null; keep: true }
  | { kind: 'dyno'; action: 'sweep'; fromRpm: CrankRpm; toRpm: CrankRpm; rate: RpmPerS; throttle: number }
  | { kind: 'dyno'; action: 'free'; pedal: number }
  | { kind: 'dyno'; action: 'abort' };

export type DynoPhase = 'off' | 'free' | 'hold' | 'settle' | 'ramp' | 'rampdown';
export type Tracking = 'ok' | 'engine-weak' | 'absorber-weak';

export interface DynoReadings {
  kind: 'dyno';
  /** Steps averaged into this reading. */
  samples: number;
  /** Seconds covered. */
  seconds: Seconds;
  rpm: CrankRpm;
  /** rad/s². */
  alpha: RadPerS2;
  /** Load cell plus the rotor's own inertia: what the dyno software shows. */
  measuredNm: CrankNm;
  absorberNm: CrankNm;
  /** absorberNm over the most the absorber can hold at this speed. */
  absorberShare: number;
  setpointRpm: CrankRpm | null;
  phase: DynoPhase;
  tracking: Tracking;
  /** Throttle the cell's actuator holds, 0..1. */
  throttle: number;
  /** True when automation, not the pedal, sets the throttle. */
  automatic: boolean;
  /** The sweep stopped early because the engine could no longer pull. */
  gaveUp: boolean;
}

/** @source engines/dyno-size */
const RATED_NM = [25, 50, 100, 150, 250, 400, 600, 900, 1200, 1800, 2500, 3500, 5000, 7500];
/** @source engines/dyno-size */
const RATED_KW = [10, 20, 40, 75, 120, 190, 300, 470, 700, 1000, 1500, 2000, 3000];
/** The absorber is sized with this much margin over the engine, as test cells are. @source engines/dyno-size */
const MARGIN = 1.3;
/** Coil current on an eddy-current brake, s. Estimate. @source engines/dyno-control */
const EDDY_TAU = 0.08;
/** A water brake fills through a valve (Horiba DT: about 1 s to steady) and dumps faster. Estimates. @source engines/dyno-control */
const WATER_TAU_UP = 0.35;
/** @source engines/dyno-control */
const WATER_TAU_DOWN = 0.12;
/** Closed-loop bandwidth of the speed controller, rad/s, and its damping. @source engines/dyno-control */
const CONTROL_W = 6;
/** @source engines/dyno-control */
const CONTROL_ZETA = 0.9;
/**
 * The cell's throttle actuator, full travel per second. It opens slowly, so a wide-open engine does not run away from
 * the absorber, and shuts in about 0.15 s as a real one does (estimate), fast enough for a blow-off valve to open.
 */
const ACTUATOR_OPEN = 1;
/** @source engines/dyno-control */
const ACTUATOR_CLOSE = 7;
/** @source engines/dyno-control */
const SETTLE_S = 2;
/**
 * Below the speed it is to hold, the automation brings the engine up on part throttle first, as an operator would:
 * an absorber can only brake, and a wide-open engine climbing through it would overshoot.
 * @source engines/dyno-control
 */
const REACH_THROTTLE = 0.35;
/** @source engines/dyno-control */
const REACH_BAND_RPM = 300;
const RAMPDOWN_RPM_S = 1000;
/** @source engines/dyno-control */
const TRACK_RPM = 150;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
/** @source engines/dyno-size */
const pick = (series: number[], wanted: number): number => series.find((v) => v >= wanted) ?? Math.ceil(wanted / 500) * 500;

/** The smallest absorber of a typical range that covers the engine with margin. @source engines/dyno-size */
export function sizeAbsorber(map: EngineTorqueMap, absorber: AbsorberKind): DynoSpec {
  const ratedNm = pick(RATED_NM, MARGIN * peakTorque(map).nm);
  const ratedKw = pick(RATED_KW, MARGIN * peakPower(map).kw);
  // Horiba WT 600, 1200 and 3000 N·m have 0.17, 0.49 and 1.96 kg·m²; DT700 and DT1200 (3000 and 7500 N·m) 0.30 and 1.2.
  const inertia = absorber === 'eddy' ? 0.17 * (ratedNm / 600) ** 1.5 : 0.3 * (ratedNm / 3000) ** 1.5;
  return {
    kind: 'dyno',
    absorber,
    ratedNm: ratedNm as CrankNm,
    ratedKw: ratedKw as Kilowatts,
    maxRpm: (Math.ceil(Math.max(1.15 * map.limitRpm, 6000) / 500) * 500) as CrankRpm,
    inertia: inertia as KilogramSquareMetres,
    engineInertia: map.inertia,
    idleRpm: map.idleRpm,
    limitRpm: map.limitRpm,
  };
}

/** Speed where rated torque meets rated power, rpm. */
const baseRpm = (spec: DynoSpec): number => (spec.ratedKw * 1000) / spec.ratedNm / RAD_S_PER_RPM;

/** Most torque the absorber can hold at a speed, N·m. @source engines/dyno-brake */
export function absorberMax(spec: DynoSpec, rpm: CrankRpm): CrankNm {
  if (rpm > spec.maxRpm || rpm <= 0) return 0 as CrankNm;
  const power = (spec.ratedKw * 1000) / (rpm * RAD_S_PER_RPM);
  const base = baseRpm(spec);
  if (spec.absorber === 'eddy') return Math.min(spec.ratedNm * Math.min(1, rpm / (0.3 * base)), power) as CrankNm;
  return Math.min(spec.ratedNm * (rpm / (0.6 * base)) ** 2, spec.ratedNm, power) as CrankNm;
}

/** Least torque it takes even when unloaded: residual magnetism and windage, or the least water flow. @source engines/dyno-brake */
export function absorberMin(spec: DynoSpec, rpm: CrankRpm): CrankNm {
  if (rpm <= 0) return 0 as CrankNm;
  const most = absorberMax(spec, rpm);
  const value = spec.absorber === 'eddy'
    ? 0.005 * spec.ratedNm + 0.01 * spec.ratedNm * (rpm / spec.maxRpm) ** 2
    : Math.min(0.02 * spec.ratedNm * (rpm / (0.6 * baseRpm(spec))) ** 2, 0.05 * most);
  return Math.min(value, most) as CrankNm;
}

/** Where a sweep starts: above idle, and where a water brake already holds full load with room to spare. @source engines/dyno-sweep */
export function sweepStartRpm(map: EngineTorqueMap, spec: DynoSpec): CrankRpm {
  let start = Math.max(spec.idleRpm + 700, 0.25 * spec.limitRpm);
  if (spec.absorber === 'water') {
    for (let rpm = start; rpm < spec.limitRpm * 0.7; rpm += 50) {
      start = rpm;
      if (absorberMax(spec, rpm as CrankRpm) >= 1.15 * mapValue(map, map.wotNm, rpm as CrankRpm)) break;
    }
  }
  return (Math.round(start / 100) * 100) as CrankRpm;
}

/** Highest speed a sweep runs to. @source engines/dyno-sweep */
export const sweepEndRpm = (spec: DynoSpec): CrankRpm => Math.min(0.98 * spec.limitRpm, spec.maxRpm) as CrankRpm;

/** Lowest and highest speed the absorber is asked to hold. @source engines/dyno-sweep */
export const holdRange = (spec: DynoSpec): { min: CrankRpm; max: CrankRpm } => ({ min: (spec.idleRpm + 200) as CrankRpm, max: (spec.limitRpm - 150) as CrankRpm });

/** A run in progress, for the hand-over between the audio thread and the main-thread copy. */
export interface DynoSnapshot {
  kind: 'dyno';
  phase: DynoPhase;
  setpoint: CrankRadPerS;
  rate: RadPerS2;
  sweep: { from: CrankRpm; to: CrankRpm; rate: RpmPerS; throttle: number };
  phaseTime: Seconds;
  auto: number | null;
  pedal: number;
  freePedal: number;
  actuator: CrankNm;
  absorber: CrankNm;
  regulator: RegulatorState;
  tracking: Tracking;
  weakTime: Seconds;
  gaveUp: boolean;
  lastOmega: CrankRadPerS | null;
  lastAbsorber: CrankNm;
  reachTime: Seconds;
}

/** @source engines/dyno-control */
export class DynoLoad implements CrankLoad {
  readonly spec: DynoSpec;
  private phase: DynoPhase = 'off';
  private setpoint = 0;
  /** Setpoint speed change, rad/s². */
  private rate = 0;
  private sweep: DynoSnapshot['sweep'] = { from: CrankRpm(0), to: CrankRpm(0), rate: RpmPerS(0), throttle: 1 };
  private phaseTime = 0;
  /** Throttle the automation asks for, or null to follow the pedal. */
  private auto: number | null = null;
  private pedal = 0;
  private freePedal = 0;
  /** Where the cell's actuator holds the throttle. */
  private actuator = 0;
  private absorber = 0;
  private readonly regulator = new HoldRegulator(RadPerS(CONTROL_W), CONTROL_ZETA);
  private tracking: Tracking = 'ok';
  private weakTime = 0;
  private gaveUp = false;
  private lastOmega: number | null = null;
  private lastAbsorber = 0;
  private reachTime = 0;
  private sum = { samples: 0, seconds: 0, rpm: 0, alpha: 0, measured: 0, absorber: 0, share: 0, setpoint: 0 };

  constructor(spec: DynoSpec) {
    this.spec = spec;
  }

  active(): boolean {
    return this.phase === 'hold' || this.phase === 'settle' || this.phase === 'ramp' || this.phase === 'rampdown';
  }

  inertia(): KilogramSquareMetres {
    return this.spec.inertia;
  }

  engineRequest(): EngineRequest | null {
    if (this.phase === 'free') return { throttle: this.freePedal };
    if (!this.active()) return null;
    return { throttle: this.actuator };
  }

  engage(state: Engagement): void {
    const rpm = state.omega / RAD_S_PER_RPM;
    this.absorber = absorberMin(this.spec, rpm as CrankRpm);
    this.lastAbsorber = this.absorber;
    this.regulator.reset();
    this.actuator = clamp(state.throttle, 0, 1);
    this.weakTime = 0;
    this.tracking = 'ok';
  }

  command(cmd: DynoCommand): void {
    switch (cmd.action) {
      case 'off':
        this.phase = 'off';
        this.auto = null;
        break;
      case 'free':
        this.phase = 'free';
        this.freePedal = clamp(cmd.pedal, 0, 1);
        break;
      case 'hold': {
        const { min, max } = holdRange(this.spec);
        this.phase = 'hold';
        this.setpoint = clamp(cmd.rpm, min, max) * RAD_S_PER_RPM;
        this.rate = 0;
        this.auto = cmd.throttle;
        this.gaveUp = false;
        break;
      }
      case 'sweep':
        this.sweep = { from: cmd.fromRpm, to: Math.min(cmd.toRpm, sweepEndRpm(this.spec)) as CrankRpm, rate: cmd.rate, throttle: clamp(cmd.throttle, 0, 1) };
        this.phase = 'settle';
        this.phaseTime = 0;
        this.setpoint = cmd.fromRpm * RAD_S_PER_RPM;
        this.rate = 0;
        this.auto = this.sweep.throttle;
        this.gaveUp = false;
        break;
      case 'abort':
        if (this.phase === 'settle' || this.phase === 'ramp') this.startRampdown();
        else if (this.phase !== 'rampdown') {
          this.phase = 'off';
          this.auto = null;
        }
        break;
    }
  }

  private startRampdown(): void {
    this.phase = 'rampdown';
    this.auto = 0;
    this.rate = -RAMPDOWN_RPM_S * RAD_S_PER_RPM;
  }

  /** Moves the sweep along: settle, ramp, ramp down, release. The settling time counts once the engine is there. */
  private sequence(dt: number, approaching: boolean): void {
    this.phaseTime = approaching && this.phase === 'settle' ? 0 : this.phaseTime + dt;
    if (this.phase === 'settle' && this.phaseTime >= SETTLE_S) {
      this.phase = 'ramp';
      this.phaseTime = 0;
      this.rate = this.sweep.rate * RAD_S_PER_RPM;
    }
    if (this.phase === 'ramp' || this.phase === 'rampdown' || this.phase === 'hold') this.setpoint += this.rate * dt;
    if (this.phase === 'ramp' && this.setpoint >= this.sweep.to * RAD_S_PER_RPM) {
      this.setpoint = this.sweep.to * RAD_S_PER_RPM;
      this.startRampdown();
    }
    if (this.phase === 'rampdown' && this.setpoint <= this.sweep.from * RAD_S_PER_RPM) {
      this.phase = 'off';
      this.auto = null;
      this.rate = 0;
    }
  }

  step(input: CrankInput, dt: Seconds): LoadTorque {
    const spec = this.spec;
    const omega = input.omega;
    const rpm = omega / RAD_S_PER_RPM;
    this.pedal = clamp(input.pedal, 0, 1);
    // Measurement over the step just finished: the absorber's torque then, plus what its rotor took to accelerate.
    const alpha = this.lastOmega === null || !(dt > 0) ? 0 : (omega - this.lastOmega) / dt;
    this.lastOmega = omega;
    const measured = this.lastAbsorber + spec.inertia * alpha;
    this.accumulate(dt, rpm, alpha, measured);

    if (!this.active()) {
      this.absorber = 0;
      this.lastAbsorber = 0;
      this.tracking = 'ok';
      return { torqueNm: 0 as CrankNm, dTorque: 0 as NewtonMetreSecondsPerRad };
    }
    const approaching = rpm < this.setpoint / RAD_S_PER_RPM - REACH_BAND_RPM;
    this.sequence(dt, approaching);

    // The cell's throttle actuator.
    let wanted = this.auto ?? this.pedal;
    this.reachTime = approaching ? this.reachTime + dt : 0;
    if (this.auto !== null && approaching && (this.phase === 'hold' || this.phase === 'settle')) {
      wanted = Math.min(wanted, REACH_THROTTLE + 0.1 * this.reachTime);
    }
    this.actuator += clamp(wanted - this.actuator, -ACTUATOR_CLOSE * dt, ACTUATOR_OPEN * dt);

    // Speed controller (hold-regulator.ts): feed-forward of the engine torque the dyno sees and of the inertia the
    // ramp needs, a PI on the speed error, and a lead that cancels the absorber's own lag.
    const inertia = spec.engineInertia + spec.inertia;
    const lo = absorberMin(spec, rpm as CrankRpm);
    const hi = absorberMax(spec, rpm as CrankRpm);
    const eddy = spec.absorber === 'eddy';
    const command = this.regulator.step(omega, this.setpoint as CrankRadPerS, this.rate as RadPerS2, input.engineNm, inertia as KilogramSquareMetres, lo, hi, eddy ? EDDY_TAU : WATER_TAU_UP, eddy ? EDDY_TAU : WATER_TAU_DOWN, dt);
    const lag = spec.absorber === 'eddy' ? EDDY_TAU : command > this.absorber ? WATER_TAU_UP : WATER_TAU_DOWN;
    this.absorber += (command - this.absorber) * Math.min(1, dt / lag);
    this.absorber = clamp(this.absorber, 0, Math.max(hi, lo));

    const off = rpm - this.setpoint / RAD_S_PER_RPM;
    const weak = off < -TRACK_RPM && command <= lo + 1e-9;
    this.tracking = off > TRACK_RPM && this.absorber >= 0.98 * hi ? 'absorber-weak' : weak ? 'engine-weak' : 'ok';
    this.weakTime = weak ? this.weakTime + dt : 0;
    // A sweep ends where the engine can no longer pull: the absorber is already at its least and still too much.
    if (this.phase === 'ramp' && this.weakTime > 0.5) {
      this.gaveUp = true;
      this.startRampdown();
    }

    this.lastAbsorber = this.absorber;
    return { torqueNm: this.absorber as CrankNm, dTorque: 0 as NewtonMetreSecondsPerRad };
  }

  snapshot(): DynoSnapshot {
    return {
      kind: 'dyno',
      phase: this.phase,
      setpoint: this.setpoint as CrankRadPerS,
      rate: this.rate as RadPerS2,
      sweep: { ...this.sweep },
      phaseTime: this.phaseTime as Seconds,
      auto: this.auto,
      pedal: this.pedal,
      freePedal: this.freePedal,
      actuator: this.actuator as CrankNm,
      absorber: this.absorber as CrankNm,
      regulator: this.regulator.snapshot(),
      tracking: this.tracking,
      weakTime: this.weakTime as Seconds,
      gaveUp: this.gaveUp,
      lastOmega: this.lastOmega as CrankRadPerS | null,
      lastAbsorber: this.lastAbsorber as CrankNm,
      reachTime: this.reachTime as Seconds,
    };
  }

  restore(s: LoadSnapshot): void {
    if (s.kind !== 'dyno') return;
    this.phase = s.phase;
    this.setpoint = s.setpoint;
    this.rate = s.rate;
    this.sweep = { ...s.sweep };
    this.phaseTime = s.phaseTime;
    this.auto = s.auto;
    this.pedal = s.pedal;
    this.freePedal = s.freePedal;
    this.actuator = s.actuator;
    this.absorber = s.absorber;
    this.regulator.restore(s.regulator);
    this.tracking = s.tracking;
    this.weakTime = s.weakTime;
    this.gaveUp = s.gaveUp;
    this.lastOmega = s.lastOmega;
    this.lastAbsorber = s.lastAbsorber;
    this.reachTime = s.reachTime;
  }

  private accumulate(dt: number, rpm: number, alpha: number, measured: number): void {
    const s = this.sum;
    s.samples += 1;
    s.seconds += dt;
    s.rpm += rpm;
    s.alpha += alpha;
    s.measured += measured;
    s.absorber += this.lastAbsorber;
    s.setpoint += this.setpoint / RAD_S_PER_RPM;
    const hi = absorberMax(this.spec, rpm as CrankRpm);
    s.share += hi > 0 ? this.lastAbsorber / hi : 0;
  }

  readings(): DynoReadings {
    const s = this.sum;
    const n = Math.max(1, s.samples);
    const reading: DynoReadings = {
      kind: 'dyno',
      samples: s.samples,
      seconds: s.seconds as Seconds,
      rpm: (s.rpm / n) as CrankRpm,
      alpha: (s.alpha / n) as RadPerS2,
      measuredNm: (s.measured / n) as CrankNm,
      absorberNm: (s.absorber / n) as CrankNm,
      absorberShare: s.share / n,
      setpointRpm: (this.active() ? s.setpoint / n : null) as CrankRpm | null,
      phase: this.phase,
      tracking: this.tracking,
      throttle: this.phase === 'free' ? this.freePedal : this.active() ? this.actuator : this.pedal,
      automatic: this.phase === 'free' || (this.active() && this.auto !== null),
      gaveUp: this.gaveUp,
    };
    this.sum = { samples: 0, seconds: 0, rpm: 0, alpha: 0, measured: 0, absorber: 0, share: 0, setpoint: 0 };
    return reading;
  }
}

/**
 * Pedal that holds a speed on the free path, where the pedal asks for a speed between idle and a little past the
 * rev limit. Used by "listen without load" to keep the same revs once the absorber lets go.
 */
export function freePedalFor(rpm: CrankRpm, idleRpm: CrankRpm, redlineRpm: CrankRpm, topSpeed: number): number {
  const idle = idleRpm / redlineRpm;
  return clamp((rpm / redlineRpm - idle) / (topSpeed - idle), 0, 1);
}
