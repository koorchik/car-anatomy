// What steps 7 to 9 of «How a car works» read off a recorded run (src/vehicle/road-record.ts): which run a choice means,
// where its playing starts, the speed of the wheel against the car's, when the brake went down, whether the wheels
// locked and how far the car went, and what the engine's sound follows. Pure, for tests/how-road.test.ts: the page shows
// these numbers and no others.

import { type KmPerH, Metres, MetresPerS, mpsToKmh, RpmPerS, Seconds } from '../../shared/units.ts';
import type { RoadEvent } from '../../suspension/road.ts';
import type { LapFollow } from '../../vehicle/lap-trace-follow.ts';
import { newRoadMoment, roadDuration, sampleRoad, type RoadMoment, type RoadRecord, type RoadRun } from '../../vehicle/road-record.ts';
import { brakeRun, FLOORED_PEDAL, GENTLE_PEDAL, humpRun, launchRun, stoppingDistance } from '../../vehicle/route-runs.ts';
import { FL, FR, RL, RR } from '../../vehicle/wheel-bus.ts';
import type { RoadSurface, RunKey, Stop, Swing } from './road-steps.ts';

/** The run a key names. */
export function runOf(key: RunKey): RoadRun {
  const [step, how, surface] = key.split(':') as [string, string, RoadSurface | undefined];
  if (step === 'tyre') return launchRun(how === 'floored' ? FLOORED_PEDAL : GENTLE_PEDAL, surface!);
  if (step === 'spring') return humpRun(how === 'on');
  return brakeRun(Number(how) / 100, surface!);
}

/** How far ahead of the front wheels the first thing on the road stands when a run is played [our choice]. */
export const LEAD = Metres(1);

/** The first event under a run's wheels, or null on a flat road. */
export function firstEvent(run: RoadRun): RoadEvent | null {
  const all = [...(run.paths?.left ?? []), ...(run.paths?.right ?? [])];
  return all.reduce<RoadEvent | null>((first, e) => (first && first.atM <= e.atM ? first : e), null);
}

/**
 * Where the car's centre of mass stands on the road when the run's playing starts: the rolling before the hump comes is
 * left out up to LEAD ahead of it, and the picture before the start has the hump in it already. `frontAxle`: ahead of
 * the centre of mass.
 */
export function startDistance(run: RoadRun, frontAxle: Metres): Metres {
  const first = firstEvent(run);
  return Metres(first ? Math.max(0, first.atM - LEAD - frontAxle) : 0);
}

/** The moment of the record at which the car has come that far. */
export function timeAt(record: RoadRecord, distance: Metres, m: RoadMoment = newRoadMoment(record)): Seconds {
  for (let i = 0; i < record.samples; i++) {
    const t = Seconds(i * record.sampleS);
    if (sampleRoad(record, t, m).distance >= distance) return t;
  }
  return roadDuration(record);
}

export const carKmh = (m: RoadMoment): KmPerH => mpsToKmh(MetresPerS(Math.max(0, m.speed)));

/** The speed of the driven wheels' tread, their mean: the car's own while they roll, more while they spin. */
export const drivenKmh = (r: RoadRecord, m: RoadMoment): KmPerH =>
  mpsToKmh(MetresPerS(Math.max(0, (m.omega[RL]! * r.radius[RL]! + m.omega[RR]! * r.radius[RR]!) / 2)));

/** A front wheel whose tread goes slower than this share of the car's speed stands, and a car slower than SLIDING has stopped. */
const STANDS = 0.03;
const SLIDING = MetresPerS(1);

/** The front wheels stand under the brake while the car slides on. */
export const lockedAt = (r: RoadRecord, m: RoadMoment): boolean =>
  m.brake > 0 && m.speed > SLIDING && Math.max(m.omega[FL]! * r.radius[FL]!, m.omega[FR]! * r.radius[FR]!) < STANDS * m.speed;

/** The stop of a brake's record: where the pedal went down, how far the car went on, and whether its wheels locked. */
export interface StopRecord {
  /** Distance of the centre of mass at which the brake was touched. */
  from: Metres;
  /** From there to the stop; null for a car that has not stopped within the record. */
  metres: Metres | null;
  locked: boolean;
  /** Heat the front left brake took by the end, J. */
  heatJ: number;
}

export function stopOf(record: RoadRecord): StopRecord {
  const m = newRoadMoment(record);
  let from: Metres | null = null;
  let locked = 0;
  for (let i = 0; i < record.samples; i++) {
    sampleRoad(record, Seconds(i * record.sampleS), m);
    if (from === null && m.brake > 0) from = m.distance;
    if (lockedAt(record, m)) locked++;
  }
  // A wheel that stands for a moment as it is let go of has not locked.
  return { from: from ?? Metres(0), metres: stoppingDistance(record), locked: locked * record.sampleS > 0.2, heatJ: m.brakeJ[FL]! };
}

/** A stop as the card keeps it; null while the car has not stopped. */
export const stopShown = (s: StopRecord, pedal: number, surface: RoadSurface): Stop | null =>
  s.metres === null ? null : { metres: s.metres, locked: s.locked, pedal, surface };

/** Points of a swing's drawing: a wheel that hops ten times a second has four to a hop. */
const SWING_POINTS = 240;

/** The front left wheel's way and the body's over it from `from` to the end; `rise`: of the body there, m (RoadPose.rise). */
export function swingOf(r: RoadRecord, from: Seconds, rise: (m: RoadMoment) => Metres): Swing {
  const m = newRoadMoment(r);
  const body: Metres[] = [];
  const wheel: Metres[] = [];
  const step = (roadDuration(r) - from) / (SWING_POINTS - 1);
  for (let i = 0; i < SWING_POINTS; i++) {
    sampleRoad(r, Seconds(from + i * step), m);
    body.push(rise(m));
    wheel.push(Metres(body[i]! + m.travel[FL]!));
  }
  const [body0, wheel0] = [body[0]!, wheel[0]!];
  return { body: body.map((y) => Metres(y - body0)), wheel: wheel.map((y) => Metres(y - wheel0)) };
}

/** How far ahead the engine's rate is read, as for a lap (lap-trace-follow.ts). */
const AHEAD = Seconds(0.1);

/** What the engine's sound follows at a moment: the record's revs, how fast they change, and its gas. */
export function roadFollow(r: RoadRecord, m: RoadMoment, ahead: RoadMoment, out: LapFollow): LapFollow {
  sampleRoad(r, Seconds(m.t + AHEAD), ahead);
  out.rpm = m.rpm;
  out.throttle = m.throttle;
  out.rate = RpmPerS((ahead.rpm - m.rpm) / AHEAD);
  return out;
}
