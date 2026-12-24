// The cars the overview shows (the whole-car plan, the cars of the overview): a car comes here only once every one of
// its systems has a real model and a sourced record. Ids are those of src/data/cars/. A pure module: the routes' tests
// read it without three.js, and the menu reads it before any section, so it holds what the menu asks about a car instead
// of loading every car's record and driveline into the main chunk and the home page.

import type { CarRecord } from '../../vehicle/car.ts';
import type { CarLink } from '../../vehicle/car-systems.ts';
import type { CarId } from '../../data/ids.ts';
import { oneOf } from '../../shared/parse.ts';
import { sectionQuery, type QueryText } from '../../shell/routes.ts';

/** What the menu reads of a car's record (src/data/cars/<id>.ts): its name, and the pages its systems lead to. */
export type OverviewCar = CarLink & Pick<CarRecord, 'name'>;

/** Copied from the records, which tests/car-systems.test.ts compares line by line. */
export const OVERVIEW_LINKS: readonly OverviewCar[] = [
  { id: 'civic-type-r-fk8', name: 'Honda Civic Type R (FK8)', engine: 'i4/civic-type-r-k20c1', gearbox: 'manual-transaxle', suspension: { front: 'macpherson', rear: 'multilink' }, drive: 'fwd', tyre: { id: 'street' } },
  { id: 'porsche-911-carrera-t-992', name: 'Porsche 911 Carrera T (992)', engine: 'b6/porsche-992-carrera-3-0', gearbox: 'manual-transaxle/porsche-911-carrera-t-992', suspension: { front: 'macpherson', rear: 'multilink' }, drive: 'rwd', tyre: { id: 'street' } },
  { id: 'porsche-718-cayman-gt4', name: 'Porsche 718 Cayman GT4', engine: 'b6/porsche-718-gt4-4-0-pdk', gearbox: 'dct/porsche-718-cayman-gt4', suspension: { front: 'macpherson', rear: 'macpherson' }, drive: 'rwd', tyre: { id: 'semi' } },
  { id: 'bmw-m3-e30', name: 'BMW M3 (E30)', engine: 'i4/bmw-m3-e30-s14', gearbox: 'manual-rwd', suspension: { front: 'macpherson', rear: 'semi-trailing' }, drive: 'rwd', tyre: { id: 'classic' } },
  { id: 'subaru-wrx-sti-va', name: 'Subaru WRX STI', engine: 'b4', gearbox: 'subaru-ty856', suspension: { front: 'macpherson', rear: 'double-wishbone' }, drive: 'awd', tyre: { id: 'street' } },
];

export const OVERVIEW_CARS: readonly CarId[] = OVERVIEW_LINKS.map((car) => car.id);

/**
 * Overview cars that are not cars of the oil page yet, so the car lap cannot play them (lap-cars.ts). Here, in the
 * shell's chunk, so the menu knows which cars have a lap without the chassis data.
 */
export const NOT_ON_OIL_PAGE: readonly CarId[] = ['bmw-m3-e30'];

/**
 * Overview cars the car's load cannot drive (drivable() of src/vehicle/drivable.ts), so they have neither the lift nor the
 * drive. None now; tests/car-modes.test.ts asks the cars' drivelines, which the menu leaves out.
 */
export const NOT_DRIVABLE: readonly CarId[] = [];

/** What `#/car` and an address with a car the overview does not show open. */
export const DEFAULT_CAR = OVERVIEW_CARS[0]!;

/** The car an overview address asks for: its first word, if the overview shows that car. */
export const overviewCarId = (path: readonly string[]): CarId => oneOf(OVERVIEW_CARS, path[0]) ?? DEFAULT_CAR;

/** Whether an address of the car builder is a build's drive (#/car/designer/<code>?m=drive): the overview page shows it
 *  (drive-mode.ts), not the builder (host.ts). */
export const isDriveRoute = (route: { page: string; query: QueryText }): boolean =>
  route.page === 'designer' && sectionQuery('car', route.query).m === 'drive';

/**
 * Whether the car goes on the lift (`?m=lift`, stage C2): the site has a driveline for it that the car's load can drive,
 * with one driven axle or both (the WRX STI's four wheels, stage V3a1).
 */
export const hasLift = (carId: CarId): boolean => OVERVIEW_CARS.includes(carId) && !NOT_DRIVABLE.includes(carId);

/** Whether the drive (`?m=drive`, stage C6a) takes the car as made: the same load, on the road. */
export const hasDrive = hasLift;
