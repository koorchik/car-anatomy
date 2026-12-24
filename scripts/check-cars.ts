// node scripts/check-cars.ts: loads every car's record, which defineCar (src/vehicle/define-car.ts) checks as it loads.
// The build runs it, because vite bundles the records without running them: a record the check refuses ends it here,
// with the car's id and the field's path.

import { CAR_LIST } from '../src/data/cars.ts';
import { ELECTRIC_CARS } from '../src/data/electric-cars.ts';

console.log(`${CAR_LIST.length + ELECTRIC_CARS.length} cars' records checked`);
