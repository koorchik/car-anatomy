// A recorded stop on a split road as the scene shows it: how far the car left its lane, what turned it and what held it,
// and the moments worth a look. Pure: every figure is the record's own (src/brakes/runs/stop-record.ts).

import { yawMoments, type WheelPlaces, type YawMoments } from '../../brakes/runs/mu-split.ts';
import { surfacesUnder } from '../../brakes/runs/split-road.ts';
import { newStopMoment, sampleStop, STOP_STRIDE, stopCarAt, stopDuration, stopWheelAt, type StopMoment, type StopRecord } from '../../brakes/runs/stop-record.ts';
import type { M, Nm, Rad } from '../../brakes/units.ts';
import type { OverlayFrame, PeakSlip } from '../../drive-layout/overlay-frame.ts';
import { ROAD } from '../../scene/car/road-model.ts';
import type { MfSet } from '../../vehicle/tyre-data.ts';
import { lateralPeakN, longitudinalPeakN } from '../../vehicle/tyre.ts';

/**
 * The steering wheel turns this many times further than the front wheels: the suspension section's typical rack on the
 * two cars' own front axles (evaluateSteering; tests/brakes-split-scene.test.ts keeps the two together). The cars' published
 * ratios are not in their records, so it is an estimate and only the drawn wheel goes by it.
 */
export const STEERING_RATIO = 13.8;

/** The lane the car started in the middle of, m. */
export const LANE_HALF_M = ROAD.laneM / 2;
/** Slower than this nothing turns the car any more, m/s. */
const CREEPS_MS = 0.3;
/** The card speaks of the braking over this long round the moment, s: the anti-lock lets a wheel go for a tenth of one. */
const STEADY_S = 0.5;
/** A slip nearer to standing than this is a locked wheel. */
const STANDS = -0.95;
const DEG = Math.PI / 180;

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

  constructor(record: StopRecord, places: WheelPlaces) {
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
      yaw: result.yaw / DEG,
      maxYaw: result.maxYaw / DEG,
      outM,
      wheelDeg: (steer / DEG) * STEERING_RATIO,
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
    for (let w = 0; w < 4; w++) {
      const load = m.fz[w]!;
      const mu = under[w]!;
      out.fz[w] = load;
      out.fx[w] = going ? m.fx[w]! : 0;
      out.fy[w] = going ? m.fy[w]! : 0;
      out.dx[w] = load > 0 ? longitudinalPeakN(set, load, 0, mu) : 0;
      out.dy[w] = load > 0 ? lateralPeakN(set, load, 0, mu) : 0;
      out.kappa[w] = going ? m.slip[w]! : 0;
      out.kappaPeak[w] = peak.at(load, mu);
      out.locked[w] = going && m.slip[w]! < STANDS ? 1 : 0;
      out.steer[w] = w < 2 ? m.steer : 0;
      out.brakeW[w] = m.torqueNm[w]! * Math.abs(m.omega[w]!);
    }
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

  /** The path of the centre of mass, a point every `everyM`: x along the road and y to the left, m, and the time, s. */
  path(everyM: number): Array<readonly [x: number, y: number, yaw: number, t: number]> {
    const { data, samples, sampleS } = this.record;
    const [cx, cy, cyaw] = [stopCarAt('x'), stopCarAt('y'), stopCarAt('yaw')];
    const out: Array<readonly [number, number, number, number]> = [];
    for (let i = 0; i < samples; i++) {
      const row = i * STOP_STRIDE;
      const [x, y] = [data[row + cx]!, data[row + cy]!];
      const last = out.at(-1);
      if (!last || i === samples - 1 || Math.hypot(x - last[0], y - last[1]) >= everyM) out.push([x, y, data[row + cyaw]!, i * sampleS]);
    }
    return out;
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

