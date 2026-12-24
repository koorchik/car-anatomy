// A random design of the drivetrain designer (stage V9b): any donor, with some of its controls set at random within
// what the donor and the rest of the design allow. Nobody checks that it makes sense; the findings say what it costs.
// No DOM, no text.

import { DESIGN_KEYS, factoryDesign, isFlag, optionsOf, rangeOf } from './constraints.ts';
import type { DrivelineDesign, NumberKey } from './design.ts';
import { DONOR_IDS } from './donors.ts';
import { editDesign } from './edit.ts';

/** How often a control stays as the donor has it. @source drivetrains/numerics */
const KEPT = 0.4;
/** Slider steps of a number between its limits. @source drivetrains/numerics */
const STEPS = 20;

/** `random` gives numbers from 0 up to 1; `donor` keeps the car and draws the rest. */
export function randomDesign(random: () => number = Math.random, donor = DONOR_IDS[Math.floor(random() * DONOR_IDS.length)]!): DrivelineDesign {
  let d = factoryDesign(donor);
  for (const key of DESIGN_KEYS) {
    if (key === 'donor' || random() < KEPT) continue;
    const options = optionsOf(d, key);
    if (options) d = editDesign(d, { [key]: options[Math.floor(random() * options.length)] });
    else if (isFlag(key)) d = editDesign(d, { [key]: random() < 0.5 });
    else {
      const { min, max } = rangeOf(d, key as NumberKey);
      d = editDesign(d, { [key]: min + ((max - min) * Math.round(random() * STEPS)) / STEPS });
    }
  }
  return d;
}
