// A recorded run of the scene 'ESP and traction' as the scene shows it: how the car turns against how it was asked to,
// which wheel is braked and how hard, what that turns the car with, and how the run ended. Pure: every figure is the
// record's own (src/brakes/runs/esp-record.ts).

import { yawMoments, type WheelPlaces, type YawMoments } from '../../brakes/runs/mu-split.ts';
import { ESP_STRIDE, espAt, type EspRecord, type EspResult } from '../../brakes/runs/esp-record.ts';
import { DWELL_LIMITS, settles, STEER_ENDS_S } from '../../brakes/runs/sine-dwell.ts';
import { newStopMoment, sampleStop, STOP_STRIDE, stopCarAt, stopDuration, stopWheelAt, type StopMoment } from '../../brakes/runs/stop-record.ts';
import { PA_PER_BAR, type Nm } from '../../brakes/units.ts';
import type { OverlayFrame, PeakSlip } from '../../drive-layout/overlay-frame.ts';
import type { PathPoint } from '../../scene/brakes/path-trace.ts';
import { DEG_PER_RAD } from '../../shared/units.ts';
import type { MfSet } from '../../vehicle/tyre-data.ts';
import { overlayWheels, wayOf } from './run-rows.ts';

/** Slower than this nothing turns the car any more, m/s. */
const CREEPS_MS = 0.3;
/** Slower than this the angle of a car's way says nothing, m/s, as the tape has it. */
const GOES_MS = 1;
/** Less pressure than this brakes nothing worth a light, bar. */
export const LIT_BAR = 2;
/** A car whose nose points further than this from its way is lost [chosen]. */
export const LOST_DEG = 30;
/** Off its turn by this much, °/s, a car plainly turns more or less than asked: the unit's own band (OVERSTEER_BAND). */
export const OFF_DEG_S = 3;

const [WANTED, WHEEL, ENGINE, HELD] = [espAt('wanted'), espAt('wheel'), espAt('engineNm'), espAt('held')];

/** What stands beside the car's moment. */
export interface EspMoment {
  /** The turn asked for and the car's own, °/s, to the left positive. */
  wanted: number;
  turns: number;
  /** The most braked wheel, FL, FR, RL, RR, and its pressure, bar; −1 where none is. */
  wheel: number;
  bar: number;
  /** What the engine gives, N·m, and whether it is held back. */
  engineNm: number;
  held: boolean;
}

export type EspFate = 'kept' | 'off' | 'lost';

/** The body leaned past what the model carries on from (ChassisSim.rolledOver), and the record ends there. */
export const tipped = (r: EspResult): boolean => (r.event === 'dwell' && r.rolledOver) || (r.event === 'moose' && r.end === 'rollover');

/** How a run went: as asked, past what the event allows, or with the car gone round. */
export function fateOf(r: EspResult): EspFate {
  if (tipped(r) || (r.event === 'moose' && r.end === 'spin') || r.slip * DEG_PER_RAD > LOST_DEG) return 'lost';
  if (r.event === 'dwell') return settles(r) ? 'kept' : 'off';
  if (r.event === 'moose') return r.end === 'pass' ? 'kept' : 'off';
  return 'kept';
}

export class EspPlayback {
  readonly record: EspRecord;
  readonly moment: StopMoment = newStopMoment();
  readonly now: EspMoment = { wanted: 0, turns: 0, wheel: -1, bar: 0, engineNm: 0, held: false };
  /** What turns the car now, N·m, to the left positive: the forces along the wheels, and those across them. */
  readonly moments: YawMoments = { along: 0 as Nm, aside: 0 as Nm };
  readonly fate: EspFate;
  /** The way the centre of mass went over the road, m: along its path, whatever that turned like. */
  readonly wayM: number;
  /** The furthest the nose pointed from the way the car went, °: past 90 for one that goes backwards, where the runs' own figure stops. */
  readonly slipDeg: number;
  private readonly places: WheelPlaces;

  constructor(record: EspRecord, places: WheelPlaces) {
    this.record = record;
    this.places = places;
    this.fate = fateOf(record.result);
    const { data, samples } = record;
    const [x, y, u, v] = [stopCarAt('x'), stopCarAt('y'), stopCarAt('u'), stopCarAt('v')];
    let [way, slip] = [0, record.result.slip as number];
    for (let i = 0; i < samples; i++) {
      const row = i * STOP_STRIDE;
      if (i > 0) way += Math.hypot(data[row + x]! - data[row - STOP_STRIDE + x]!, data[row + y]! - data[row - STOP_STRIDE + y]!);
      if (Math.hypot(data[row + u]!, data[row + v]!) > GOES_MS) slip = Math.max(slip, Math.abs(Math.atan2(data[row + v]!, data[row + u]!)));
    }
    this.wayM = way;
    this.slipDeg = slip * DEG_PER_RAD;
  }

  get duration(): number {
    return stopDuration(this.record);
  }

  /** How far outside the circle the car started on it ended, m; negative inside. The record starts at the origin, its nose along x. */
  outsideM(radiusM: number): number {
    const { data, samples } = this.record;
    const [x, y] = [stopCarAt('x'), stopCarAt('y')];
    const row = (samples - 1) * STOP_STRIDE;
    return Math.hypot(data[row + x]!, Math.abs(data[row + y]!) - radiusM) - radiusM;
  }

  at(t: number): StopMoment {
    const { record, now, moments } = this;
    const m = sampleStop(record, t, this.moment);
    if (this.going) yawMoments(m, this.places, moments);
    else moments.along = moments.aside = 0 as Nm;
    const at = Math.min(record.samples - 1, Math.max(0, t / record.sampleS));
    const i = Math.floor(at);
    const [a, b] = [i * ESP_STRIDE, Math.min(record.samples - 1, i + 1) * ESP_STRIDE];
    const mid = (c: number): number => record.extra[a + c]! + (record.extra[b + c]! - record.extra[a + c]!) * (at - i);
    now.wanted = mid(WANTED) * DEG_PER_RAD;
    now.turns = m.yawRate * DEG_PER_RAD;
    now.engineNm = mid(ENGINE);
    now.held = record.extra[a + HELD] === 1;
    // The wheel the unit is about; before its pressure has risen, and once the unit has let go, the one whose pressure is
    // still on its way down.
    let wheel = record.extra[a + WHEEL]!;
    if (wheel < 0 || m.pressure[wheel]! < LIT_BAR * PA_PER_BAR) wheel = m.pressure.reduce((most, p, w) => (p > m.pressure[most]! ? w : most), 0);
    now.bar = m.pressure[wheel]! / PA_PER_BAR;
    now.wheel = now.bar >= LIT_BAR ? wheel : -1;
    return m;
  }

  /** Whether the car still goes at the moment last asked for. */
  get going(): boolean {
    return Math.hypot(this.moment.u, this.moment.v) > CREEPS_MS;
  }

  overlay(set: MfSet, peak: PeakSlip, shares: ArrayLike<number>, out: OverlayFrame): void {
    overlayWheels(this.moment, this.going, shares, set, peak, out);
    out.yawNm = this.moments.along;
  }

  path(everyM: number): PathPoint[] {
    return wayOf(this.record, everyM);
  }

  /** A number of every sample, for a chart: of the car's row, of one wheel, or of what stands beside it. */
  series(read: (row: number, beside: number) => number): number[] {
    return Array.from({ length: this.record.samples }, (_, i) => read(i * STOP_STRIDE, i * ESP_STRIDE));
  }

  /** The turn of the car and the one asked for, °/s. */
  turns(): number[] {
    const { data } = this.record;
    const c = stopCarAt('yawRate');
    return this.series((row) => data[row + c]! * DEG_PER_RAD);
  }

  asked(): number[] {
    const { extra } = this.record;
    return this.series((_, at) => extra[at + WANTED]! * DEG_PER_RAD);
  }

  /** The pressure of the wheel braked the most, bar. */
  pressures(): number[] {
    const { data } = this.record;
    const c = stopWheelAt('pressure', 0);
    return this.series((row) => Math.max(data[row + c]!, data[row + c + 1]!, data[row + c + 2]!, data[row + c + 3]!) / PA_PER_BAR);
  }

  /** What the engine or the motors give, N·m. */
  engine(): number[] {
    const { extra } = this.record;
    return this.series((_, at) => extra[at + ENGINE]!);
  }

  /** How much faster than the road the fastest wheel's tread runs, km/h; the radii, m. */
  spins(radius: ArrayLike<number>): number[] {
    const { data } = this.record;
    const [omega, u] = [stopWheelAt('omega', 0), stopCarAt('u')];
    return this.series((row) => Math.max(...[0, 1, 2, 3].map((w) => 3.6 * (data[row + omega + w]! * radius[w]! - data[row + u]!)), 0));
  }

  /** When a wheel is first braked, s; null for a run in which none is. */
  firstBrakeAt(): number | null {
    const i = this.pressures().findIndex((bar) => bar >= LIT_BAR);
    return i < 0 ? null : i * this.record.sampleS;
  }
}

/** The moments the rule looks at in a sine with dwell, s of the record, and what it allows there, as shares of the peak. */
export const RULE_AT = [
  { t: STEER_ENDS_S + DWELL_LIMITS.firstS, share: DWELL_LIMITS.first },
  { t: STEER_ENDS_S + DWELL_LIMITS.secondS, share: DWELL_LIMITS.second },
] as const;

/** The moment the scene stands at before the first press: the unit at work, or the car most plainly off its turn. */
export function tellingMoment(play: EspPlayback): number {
  const { event } = play.record.result;
  const pressures = play.pressures();
  const most = Math.max(...pressures);
  if (event === 'dwell') {
    // In the second half of the steering, where a car goes round.
    const from = Math.round(1.1 / play.record.sampleS);
    if (most < LIT_BAR) return Math.min(play.duration, STEER_ENDS_S);
    let best = from;
    for (let i = from; i < pressures.length; i++) if (pressures[i]! > pressures[best]!) best = i;
    return best * play.record.sampleS;
  }
  if (most >= LIT_BAR) return pressures.indexOf(most) * play.record.sampleS;
  return play.duration / 2;
}

/** The moments a visitor who wants less motion steps through. */
export function stills(play: EspPlayback): number[] {
  const { duration } = play;
  const first = play.firstBrakeAt();
  const own = play.record.result.event === 'dwell' ? [0.35, 1.2, STEER_ENDS_S, RULE_AT[0].t, RULE_AT[1].t] : [0.2, 0.4, 0.6, 0.8].map((k) => k * duration);
  const all = [...own, ...(first === null ? [] : [first + 0.1])].filter((t) => t < duration).sort((a, b) => a - b);
  return all.filter((t, i) => i === 0 || t > all[i - 1]! + 0.05);
}
