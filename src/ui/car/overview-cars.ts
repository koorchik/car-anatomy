// The cars the overview shows (the whole-car plan, the cars of the overview): a car comes here only once every one of
// its systems has a real model and a sourced record. Ids are those of src/data/cars/. A pure module: the routes' tests
// read it without three.js.

import { drivelineById } from '../../data/drivelines.ts';
import { drivable } from '../../vehicle/drivable.ts';

export const OVERVIEW_CARS: readonly string[] = ['civic-type-r-fk8', 'porsche-911-carrera-t-992', 'porsche-718-cayman-gt4', 'bmw-m3-e30', 'subaru-wrx-sti-va'];

/**
 * Overview cars that are not cars of the oil page yet, so the car lap cannot play them (lap-cars.ts). Here, in the
 * shell's chunk, so the menu knows which cars have a lap without the chassis data.
 */
export const NOT_ON_OIL_PAGE: readonly string[] = ['bmw-m3-e30'];

/** What `#/car` and an address with a car the overview does not show open. */
export const DEFAULT_CAR = OVERVIEW_CARS[0]!;

/** The car an overview address asks for: its first word, if the overview shows that car. */
export const overviewCarId = (path: readonly string[]): string => (path[0] && OVERVIEW_CARS.includes(path[0]) ? path[0] : DEFAULT_CAR);

/** Whether an address of the car builder is a build's drive (#/car/designer/<code>?m=drive): the overview page shows it
 *  (drive-mode.ts), not the builder (host.ts). */
export const isDriveRoute = (route: { page: string; query: Readonly<Record<string, string | undefined>> }): boolean =>
  route.page === 'designer' && route.query.m === 'drive';

/**
 * Whether the car goes on the lift (`?m=lift`, stage C2): the site has a driveline for it that the car's load can drive,
 * with one driven axle or both (the WRX STI's four wheels, stage V3a1).
 */
export const hasLift = (carId: string): boolean => drivable(drivelineById(carId));

/** Whether the drive (`?m=drive`, stage C6a) takes the car as made: the same load, on the road. */
export const hasDrive = hasLift;
