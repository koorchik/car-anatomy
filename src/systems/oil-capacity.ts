// How much oil an engine holds when nobody says, from its displacement and sump. Shared by the engine side
// (systemsOf, for specs built by hand) and the designer, which cannot be imported from src/engine.

import type { SumpKind } from '../engine/systems-spec.ts';
import type { Litres } from '../shared/units.ts';

/**
 * Oil capacity with the filter, litres, fitted to the sourced capacities of the catalogue (tests/oil-capacity.test.ts),
 * which scatter by a fifth (rms) about it: 3.1·Vd^0.5 for a wet sump, more for the dry kinds, whose tank or extra
 * stages hold oil too. A car diesel holds 15 % more, for its oil carries soot (estimate). A working engine's diesel
 * grows faster than its displacement, 0.9·Vd^1.47, because it goes far longer between changes: that line passes
 * through the Cummins B 5.9 (11.4 L) and the OM 471 12.8 (39 L) and meets the other at about four litres.
 * @source lubrication/oil-capacity
 */
export function derivedOilL(litres: number, sump: SumpKind, diesel = false): number {
  const vd = Math.max(0, litres);
  const petrol = Math.max(0.6, 3.1 * Math.sqrt(vd));
  const wet = diesel ? Math.max(1.15 * petrol, 0.9 * vd ** 1.47) : petrol;
  const factor = sump === 'dry' ? 1.25 : sump === 'integrated-dry' ? 1.3 : 1;
  return Math.round(wet * factor * 10) / 10;
}

/** Oil that stays in the filter, the galleries and the cooler while the engine runs, from its displacement (estimate). @source lubrication/oil-kept */
export const fixedOilL = (displacement: Litres): Litres => (0.05 + 0.12 * Math.max(0, displacement)) as Litres;
