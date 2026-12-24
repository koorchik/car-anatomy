// A divided diesel: the fuel goes into a small chamber beside the cylinder, lights there, and the fire comes out through a
// narrow passage to the rest of the air. The gas of this model stays one, so neither the chamber nor the flow through the
// passage is computed; two things of the cycle change:
//
//   the walls: the gas rushes round a hot chamber with more wall for its volume, and gives them more heat;
//   the fire: most of the fuel burns only when it has come out into the cylinder, so all of it takes longer.
//
// What the passage itself throttles away is left out: those who measured such engines found it the least of the three, and
// about the same at any load (SAE 790039, SAE 851686). Formulas and their status: docs/in-cylinder-model.md.

/**
 * Heat to the walls over a direct-injection diesel's. The factor on the coefficient is (1 + b), with b of 0.25 to 0.35 for a
 * pre-chamber and 0 to 0.03 for a flat piston (Sitkei and Ramanaiah, as MECCA prints them): 1.30 over 1.015.
 * @source combustion/divided-chamber
 */
export const DIVIDED_WALLS = 1.28;

/**
 * How much longer the vapour takes to burn [fitted: with it a boosted four of two litres at 22 : 1 turns 11 % less of its
 * fuel into work at a high load, the mean of 2000 to 4000 rpm, than the same engine with direct injection at 18.5 : 1, each
 * with its own start; SAE 851213 measured 10 to 15 %].
 * @source combustion/divided-chamber
 */
export const DIVIDED_BURNING = 3;
