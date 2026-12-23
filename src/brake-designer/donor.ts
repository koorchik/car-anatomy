// The car that a design's brakes stop, on the tyres and the road somebody chose: what evaluate.ts needs besides the
// brakes. Everything comes from where the other sections take it, so no figure of a car stands here twice: the engine,
// the air and the axles are the heat runs' own (src/data/brake-heat.ts), and the tyre is the one whole cars brake on
// (src/vehicle/car-tyre.ts), each axle's by its size. That is the tyre of the stop on the free car (src/brakes/runs/stop.ts),
// so the designer and the page of the stop stop one car alike; the laps' tyre, which the heat runs take by default, holds a
// little less along the road (BRAKING_OVER_CORNERING in tyre-data.ts). No t().

import type { BrakeCar } from '../brakes/balance.ts';
import { onSurface, type HeatCar } from '../brakes/runs/quasi.ts';
import { TEN_STOPS_RUN } from '../brakes/runs/ten-stops.ts';
import { Ms, type M } from '../brakes/units.ts';
import { brakeCarOf } from '../data/brake-cars.ts';
import { heatCarOf } from '../data/brake-heat.ts';
import { carBodyById } from '../data/car-bodies.ts';
import { steadyLimits } from '../suspension/lap.ts';
import { carTyres } from '../vehicle/car-tyre.ts';
import { G } from '../vehicle/constants.ts';
import { SURFACE_MU, type SurfaceId } from '../vehicle/surface.ts';
import { parseTyreSize } from '../vehicle/tyre-size.ts';
import type { TyreId } from '../vehicle/vehicle.ts';

export interface BrakeDonor {
  readonly heat: HeatCar;
  /** The same car as the split of its axles sees it. */
  readonly body: BrakeCar;
  readonly radii: { readonly front: M; readonly rear: M };
  /** The hardest its tyres slow it with both axles used to the full, no drag counted, g. */
  readonly tyreG: number;
  /** From where it stops: 100 km/h, or the whole tens a slow car reaches with ease. */
  readonly from: Ms;
}

/** A car stops from the whole tens under this share of its top speed. */
const EASY_SHARE = 0.95;

const donors = new Map<string, BrakeDonor>();

/** A donor on these tyres and this road; its own tyres and a dry road by default. The same object for the same asking. */
export function donorOf(car: string, tyre?: TyreId, surface: SurfaceId = 'dry'): BrakeDonor {
  const record = carBodyById(car);
  if (!record) throw new Error(`no car ${car}`);
  const id = tyre ?? record.tyre.id;
  const key = `${car} ${id} ${surface}`;
  let made = donors.get(key);
  if (!made) {
    const own = heatCarOf(car, id);
    const sizes = [parseTyreSize(record.tyre.size), parseTyreSize(record.tyre.sizeRear ?? record.tyre.size)] as const;
    const heat = { ...own, grip: onSurface({ ...own.grip, tyres: carTyres(id, sizes, (own.grip.massKg * G) / 4) }, SURFACE_MU[surface]) };
    const easy = Math.floor((EASY_SHARE * record.published.vmaxKmh) / 10) * 10;
    made = {
      heat,
      body: brakeCarOf(record),
      radii: { front: own.radius[0], rear: own.radius[1] },
      tyreG: steadyLimits(heat.grip).braking / G,
      from: easy < 100 ? Ms(easy / 3.6) : TEN_STOPS_RUN.from,
    };
    donors.set(key, made);
  }
  return made;
}
