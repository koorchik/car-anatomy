// A pre-chamber: a thimble round the plug with a few holes and a little fuel of its own. What is lit in it shoots out of the
// holes as jets of hot gas (so small a hole puts the flame itself out), and each of them lights the charge where it goes.
// Neither the burn inside it nor the flight of the jets is computed; three things of the burn change:
//
//   the front: JETS flames that hold the volume of one have ∛JETS times its front;
//   the turbulence: the jets bring their own, so the young flames feel most of the charge's at once and not only the small eddies;
//   the start: the pre-chamber burns first, and slower the richer its own fuel makes it (jetDelay).
//
// Held against the one measured pair of burns we could read, MAHLE's patent US 8857405, figures 9B and 9C: a spark plug and a
// pre-chamber in one engine at 1500 rpm and 3.3 bar. What is matched is the pre-chamber's burn over the plug's, for the
// engine itself burns slower than ours. Formulas and their status: docs/in-cylinder-model.md.

import type { CrankDegrees } from '../shared/units.ts';

/** Holes, and jets out of them, as the patent draws them. @source combustion/prechamber */
export const JETS = 6;

/** The front of so many flames over that of the one flame with their volume. @source combustion/prechamber */
export const JET_FRONT = Math.cbrt(JETS);

/** Share of the charge's turbulence the young flames feel at once [fitted]. @source combustion/prechamber */
export const JET_STIR = 0.85;

/** Where the burn of a mixture this lean or leaner starts almost at once, and what a richer one adds, degrees per unit of λ [fitted]. @source combustion/prechamber */
const PROMPT_LAMBDA = 1.4;
/** @source combustion/prechamber */
const PROMPT_DEG = 1.5;
/** @source combustion/prechamber */
const RICHER_DEG = 17;

/**
 * From the spark in the pre-chamber to the jets in the cylinder. Its own fuel comes on top of the mixture pressed into it:
 * with a lean one it burns best, with an ordinary one it is too rich.
 * @source combustion/prechamber
 */
export const jetDelay = (lambda: number): CrankDegrees => Math.max(0, PROMPT_DEG + RICHER_DEG * (PROMPT_LAMBDA - lambda)) as CrankDegrees;
