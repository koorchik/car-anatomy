// Less air without a throttle: the intake valves shut before the piston is down, so the charge comes in at the full
// pressure and then expands. This finds when they have to shut for a given mass of air, to compare the two ways at equal
// air. The rest of what an engine breathes with is the cycle's own input: ValveSet and Operating's two pressures.

import type { CrankDegrees, Kilograms } from '../shared/units.ts';
import { newRecord, runCycle } from './cycle.ts';
import type { ChargeState, Cylinder, Operating } from './cylinder.ts';

/** The shortest opening of the intake valves the search tries, and the latest closing: a little past BDC the air is at its most. @source combustion/early-closing-range */
export const SHORTEST_INTAKE = 40;
/** @source combustion/early-closing-range */
const LATEST = 560;
/** @source combustion/early-closing-range */
const WITHIN = 0.25;

/**
 * The closing of the intake valves, within a quarter of a degree, that traps this mass of air before the piston turns
 * back; the end of the range where none does. The opening and the lift stay. Yields after every cycle, about nine of them.
 * @source combustion/early-closing
 */
export function* earlyClosingSearch(cylinder: Cylinder, operating: Operating, air: Kilograms): Generator<void, CrankDegrees, void> {
  const trial: Operating = { ...operating, step: 1 as CrankDegrees };
  const scratch = newRecord(cylinder, trial);
  const { intake } = cylinder;
  let from: ChargeState | null = null;
  let early = intake.opens + SHORTEST_INTAKE;
  let late = Math.max(early, Math.min(intake.closes, LATEST));
  while (late - early > WITHIN) {
    const closes = ((early + late) / 2) as CrankDegrees;
    const { sums } = runCycle({ ...cylinder, intake: { ...intake, closes } }, trial, scratch, from);
    from = sums.next;
    if (sums.air < air) early = closes;
    else late = closes;
    yield;
  }
  return ((early + late) / 2) as CrankDegrees;
}

/** earlyClosingSearch run to its end. */
export function earlyClosing(cylinder: Cylinder, operating: Operating, air: Kilograms): CrankDegrees {
  const search = earlyClosingSearch(cylinder, operating, air);
  for (;;) {
    const next = search.next();
    if (next.done) return next.value;
  }
}
