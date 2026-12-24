// When a diesel's main injection starts and how long it lasts: one rule for the fuel layer that draws it (fuel.ts), for the pressures the article
// and the flywheel take (src/engine/pressure-table.ts) and for the page «Inside the cylinder» (src/ui/cylinder/). Apart from
// fuel.ts, whose imports reach the designer's performance model.

import { opensTwice, type FuelSystem } from '../engine/systems-spec.ts';

/**
 * An engine whose injectors open twice starts by a straight line in speed and load through fifteen running points of three
 * engines, Fiat's F1A and F1C and the two-litre four of the Brighton thesis, 1000 to 4000 rpm and 2 to 22 bar: 2.6° off them
 * at the root of the mean square. The speed is a share of the red line, so that a lorry's engine at 1300 rpm does as a van's
 * at 3000; the F1A's is taken as 4400 rpm [estimate]. Before TDC is positive, so at low speed the fuel comes after it: the
 * pilot has already lit, and the later the main fire the quieter.
 * @source lubrication/diesel-injection
 */
const TWICE = { atRest: -12.9, perRedLine: 23.6, perFullLoad: 2.8, slowest: 0.22, fastest: 0.91 } as const;
/**
 * A plunger pump has neither the pilot nor a computer. Its delivery starts at one angle of the crank whatever the load, and
 * the timer on its drive about makes up for the time the pressure takes along the pipe. Straight into the cylinder [estimate:
 * the rule above at 2500 rpm of the F1A and full load, and 0.2 ms more for the pause that a pilot saves].
 * @source lubrication/diesel-injection
 */
const ONCE = 6;
/**
 * The same into a chamber beside the cylinder, whose slow fire needs a longer start. Mercedes sets the pumps of the OM616 and
 * OM617 to begin at 24° before TDC; the pressure is on its way for about half a millisecond, 9° at 3000 rpm [estimate].
 * @source lubrication/diesel-injection
 */
const BESIDE = 15;

/** Within the speeds that were measured. */
const heldRevs = (revs: number): number => Math.min(TWICE.fastest, Math.max(TWICE.slowest, revs));

/** Main diesel injection, degrees before TDC. `revs` is the speed over the red line, `load` the fuel over the engine's full fuel. */
export function dieselStart(revs: number, load: number, system: FuelSystem): number {
  if (system === 'diesel-idi') return BESIDE;
  if (!opensTwice(system)) return ONCE;
  return TWICE.atRest + TWICE.perRedLine * heldRevs(revs) + TWICE.perFullLoad * Math.min(1, Math.max(0, load));
}

/**
 * How long the main injection of those injectors lasts, by the same three engines: 22 % off them at the root of the mean
 * square. A rail or a computer's plunger presses harder at speed and under load, so in degrees the full fuel takes less
 * than twice as long at twice the speed, and half the fuel more than half as long.
 * @source lubrication/diesel-injection
 */
const LASTS = { atRedLine: 39, bySpeed: 0.8, byFuel: 0.6 } as const;
/**
 * A plunger driven by the camshaft presses as much fuel into every degree at any speed: the full amount in this many
 * [estimate: of the size of the F1A's at 2500 rpm].
 * @source lubrication/diesel-injection
 */
const PLUNGER = 28;

/** Main diesel injection, crank degrees from its start to its end. `share` is its fuel over the engine's full fuel. */
export function dieselLasts(revs: number, share: number, system: FuelSystem): number {
  if (!opensTwice(system)) return PLUNGER * share;
  return LASTS.atRedLine * heldRevs(revs) ** LASTS.bySpeed * share ** LASTS.byFuel;
}
