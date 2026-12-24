// The moose test of the suspension section (src/suspension/moose.ts) with the brakes' unit on the car: the same track, the
// same driver and the same search, run by run, until the car leaves the lanes. MooseSearch makes a car of its own for every
// entry speed; here each of them gets its road and its unit before it moves.
//
// The speeds belong to that driver as much as to the car, so they are only good for one car against itself: with stability
// control and without. In portions, as MooseSearch works. No DOM.

import type { Chassis } from '../../suspension/chassis.ts';
import { MOOSE_START_KMH, MOOSE_STEP_KMH, MooseRun, MooseSearch, type MooseOptions, type MooseResult } from '../../suspension/moose.ts';
import type { Kmh } from '../units.ts';
import { fitUnit, type FittedUnit, type UnitFit } from './unit-on-car.ts';

export interface MooseSetup {
  chassis: Chassis;
  /** The brakes with their electronics; without them the car goes as MooseSearch has it. */
  fit?: UnitFit;
  /** Each wheel's surface as a share of dry friction (SURFACE_MU), dry by default, and what it ploughs up when it slides. */
  surfaceMu?: ArrayLike<number>;
  plough?: ArrayLike<number>;
  /** The first speed tried, for a road on which the search's own, 40 km/h, is too fast already. A car that fails it gets one more, a step up: so slow, the driver's own line may take a gripping tyre over a cone. */
  startKmh?: Kmh;
  options?: MooseOptions;
}

export class EspMoose {
  search: MooseSearch;
  private readonly setup: MooseSetup;
  private readonly units = new Map<MooseRun, FittedUnit>();
  private ready: MooseRun | null = null;

  constructor(setup: MooseSetup) {
    this.setup = setup;
    this.search = this.searchFrom(setup.startKmh ?? MOOSE_START_KMH);
    this.prepare();
  }

  private searchFrom(kmh: number): MooseSearch {
    const { chassis, options } = this.setup;
    const search = new MooseSearch(chassis, options);
    if (kmh !== MOOSE_START_KMH) search.current = new MooseRun(chassis, kmh, options);
    return search;
  }

  /** The first run of a slippery road's search failed: whether the car or the driver was at fault the next speed tells. */
  private startAgain(): void {
    const { startKmh } = this.setup;
    const { firstFail, lastPass } = this.search;
    if (startKmh !== undefined && !lastPass && firstFail?.entryKmh === startKmh) this.search = this.searchFrom(startKmh + MOOSE_STEP_KMH);
  }

  /** The road and the unit for a run that has not begun. */
  private prepare(): void {
    const run = this.search.current;
    if (run === this.ready) return;
    this.ready = run;
    const { fit, surfaceMu, plough } = this.setup;
    if (surfaceMu) run.car.sim.surfaceMu.set(surfaceMu);
    if (plough) run.car.plough.set(plough);
    if (!fit) return;
    this.units.set(run, fitUnit(run.car, fit, run.trace));
    // Only the last pass and the first failure are ever played.
    for (const old of this.units.keys()) if (old !== run && old !== this.search.lastPass) this.units.delete(old);
  }

  get done(): boolean {
    return this.search.done;
  }

  /** The unit of the run being driven or of one kept for playback (MooseSearch.lastPass, firstFail); null without one. */
  unitOf(run: MooseRun): FittedUnit | null {
    return this.units.get(run) ?? null;
  }

  advance(budgetMs: number): boolean {
    const until = performance.now() + budgetMs;
    while (!this.done) {
      const run = this.search.current;
      // A portion with no time to spare ends with the run it is in, so the next run waits here for its unit.
      this.search.advance(0);
      if (run.done) this.units.get(run)?.catchUp();
      this.startAgain();
      if (!this.done) this.prepare();
      if (performance.now() >= until) break;
    }
    return this.done;
  }

  finish(): MooseResult {
    while (!this.advance(1000));
    const result = this.search.result()!;
    // With no pass the first speed has failed too, whatever was tried after it.
    return this.search.lastPass ? result : { ...result, failKmh: this.setup.startKmh ?? result.failKmh };
  }
}
