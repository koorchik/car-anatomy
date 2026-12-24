// What traction control needs of a car (traction.ts), from its records: the driven axles, and how hard the brake may hold a
// spinning wheel there, which the device between the wheels decides (brakeControlSpec of src/drivetrain/control/brakes.ts).
// Main thread: it derives, and the plain data it gives goes to either thread. No DOM, no t().

import { brakeControlSpec } from '../drivetrain/control/brakes.ts';
import type { AxleDevice, BrakeControlDef } from '../drivetrain/driveline-record.ts';
import { biasRatio } from '../drivetrain/limit-grade.ts';
import type { CarRecord } from '../vehicle/car.ts';
import type { TractionSpec } from './traction.ts';

/** How an axle's device passes a braked wheel's torque on to the other one. */
function passes(device: AxleDevice): Pick<BrakeControlDef, 'bias' | 'preloadNm'> {
  switch (device.kind) {
    // A clutch for each wheel is no differential: the brake of one gives the other nothing.
    case 'twin-clutch':
      return { bias: Number.POSITIVE_INFINITY };
    // Open gears with something beside them that the brake does not lean on.
    case 'superposition':
    case 'viscous':
      return {};
    case 'open':
    case 'plate':
    case 'helical':
    case 'torsen':
    case 'coupling':
    case 'locked':
      return { bias: biasRatio(device), ...('preloadNm' in device && device.preloadNm ? { preloadNm: device.preloadNm } : {}) };
  }
}

/** The car's traction control; `devices` are what stands between the wheels of its driven axles, null for an axle that is not driven. */
export function tractionSpecOf(car: CarRecord, devices: { front: AxleDevice | null; rear: AxleDevice | null }): TractionSpec {
  const axle = (device: AxleDevice | null, drive: 'fwd' | 'rwd') => (device ? brakeControlSpec({ ...car, drive }, { edl: true, vectoring: false, ...passes(device) }).axles : []);
  return { axles: [...axle(devices.front, 'fwd'), ...axle(devices.rear, 'rwd')] };
}
