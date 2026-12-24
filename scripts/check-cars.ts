// node scripts/check-cars.ts: loads the record of every car, of every drivetrain and of every gearbox, which its door
// checks as it loads (src/vehicle/define-car.ts, src/drivetrain/define-record.ts). The build runs it, because vite bundles
// the records without running them: a record the check refuses ends it here, with its id and the field's path.

import { AUTOMATIC_CARS } from '../src/data/automatic-cars.ts';
import { AWD_CARS } from '../src/data/awd-cars.ts';
import { BIKES } from '../src/data/bikes.ts';
import { CAR_LIST } from '../src/data/cars.ts';
import { CVT_CARS } from '../src/data/cvt-cars.ts';
import { DRIVE_CARS } from '../src/data/drive-cars.ts';
import { OWN_DRIVELINES } from '../src/data/drivelines.ts';
import { ELECTRIC_CARS } from '../src/data/electric-cars.ts';
import { ALL_GEARBOXES } from '../src/data/gearboxes.ts';
import { HYBRID_CARS } from '../src/data/hybrid-cars.ts';

const drivetrains = [Object.keys(DRIVE_CARS), AWD_CARS, AUTOMATIC_CARS, CVT_CARS, HYBRID_CARS, BIKES, OWN_DRIVELINES].reduce((n, list) => n + list.length, 0);
console.log(`${CAR_LIST.length + ELECTRIC_CARS.length} cars' records, ${drivetrains} of drivetrains and ${ALL_GEARBOXES.length} of gearboxes checked`);
