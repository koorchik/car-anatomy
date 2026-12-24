// Whether the tyres of a build still clear the arches of its donor. The arches are the ones the 3D cuts (body-shell.ts):
// round what the factory wheel sweeps over the bump and the whole lock (WheelSweep), and a little clear of it. The 3D
// cuts them anew for whatever wheel a build has, so only this says that a real body would need the same. Sideways the
// body ends at the width its maker gives; what a factory tyre stands out past that by the records' own figures is as made.

import { CHASSIS_CARS } from '../data/chassis.ts';
import { Metres, Millimetres, mToMm } from '../shared/units.ts';
import { carChassis } from '../suspension/car-chassis.ts';
import type { CarRecord } from '../vehicle/car.ts';
import { ARCH_CLEARANCE_M } from '../vehicle/wheel-arch.ts';

export interface ArchTrouble {
  readonly axle: 'front' | 'rear';
  /** `inside`: into the well or round the arch, on the bump or at full lock; `outside`: past the body's side. */
  readonly where: 'inside' | 'outside';
  readonly by: Millimetres;
}

/** What each wheel takes round it, m: from its axle's line, from the car's middle, and out to its side. */
type Room = Record<'front' | 'rear', { reach: number; inner: number; outer: number }>;

function roomOf(car: CarRecord): Room | null {
  const chassis = CHASSIS_CARS[car.id];
  if (!chassis) return null;
  try {
    const { front, rear } = carChassis(car, chassis, {}, { typicalJoints: true });
    const at = ({ sweep, wheel }: typeof front, trackM: number) => ({ reach: sweep.reachM, inner: sweep.innerY, outer: (trackM + wheel.tyreWidthM) / 2 });
    return { front: at(front, car.body.trackFrontM), rear: at(rear, car.body.trackRearM) };
  } catch {
    // A wheel so far from the car's own that its suspension does not stand on it has no arch to speak of.
    return null;
  }
}

/** Less than this is within what the records round to. @source vehicle/wheel-arch */
const TELLING_MM = 3;

/** The worst of each axle of the donor on these tyres; empty where they clear, or are the donor's own. */
export function archTrouble(donor: CarRecord, tyre: CarRecord['tyre']): readonly ArchTrouble[] {
  if (tyre.size === donor.tyre.size && tyre.sizeRear === donor.tyre.sizeRear) return [];
  const made = roomOf(donor);
  const now = roomOf({ ...donor, tyre });
  if (!made || !now) return [];
  const side = (donor.dimensions?.widthM ?? Infinity) / 2;
  return (['front', 'rear'] as const).flatMap((axle): ArchTrouble[] => {
    const [was, is] = [made[axle], now[axle]];
    const inside = Math.max(is.reach - was.reach, was.inner - is.inner) - ARCH_CLEARANCE_M;
    const outside = is.outer - Math.max(side, was.outer);
    const by = Millimetres(Math.round(mToMm(Metres(Math.max(inside, outside)))));
    return by >= TELLING_MM ? [{ axle, where: inside > outside ? 'inside' : 'outside', by }] : [];
  });
}
