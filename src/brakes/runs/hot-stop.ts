// A stop on hot brakes: a row of stops one after another heats them (ten-stops.ts, on a dry road as the magazines do it),
// the car speeds up again, which cools them a little, and then the recorded stop (stop.ts) goes with the very same
// brakes: the friction of their pads as hot as they are, what this stop adds to that, and the vapour of their fluid as it
// is when the foot comes down (seconds are too short for the fluid to warm further).
//
// The pads lose friction long before the car needs more road: while the foot has force left, it presses harder. So the
// run says as well how much the foot pressed in the last stop of the row. No DOM, no t().

import type { BrakeSpec } from '../spec.ts';
import type { BrakeSystem } from '../system.ts';
import type { Ms, N } from '../units.ts';
import { HeatRun } from './heat-run.ts';
import type { HeatCar } from './quasi.ts';
import { StopRun, type StopSetup } from './stop.ts';
import type { StopRecord, WarmBrakes } from './stop-record.ts';
import { stops, TEN_STOPS_RUN } from './ten-stops.ts';

export interface WarmUp {
  /** The car on a dry road, whatever the recorded stop has under it. */
  car: HeatCar;
  spec: BrakeSpec;
  /** How many stops from which speed. */
  stops?: number;
  from?: Ms;
  /** The speed the car has again when the recorded stop starts: that of the stop, or the most this car reaches. */
  again: Ms;
}

/** The recorded stop without what the warm brakes bring themselves. */
export type HotStopSetup = Omit<StopSetup, 'hydraulics' | 'brakes'>;

/** The lines of a system as the stop asks them: the foot's force in, the pressures with the vapour of the hot fluid out. */
const linesOf = (system: BrakeSystem): StopSetup['hydraulics'] => ({
  solve(force: N, out) {
    system.press(force);
    out.pressure.set(system.foot.pressure);
    return out;
  },
});

/** One stop on brakes that start cold and warm while it lasts, as those of the first stop of the row do. */
export const warmingStop = (car: HeatCar, spec: BrakeSpec, setup: HotStopSetup): StopRun => {
  const { system } = new HeatRun(car, spec, {}, function* () {});
  return new StopRun({ ...setup, hydraulics: linesOf(system), brakes: system });
};

export class HotStopRun {
  private readonly heating: HeatRun;
  private readonly setup: HotStopSetup;
  private readonly warm: Omit<WarmBrakes, 'bulk' | 'pedalN'>;
  private stop: StopRun | null = null;
  private brakes: WarmBrakes | null = null;

  constructor({ car, spec, stops: count = TEN_STOPS_RUN.stops, from = TEN_STOPS_RUN.from, again }: WarmUp, setup: HotStopSetup) {
    this.setup = setup;
    this.warm = { stops: count, from };
    this.heating = new HeatRun(car, spec, {}, function* (run) {
      yield* stops(run, { ...TEN_STOPS_RUN, stops: count, from });
      yield* run.accelerate(again);
    });
  }

  /** Works for about so long, ms; true once the car stands after the recorded stop. */
  advance(budgetMs: number): boolean {
    const until = performance.now() + budgetMs;
    if (!this.stop) {
      if (!this.heating.advance(budgetMs)) return false;
      this.stop = this.begin();
    }
    return this.stop.advance(Math.max(0, until - performance.now()));
  }

  finish(): StopRecord {
    while (!this.advance(Infinity));
    return this.record()!;
  }

  record(): StopRecord | null {
    const made = this.stop?.record();
    return made ? { ...made, warm: this.brakes! } : null;
  }

  private begin(): StopRun {
    const { system, result } = this.heating;
    this.brakes = { ...this.warm, bulk: this.heating.bulks(), pedalN: result.stops.at(-1)!.pedalN };
    return new StopRun({ ...this.setup, hydraulics: linesOf(system), brakes: system });
  }
}
