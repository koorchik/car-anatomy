// A four-wheel-drive car's driveline without its body (stage K16b), as the four-wheel-drive page and the car overview
// show it: LightTrain (src/scene/driveline/light-train.ts) read from an AWD record, with this page's cards. In a car
// (`inCar`, stage C8b) it draws only the centre unit behind the gearbox's case, the propshaft from the point the car
// gives, and the rear axle's final drive.

import type { AwdCar } from '../../drivetrain/awd-car.ts';
import { drivelineOfAwdCar } from '../../drivetrain/driveline-record.ts';
import type { AwdAngles, AwdGround, CentreMode } from '../../drivetrain/awd-rig.ts';
import type { Range } from '../../drivetrain/awd.ts';
import type { CarRecord, Vec3 } from '../../vehicle/car.ts';
import { LightTrain } from '../driveline/light-train.ts';
import type { SceneModel } from '../model-types.ts';
import type { MeshQuality } from './gear-mesh.ts';

export { CENTRE_AHEAD_MM } from '../driveline/train.ts';

export interface AwdFrame {
  angles: AwdAngles;
  mode: CentreMode;
  /** The driver's lock is closed and holding. */
  locked: boolean;
  /** The coupling's capacity as a share of its most, 0–1. */
  coupling: number;
  range: Range;
  grounds: readonly AwdGround[];
  /** Share of the most torque each halfshaft (FL, FR, RL, RR) and each axle's shaft carry, 0–1. */
  glowWheels: readonly number[];
  glowFront: number;
  glowRear: number;
}

export interface AwdModelOptions {
  quality?: MeshQuality;
  /** In a car: the centre unit and the propshaft's points, from the centre unit to the rear pinion's flange. */
  inCar?: { points: readonly Vec3[] };
}

export class AwdModel extends LightTrain implements SceneModel<AwdFrame> {
  constructor(car: CarRecord, awd: AwdCar, options: AwdModelOptions = {}) {
    super(car, drivelineOfAwdCar(awd), { ...options, prefix: 'gbx-awd-' });
  }
}
