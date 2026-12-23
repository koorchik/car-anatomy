// A long way down at a steady speed. The slope's power has nowhere to go but the brakes, the engine in the gear the
// driver left it in, and the air; a disc finds its balance within minutes, the fluid only after the car has stopped,
// when nothing blows on the brakes and the heat of the disc soaks through (docs/research/brakes.md). No DOM, no t().

import { G } from '../../vehicle/constants.ts';
import type { BrakeSpec } from '../spec.ts';
import type { Ms, Ms2, S } from '../units.ts';
import { HeatRun, type HeatRunOptions } from './heat-run.ts';
import type { BrakingAsk, HeatCar } from './quasi.ts';

export interface DescentProtocol {
  /** Fall over way, 0.08 for 8 %. */
  grade: number;
  speed: Ms;
  lasts: S;
  /** 0-based; null: the clutch is open, or the box in neutral. */
  gear: number | null;
}

export const ALPINE_RUN: DescentProtocol = { grade: 0.08, speed: (60 / 3.6) as Ms, lasts: 1200 as S, gear: null };

/** The driver takes back what the car has gained within about this time, s, and no quicker than the run steps. */
const CORRECT_S = 2;
/** So much over the asked speed, and the brakes have lost the car. */
const LOST = 1.1;
/** So much over it, and the run is over: nobody rides it out. */
const RUNAWAY = 1.5;
/** How the driver stops on the level at the foot of the hill, m/s²: as on any road. */
const HALT = 3 as Ms2;

export const descentRun = (car: HeatCar, spec: BrakeSpec, change: Partial<DescentProtocol> = {}, options: HeatRunOptions = {}): HeatRun => {
  const protocol = { ...ALPINE_RUN, ...change };
  return new HeatRun(car, spec, options, (run) => descent(run, protocol));
};

function* descent(run: HeatRun, { grade, speed, lasts, gear }: DescentProtocol): Generator<void, void> {
  const slope = -Math.sin(Math.atan(grade));
  const ask: BrakingAsk = { v: speed, decel: 0 as Ms2, ay: 0 as Ms2, normal: (G * Math.cos(Math.atan(grade))) as Ms2, slope, gear };
  run.v = speed;
  run.phase = 'descend';
  run.rewatch();
  const { descend, brake } = run.steps;
  const correct = Math.max(CORRECT_S, descend);
  const steps = Math.round(lasts / descend);
  for (let i = 0; i < steps; i++) {
    ask.v = run.v;
    ask.decel = ((run.v - speed) / correct) as Ms2;
    run.brake(ask, descend);
    if (run.v > LOST * speed) run.result.lostAt ??= run.t;
    if (run.v > RUNAWAY * speed) return;
    yield;
  }
  // On the hill itself a car might never stop: ice may hold less than its slope pulls with. On the level the air and the
  // rolling end it even without brakes.
  run.phase = 'brake';
  ask.slope = 0;
  ask.normal = G as Ms2;
  ask.decel = HALT;
  while (run.v > 0) {
    ask.v = run.v;
    run.brake(ask, brake);
    yield;
  }
}
