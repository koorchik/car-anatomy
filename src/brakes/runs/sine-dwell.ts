// The sine with dwell of FMVSS 126 (S7.9), the test stability control has to pass: no driver, the same steering for every
// car. It coasts from 80 km/h, the wheel goes one period of a 0.7 Hz sine and waits half a second at its second peak.
// The steering is thrown one way and then hard the other, which is what makes a car spin.
//
// What the rule measures (S5.2, S7.11):
//   the yaw rate 1.0 s after the steering is back at the middle     ≤ 35 % of its first peak after the steering changed sides;
//   the same 1.75 s after                                           ≤ 20 %;
//   the way aside 1.07 s after the steering began                   ≥ 1.83 m, from 5A of steering on (a car up to 3.5 t).
// The first two ask that the car stops turning, the third that it does so without refusing to steer. The way aside is the
// rule's own: the lateral acceleration summed twice, not the car's place on the road. The steering began when the wheel
// had turned 5° (S7.11.6).
//
// The amplitudes rise from 1.5A by 0.5A to 6.5A, or 270° of the steering wheel where that is more, and never past 300°
// (S7.9.2–S7.9.4), with A from the slow steer (slow-steer.ts). The front wheels turn by the steering's ratio on centre:
// the play and the give of the steering are left out, but for the compliance the free car has of its own. The model's car
// is the same to both sides, so one series stands for the rule's two. The rule's road is a dry one; any other is our own
// use of its steering.
//
// SineDwellRun is one run, SineDwellSeries the whole test. Both work in portions, and any split gives the same numbers,
// bit for bit. No DOM; a step allocates nothing.

import type { Chassis } from '../../suspension/chassis.ts';
import type { FreeCar } from '../../suspension/free-car.ts';
import { freeCarOf } from '../../suspension/own-tyres.ts';
import { newSkidpadTrace, recordFreeCar, type SkidpadTrace } from '../../suspension/skidpad.ts';
import { RAD_PER_DEG, type Metres, type MetresPerS2 } from '../../shared/units.ts';
import type { M, Ms, Rad, RadS, S } from '../units.ts';
import { RULE_SPEED, SlowSteerRun, type SteadyCornering } from './slow-steer.ts';
import { fitUnit, type FittedUnit, type UnitFit } from './unit-on-car.ts';

/** The steering: its frequency, Hz, and the wait at the second peak [S7.9]. @source brakes/sine-dwell */
export const SINE_HZ = 0.7;
/** @source brakes/sine-dwell */
export const DWELL_S = 0.5 as S;
/** What the rule allows and asks [S5.2.1, S5.2.2, S5.2.3], with the moments it looks at. @source brakes/sine-dwell */
export const DWELL_LIMITS = Object.freeze({ firstS: 1, first: 0.35, secondS: 1.75, second: 0.2, asideS: 1.07, aside: 1.83 as M, asideFromA: 5 });
/** Amplitudes, in A, and at the steering wheel, rad [S7.9.2–S7.9.4]. @source brakes/sine-dwell */
const FROM_A = 1.5;
/** @source brakes/sine-dwell */
const STEP_A = 0.5;
/** @source brakes/sine-dwell */
const TO_A = 6.5;
/** @source brakes/sine-dwell */
const LEAST_LAST = 270 * RAD_PER_DEG;
/** @source brakes/sine-dwell */
const MOST = 300 * RAD_PER_DEG;
/** The steering wheel has turned so far when the steering counts as begun, rad [S7.11.6]. @source brakes/sine-dwell */
const BEGUN = 5 * RAD_PER_DEG;

/** The second peak, where the steering waits, and the steering's end. @source brakes/sine-dwell */
const DWELL_FROM = 0.75 / SINE_HZ;
/** @source brakes/sine-dwell */
export const STEER_ENDS_S = (1 / SINE_HZ + DWELL_S) as S;
/** A peak counts once the yaw rate has come down to this share of it: the rule smooths the rate at 6 Hz (S7.11.2), and a valve's stroke is no peak [ours]. @source brakes/numerics */
const PEAK_PAST = 0.98;
/** A run goes on for this long after the last moment the rule looks at, s. @source brakes/numerics */
const RUN_OUT_S = 0.25;
export const DWELL_RUN_S = (STEER_ENDS_S + DWELL_LIMITS.secondS + RUN_OUT_S) as S;
/** The step, as short as a stop's: a valve opens and shuts here too, s. @source brakes/numerics */
export const DWELL_STEP_S = 1 / 3000;
/** Steps between two samples of the trace, 20 ms. @source brakes/numerics */
const STEPS_PER_SAMPLE = 60;

/** The front wheels' steer `t` seconds into the steering, to the left first. @source brakes/sine-dwell */
export function dwellSteer(amplitude: Rad, t: S): Rad {
  if (t <= 0 || t >= STEER_ENDS_S) return 0 as Rad;
  if (t > DWELL_FROM && t < DWELL_FROM + DWELL_S) return -amplitude as Rad;
  return (amplitude * Math.sin(2 * Math.PI * SINE_HZ * (t <= DWELL_FROM ? t : t - DWELL_S))) as Rad;
}

export interface SineDwellSetup {
  chassis: Chassis;
  /** The steer of the front wheels at the peaks. */
  amplitude: Rad;
  /** The steering wheel's turn over the front wheels'. */
  ratio: number;
  /** The brakes with their electronics; without them nothing brakes the car. */
  fit?: UnitFit;
  /** Each wheel's surface as a share of dry friction (SURFACE_MU), dry by default, and what it ploughs up when it slides. */
  surfaceMu?: ArrayLike<number>;
  plough?: ArrayLike<number>;
  fromMs?: Ms;
}

export interface SineDwellResult {
  amplitude: Rad;
  /** The first peak of the yaw rate after the steering changed sides, without its sign. */
  peak: RadS;
  /** Yaw rate over that peak, 1.0 and 1.75 s after the steering's end: negative when the car turns back. */
  first: number;
  second: number;
  aside: M;
  /** The largest side slip of the body and whether the car went over. */
  slip: Rad;
  rolledOver: boolean;
}

/** Whether a run stays within the rule: what it asks of the yaw rate, and of the way aside. @source brakes/sine-dwell */
export const settles = (r: SineDwellResult): boolean => !r.rolledOver && Math.abs(r.first) <= DWELL_LIMITS.first && Math.abs(r.second) <= DWELL_LIMITS.second;
export const goesAside = (r: SineDwellResult): boolean => r.aside >= DWELL_LIMITS.aside;

/** @source brakes/sine-dwell */
export class SineDwellRun {
  readonly car: FreeCar;
  readonly trace: SkidpadTrace;
  /** The unit on the car, or null for a car without. */
  readonly unit: FittedUnit | null;
  readonly amplitude: Rad;
  /** When the steering counts as begun, s. */
  private readonly begins: number;
  private readonly lastStep = Math.round(DWELL_RUN_S / DWELL_STEP_S);
  private steps = 0;
  private asideSpeed = 0;
  private asideNow = 0;
  private aside = 0;
  private peak = 0;
  private peaked = false;
  private first = 0;
  private second = 0;
  private slip = 0;

  constructor({ chassis, amplitude, ratio, fit, surfaceMu, plough, fromMs = RULE_SPEED }: SineDwellSetup) {
    this.amplitude = amplitude;
    this.begins = Math.asin(Math.min(1, BEGUN / (ratio * amplitude))) / (2 * Math.PI * SINE_HZ);
    const car = (this.car = freeCarOf(chassis));
    if (surfaceMu) car.sim.surfaceMu.set(surfaceMu);
    if (plough) car.plough.set(plough);
    car.place(0, 0, 0, fromMs, 0);
    this.trace = newSkidpadTrace(Math.ceil(this.lastStep / STEPS_PER_SAMPLE) + 2);
    this.unit = fit ? fitUnit(car, fit, this.trace) : null;
    this.record();
  }

  get done(): boolean {
    return this.steps >= this.lastStep || this.car.sim.rolledOver;
  }

  advance(budgetMs: number): boolean {
    const until = performance.now() + budgetMs;
    while (!this.done) {
      for (let k = 0; k < STEPS_PER_SAMPLE && !this.done; k++) this.step();
      this.record();
      if (performance.now() >= until) break;
    }
    return this.done;
  }

  finish(): SineDwellResult {
    while (!this.advance(1000));
    return this.result()!;
  }

  private step(): void {
    const { car } = this;
    car.steer = dwellSteer(this.amplitude, (this.steps * DWELL_STEP_S) as S);
    car.setDrive(0);
    car.step(DWELL_STEP_S);
    this.steps++;
    this.measure(this.steps * DWELL_STEP_S);
  }

  private measure(t: number): void {
    const { car } = this;
    if (t > this.begins) {
      this.asideSpeed += car.ay * DWELL_STEP_S;
      this.asideNow += this.asideSpeed * DWELL_STEP_S;
      if (t <= this.begins + DWELL_LIMITS.asideS) this.aside = this.asideNow;
    }
    // The second half of the sine is to the right, where the yaw rate is negative.
    if (t > 0.5 / SINE_HZ && !this.peaked && car.r < 0) {
      if (car.r <= this.peak) this.peak = car.r;
      else this.peaked = car.r > this.peak * PEAK_PAST;
    }
    if (t <= STEER_ENDS_S + DWELL_LIMITS.firstS) this.first = car.r;
    if (t <= STEER_ENDS_S + DWELL_LIMITS.secondS) this.second = car.r;
    this.slip = Math.max(this.slip, Math.abs(car.sideSlip));
  }

  private record(): void {
    recordFreeCar(this.trace, this.car, this.car.ay as MetresPerS2, 0 as Metres);
    if (this.done) this.unit?.catchUp();
  }

  result(): SineDwellResult | null {
    if (!this.done) return null;
    const share = (r: number): number => (this.peak < 0 ? r / this.peak : 0);
    return {
      amplitude: this.amplitude, peak: -this.peak as RadS, first: share(this.first), second: share(this.second),
      // To the left, where the steering went first.
      aside: this.aside as M, slip: this.slip as Rad, rolledOver: this.car.sim.rolledOver,
    };
  }
}

/** The rule's amplitudes at the front wheels, for A there and the steering's ratio [S7.9.2–S7.9.4]. @source brakes/sine-dwell */
export function dwellAmplitudes(a: Rad, ratio: number): Rad[] {
  const last = Math.min(Math.max(TO_A * a, LEAST_LAST / ratio), MOST / ratio);
  const all: Rad[] = [];
  for (let k = 0; ; k++) {
    const amplitude = (FROM_A + k * STEP_A) * a;
    // A step that all but reaches the last run is that run.
    if (amplitude >= last - STEP_A * a * 1e-6) break;
    all.push(amplitude as Rad);
  }
  return [...all, last as Rad];
}

/** The whole test: the slow steer that says how much to steer, then a run at every amplitude, on one road. */
export class SineDwellSeries {
  readonly results: SineDwellResult[] = [];
  /** A and the car's gradient, once the slow steer is done; given from outside, it is not driven again. */
  steady: SteadyCornering | null;
  /** The run being driven, or the last one. */
  run: SineDwellRun | null = null;
  private readonly slow: SlowSteerRun | null;
  private readonly setup: Omit<SineDwellSetup, 'amplitude'>;
  private amplitudes: Rad[] = [];

  constructor(setup: Omit<SineDwellSetup, 'amplitude'>, steady: SteadyCornering | null = null) {
    this.setup = setup;
    this.steady = steady;
    this.slow = steady ? null : new SlowSteerRun(setup.chassis, setup.ratio);
    if (steady) this.plan(steady);
  }

  private plan({ steerAt03g }: SteadyCornering): void {
    this.amplitudes = dwellAmplitudes(steerAt03g, this.setup.ratio);
  }

  get done(): boolean {
    return this.steady !== null && this.results.length === this.amplitudes.length;
  }

  advance(budgetMs: number): boolean {
    const until = performance.now() + budgetMs;
    while (!this.done) {
      const left = until - performance.now();
      if (!this.steady) {
        if (this.slow!.advance(left)) this.plan((this.steady = this.slow!.result()!));
      } else {
        this.run ??= new SineDwellRun({ ...this.setup, amplitude: this.amplitudes[0]! });
        if (this.run.done) this.run = new SineDwellRun({ ...this.setup, amplitude: this.amplitudes[this.results.length]! });
        if (this.run.advance(left)) this.results.push(this.run.result()!);
      }
      if (performance.now() >= until) break;
    }
    return this.done;
  }

  finish(): readonly SineDwellResult[] {
    while (!this.advance(1000));
    return this.results;
  }

  /** The runs the rule looks for a way aside in: those of 5A and more. */
  asksAside(r: SineDwellResult): boolean {
    return r.amplitude >= DWELL_LIMITS.asideFromA * this.steady!.steerAt03g * (1 - 1e-9);
  }

  /** Whether every run so far stays within the rule. */
  get passes(): boolean {
    return this.results.every((r) => settles(r) && (!this.asksAside(r) || goesAside(r)));
  }
}
