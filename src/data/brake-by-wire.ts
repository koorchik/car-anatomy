// The by-wire pedal the blended page shows beside its car's own (docs/research/brakes.md §7): the foot presses a spring,
// a pump and its accumulator make the pressure, and a failure opens the straight way from the foot to the wheels, as
// Toyota describes the Prius. No maker gives the figures, so these are estimates for no car in particular: a pedal that
// asks for 30 bar at 100 N and gives way by 25 mm for it, and a pump that holds 160 bar.

import type { Booster } from '../brakes/spec.ts';
import { Pa } from '../brakes/units.ts';

export const BY_WIRE_PEDAL: Extract<Booster, { kind: 'by-wire' }> = { kind: 'by-wire', paPerN: Pa(3e4), maxPa: Pa(1.6e7), simulatorNPerM: 4000 };
