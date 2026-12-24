// The maker's name of each gearbox page's own gearbox, the same in every language. A link from another section (the
// gearbox row of an engine article) names the gearbox from here, without loading the gearbox data and its text; the
// page's record takes its name from here too, so the two cannot differ. One line per page and per variant.

import { keysOf } from '../shared/keys.ts';
import type { CarRecord } from '../vehicle/car.ts';
import type { GearboxId } from './ids.ts';

const PAGE_NAMES = {
  'manual-rwd': 'Getrag 265/5',
  'manual-rwd/bmw-m3-e46': 'Getrag S6S420G',
  'manual-transaxle': 'Honda 6MT',
  'manual-transaxle/porsche-911-carrera-t-992': 'Porsche 7MT',
  'manual-transaxle/luaz-969m': 'LuAZ 4MT',
  'manual-transaxle/ford-focus-rs-mk3': 'Ford MMT6',
  automatic: 'ZF 8HP51',
  'power-split': 'Toyota P410',
  cvt: 'Subaru Lineartronic TR580',
  sequential: 'Honda 4MT',
  dct: 'Porsche PDK (8)',
  'dct/vw-dq250-golf-gtd': 'VW DSG DQ250',
  'dct/porsche-718-cayman-gt4': 'Porsche PDK (7)',
} as const satisfies Partial<Record<GearboxId, string>>;
/** The page of each gearbox by its id; a stranger's gives undefined. */
export const GEARBOX_PAGE_NAMES: Readonly<Partial<Record<string, string>>> = PAGE_NAMES;

/**
 * The gearbox page a link from the car leads to: the record's, or for a four-wheel-drive car, whose record leaves
 * `gearbox` null for the overview and the car builder, the variant with the car's own id. Null when no page shows its box.
 */
export const gearboxPageOf = (car: Pick<CarRecord, 'id' | 'gearbox'>): GearboxId | null =>
  car.gearbox ?? keysOf(PAGE_NAMES).find((id) => id.endsWith(`/${car.id}`)) ?? null;
