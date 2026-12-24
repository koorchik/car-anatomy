// The cards of the parts a whole car is put together from: the engine's, the gearbox's of every kind the overview's cars
// have, the separate rear axle's and the four-wheel drive's (the suspension's come with its models). The sections that own
// them register them on their own pages; a visitor who opens a car first has not been there, and a part of the system in
// focus without its card is passed over by a click, which then named the ghost of the body in front of it.
//
// Loaded by src/ui/car/model-parts.ts, after its English.

import { AWD_PARTS } from '../gearbox/awd-parts.ts';
import { DIFF_AXLE_PARTS } from '../gearbox/axle-parts.ts';
import { DCT_PARTS } from '../gearbox/dct-parts.ts';
import { GEARBOX_PARTS } from '../gearbox/parts.ts';
import { PARTS } from '../parts-info.ts';
import { registerParts } from '../parts-registry.ts';

for (const parts of [PARTS, GEARBOX_PARTS, DIFF_AXLE_PARTS, DCT_PARTS, AWD_PARTS]) registerParts(parts);
