// Which way the engine lies in a design, and the design with it turned the other way (stage W9). The engine never moves
// in its car (constraints.ts), so turning it means another car: the donor whose engine lies so and whose own drive is
// the nearest to the design's. The drive behind the gearbox goes along, every field that said something in the design;
// what the new donor cannot have resolveDriveline settles. No DOM, no text.

import type { AxleName } from '../../drivetrain/awd-car.ts';
import type { CarRecord } from '../../vehicle/car.ts';
import { applies, DESIGN_KEYS, factoryDesign, resolveDriveline } from './constraints.ts';
import type { DesignKey, DrivelineDesign } from './design.ts';
import { DONOR_IDS, donorOf } from './donors.ts';

export type EngineAxis = CarRecord['mount']['axis'];
/** Along the car, then across it. */
export const ENGINE_AXES: readonly EngineAxis[] = ['longitudinal', 'transverse'];

const axisOf = (donorId: string): EngineAxis | null => {
  const donor = donorOf(donorId);
  return donor.kind === 'engine' ? donor.car.mount.axis : null;
};

/** How the engine lies in the design's car; null for a car with motors. */
export const engineAxisOf = (d: DrivelineDesign): EngineAxis | null => axisOf(d.donor);

/** How near a donor's own drive is to the design's, the more the nearer. */
function nearness(d: DrivelineDesign, own: DrivelineDesign): number {
  if (d.driven !== 'both') {
    if (own.driven === d.driven) return 3;
    // A car whose other axle only hangs on a coupling is this one with that axle left off.
    if (own.driven === 'both') return own.cls === 'coupling' && own.primary === d.driven ? 2 : 0;
    return 1;
  }
  if (own.driven !== 'both') return 0;
  if (own.cls !== d.cls) return 1;
  return 2 + (applies(d, 'primary') && own.primary === d.primary ? 2 : 0) + (applies(d, 'centreDevice') && own.centreDevice === d.centreDevice ? 1 : 0);
}

/** What stays with the car when the drive moves to another one. */
const OF_THE_CAR: ReadonlySet<DesignKey> = new Set<DesignKey>(['donor', 'cgHeightM']);

/** The design in the nearest car whose engine lies `axis`; itself where it lies so already or there is no engine to turn. */
export function turnEngine(d: DrivelineDesign, axis: EngineAxis): DrivelineDesign {
  const now = engineAxisOf(d);
  if (now === null || now === axis) return d;
  let to = '';
  let best = -1;
  for (const id of DONOR_IDS) {
    if (axisOf(id) !== axis) continue;
    const near = nearness(d, factoryDesign(id));
    if (near > best) [to, best] = [id, near];
  }
  const drive = Object.fromEntries(DESIGN_KEYS.filter((k) => !OF_THE_CAR.has(k) && applies(d, k)).map((k) => [k, d[k]]));
  return resolveDriveline({ ...factoryDesign(to), ...drive, donor: to });
}

/** The axle that had to become the driven or the first one when the engine was turned from `was`; null: the drive kept its own. */
export function forcedAxle(was: DrivelineDesign, now: DrivelineDesign): { axle: AxleName; as: 'driven' | 'primary' } | null {
  if (was.driven !== 'both') return now.driven !== was.driven && now.driven !== 'both' ? { axle: now.driven, as: 'driven' } : null;
  return applies(was, 'primary') && now.primary !== was.primary ? { axle: now.primary, as: 'primary' } : null;
}
