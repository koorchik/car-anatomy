// Lap after lap of the site's canonical lap: its speeds and accelerations, and the brakes that must make them.
//
// The first lap is driven as the site has it, and each next one is planned by what the heat of those before has left of
// the brakes at its worst moment (lap-limit.ts): the driver brakes earlier, and the lap is slower. Within a lap the car
// keeps the speeds of its trace, so what the brakes cannot give of what a corner asks is recorded as `missing`: on the
// first laps all of it, later only what a lap's own heat adds. An axle that locks first may be what ends it too: the lap
// counts on an ideal split, and a car without an anti-lock has none.
// No DOM, no t().

import { G, type MetresPerS, type Radians } from '../../shared/units.ts';
import type { LapTrace } from '../../vehicle/lap.ts';
import { roadLoadN } from '../../vehicle/road-load.ts';
import type { Track } from '../../vehicle/track.ts';
import { WorstBrakes, type BrakeLimit } from '../lap-limit.ts';
import type { BrakeSpec } from '../spec.ts';
import type { Kg, M, Ms, Ms2, S } from '../units.ts';
import { HeatRun, type HeatRunOptions } from './heat-run.ts';
import { gearNear } from './overrun.ts';
import { COOL_LAP, LAPS_MAX, LAPS_RUN, PACE, type LapsProtocol } from './protocols.ts';
import type { BrakingAsk, HeatCar } from './quasi.ts';

export { COOL_LAP, LAPS_MAX, LAPS_RUN, PACE, type LapsProtocol };

/** A lap that falls short by less than this, m/s², is its trace's own rounding between two samples. @source brakes/numerics */
const SHORT = 0.05;
/** Samples of the lap between two looks at how strong the brakes are. @source brakes/numerics */
const LOOK_EVERY = 8;

/** The same lap of the same car planned anew, its braking no more than a limit: null gives the canonical one. */
export interface Replan {
  (limit: BrakeLimit | null): LapTrace;
  /** What the car weighs in the plan. The run's may carry a load that the plan does not know. */
  readonly massKg: Kg;
}

/** Laps by a driver who brakes as early as the brakes of the lap before make him. `replan(null)` is the first. @source brakes/hot-laps, brakes/lap-pace */
export const hotLaps = (car: HeatCar, spec: BrakeSpec, replan: Replan, change: Partial<LapsProtocol> = {}, options: HeatRunOptions = {}): HeatRun => {
  const protocol = { ...LAPS_RUN, ...change };
  if (!(protocol.laps >= 1 && protocol.laps <= LAPS_MAX)) throw new Error(`${protocol.laps} laps: a run has 1 to ${LAPS_MAX}`);
  if (!(protocol.pace >= PACE.min && protocol.pace <= PACE.max)) throw new Error(`a pace of ${protocol.pace}: it goes from ${PACE.min} to ${PACE.max}`);
  return new HeatRun(car, spec, options, (run) => laps(run, replan, protocol));
};

/**
 * The corner that each sample of a track belongs to, as an index into its sectors: the bend it is in, or the next one
 * down the straight. A second lost on the brakes is lost on the way to a corner. −1 on a track without a named one.
 */
export function cornersOf({ n, kappa, sector }: Pick<Track, 'n' | 'kappa' | 'sector'>): Int16Array {
  const out = new Int16Array(n).fill(-1);
  let next = -1;
  // Twice round, for the straight that the lap ends on leads to its first corner.
  for (let i = 2 * n - 1; i >= 0; i--) {
    const k = i % n;
    if (kappa[k] !== 0 && sector[k]! >= 0) next = sector[k]!;
    out[k] = next;
  }
  return out;
}

/**
 * What the brakes must be able to do on the planned lap, at the tyres' full limit, so that at `pace` of it, its
 * accelerations times the pace and its speeds times the root, the driver gets what they give. The plan adds the
 * drag at its own speed over its own mass, and the car has that of its own.
 */
function forPlan(limit: BrakeLimit, pace: number, { massKg, roadLoad }: HeatCar['grip'], plannedKg: Kg): BrakeLimit {
  if (pace === 1 && plannedKg === massKg) return limit;
  const drag = (v: number, mass: number): number => roadLoadN(roadLoad, v as MetresPerS, 0 as Radians) / mass;
  return (v) => {
    const own = (v * Math.sqrt(pace)) as Ms;
    return ((limit(own) + drag(own, massKg)) / pace - drag(v, plannedKg)) as Ms2;
  };
}

function* laps(run: HeatRun, replan: Replan, { laps: fast, pace: asked, engine, coolDown }: LapsProtocol): Generator<void, void> {
  // Accelerations go with the square of the speed on the same line: a share of the limit is its root in speed.
  const share = Math.sqrt(asked);
  const cool = Math.min(share, Math.sqrt(COOL_LAP.pace));
  /** The speed over the trace's at a place of a lap: on the slow one the driver eases down to it, and stays there. */
  const slowerAt = (lap: number, i: number): number => (lap < fast ? share : Math.max(cool, share - ((share - cool) * i * track.ds) / COOL_LAP.easeM));
  const count = coolDown ? fast + 1 : fast;
  const first = replan(null);
  let trace = first;
  const { track } = first;
  const n = first.t.length;
  const corners = cornersOf(track);
  const { grip: { massKg, roadLoad }, overrun } = run.car;
  // By the engine's speed and not by the number: a car whose real box the lap does not know drives it on a stand-in one.
  const gearsOf = (lap: LapTrace): Array<number | null> => Array.from(lap.v, (v, i) => (engine && overrun ? gearNear(overrun, lap.rpm[i]!, v as Ms) : null));
  const usual = gearsOf(first);
  let gears = usual;
  /** The gear the first lap has at a speed of the car. */
  const gearAt = (v: Ms): number | null => {
    let near = 0;
    for (let i = 1; i < n; i++) if (Math.abs(first.v[i]! * share - v) < Math.abs(first.v[near]! * share - v)) near = i;
    return usual[near]!;
  };
  const worst = new WorstBrakes(run.car, run.system);
  const ask: BrakingAsk = { v: 0 as Ms, decel: 0 as Ms2, ay: 0 as Ms2, normal: G, slope: 0, gear: null };
  run.phase = 'lap';
  run.v = (trace.v[0]! * share) as Ms;
  for (let lap = 0; lap < count; lap++) {
    const limit = lap > 0 ? worst.limit(gearAt) : null;
    if (limit) {
      trace = replan(forPlan(limit, asked, run.car.grip, replan.massKg));
      gears = gearsOf(trace);
      yield;
    }
    run.count = lap;
    run.rewatch();
    const at = run.t;
    const corner = new Float64Array(track.sectors.length);
    for (let i = 0; i < n; i++) {
      const slower = slowerAt(lap, i);
      const pace = lap < fast ? asked : slower * slower;
      const then = i + 1 < n ? slowerAt(lap, i + 1) : slower;
      const dt = (((trace.t[i + 1] ?? trace.lapTime) - trace.t[i]!) / slower) as S;
      const next = (trace.v[(i + 1) % n]! * then) as Ms;
      const decel = ((run.v - next) / dt) as Ms2;
      run.lapS = (i * track.ds) as M;
      if (massKg * decel > roadLoadN(roadLoad, run.v, 0 as Radians)) {
        ask.v = run.v;
        ask.decel = decel;
        ask.ay = (trace.ay[i]! * pace) as Ms2;
        ask.normal = (G + trace.av[i]! * pace) as Ms2;
        ask.gear = gears[i]!;
        run.braking.balance(ask);
        const short = (decel - run.braking.decel) as Ms2;
        if (short > SHORT) run.braking.missing = short;
        run.held(ask, next, dt);
      } else {
        run.braking.release();
        run.braking.decel = decel;
        run.move(next, dt);
      }
      if (corners[i]! >= 0) corner[corners[i]!]! += dt;
      if (i % LOOK_EVERY === 0 && run.braking.pedal > 0) worst.look(run.system);
      yield;
    }
    const { coldest, hottest, pedalN, missing } = run.watch;
    run.result.laps.push({ at, seconds: (run.t - at) as S, coldest: [...coldest], hottest: [...hottest], pedalN, missing, corners: [...corner] as S[], ...(lap < fast ? {} : { cool: true as const }) });
  }
}
