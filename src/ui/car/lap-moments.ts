// The worst moments of the car lap (whole-car plan, the lap replay, item 5): every system's worst moment of one
// lap in one list. The oil running short (the oil page's worstMoments), the wheel deepest into its friction circle, a
// wheel on its bump stop, the largest load on one wheel, the bearings wearing fastest, and the moment the replay asks
// an axle for the most it does not have (lap-replay.ts, impossible samples). Each moment carries its lap time and its
// distance from the start, so the page's button jumps there and a link takes it to another page (ls=). No DOM, no text: the
// page words them.

import { worstMoments } from '../../lubrication/events.ts';
import type { LubeRun } from '../../lubrication/run.ts';
import { Seconds } from '../../shared/units.ts';
import type { LapReplay } from '../../suspension/lap-replay.ts';
import { newLapSample, sampleLap, type LapTrace } from '../../vehicle/lap.ts';

export type CarMomentKind = 'oil' | 'grip' | 'stop' | 'transfer' | 'wear' | 'impossible';

/** The order the list shows the kinds in. */
export const MOMENT_KINDS: readonly CarMomentKind[] = ['oil', 'grip', 'stop', 'transfer', 'wear', 'impossible'];

export interface CarMoment {
  kind: CarMomentKind;
  /** Lap time it starts at, s, and how long it lasts (0 for an instant). */
  t: number;
  duration: number;
  /** Distance from the start, m, and the track's sector id there ('' between named corners). */
  s: number;
  sector: string;
  /** The wheel it is about, FL FR RL RR as 0–3; -1 for none. */
  corner: number;
  /**
   * The number that makes it the worst: oil, the lowest pressure (bar); grip, the wheel's share of its circle; stop, the
   * stop's force (N); transfer, the wheel's load (N); wear, the share of the bearings' life per second; impossible, the
   * most an axle needs over its ellipse (a share).
   */
  value: number;
  /** oil, what the bearings need there (bar); transfer, the load as a multiple of the wheel's static load; else 0. */
  ref: number;
}

/** A wheel this deep into its friction circle is at its limit, and the list names the deepest. */
export const GRIP_LIMIT_SHARE = 0.95;

const at = newLapSample();

function moment(trace: LapTrace, kind: CarMomentKind, t: number, rest: Pick<CarMoment, 'duration' | 'corner' | 'value' | 'ref'>): CarMoment {
  sampleLap(trace, Seconds(t), at);
  const sector = at.sector >= 0 ? trace.track.sectors[at.sector]!.id : '';
  return { kind, t, s: at.s, sector, ...rest };
}

/** The worst moment of each system on this lap, in MOMENT_KINDS order; a system that has none is left out. */
export function carLapMoments(trace: LapTrace, replay: LapReplay, run: LubeRun | null): CarMoment[] {
  const out: CarMoment[] = [];
  if (run) {
    // The oil: the stretch the bearings lose the most in.
    const oil = worstMoments(run, trace, 1)[0];
    if (oil) out.push(moment(trace, 'oil', oil.start, { duration: oil.end - oil.start + run.dt, corner: -1, value: oil.lowest, ref: oil.need }));
  }
  const n = replay.n;
  let grip = { k: -1, c: -1, v: 0 };
  let stop = { k: -1, c: -1, v: 0 };
  let load = { k: -1, c: -1, v: 0 };
  for (let k = 0; k < n; k++) {
    for (let c = 0; c < 4; c++) {
      const j = 4 * k + c;
      // Both wheels of an axle use the same share (lap-replay.ts): the moment names the more loaded one.
      const u = replay.usage[j]!;
      if (u > grip.v || (grip.k === k && u === grip.v && replay.fz[j]! > replay.fz[4 * k + grip.c]!)) grip = { k, c, v: u };
      const f = replay.stop[j]!;
      if (f > stop.v) stop = { k, c, v: f };
      const r = replay.fz[j]! / replay.staticFz[c]!;
      if (r > load.v) load = { k, c, v: r };
    }
  }
  const tOf = (k: number): number => k * replay.every;
  if (grip.k >= 0 && grip.v >= GRIP_LIMIT_SHARE) out.push(moment(trace, 'grip', tOf(grip.k), { duration: 0, corner: grip.c, value: grip.v, ref: 0 }));
  if (stop.k >= 0) out.push(moment(trace, 'stop', tOf(stop.k), { duration: 0, corner: stop.c, value: stop.v, ref: 0 }));
  if (load.k >= 0) out.push(moment(trace, 'transfer', tOf(load.k), { duration: 0, corner: load.c, value: replay.fz[4 * load.k + load.c]!, ref: load.v }));
  if (run) {
    let w = -1;
    for (let i = 0; i < run.count; i++) if (run.wearRate[i]! > 0 && (w < 0 || run.wearRate[i]! > run.wearRate[w]!)) w = i;
    if (w >= 0) out.push(moment(trace, 'wear', w * run.dt, { duration: 0, corner: -1, value: run.wearRate[w]!, ref: 0 }));
  }
  let worst = -1;
  for (let e = 0; e < replay.events.length; e++) if (worst < 0 || replay.events[e]!.peak > replay.events[worst]!.peak) worst = e;
  if (worst >= 0) {
    const e = replay.events[worst]!;
    out.push(moment(trace, 'impossible', e.t, { duration: e.duration, corner: -1, value: e.peak, ref: 0 }));
  }
  return out;
}
