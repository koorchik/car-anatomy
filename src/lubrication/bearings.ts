// What the bearings need and how long they last without it. Oil enters the crank's drilling at the main journal and
// has to get to the axis against the drilling's own centrifugal head, ½ρω²R², before it can reach the rod journal
// (SAE 981404, connecting rod bearings with aerated oil). Below that the rod bearings run on what is left in their
// clearance and the drillings, a fraction of a second.

import { FILM_BAR, FILM_RESERVE_S, JOURNAL_STROKES, MAIN_JOURNAL_SHARE, OIL_DENSITY, RESERVE_REFILL } from './constants.ts';
import { type BarGauge, type Metres, PA_PER_BAR, type Seconds, type CrankRpm, type Millimetres } from '../shared/units.ts';

/**
 * Main journal radius. It follows the bore up to square; a shorter stroke then holds it back: a big-bore, high-revving
 * engine keeps its journals small, or their surface speed and the head in its drillings run away.
 * @source lubrication/journal-size
 */
export const mainJournalRadius = (bore: Millimetres, stroke: Millimetres): Metres => ((MAIN_JOURNAL_SHARE * Math.min(bore, JOURNAL_STROKES * stroke)) / 2000) as Metres;

/** Gallery pressure the rod bearings need at a crank speed. @source lubrication/bearing-need */
export function pressureNeed(rpm: CrankRpm, journalRadius: Metres): BarGauge {
  const w = (rpm * 2 * Math.PI) / 60;
  return ((0.5 * OIL_DENSITY * w * w * journalRadius * journalRadius) / PA_PER_BAR + FILM_BAR) as BarGauge;
}

/** The builders' rule of thumb, 10 psi per 1000 rpm: drawn on the gauge for comparison only. @source lubrication/builders-rule */
export const buildersRule = (rpm: CrankRpm): BarGauge => ((10 * 0.0689476 * rpm) / 1000) as BarGauge;

/** The film left in the bearings, seconds of running. @source lubrication/film-reserve */
export class FilmReserve {
  seconds: Seconds = FILM_RESERVE_S;

  reset(): void {
    this.seconds = FILM_RESERVE_S;
  }

  /** Uses it up as fast as the pressure falls short, fills it again once the pressure is back. */
  step(pressure: BarGauge, need: BarGauge, dt: Seconds): void {
    if (pressure < need) this.seconds = Math.max(0, this.seconds - dt * (1 - pressure / need)) as Seconds;
    else this.seconds = Math.min(FILM_RESERVE_S, this.seconds + dt * RESERVE_REFILL) as Seconds;
  }

  get left(): boolean {
    return this.seconds > 0;
  }
}
