// Lap after lap of the site's canonical lap: its speeds and accelerations, and the brakes that must make them. The lap
// is given, its trace is not planned again: a brake that cannot give what a corner asks is recorded as `missing`, which
// on the road is braking earlier and a slower lap, and the car keeps the speeds of the trace.
// No DOM, no t().

import type { LapTrace } from '../../vehicle/lap.ts';
import { G } from '../../vehicle/constants.ts';
import { roadLoadN } from '../../vehicle/road-load.ts';
import type { BrakeSpec } from '../spec.ts';
import type { M, Ms, Ms2, S } from '../units.ts';
import { HeatRun, type HeatRunOptions } from './heat-run.ts';
import type { BrakingAsk, HeatCar } from './quasi.ts';

export interface LapsProtocol {
  /** 1 … LAPS_MAX. */
  laps: number;
  /** Share of the tyres' limit the driver uses, in PACE. */
  pace: number;
  /** Whether the engine helps in the gear of the lap; false: the clutch is open at every braking. */
  engine: boolean;
}

export const LAPS_MAX = 15;
export const PACE = { min: 0.6, max: 1 } as const;
export const LAPS_RUN: LapsProtocol = { laps: 8, pace: 1, engine: true };

/** `trace` is the canonical lap of this car on these tyres (lapFor). */
export const lapsRun = (car: HeatCar, spec: BrakeSpec, trace: LapTrace, change: Partial<LapsProtocol> = {}, options: HeatRunOptions = {}): HeatRun => {
  const protocol = { ...LAPS_RUN, ...change };
  if (!(protocol.laps >= 1 && protocol.laps <= LAPS_MAX)) throw new Error(`${protocol.laps} laps: a run has 1 to ${LAPS_MAX}`);
  if (!(protocol.pace >= PACE.min && protocol.pace <= PACE.max)) throw new Error(`a pace of ${protocol.pace}: it goes from ${PACE.min} to ${PACE.max}`);
  return new HeatRun(car, spec, options, (run) => laps(run, trace, protocol));
};

function* laps(run: HeatRun, trace: LapTrace, { laps: count, pace, engine }: LapsProtocol): Generator<void, void> {
  // Accelerations go with the square of the speed on the same line: a share of the limit is its root in speed.
  const slower = Math.sqrt(pace);
  const n = trace.t.length;
  const { massKg, roadLoad } = run.car.grip;
  const ask: BrakingAsk = { v: 0 as Ms, decel: 0 as Ms2, ay: 0 as Ms2, normal: G as Ms2, slope: 0, gear: null };
  run.phase = 'lap';
  run.v = (trace.v[0]! * slower) as Ms;
  for (let lap = 0; lap < count; lap++) {
    run.count = lap;
    run.rewatch();
    const at = run.t;
    for (let i = 0; i < n; i++) {
      const dt = (((trace.t[i + 1] ?? trace.lapTime) - trace.t[i]!) / slower) as S;
      const next = (trace.v[(i + 1) % n]! * slower) as Ms;
      const decel = ((run.v - next) / dt) as Ms2;
      run.lapS = (i * trace.track.ds) as M;
      if (massKg * decel > roadLoadN(roadLoad, run.v, 0)) {
        ask.v = run.v;
        ask.decel = decel;
        ask.ay = (trace.ay[i]! * pace) as Ms2;
        ask.normal = (G + trace.av[i]! * pace) as Ms2;
        ask.gear = engine ? trace.gear[i]! - 1 : null;
        run.braking.balance(ask);
        run.held(ask, next, dt);
      } else {
        run.braking.release();
        run.braking.decel = decel;
        run.move(next, dt);
      }
      yield;
    }
    const { coldest, hottest, pedalN, missing } = run.watch;
    run.result.laps.push({ at, seconds: (run.t - at) as S, coldest: [...coldest], hottest: [...hottest], pedalN, missing });
  }
}
