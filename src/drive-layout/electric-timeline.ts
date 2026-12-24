// 'Who is first' on a car with a motor on each axle (stage V8d): it pulls on a dry road with the pedal half down, one
// wheel runs onto ice, and the program moves the thrust to the other axle. How soon that happens is the lag of what
// carries the torque, so the same car runs the same second three times: with its own motors, and with their torque
// lagging as long as the plates of Porsche's PTM and an electromagnetic coupling do.
//
// Only the lag is compared. A coupling also cannot give an axle more than the engine's torque, needs a difference of
// speeds, and has plates that heat; none of that is here, and the page says so. All three cars come to the ice alike:
// until then every one of them has the motors' own lag. No DOM, no text.

import { DEMO_COUPLING } from '../drivetrain/awd-rig.ts';
import { PTM_LAG_S } from '../drivetrain/ptm.ts';
import { MetresPerS, Seconds } from '../shared/units.ts';
import { editDriveline, type DrivelineSetup, type FourGrounds } from './edit-driveline.ts';
import { ElectricFlow, type ElectricRecords } from './electric-flow.ts';
import { ELECTRIC_STEP } from './electric-rig.ts';

export type Actuator = 'motor' | 'plates' | 'coupling';

/**
 * Lag of the two rivals, s. The plates: PTM_LAG_S, from what Porsche says of the 911 Turbo (997); it leaves the motors 4.5
 * times quicker, and Porsche says of its own that they answer «around five times faster than a conventional hang-on
 * part-time all-wheel-drive system». The electromagnetic coupling: an estimate, that of the coupling the site compares other
 * cars with (DEMO_COUPLING).
 */
export const RIVAL_LAG_S: Readonly<Record<Exclude<Actuator, 'motor'>, Seconds>> = { plates: PTM_LAG_S, coupling: DEMO_COUPLING.lagS };
export const ACTUATORS: readonly Actuator[] = ['motor', 'plates', 'coupling'];

export const lagOf = (who: Actuator, setup: DrivelineSetup): Seconds => (who === 'motor' ? setup.electric!.lagS : RIVAL_LAG_S[who]);

/** The wheel that runs onto ice: rear left or front left. */
export type IcyWheel = 2 | 0;

/** The pedal of the whole run: the motors keep a reserve for the axle that has to take over. @source drivetrains/electric-scene */
export const PULL = 0.5;
/** Pulling away before the picture begins, then the time shown before the ice and after it, s. @source drivetrains/electric-scene */
const RUN_IN_S = 0.8;
/** @source drivetrains/electric-scene */
export const ICE_AT_S = Seconds(0.2);
/** @source drivetrains/electric-scene */
export const END_S = Seconds(1.2);
/** @source drivetrains/numerics */
const SAMPLE_STEPS = 12;
export const SAMPLE_S = Seconds(SAMPLE_STEPS * ELECTRIC_STEP);
/** Faster than this over the road a wheel counts as spinning, m/s. */
export const SPIN_MS = MetresPerS(1);

const DRY: FourGrounds = ['dry', 'dry', 'dry', 'dry'];
const steps = (s: number): number => Math.round(s / ELECTRIC_STEP);

/** One run: from rest through the ice to the end. Its clock is zero where the picture begins. */
export class ElectricTimelineRun {
  readonly flow: ElectricFlow;
  private at = -steps(RUN_IN_S);
  private readonly icy: DrivelineSetup;

  constructor(records: ElectricRecords, setup: DrivelineSetup, wheel: IcyWheel, who: Actuator) {
    this.flow = new ElectricFlow(records, { cgHeightM: setup.cgHeightM });
    const { stock } = this.flow;
    const grounds = DRY.map((g, k) => (k === wheel ? 'ice' : g)) as unknown as FourGrounds;
    const dry = editDriveline(setup, { input: PULL, grade: 0, grounds: DRY, electric: { lagS: stock.electric!.lagS } }, stock);
    this.icy = editDriveline(dry, { grounds, electric: { lagS: lagOf(who, setup) } }, stock);
    this.flow.apply(dry);
    this.flow.go(true);
  }

  /** The clock of the picture, s; under zero while the car gathers speed. */
  get t(): Seconds {
    return Seconds(this.at * ELECTRIC_STEP);
  }

  get ready(): boolean {
    return this.at >= 0;
  }

  get happened(): boolean {
    return this.at >= steps(ICE_AT_S);
  }

  get ended(): boolean {
    return this.at >= steps(END_S);
  }

  /** Steps the car, no further than the end. */
  advance(n: number): void {
    const ice = steps(ICE_AT_S);
    let left = Math.min(n, steps(END_S) - this.at);
    if (this.at < ice) {
      const before = Math.min(left, ice - this.at);
      this.go(before);
      left -= before;
      if (this.at === ice) this.flow.apply(this.icy);
    }
    this.go(left);
  }

  private go(n: number): void {
    if (n <= 0) return;
    this.flow.advance(Seconds(n * ELECTRIC_STEP));
    this.at += n;
  }

  /** Gathers speed while `more` says there is time for it; true once the picture may begin. */
  runIn(more: () => boolean): boolean {
    while (!this.ready && more()) this.advance(Math.min(SAMPLE_STEPS, -this.at));
    return this.ready;
  }
}

/** A run written down, a sample every SAMPLE_S. */
export interface ElectricTimeline {
  readonly samples: number;
  /** Torque at the wheels of the axle that has to take over, N·m, and how much faster than the road the icy wheel's rim runs, m/s. */
  readonly pickNm: Float64Array;
  readonly slip: Float64Array;
  /** The car's speed, m/s. */
  readonly v: Float64Array;
}

/** Works a record out in pieces; the pieces give the same record as one go. */
export class ElectricTimelineRecorder {
  private readonly run: ElectricTimelineRun;
  private readonly wheel: IcyWheel;
  private readonly out: ElectricTimeline;
  private i = 0;

  constructor(records: ElectricRecords, setup: DrivelineSetup, wheel: IcyWheel, who: Actuator) {
    this.run = new ElectricTimelineRun(records, setup, wheel, who);
    this.wheel = wheel;
    const samples = steps(END_S) / SAMPLE_STEPS + 1;
    this.out = { samples, pickNm: new Float64Array(samples), slip: new Float64Array(samples), v: new Float64Array(samples) };
  }

  /** The record once it is whole; null while `more` ran out first. */
  work(more: () => boolean): ElectricTimeline | null {
    const { run, out } = this;
    if (!run.runIn(more)) return null;
    while (this.i < out.samples && more()) {
      if (this.i) run.advance(SAMPLE_STEPS);
      this.write(this.i++);
    }
    return this.i === out.samples ? out : null;
  }

  private write(i: number): void {
    const { out, wheel } = this;
    const { chassis, veh } = this.run.flow.rig;
    const { bus } = veh;
    const pick = wheel === 2 ? 0 : 2;
    out.pickNm[i] = bus.driveNm[pick]! + bus.driveNm[pick + 1]!;
    out.slip[i] = bus.omega[wheel]! * bus.rEff[wheel]! - bus.vx[wheel]!;
    out.v[i] = chassis.v;
  }
}

export interface ElectricTimelineFacts {
  /** From the ice to where the other axle has taken over, s; null when it did not within the run. */
  readonly pickS: Seconds | null;
  readonly peakSlip: number;
  /** How long the icy wheel spun, s. */
  readonly spunS: Seconds;
  /** Speed won from the ice to the end, m/s. */
  readonly gain: MetresPerS;
}

/** The axle has taken over once it has this much of what it gains with the quickest of the cars. @source drivetrains/electric-scene */
const TAKEN = 0.8;
/** An axle that gains less than this, N·m at the wheels, takes nothing over: the program does not ask it to. */
const LITTLE_NM = 100;

const ICE_SAMPLE = Math.round(ICE_AT_S / SAMPLE_S);

/** The torque at which the other axle counts as having taken over, N·m; null when it never gains anything. */
export function takeoverNm(records: readonly ElectricTimeline[]): { before: Seconds; level: number } | null {
  const before = records[0]!.pickNm[ICE_SAMPLE]!;
  const most = Math.max(...records.map(({ pickNm }) => pickNm.slice(ICE_SAMPLE).reduce((m, v) => Math.max(m, v), -Infinity)));
  return most - before < LITTLE_NM ? null : { before: Seconds(before), level: before + TAKEN * (most - before) };
}

export function electricTimelineFacts(r: ElectricTimeline, level: number | null): ElectricTimelineFacts {
  let pickS: number | null = null;
  let peakSlip = 0;
  let spun = 0;
  for (let i = ICE_SAMPLE; i < r.samples; i++) {
    if (pickS === null && level !== null && r.pickNm[i]! >= level) pickS = (i - ICE_SAMPLE) * SAMPLE_S;
    peakSlip = Math.max(peakSlip, r.slip[i]!);
    if (r.slip[i]! > SPIN_MS) spun++;
  }
  return { pickS: pickS as Seconds | null, peakSlip, spunS: Seconds(spun * SAMPLE_S), gain: MetresPerS(r.v[r.samples - 1]! - r.v[ICE_SAMPLE]!) };
}
