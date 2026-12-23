// How a knock is shown: its moment, its share and its frequency are computed (src/combustion/knock.ts), the rest here is a
// picture of them. At 6 kHz the pressure swings once in two or three degrees of the crank, too tight for a line of a few
// hundred pixels over 720, so the drawn swing is slowed to one in RING_DEG, and how fast it dies away is ours. Pure.

import type { Knock } from '../../combustion/knock.ts';
import type { Pascals } from '../../shared/units.ts';
import { wrapCycle } from './moment.ts';

/** Crank degrees of one drawn swing, and in which it falls to 1/e. */
export const RING_DEG = 16;
const FADES_DEG = 24;
/** The drawn swing starts at half the bound of Knock.amplitude: a burst that fast is never all at one place. */
const DRAWN = 0.5;
/** The flash of the rest: how fast it comes and goes, degrees. */
const FLASH_RISE_DEG = 3;
const FLASH_FADES_DEG = 16;
/** Past this nothing of either is left to see. */
export const KNOCK_SHOWN_DEG = 110;

const since = (knock: Knock, angle: number): number => wrapCycle(angle - knock.angle);

/** What the swing adds to the pressure at the wall. The piston feels none of it: the mode is up on one side and down on the other. */
export function ringAt(knock: Knock | null, angle: number): Pascals {
  if (!knock) return 0 as Pascals;
  const d = since(knock, angle);
  if (d > KNOCK_SHOWN_DEG) return 0 as Pascals;
  return (DRAWN * knock.amplitude * Math.sin((2 * Math.PI * d) / RING_DEG) * Math.exp(-d / FADES_DEG)) as Pascals;
}

/** The least of its pressure that the drawn swing leaves: half the bound can be more than all there is, late in the stroke. */
const LEAST = 0.4;

/** The cylinder's pressure with the swing on it, as the charts draw it: never below zero, which no gas can be. */
export const ringingPressure = (pressure: number, knock: Knock | null, angle: number): Pascals => Math.max(LEAST * pressure, pressure + ringAt(knock, angle)) as Pascals;

/** 0 to 1: how bright the rest of the charge flashes at an angle. `late` holds one place back by so many degrees. */
export function flashAt(knock: Knock | null, angle: number, late = 0): number {
  if (!knock) return 0;
  const d = since(knock, angle) - late;
  if (d < 0 || d > KNOCK_SHOWN_DEG) return 0;
  return d < FLASH_RISE_DEG ? d / FLASH_RISE_DEG : Math.exp(-(d - FLASH_RISE_DEG) / FLASH_FADES_DEG);
}
