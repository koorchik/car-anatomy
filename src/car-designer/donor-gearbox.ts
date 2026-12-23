// Which kind of gearbox a donor takes. Apart from resolve.ts, so that the gearbox designer can say it before the visitor
// carries a box to the car (src/ui/gearbox-designer/title.ts) without loading the builder's models.

import { gearboxById } from '../data/gearboxes.ts';
import type { GearboxType } from '../gearbox-designer/design.ts';
import type { CarRecord } from '../vehicle/car.ts';

/** The gearbox kind a donor's layout takes: its own box's, or by where and how the engine sits. */
export function donorGearboxType(car: CarRecord): GearboxType {
  const own = car.gearbox ? gearboxById(car.gearbox) : undefined;
  if (own) return own.layout.kind as GearboxType;
  return car.mount.axis === 'longitudinal' && car.mount.position === 'front' && car.drive === 'rwd' ? 'layshaft' : 'transaxle';
}
