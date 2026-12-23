// A row of stops with nothing but the car's hardest acceleration between them: ten from 100 km/h, as the magazines
// count fade. The first is the tyres' on any disc; what the disc adds is what is left at the tenth. No DOM, no t().

import { BRAKE_RAMP_S } from '../../suspension/brake-turn.ts';
import { steadyLimits } from '../../suspension/lap.ts';
import { G } from '../../vehicle/constants.ts';
import { roadLoadN } from '../../vehicle/road-load.ts';
import type { BrakeSpec } from '../spec.ts';
import type { M, Ms, Ms2, S } from '../units.ts';
import { BRAKE_STEP, HeatRun, type HeatRunOptions } from './heat-run.ts';
import type { BrakingAsk, HeatCar } from './quasi.ts';

export interface StopsProtocol {
  stops: number;
  from: Ms;
  /** What the driver wants, m/s²; null: all that the tyres have. */
  decel: Ms2 | null;
  /** 0-based, the box stays in it; null: the clutch is open. */
  gear: number | null;
}

export const TEN_STOPS_RUN: StopsProtocol = { stops: 10, from: (100 / 3.6) as Ms, decel: null, gear: null };

/** More than any tyre of the site has: the driver wants whatever there is. */
const ALL = (4 * G) as Ms2;

export const stopsRun = (car: HeatCar, spec: BrakeSpec, change: Partial<StopsProtocol> = {}, options: HeatRunOptions = {}): HeatRun => {
  const protocol = { ...TEN_STOPS_RUN, ...change };
  return new HeatRun(car, spec, options, (run) => stops(run, protocol));
};

/** The script itself, for a run that goes on after its last stop (hot-stop.ts). */
export function* stops(run: HeatRun, { stops: count, from, decel, gear }: StopsProtocol): Generator<void, void> {
  const { massKg, roadLoad } = run.car.grip;
  const most = steadyLimits(run.car.grip).braking;
  const ask: BrakingAsk = { v: from, decel: 0 as Ms2, ay: 0 as Ms2, normal: G as Ms2, slope: 0, gear };
  run.v = from;
  for (let i = 0; i < count; i++) {
    run.count = i;
    if (i > 0) yield* run.accelerate(from);
    run.phase = 'brake';
    run.rewatch();
    const at = run.t;
    const x = run.x;
    const before = run.bulks();
    // The foot comes down as the scenes of the suspension section have it: evenly, over BRAKE_RAMP_S.
    for (let step = 1; run.v > 0; step++) {
      const down = (step * BRAKE_STEP) / BRAKE_RAMP_S;
      ask.v = run.v;
      // The foot leaves the gas first, so the air already slows the car.
      const coasting = roadLoadN(roadLoad, run.v, 0) / massKg;
      ask.decel = Math.max(coasting, down < 1 ? down * (decel ?? most) : (decel ?? ALL)) as Ms2;
      run.brake(ask, BRAKE_STEP);
      yield;
    }
    const { pedalN, missing, face } = run.watch;
    run.result.stops.push({ at, metres: (run.x - x) as M, seconds: (run.t - at) as S, pedalN, missing, before, after: run.bulks(), face: [...face] });
  }
}
