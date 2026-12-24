// A moment of a run as the page shows it: where the car is, how it leans and turns in, and what each wheel's tread and
// pressure are there. Read from the laps of the core sample by sample; nothing is worked out in a frame. Pure, and
// momentAt allocates nothing.

import { Metres, PerMetre, Seconds, type BarGauge, type Celsius } from '../../shared/units.ts';
import type { AttackLap } from '../../tyres/attack.ts';
import { newLapSample, sampleLap, type LapSample } from '../../vehicle/lap.ts';
import type { Track } from '../../vehicle/track.ts';
import { WHEELS } from '../../vehicle/wheel-bus.ts';

/** The circuit's bends are arcs that begin at once: the wheels turn in over this much of the lap [illustration]. */
const TURN_IN_M = 8;

export interface AttackMoment {
  readonly car: LapSample;
  /** Of the way under the car, the turning-in smoothed; left positive. */
  curvature: PerMetre;
  /** Each wheel's: FL, FR, RL, RR. */
  readonly tread: Celsius[];
  readonly pressure: BarGauge[];
  readonly slide: number[];
}

const four = <T extends number>(): T[] => [0, 0, 0, 0] as T[];
export const newAttackMoment = (): AttackMoment => ({ car: newLapSample(), curvature: PerMetre(0), tread: four(), pressure: four(), slide: four() });

/** The temperature a tread's grip goes by on a dry road, midway between its skin and the rubber under it (thermal.ts). */
const treadOf = ({ surface, bulk }: AttackLap, at: number): Celsius => ((surface[at]! + bulk[at]!) / 2) as Celsius;

const smoothed = new WeakMap<Track, Float32Array>();
function turningIn(track: Track): Float32Array {
  let kappa = smoothed.get(track);
  if (!kappa) {
    const reach = Math.ceil(TURN_IN_M / 2 / track.ds);
    kappa = Float32Array.from({ length: track.n }, (_, i) => {
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += track.kappa[(i + k + track.n) % track.n]!;
      return sum / (2 * reach + 1);
    });
    smoothed.set(track, kappa);
  }
  return kappa;
}

/** The moment `time` into the lap. The end of a lap is its end and not the start of the next. */
export function momentAt(lap: AttackLap, time: Seconds, out: AttackMoment): AttackMoment {
  const { trace } = lap;
  sampleLap(trace, Seconds(Math.min(time, trace.lapTime - 1e-6)), out.car);
  const { index } = out.car;
  out.curvature = turningIn(trace.track)[index]! as PerMetre;
  for (let w = 0; w < WHEELS; w++) {
    const at = WHEELS * index + w;
    out.tread[w] = treadOf(lap, at);
    out.pressure[w] = lap.pressure[at]! as BarGauge;
    out.slide[w] = lap.slide[at]!;
  }
  return out;
}

/** The mean of the four treads over a lap: what a change of the settings did to the rubber. */
export function meanTread(lap: AttackLap): Celsius {
  let sum = 0;
  const n = lap.surface.length;
  for (let at = 0; at < n; at++) sum += treadOf(lap, at);
  return (sum / n) as Celsius;
}

/** The mean of each wheel's tread over a lap: FL, FR, RL, RR. */
export function wheelTreads(lap: AttackLap): readonly Celsius[] {
  const sums = four<Celsius>();
  const n = lap.surface.length;
  for (let at = 0; at < n; at++) sums[at % WHEELS] = (sums[at % WHEELS]! + treadOf(lap, at)) as Celsius;
  return sums.map((sum) => ((sum * WHEELS) / n) as Celsius);
}

/** The mean over a lap of its hottest wheel, and which it is. */
export function hottestWheel(lap: AttackLap): { wheel: number; tread: Celsius } {
  const treads = wheelTreads(lap);
  const tread = Math.max(...treads) as Celsius;
  return { wheel: treads.indexOf(tread), tread };
}

/** Driven since the first start line, so that the wheels and the marks go on from lap to lap. */
export const driven = (lap: number, { car }: AttackMoment, track: Track): Metres => Metres(lap * track.length + car.s);
