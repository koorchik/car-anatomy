// The automatic page's car, a chunk of its own: the GR Supra on its 8HP51 as AutomaticLoad's plain data. The engine's
// torque map comes from the designer's model (designer/torque-map.ts), whose words load with it (the 'presets'
// dictionary), as for the labs.

import { buildAutomaticDrive } from '../../../data/car-drive.ts';
import { AUTOMATIC_CAR_ID } from '../../../data/converter-lab-input.ts';
import { automaticLoadSpec, type AutomaticDrive } from '../../../drivetrain/automatic-car.ts';
import type { AutomaticLoadSpec } from '../../../vehicle/automatic-load.ts';

export function automaticCar(): { ad: AutomaticDrive; spec: AutomaticLoadSpec } {
  const ad = buildAutomaticDrive(AUTOMATIC_CAR_ID);
  return { ad, spec: automaticLoadSpec(ad) };
}
