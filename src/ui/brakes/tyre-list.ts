// Which tyres the pages of the brakes offer. Apart from setup.ts, which brings the whole model of the brakes a visitor
// builds: the page of the stopping distance needs the list alone.

import { TYRE_IDS, type TyreId } from '../../vehicle/vehicle.ts';

/** The tyres a page offers: the shared ones, and its own car's when they are of another kind. */
export const tyresOf = (own: TyreId): readonly TyreId[] => (TYRE_IDS.includes(own) ? TYRE_IDS : [own, ...TYRE_IDS]);
