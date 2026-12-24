// A recorded stop on a split road as the scene shows it: how far the car left its lane, what turned it and what held it,
// and the moments worth a look. Pure: every figure is the record's own (src/brakes/runs/stop-record.ts).

import { yawMoments, type WheelPlaces, type YawMoments } from '../../brakes/runs/mu-split.ts';
import { surfacesUnder } from '../../brakes/runs/split-road.ts';
import { newStopMoment, sampleStop, STOP_STRIDE, stopCarAt, stopDuration, stopWheelAt, type StopMoment, type StopRecord } from '../../brakes/runs/stop-record.ts';
import type { M, Nm, Rad } from '../../brakes/units.ts';
import type { OverlayFrame, PeakSlip } from '../../drive-layout/overlay-frame.ts';
import { ROAD } from '../../scene/car/road-model.ts';
import type { PathPoint } from '../../scene/brakes/path-trace.ts';
import { RAD_PER_DEG } from '../../shared/units.ts';
import type { MfSet } from '../../vehicle/tyre-data.ts';
import { overlayWheels, wayOf } from './run-rows.ts';

/** The lane the car started in the middle of, m. */
export const LANE_HALF_M = ROAD.laneM / 2;
/** Slower than this nothing turns the car any more, m/s. */
const CREEPS_MS = 0.3;
/** The card speaks of the braking over this long round the moment, s: the anti-lock lets a wheel go for a tenth of one. */
const STEADY_S = 0.5;

/** How a stop ended. */
export interface SplitEnd {
  /** From the foot's touch, m and s. */
  brakingM: number;
  brakingS: number;
  /** Where the centre of mass stopped, m to the left of where it started. */
  aside: number;
  /** Heading at the end and the furthest on the way, °. */
  yaw: number;
  maxYaw: number;
  /** The most the wheels stood outside the lane on the way, m; 0 for a car that kept to it. */
  outM: number;
  /** The most the steering wheel was turned, °. */
  wheelDeg: number;
}

/** What tells the visitor how it went. */
export type SplitFate = 'kept' | 'left' | 'spun';
/** Turned further than this a car has lost the road [chosen]. */
const SPUN_DEG = 60;
/** A tyre on the edge line is still in the lane, m. */
const EDGE_M = 0.1;

export const fateOf = ({ maxYaw, outM }: Pick<SplitEnd, 'maxYaw' | 'outM'>): SplitFate => (maxYaw >= SPUN_DEG ? 'spun' : outM > EDGE_M ? 'left' : 'kept');

export class SplitPlayback {
  readonly record: StopRecord;
  readonly moment: StopMoment = newStopMoment();
  readonly end: SplitEnd;
  /** What turns the car now: the brakes, and the tyres' side forces, N·m, to the left positive. */
  readonly moments: YawMoments = { along: 0 as Nm, aside: 0 as Nm };
  private readonly places: WheelPlaces;
  /** Sums over the samples of the braking force of the wheels that started on the left, and on the right, N. */
  private readonly braked: readonly [Float64Array, Float64Array];

  /** `steeringRatio`: the steering wheel turns this many times further than the front wheels. */
  constructor(record: StopRecord, places: WheelPlaces, steeringRatio: number) {
    this.record = record;
    this.places = places;
    const { data, samples, result } = record;
    const [cy, cyaw, csteer] = [stopCarAt('y'), stopCarAt('yaw'), stopCarAt('steer')];
    const fx = stopWheelAt('fx', 0);
    const braked = (this.braked = [new Float64Array(samples + 1), new Float64Array(samples + 1)]);
    let [outM, steer] = [0, 0];
    for (let i = 0; i < samples; i++) {
      const row = i * STOP_STRIDE;
      const yaw = data[row + cyaw]!;
      const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
      for (let w = 0; w < 4; w++) outM = Math.max(outM, Math.abs(data[row + cy]! + places.x[w]! * sin + places.y[w]! * cos) - LANE_HALF_M);
      steer = Math.max(steer, Math.abs(data[row + csteer]!));
      for (const side of [0, 1] as const) braked[side][i + 1] = braked[side][i]! + Math.max(0, -(data[row + fx + side]! + data[row + fx + side + 2]!));
    }
    this.end = {
      brakingM: result.brakingM,
      brakingS: result.brakingS,
      aside: data[(samples - 1) * STOP_STRIDE + cy]!,
      yaw: result.yaw / RAD_PER_DEG,
      maxYaw: result.maxYaw / RAD_PER_DEG,
      outM,
      wheelDeg: (steer / RAD_PER_DEG) * steeringRatio,
    };
  }

  get duration(): number {
    return stopDuration(this.record);
  }

  /** The car and what turns it at `t`, s of the record. */
  at(t: number): StopMoment {
    const m = sampleStop(this.record, t, this.moment);
    if (this.going) yawMoments(m, this.places, this.moments);
    else this.moments.along = this.moments.aside = 0 as Nm;
    return m;
  }

  /** Whether the car still goes at the moment last asked for. */
  get going(): boolean {
    return Math.hypot(this.moment.u, this.moment.v) > CREEPS_MS;
  }

  /** What the 3D overlays draw of the moment last asked for; the peaks are the tyre's under this load on what lies there. */
  overlay(set: MfSet, peak: PeakSlip, road: { left: number; right: number; patchM: M }, out: OverlayFrame): void {
    const { moment: m, going } = this;
    surfacesUnder(road, this.places, m.y as M, m.yaw as Rad, under);
    overlayWheels(m, going, under, set, peak, out);
    out.yawNm = this.moments.along;
  }

  /** Braking force of the wheels that started on the left, and on the right, N. */
  sides(): readonly [left: number, right: number] {
    const { fx } = this.moment;
    return this.going ? [Math.max(0, -(fx[0]! + fx[2]!)), Math.max(0, -(fx[1]! + fx[3]!))] : [0, 0];
  }

  /** The same over STEADY_S round `t`, s: at one moment the anti-lock may have let a whole side go. */
  steadySide(side: 0 | 1, t: number): number {
    const { sampleS, samples, brakeAtS } = this.record;
    const at = (s: number): number => Math.min(samples - 1, Math.max(0, Math.round(s / sampleS)));
    const from = at(Math.max(brakeAtS, t - STEADY_S / 2));
    const to = Math.max(from, at(t + STEADY_S / 2));
    return (this.braked[side][to + 1]! - this.braked[side][from]!) / (to + 1 - from);
  }

  /** When the hands first turn the wheel, s; null when they never do. */
  handsAt(): number | null {
    const { data, samples, sampleS } = this.record;
    const steer = stopCarAt('steer');
    for (let i = 0; i < samples; i++) if (data[i * STOP_STRIDE + steer]! !== 0) return i * sampleS;
    return null;
  }

  /** The path of the centre of mass, a point every `everyM`. */
  path(everyM: number): PathPoint[] {
    return wayOf(this.record, everyM);
  }
}

const under = [0, 0, 0, 0];

/** The moments a visitor who wants less motion steps through: the foot, the turn, the hands at work, half way, the end. */
export function stills(play: SplitPlayback): number[] {
  const { brakeAtS } = play.record;
  const { duration } = play;
  const hands = play.handsAt();
  const out = [brakeAtS + 0.25, ...(hands === null ? [] : [hands + 0.3]), brakeAtS + 0.4 * (duration - brakeAtS), brakeAtS + 0.7 * (duration - brakeAtS)];
  return out.filter((t, i) => t < duration && (i === 0 || t > out[i - 1]! + 0.05));
}
