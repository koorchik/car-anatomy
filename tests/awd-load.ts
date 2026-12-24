// A four-wheel-drive car on the crank for the tests of its load (driveline-load, drivetrain-perf): the load of a
// driveline read from the car's AwdCar, on the longitudinal chassis or on the whole one of the suspension catalogue.
import { buildAwdDrive } from '../src/data/car-drive.ts';
import type { AwdDriveOptions } from '../src/drivetrain/awd.ts';
import { vehicleLoadSpec } from '../src/drivetrain/car-load.ts';
import { drivelineOfAwdCar, twoAxleDrive, type TwoAxleDrive } from '../src/drivetrain/driveline.ts';
import { catalogueChassis, catalogueEntry } from '../src/suspension-designer/catalogue.ts';
import { buildChassis } from '../src/suspension/chassis.ts';
import { chassisCore } from '../src/suspension/chassis-core.ts';
import type { Metres } from '../src/shared/units.ts';
import type { VehicleLoadSpec } from '../src/vehicle/vehicle-load.ts';
import type { BodyCarId } from '../src/data/ids.ts';

export const STI = 'subaru-wrx-sti-va';
export const YARIS = 'toyota-gr-yaris';
export const LC100 = 'toyota-land-cruiser-100';
/** A capacity for the DCCD's clutch in the tests, N·m: Subaru publishes none, and the car's record leaves it out. */
export const DCCD_NM = 500;

/** The car's drive built through its Driveline. */
export function awdDrive(carId: BodyCarId, o: AwdDriveOptions = {}): TwoAxleDrive {
  const { car, awd, gearbox, map } = buildAwdDrive(carId);
  return twoAxleDrive({ car, driveline: drivelineOfAwdCar(awd), gearbox, map }, o);
}

/** The load of a drive on the whole chassis (road-chassis.ts), its wheels on the suspension catalogue's axles. */
export function onWholeChassis(d: TwoAxleDrive): VehicleLoadSpec {
  const base = catalogueChassis(catalogueEntry(d.car.id)!);
  const chassis = buildChassis({ ...base, longitudinal: { ...base.longitudinal, finalDrive: d.awd.rear.finalDrive.ratio } });
  return { ...vehicleLoadSpec(d), chassis: { kind: 'road', core: { chassis: chassisCore(chassis), tyre: d.tyre, radius: Array.from(d.radius) as Metres[] } } };
}
