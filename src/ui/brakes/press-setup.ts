// What the visitor set in the scene 'Pedal' besides the page's brakes (page-brakes.ts): what is broken and the air in the
// line. Pure: the address carries the change in `b` beside the other scenes' fields (changes.ts), and the tests move every
// control.

import type { BrakeDesign } from '../../brake-designer/design.ts';
import type { HydraulicFaults } from '../../brakes/hydraulics.ts';
import { M3 } from '../../brakes/units.ts';
import { brakesOn, editOnPage, pageBase, type Query } from './page-brakes.ts';
import { readChanges, writeChanges } from './changes.ts';
import type { BodyCarId } from '../../data/ids.ts';
import { oneOf } from '../../shared/parse.ts';

export const BREAKS = ['none', 'first', 'second'] as const;
export type CircuitBreak = (typeof BREAKS)[number];

export interface PressSetup {
  brakes: BrakeDesign;
  /** The booster gives nothing; by wire, the pump. */
  boosterFailed: boolean;
  broken: CircuitBreak;
  /** In the first circuit, at the atmosphere's pressure. */
  airCm3: number;
}

export const AIR_CM3 = { min: 0, max: 12, step: 0.5 } as const;
const FIELDS = ['boosterFailed', 'broken', 'airCm3'] as const satisfies ReadonlyArray<keyof PressSetup>;

/** The page's car as made. */
export const factoryPress = (car: BodyCarId): PressSetup => ({ brakes: pageBase(car), boosterFailed: false, broken: 'none', airCm3: 0 });

/** The sound brakes a foot is measured on: the car's own, and with a pedal by wire those with such a pedal, for the foot on its spring is another one. */
export function measureOf(d: BrakeDesign): BrakeDesign {
  const own = pageBase(d.car);
  return d.booster === 'by-wire' && own.booster !== 'by-wire' ? editOnPage(own, 'booster', 'by-wire') : own;
}

/** A setup from anywhere, a link included, with only what the page can show. */
export function clampPress(asked: Readonly<Record<string, unknown>>, factory: PressSetup): PressSetup {
  const { airCm3, broken } = asked;
  const brakes = brakesOn(factory.brakes.car, asked.brakes);
  return {
    brakes,
    // What is not there cannot fail.
    boosterFailed: asked.boosterFailed === true && brakes.booster !== 'none',
    broken: oneOf(BREAKS, broken) ?? factory.broken,
    airCm3: typeof airCm3 === 'number' && Number.isFinite(airCm3) ? Math.min(AIR_CM3.max, Math.max(AIR_CM3.min, airCm3)) : factory.airCm3,
  };
}

export const pressFromQuery = (query: Query, factory: PressSetup): PressSetup => clampPress(readChanges(query.b), factory);

/** `b` of an address with this setup in it; null when nothing is changed. */
export const pressQuery = (setup: PressSetup, factory: PressSetup, b: string | undefined): { b: string | null } => ({ b: writeChanges(b, setup, factory, FIELDS) });

/** Writes the faults of a setup for the core. */
export function writeFaults(setup: PressSetup, out: HydraulicFaults): HydraulicFaults {
  out.boosterFailed = setup.boosterFailed;
  out.broken[0] = setup.broken === 'first';
  out.broken[1] = setup.broken === 'second';
  out.airM3[0] = M3(setup.airCm3 * 1e-6);
  out.airM3[1] = M3(0);
  return out;
}
