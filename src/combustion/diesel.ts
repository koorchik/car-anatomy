// The diesel's fire: fuel sprayed into hot air, a pause until it lights by itself, then burning as fast as it finds air.
// Each injection's fuel passes two first-order lags,
//   injected → vaporised (VAPORISING_S) → burnt (BURNING_S, longer beside the cylinder: divided.ts),
// and the second stands still until the fuel lights: what has vaporised by then goes at once, which is the sharp first
// rise a diesel knocks with. The delay is that of Hardenberg and Hase, integrated along the cycle:
//   τ(°) = (0.36 + 0.22·S̄_p)·exp[E_A·(1/(R·T) − 1/17190) + (21.2/(p − 12.4))^0.63],   E_A = 618840/(CN + 25),   p in bar.
//
// This module knows only the fuel. The gas is that of the two zones in cycle.ts, which asks how much burns in a step.
// Formulas, sources and the status of every constant: docs/in-cylinder-model.md.

import { PA_PER_BAR, type CrankDegrees, type KelvinAbsolute, type Kilograms, type MetresPerS, type Milliseconds, type Pascals, type Seconds } from '../shared/units.ts';
import type { Injection, Operating } from './cylinder.ts';
import type { CycleRecord } from './cycle.ts';
import { DIVIDED_BURNING } from './divided.ts';

/** From liquid to vapour, and from vapour to burnt gas: mixing, not chemistry, holds the second [both fitted]. @source combustion/diesel-lags */
export const VAPORISING_S = 0.1e-3 as Seconds;
/** @source combustion/diesel-lags */
export const BURNING_S = 0.45e-3 as Seconds;
/** What the main injection waits for in the hot gas a pilot has left: 0.17 to 0.25 ms from 1000 to 4000 rpm (Polito, read off). @source combustion/after-pilot */
export const AFTER_PILOT_S = 0.2e-3 as Seconds;
/** Share of the fuel's heat that reaches the gas where the spray has air enough; under the smoke limit mixedShare() takes more [estimate]. @source combustion/burnt-heat-share */
export const DIESEL_EFFICIENCY = 0.97;
/**
 * Air the fire takes over what its fuel needs; the rest stays aside until the exhaust opens [fitted: from 1 to 1.5 the
 * three angles of the F1A come nearer by about 1°, past 1.5 nothing changes but the fire's own temperature].
 * @source combustion/diesel-lags
 */
export const FIRE_LAMBDA = 1.5;

/** @source combustion/gas-constant */
const GAS_CONSTANT = 8.314;
/** The correlation has no answer below this pressure, bar: there the fuel does not light. @source combustion/ignition-delay */
const LEAST_BAR = 12.4;

/** Slower than this or on colder air the delay correlation was never measured. @source combustion/cold-start-limits */
export const LEAST_RPM = 500;
/** @source combustion/cold-start-limits */
export const LEAST_AIR_K = 280;

export type ColdStart = 'slow' | 'cold';

/** Whether the injector feeds the engine: not without fire, nor at λ = ∞, an overrun with the fuel cut. */
export const isFed = (o: Operating): boolean => o.injection !== undefined && o.fire !== false && o.lambda !== Infinity;

/** Why the model has no answer for this diesel: it turns too slowly or breathes too cold air. null when it has one. */
export function coldStart(o: Operating): ColdStart | null {
  if (!isFed(o)) return null;
  // Written so that a missing number is refused too.
  if (!(o.speed >= LEAST_RPM)) return 'slow';
  return o.intakeTemperature >= LEAST_AIR_K && (o.trapped?.temperature ?? LEAST_AIR_K) >= LEAST_AIR_K ? null : 'cold';
}

/** Throws where coldStart() finds a reason: a number from outside the correlation would look as good as any other. */
export function refuseColdStart(o: Operating): void {
  const reason = coldStart(o);
  if (!reason) return;
  const what = reason === 'slow' ? `${o.speed} rpm is below ${LEAST_RPM}` : `air below ${LEAST_AIR_K} K`;
  throw new RangeError(`A diesel's cold start is outside the model: ${what}, where the ignition delay was not measured`);
}

/** Hardenberg and Hase's delay at a steady state of the charge, crank degrees. Infinite where the pressure is too low. @source combustion/ignition-delay */
export function ignitionDelay(cetane: number, pistonSpeed: MetresPerS, t: KelvinAbsolute, p: Pascals): CrankDegrees {
  const over = p / PA_PER_BAR - LEAST_BAR;
  if (!(over > 0)) return Infinity as CrankDegrees;
  const activation = 618840 / (cetane + 25);
  return ((0.36 + 0.22 * pistonSpeed) * Math.exp(activation * (1 / (GAS_CONSTANT * t) - 1 / 17190) + (21.2 / over) ** 0.63)) as CrankDegrees;
}

/** What a diesel's record holds besides the gas. The arrays run as the record's own, kg from the start of the cycle. */
export interface DieselRecord {
  /** All that has left the injector, the part of it that has turned to vapour, and the part of that which has burnt. */
  readonly injected: Float64Array;
  readonly vaporised: Float64Array;
  readonly burnt: Float64Array;
  /** Where the first fuel lights, from firing TDC; null when it never does. */
  ignition: CrankDegrees | null;
  /** From the first fuel to that. */
  delay: Milliseconds | null;
  /** Where the main injection lights; the same as ignition without a pilot, null when the exhaust opens before it. */
  mainIgnition: CrankDegrees | null;
}

export const newDieselRecord = (samples: number): DieselRecord => ({
  injected: new Float64Array(samples),
  vaporised: new Float64Array(samples),
  burnt: new Float64Array(samples),
  ignition: null,
  delay: null,
  mainIgnition: null,
});

/** One injection on its way: angles in degrees from firing TDC, masses in kg. */
interface Shot {
  share: number;
  start: number;
  end: number;
  /** kg/s while the injector is open. */
  flow: number;
  lit: number;
  liquid: number;
  vapour: number;
}

/** The fuel of one cycle on its way from the injector to the fire. @source combustion/diesel-lags */
export class Spray {
  /** Of the whole cycle, and what of it has been injected, vaporised and burnt so far. */
  total = 0 as Kilograms;
  injected = 0;
  vaporised = 0;
  burnt = 0;
  ignition: CrankDegrees | null = null;
  readonly start: CrankDegrees;
  private readonly shots: Shot[];
  private readonly main: Shot;
  private readonly cetane: number;
  private readonly pistonSpeed: MetresPerS;
  private readonly perDegree: number;
  /** From vapour to burnt gas in this engine, s. */
  private readonly burning: number;
  /** How far the delay has run, 0 to 1, and its rate a step ago, 1/°. */
  private waited = 0;
  private rate = -1;
  /** The angle the fuel has been followed to. */
  private reached = -Infinity;

  /** earliest is where the valves have shut: nothing is injected before it. perDegree is seconds in a degree. */
  constructor(injection: Injection, cetane: number, pistonSpeed: MetresPerS, perDegree: number, earliest: CrankDegrees, divided = false) {
    const shot = (share: number, start: number, duration: number): Shot => {
      const from = Math.max(start, earliest);
      return { share, start: from, end: from + Math.max(duration, 0.01), flow: 0, lit: Infinity, liquid: 0, vapour: 0 };
    };
    const { pilot } = injection;
    const share = pilot ? Math.min(1, Math.max(0, pilot.share)) : 0;
    this.main = shot(1 - share, injection.start, injection.duration);
    this.shots = pilot && share > 0 ? [shot(share, Math.min(pilot.start, injection.start), pilot.duration), this.main] : [this.main];
    this.start = this.shots[0]!.start as CrankDegrees;
    this.cetane = cetane;
    this.pistonSpeed = pistonSpeed;
    this.perDegree = perDegree;
    this.burning = divided ? DIVIDED_BURNING * BURNING_S : BURNING_S;
  }

  /** Back to the start of a cycle that gets this much fuel. */
  refill(total: Kilograms): void {
    this.total = total;
    this.injected = this.vaporised = this.burnt = this.waited = 0;
    this.rate = -1;
    this.reached = -Infinity;
    this.ignition = null;
    for (const s of this.shots) {
      s.flow = (s.share * total) / ((s.end - s.start) * this.perDegree);
      s.lit = Infinity;
      s.liquid = s.vapour = 0;
    }
  }

  get mainIgnition(): CrankDegrees | null {
    return this.main.lit <= this.reached ? (this.main.lit as CrankDegrees) : null;
  }

  get delay(): Milliseconds | null {
    return this.ignition === null ? null : ((this.ignition - this.start) * this.perDegree * 1000) as Milliseconds;
  }

  /** Moves the fuel over a step from the angle phi, with the air's state at its start. Returns the fuel burnt in it, kg. */
  advance(phi: number, step: number, t: KelvinAbsolute, p: Pascals): number {
    if (this.ignition === null) this.wait(phi, step, t, p);
    this.reached = phi + step;
    const before = this.burnt;
    for (const s of this.shots) {
      // The step falls into parts at the injector's opening and closing and at the ignition; each is solved exactly.
      let at = phi;
      while (at < phi + step) {
        let to = phi + step;
        if (s.start > at && s.start < to) to = s.start;
        if (s.end > at && s.end < to) to = s.end;
        if (s.lit > at && s.lit < to) to = s.lit;
        this.move(s, (to - at) * this.perDegree, at >= s.start && at < s.end ? s.flow : 0, at >= s.lit);
        at = to;
      }
    }
    return this.burnt - before;
  }

  /** The delay's integral, with its rate in the middle of the step drawn on from the last two. */
  private wait(phi: number, step: number, t: KelvinAbsolute, p: Pascals): void {
    const end = phi + step;
    if (end + step < this.start) return;
    const rate = 1 / ignitionDelay(this.cetane, this.pistonSpeed, t, p);
    const middle = Math.max(0, this.rate < 0 ? rate : 1.5 * rate - 0.5 * this.rate);
    this.rate = rate;
    const from = Math.max(phi, this.start);
    if (end <= from) return;
    const ripens = (end - from) * middle;
    if (this.waited + ripens < 1) {
      this.waited += ripens;
      return;
    }
    const lit = from + (1 - this.waited) / middle;
    this.ignition = lit as CrankDegrees;
    this.shots[0]!.lit = lit;
    if (this.shots[0] !== this.main) this.main.lit = Math.max(lit, this.main.start + AFTER_PILOT_S / this.perDegree);
  }

  /** The two lags over h seconds of a steady inflow, in closed form. */
  private move(s: Shot, h: number, inflow: number, burning: boolean): void {
    const enters = inflow * h;
    if (enters === 0 && s.liquid === 0 && s.vapour === 0) return;
    const first = Math.exp(-h / VAPORISING_S);
    const level = inflow * VAPORISING_S;
    const liquid = level + (s.liquid - level) * first;
    const evaporates = enters + s.liquid - liquid;
    let vapour = s.vapour + evaporates;
    if (burning) {
      const steady = inflow * this.burning;
      const fading = (s.liquid - level) / VAPORISING_S / (1 / this.burning - 1 / VAPORISING_S);
      const left = steady + fading * first + (s.vapour - steady - fading) * Math.exp(-h / this.burning);
      this.burnt += vapour - left;
      vapour = left;
    }
    s.liquid = liquid;
    s.vapour = vapour;
    this.injected += enters;
    this.vaporised += evaporates;
  }
}

/** How fast a diesel's fuel burns between a sample and the next, share of the cycle's fuel per crank degree. */
export function burnRate(r: CycleRecord, sample: number): number {
  const next = (sample + 1) % r.samples;
  const d = r.burnt[next]! - r.burnt[sample]!;
  return d > 0 ? d / r.step : 0;
}

/** How fast the fuel burns right after the ignition: all that had vaporised while it waited burns at once. 0 without fire. */
export function firstBurnRate(r: CycleRecord): number {
  const lit = r.diesel?.ignition ?? null;
  return lit === null ? 0 : burnRate(r, (Math.ceil(lit / r.step) + r.samples) % r.samples);
}

/** burnRate's highest value and where, −360 to 360. @source combustion/numerics */
export function peakBurnRate(r: CycleRecord): { rate: number; angle: CrankDegrees } {
  let best = 0;
  for (let i = 1; i < r.samples; i++) if (burnRate(r, i) > burnRate(r, best)) best = i;
  const angle = (best + 0.5) * r.step;
  return { rate: burnRate(r, best), angle: (angle >= 360 ? angle - 720 : angle) as CrankDegrees };
}

/** The steepest rise of the pressure while fuel burns, Pa per crank degree: what a diesel is heard by. */
export function steepestRise(r: CycleRecord): number {
  let best = 0;
  for (let i = 0; i < r.samples; i++) {
    if (burnRate(r, i) > 0) best = Math.max(best, (r.pressure[(i + 1) % r.samples]! - r.pressure[i]!) / r.step);
  }
  return best;
}

/** The compressed air's and the fire's heat ratio, near enough to take the piston's own work out of a rise [estimate]. @source combustion/fire-rise */
const RISE_GAMMA = 1.33;

/**
 * The steepest rise that the fire alone gives, Pa per crank degree, and where: what the pressure gains over a gas that only
 * the piston squeezes and lets go. steepestRise mixes the two, and under boost the piston's part hides the fire's.
 * @source combustion/fire-rise
 */
export function fireRise(r: CycleRecord): { rate: number; angle: CrankDegrees } {
  let rate = 0;
  let at = 0;
  for (let i = 0; i < r.samples; i++) {
    if (burnRate(r, i) <= 0) continue;
    const j = (i + 1) % r.samples;
    const p = (r.pressure[i]! + r.pressure[j]!) / 2;
    const v = (r.volume[i]! + r.volume[j]!) / 2;
    const rise = (r.pressure[j]! - r.pressure[i]! + (RISE_GAMMA * p * (r.volume[j]! - r.volume[i]!)) / v) / r.step;
    if (rise > rate) [rate, at] = [rise, (i + 0.5) * r.step];
  }
  return { rate, angle: (at >= 360 ? at - 720 : at) as CrankDegrees };
}
