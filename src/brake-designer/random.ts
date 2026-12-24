// A random design of the brake designer: any donor, with some of its controls set at random within what the rim and the
// rest of the brakes allow. Nobody checks that it makes sense; the findings say what it costs. No DOM, no text.

import { choicesOf, isNumericKey, paramRange } from './constraints.ts';
import { controlsFor } from './controls.ts';
import { donorIds, factoryBrakes } from './defaults.ts';
import type { BrakeDesign } from './design.ts';
import { editBrakes } from './edit.ts';

/** How often a control stays as the donor has it. */
const KEPT = 0.6;
/** Slider steps of a number between its limits. */
const STEPS = 20;

const one = <T>(random: () => number, list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(random() * list.length))]!;

/** `random` gives numbers from 0 up to 1; `car` keeps the donor and draws the rest. */
export function randomBrakes(random: () => number = Math.random, car = one(random, donorIds())): BrakeDesign {
  let d = factoryBrakes(car);
  // The kinds first: what else there is to set follows from them.
  for (const key of ['brakeF', 'brakeR'] as const) if (random() > KEPT) d = editBrakes(d, { [key]: one(random, choicesOf(d, key)) });
  for (const { key, kind } of controlsFor(d)) {
    if (key === 'brakeF' || key === 'brakeR' || random() < KEPT) continue;
    if (kind === 'toggle') d = editBrakes(d, { [key]: random() < 0.5 });
    else if (kind === 'choice') d = editBrakes(d, { [key]: one(random, choicesOf(d, key)) });
    else if (isNumericKey(key)) {
      const { min, max } = paramRange(d, key);
      d = editBrakes(d, { [key]: min + ((max - min) * Math.round(random() * STEPS)) / STEPS });
    }
  }
  return d;
}
