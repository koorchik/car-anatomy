// The one way a panel changes a design (stage V9a): the change, then what follows from it. Another donor starts from
// that car as made; everything else is resolveDriveline's to settle. No DOM, no text.

import { factoryDesign, resolveDriveline } from './constraints.ts';
import type { DrivelineDesign } from './design.ts';

export function editDesign(d: DrivelineDesign, patch: Partial<DrivelineDesign>): DrivelineDesign {
  if (patch.donor !== undefined && patch.donor !== d.donor) return resolveDriveline({ ...factoryDesign(patch.donor), ...patch });
  return resolveDriveline({ ...d, ...patch });
}
