// Fuel sprayed into the cylinder instead of the port: it turns to vapour among the air that comes in and takes the heat for
// that from the gas, so the charge is cooler and more of it has room. Fuel sprayed into the port takes most of its heat from
// the hot port and valves, and the little it takes from the air is in Operating.intakeTemperature.
//
// Its vapour takes the same room either way once it is there, so the charge flows in as the same mixture (cycle.ts) and only
// the heat is taken here. Formulas and their status: docs/in-cylinder-model.md.

import type { CrankDegrees, JoulesPerKg } from '../shared/units.ts';

export interface Evaporation {
  /** What a kilogram of the fuel takes from the gas: its latent heat less what the walls give. */
  heat: JoulesPerKg;
  /** From the first drops of vapour to the last, evenly, by the angle of the cycle: 420 is 60° into the intake stroke. */
  opens: CrankDegrees;
  closes: CrankDegrees;
}

/**
 * When a spray that mixes with all of the air evaporates: from the middle of the intake stroke to a little after its end
 * [estimate: such injections begin about 300° before the firing TDC, and the drops live a few milliseconds].
 * @source combustion/direct-evaporation
 */
export const EVAPORATES = { opens: 450 as CrankDegrees, closes: 590 as CrankDegrees } as const;

/**
 * When it begins and ends with an intake that closes at `shut`. None of the fuel is left by then: a spray that would go on
 * past it is pressed into the time before, so an early closing meets all of its cold.
 * @source combustion/direct-evaporation
 */
export const evaporationOpens = (e: Pick<Evaporation, 'opens'>, shut: number): number => Math.min(e.opens, shut - 1);
/** @source combustion/direct-evaporation */
export const evaporationCloses = (e: Pick<Evaporation, 'closes'>, shut: number): number => Math.min(e.closes, shut);

/** The share of the fuel that evaporates between two angles. @source combustion/direct-evaporation */
export function evaporatedIn(e: Evaporation, from: number, to: number, shut: number): number {
  const opens = evaporationOpens(e, shut);
  const closes = evaporationCloses(e, shut);
  return Math.max(0, Math.min(to, closes) - Math.max(from, opens)) / (closes - opens);
}
