// A stop by the car's id on brakes that ten stops have heated (src/brakes/runs/hot-stop.ts). Beside brake-stops.ts and
// not in it: the row of stops needs the car's engine and gears, which speed it up in between, and a page that stops cold
// brakes does not fetch them. The worker is src/brakes/runs/hot-stop-worker.ts.

import { HotStopRun } from '../brakes/runs/hot-stop.ts';
import { Ms } from '../brakes/units.ts';
import { easyTop, heatCarOf, stopsFrom } from './brake-heat.ts';
import { stopPartsOf, type StopRequest } from './brake-stops.ts';

/** `split` and `panel` are not here: brakes with a chosen split have no heat, only the car's own do. */
export type HotStopRequest = Omit<StopRequest, 'split' | 'panel'>;

/** The recorded stop after ten from 100 km/h, or from the most that the car reaches with ease, on a dry road and the same tyres. */
export function hotStopRunOf(request: HotStopRequest): HotStopRun {
  const { car: id, tyre, pedal } = request;
  const { spec, common } = stopPartsOf(request);
  const warm = { car: heatCarOf(id, tyre), spec, from: stopsFrom(id), again: Ms(Math.min(common.fromMs, easyTop(id))) };
  return new HotStopRun(warm, { ...common, pedal });
}
