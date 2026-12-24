// Lap after lap of the site's canonical lap: its speeds and accelerations, and the brakes that must make them. The lap
// is given, its trace is not planned again: what the brakes cannot give of what a corner asks is recorded as `missing`,
// which on the road is braking earlier and a slower lap, and the car keeps the speeds of the trace. The leg may be what
// ends it, or an axle that locks first: the lap counts on an ideal split, and a car without an anti-lock has none.
// No DOM, no t().

import type { LapTrace } from '../../vehicle/lap.ts';
import { G } from '../../vehicle/constants.ts';
import { roadLoadN } from '../../vehicle/road-load.ts';
import type { BrakeSpec } from '../spec.ts';
import type { M, Ms, Ms2, S } from '../units.ts';
import { HeatRun, type HeatRunOptions } from './heat-run.ts';
import { gearNear } from './overrun.ts';
import { COOL_LAP, LAPS_MAX, LAPS_RUN, PACE, type LapsProtocol } from './protocols.ts';
import type { BrakingAsk, HeatCar } from './quasi.ts';

export { COOL_LAP, LAPS_MAX, LAPS_RUN, PACE, type LapsProtocol };

/** A lap that falls short by less than this, m/s², is its trace's own rounding between two samples. @source brakes/numerics */
const SHORT = 0.05;

/** `trace` is the canonical lap of this car on these tyres (lapFor). @source brakes/lap-pace */
export const lapsRun = (car: HeatCar, spec: BrakeSpec, trace: LapTrace, change: Partial<LapsProtocol> = {}, options: HeatRunOptions = {}): HeatRun => {
  const protocol = { ...LAPS_RUN, ...change };
  if (!(protocol.laps >= 1 && protocol.laps <= LAPS_MAX)) throw new Error(`${protocol.laps} laps: a run has 1 to ${LAPS_MAX}`);
  if (!(protocol.pace >= PACE.min && protocol.pace <= PACE.max)) throw new Error(`a pace of ${protocol.pace}: it goes from ${PACE.min} to ${PACE.max}`);
  return new HeatRun(car, spec, options, (run) => laps(run, trace, protocol));
};

function* laps(run: HeatRun, trace: LapTrace, { laps: fast, pace: limit, engine, coolDown }: LapsProtocol): Generator<void, void> {
  // Accelerations go with the square of the speed on the same line: a share of the limit is its root in speed.
  const share = Math.sqrt(limit);
  const cool = Math.min(share, Math.sqrt(COOL_LAP.pace));
  /** The speed over the trace's at a place of a lap: on the slow one the driver eases down to it, and stays there. */
  const slowerAt = (lap: number, i: number): number => (lap < fast ? share : Math.max(cool, share - ((share - cool) * i * trace.track.ds) / COOL_LAP.easeM));
  const count = coolDown ? fast + 1 : fast;
  const n = trace.t.length;
  const { grip: { massKg, roadLoad }, overrun } = run.car;
  // By the engine's speed and not by the number: a car whose real box the lap does not know drives it on a stand-in one.
  const gears = Array.from(trace.v, (v, i) => (engine && overrun ? gearNear(overrun, trace.rpm[i]!, v as Ms) : null));
  const ask: BrakingAsk = { v: 0 as Ms, decel: 0 as Ms2, ay: 0 as Ms2, normal: G as Ms2, slope: 0, gear: null };
  run.phase = 'lap';
  run.v = (trace.v[0]! * share) as Ms;
  for (let lap = 0; lap < count; lap++) {
    run.count = lap;
    run.rewatch();
    const at = run.t;
    for (let i = 0; i < n; i++) {
      const slower = slowerAt(lap, i);
      const pace = lap < fast ? limit : slower * slower;
      const then = i + 1 < n ? slowerAt(lap, i + 1) : slower;
      const dt = (((trace.t[i + 1] ?? trace.lapTime) - trace.t[i]!) / slower) as S;
      const next = (trace.v[(i + 1) % n]! * then) as Ms;
      const decel = ((run.v - next) / dt) as Ms2;
      run.lapS = (i * trace.track.ds) as M;
      if (massKg * decel > roadLoadN(roadLoad, run.v, 0)) {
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
      yield;
    }
    const { coldest, hottest, pedalN, missing } = run.watch;
    run.result.laps.push({ at, seconds: (run.t - at) as S, coldest: [...coldest], hottest: [...hottest], pedalN, missing, ...(lap < fast ? {} : { cool: true as const }) });
  }
}
