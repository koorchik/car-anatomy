// The one door from a car's file (src/data/cars/<id>.ts, src/data/electric-cars/<id>.ts) to its typed record. The file
// is written with plain numbers, whose fields' names say the unit (massKg: 1410), and defineCar names the units after it
// has checked what a type cannot see. A record with a wrong number throws as its module loads, with the car's id and the
// field's path, so the tests and scripts/check-cars.ts, a step of the build, stop on it. It runs once a page, never in a
// frame.

import type { CarBody, CarRecord, ElectricCar } from './car.ts';
import { parseTyreSize } from './tyre-size.ts';
import type { Plain } from '../shared/units.ts';

/** Ranges no road car leaves, m, wide enough for a microcar and a lorry's cab: they catch millimetres and a slipped digit.
 *  @source vehicle/record-check */
const WHEELBASE_M = [1.5, 4.5] as const;
/** @source vehicle/record-check */
const TRACK_M = [1, 2.2] as const;

/** Numbers that may be zero or negative: places in the car, and the middle term of a coast-down, which the fit is free to
 *  bend either way. The other two may not: without c the car would have no top speed. */
const SIGNED = /^(packaging\.|body\.seat\.|dimensions\.profile\.|roadLoad\.b$)/;

/** Whether the path names a field the record has: each step a key of what the one before gives. */
function has(record: object, path: string): boolean {
  let at: unknown = record;
  for (const key of path.split('.')) {
    if (typeof at !== 'object' || at === null || !Object.hasOwn(at, key)) return false;
    at = (at as Record<string, unknown>)[key];
  }
  return true;
}

function checked<C extends CarBody>(written: Plain<C>): C {
  // The mapped type of a type parameter hides its fields; what every car has is read through its body's.
  const car = written as unknown as Plain<CarBody>;
  const fail = (path: string, what: string): never => {
    throw new Error(`${car.id}: ${path} ${what}`);
  };
  const walk = (value: unknown, path: string): void => {
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) fail(path, `is ${value}, not a finite number`);
      if (value <= 0 && !SIGNED.test(path)) fail(path, `is ${value}, not a positive number`);
    } else if (typeof value === 'object' && value !== null) {
      for (const [key, inner] of Object.entries(value)) walk(inner, path ? `${path}.${key}` : key);
    }
  };
  walk(car, '');
  const within = (path: string, value: number, [lo, hi]: readonly [number, number]): void => {
    if (value < lo || value > hi) fail(path, `is ${value} m, outside ${lo}-${hi} m`);
  };
  within('body.wheelbaseM', car.body.wheelbaseM, WHEELBASE_M);
  within('body.trackFrontM', car.body.trackFrontM, TRACK_M);
  within('body.trackRearM', car.body.trackRearM, TRACK_M);
  if (car.body.frontShare >= 1) fail('body.frontShare', `is ${car.body.frontShare}, a share of the weight`);
  for (const key of ['size', 'sizeRear'] as const) {
    const size = car.tyre[key];
    if (size !== undefined) {
      try {
        parseTyreSize(size);
      } catch {
        fail(`tyre.${key}`, `is '${size}', not a tyre size`);
      }
    }
  }
  for (const path of car.unverified) if (!has(car, path)) fail(`unverified '${path}'`, 'names no field of the record');
  return written as unknown as C;
}

/** A car with an engine, src/data/cars/<id>.ts. */
export const defineCar = (written: Plain<CarRecord>): CarRecord => checked<CarRecord>(written);

/** A car with motors on its axles, src/data/electric-cars/<id>.ts. */
export const defineElectricCar = (written: Plain<ElectricCar>): ElectricCar => checked<ElectricCar>(written);
