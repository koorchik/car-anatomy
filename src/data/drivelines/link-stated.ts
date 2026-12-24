// The sources and the unverified fields of a driveline, from the register (docs/sources.md). The program that writes them
// takes a field named `link` for an address and passes over all that lies in it, so what the register says of the
// link between the axles stands here once more; tests/driveline.test.ts holds it to the register.

import { statedOf, type Stated } from '../../shared/stated.ts';
import { STATED } from '../stated/drivelines.ts';
import type { BodyCarId } from '../ids.ts';

export const LINK_UNVERIFIED: Readonly<Partial<Record<BodyCarId, readonly string[]>>> = {
  'porsche-911-carrera-4-992': ['link.coupling.maxNm', 'link.coupling.lagS', 'link.coupling.control', 'link.overspeed'],
  'audi-q5-fy': ['link.coupling.lagS', 'link.coupling.decouple'],
  'ford-focus-rs-mk3': ['link.centre.frontShare'],
  'porsche-macan-95b': ['link.coupling.maxNm', 'link.coupling.lagS', 'link.coupling.control', 'link.coupling.letGo', 'link.overspeed'],
};

export function statedDriveline(car: BodyCarId): Stated {
  const stated = statedOf(STATED, car);
  return { ...stated, unverified: [...new Set([...(LINK_UNVERIFIED[car] ?? []), ...stated.unverified])] };
}
