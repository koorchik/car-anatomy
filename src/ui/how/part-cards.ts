// The cards of the parts inside the route's car: its engine, gearbox, propshaft and final drive explain themselves with
// the words of their own sections, which register them only when a visitor opens those pages. Without them a click on the
// piston of step 2 would find no card and name the body behind it. Comes after the 3D (page.ts), as a click does.

import { registerParts } from '../../scene/parts-registry.ts';
import { PARTS } from '../../scene/parts-info.ts';
import { DIFF_AXLE_PARTS } from '../../scene/gearbox/axle-parts.ts';
import { GEARBOX_PARTS } from '../../scene/gearbox/parts.ts';

registerParts(PARTS);
registerParts(GEARBOX_PARTS);
registerParts(DIFF_AXLE_PARTS);
