// Which cars the site can put on an engine's crank and drive: the lift and the drive of the car overview ask it
// (src/ui/car/overview-cars.ts, stage V3a1). The question is the car's driveline, whichever record of the site holds it
// (src/data/drivelines.ts reads a DriveCar and an AwdCar alike), and not how many axles it turns: VehicleLoad takes one
// driven axle or both (car-load.ts). Pure, over plain data: the menu's chunk loads it.

import type { DrivenAxle, Driveline } from '../drivetrain/driveline-record.ts';

/** A clutch for each wheel, whose control nothing in the load steps yet: vehicleLoadSpec refuses such a car. */
const vectoring = (axle: DrivenAxle | null): boolean => axle?.device.kind === 'twin-clutch' || axle?.device.kind === 'superposition';

/** Whether the car's load can be built: it has a driveline, a gearbox behind an engine, and no axle the load refuses. */
export const drivable = (d: Driveline | undefined): boolean => !!d && 'gearbox' in d.power && !vectoring(d.front) && !vectoring(d.rear);
