// The title of a type's page, which its first text writes too (type-first-text.ts). Apart from that, whose article the page
// has in a chunk that comes after it.

import { carBodyById } from '../../data/car-bodies.ts';
import { TYRE_NAMES } from '../../data/tyre-names.ts';
import { t } from '../../i18n/t.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { carOn } from './lanes.ts';
import type { CompareState } from './state.ts';
import { esc, sizeText } from './words.ts';

/** The page's name and the line under it: whose wheel the tyre is on, and its size there. */
export const typeHeading = (type: TyreId, state: CompareState): { title: string; sub: string } => ({
  title: TYRE_NAMES[type],
  sub: [esc(carBodyById(state.car)!.name), state.axle === 0 ? t('переднє колесо') : t('заднє колесо'), sizeText(carOn(state, type).set.sizes[state.axle])].join(' · '),
});
