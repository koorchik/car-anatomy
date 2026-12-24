// When a diesel's main injection starts: one rule for the fuel layer that draws it (fuel.ts), for the pressures the article
// and the flywheel take (src/engine/pressure-table.ts) and for the page «Inside the cylinder» (src/ui/cylinder/). Apart from
// fuel.ts, whose imports reach the designer's performance model.

import { opensTwice, type FuelSystem } from '../engine/systems-spec.ts';

/**
 * An engine whose injectors open twice starts as Fiat's F1A does in ten of its running points, 1000 to 4000 rpm and 2 to
 * 22 bar: a straight line in speed and load, 2.3° off them at the root of the mean square. The speed is a share of the red
 * line, so that a lorry's engine at 1300 rpm does as a van's at 3000; the F1A's is taken as 4400 rpm [estimate]. Before TDC
 * is positive, so at low speed the fuel comes after it: the pilot has already lit, and the later the main fire the quieter.
 * @source lubrication/diesel-injection
 */
const TWICE = { atRest: -15.6, perRedLine: 28.2, perFullLoad: 2.7, slowest: 0.23, fastest: 0.91 } as const;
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

/** Main diesel injection, degrees before TDC. `revs` is the speed over the red line, `load` the fuel over the engine's full fuel. */
export function dieselStart(revs: number, load: number, system: FuelSystem): number {
  if (system === 'diesel-idi') return BESIDE;
  if (!opensTwice(system)) return ONCE;
  const held = Math.min(TWICE.fastest, Math.max(TWICE.slowest, revs));
  return TWICE.atRest + TWICE.perRedLine * held + TWICE.perFullLoad * Math.min(1, Math.max(0, load));
}
