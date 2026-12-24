// Which cars the site can put on an engine's crank and drive: the lift and the drive of the car overview ask it
// (src/ui/car/overview-cars.ts, stage V3a1). The question is the car's driveline, whichever record of the site holds it
// (src/data/drivelines.ts reads a DriveCar and an AwdCar alike), and not how many axles it turns: VehicleLoad takes one
// driven axle or both (car-load.ts). The menu asks a list instead (NOT_DRIVABLE there), which the tests hold to this.

import type { Driveline } from '../drivetrain/driveline-record.ts';

/** Whether the car's load can be built: it has a driveline, and a gearbox behind an engine. */
export const drivable = (d: Driveline | undefined): boolean => !!d && 'gearbox' in d.power;
