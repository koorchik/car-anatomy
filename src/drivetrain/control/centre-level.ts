// The driver's levels of a centre differential's lock (stage V3b), over the two parts the drivetrain has for it
// (control/driveline.ts): the levels in between are the set clutch at that share of its capacity, which slips once more
// torque than that has to cross between the axles, and the top one is the centre lock, as the steps on ice of the
// layout pages take the DCCD's top level. Plain numbers: no DOM and no text.

import type { NewtonMetres } from '../../shared/units.ts';

/** A centre lock set in levels: the maker's name of it, how many levels over the open one, and the clutch's capacity. */
export interface CentreLevels {
  name: string;
  levels: number;
  /** Kinetic capacity at full command, N·m. */
  clutchNm: NewtonMetres;
}

/** What a level asks of the car: the clutch's share of its capacity (centreClutch) and the lock (centreLock). */
export interface CentreCommand {
  clutch: number;
  locked: boolean;
}

/** The nearest level the car has. */
export const clampLevel = (c: CentreLevels, level: number): number => Math.min(c.levels, Math.max(0, Math.round(level)));

/** @source drivetrains/centre-lock */
export function centreCommand(c: CentreLevels, level: number): CentreCommand {
  const n = clampLevel(c, level);
  return { clutch: n / c.levels, locked: n === c.levels };
}

/** The torque the clutch passes between the axles before it slips at a level under the top one, N·m. */
export const levelNm = (c: CentreLevels, level: number): NewtonMetres => (centreCommand(c, level).clutch * c.clutchNm) as NewtonMetres;
