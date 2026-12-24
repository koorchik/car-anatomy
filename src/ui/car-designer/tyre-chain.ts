// What the last change of the build's tyres does, by the chain of effects of the tyres section: the patch, the friction,
// the car. Both runs of the chain are the build's own car, before the change and after it, on a dry road, in the bend
// the comparison of tyres drives; so the chain tells the tyres apart and nothing else of the build.

import { factoryBuild, type CarBuild } from '../../car-designer/build.ts';
import type { CarPerformance } from '../../car-designer/evaluate.ts';
import { onAxles } from '../../car-designer/driveline.ts';
import { axleDims, tyreRecord, tyresOf } from '../../car-designer/tyres.ts';
import { Celsius, kmhToMps, Millimetres } from '../../shared/units.ts';
import { gripChassisFor } from '../../suspension/lap.ts';
import { chainOf, type Chain, type ChainRun } from '../../tyres/chain.ts';
import { newTread } from '../../tyres/shod.ts';
import type { CarRecord } from '../../vehicle/car.ts';
import { TYRES } from '../../vehicle/vehicle.ts';
import { BEND } from '../tyres/compare.ts';
import { TELLING_KMH } from '../tyres/state.ts';

/** The usual temperature of the tests on a dry road, and no water. */
const ROAD = { surface: 'dry', temperature: Celsius(20), water: Millimetres(0) } as const;

/** What a build puts on its axles, front and rear: a link's own words turn round with the axles the build drives. */
function shoesOf(donor: CarRecord, { driveline, tyre }: CarBuild) {
  const base = onAxles(donor, driveline);
  const { id, bar } = tyresOf(base, tyre);
  return { id, bar, sizes: axleDims(tyreRecord(base, tyre)) };
}

/** The chain from the tyres of `before`, by default the donor's as made, to the build's; null where they are the same,
 *  or where `before` is another car. */
export function tyreChain({ car, donor, build }: Pick<CarPerformance, 'car' | 'donor' | 'build'>, before: CarBuild = factoryBuild(donor.id)): Chain | null {
  if (before.donor !== build.donor) return null;
  const [was, now] = [shoesOf(donor, before), shoesOf(donor, build)];
  if (JSON.stringify(was) === JSON.stringify(now)) return null;
  const run = ({ id, bar, sizes }: typeof was): ChainRun => ({
    car: {
      // The car on its maker's sizes, whatever the build puts on: the zero of every rule of the size.
      chassis: gripChassisFor({ ...car, tyre: { ...donor.tyre, id } }, TYRES[id], donor),
      factory: axleDims(donor.tyre),
      set: { type: id, sizes, pressure: bar[0], rearPressure: bar[1], tread: newTread(id) },
    },
    road: ROAD, bend: BEND.radius, speed: kmhToMps(TELLING_KMH.dry),
  });
  return chainOf(run(was), run(now));
}
