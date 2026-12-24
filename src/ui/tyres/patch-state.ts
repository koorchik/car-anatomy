// The wheel of a type's page (#/tyres/<type>): what an address asks of it. Without the brush model that draws its print
// (patch-reading.ts), so that the page's name is known before it.

import type { QueryText } from '../../shell/routes.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { allowed, DEFAULT_STATE, stateOf, type CompareState } from './state.ts';

/** The wheel of an address: one type of tyre on a dry road, whatever the road the link was made on. */
export const patchStateOf = (type: TyreId, query: QueryText): CompareState =>
  allowed({ ...stateOf(query), types: [type], surface: 'dry', differ: DEFAULT_STATE.differ });
