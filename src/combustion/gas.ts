// The gases of the cylinder: heat capacity ratio falling linearly with temperature, γ = a − b·T, so that enthalpy has
// a closed form. Constants and their status: docs/in-cylinder-model.md.

import type { JoulesPerKg, KelvinAbsolute } from '../shared/units.ts';

/** γ = a − b·T with T in kelvin, and the gas constant R in J/(kg·K). */
export interface Gas {
  readonly a: number;
  readonly b: number;
  readonly r: number;
}

/** Enthalpies count from here. @source combustion/numerics */
export const REFERENCE_K = 298 as KelvinAbsolute;

/** What a diesel compresses. Its γ follows the enthalpy of dry air within 1.3 % from 500 to 1200 K. @source combustion/gas-air */
export const AIR: Gas = { a: 1.42, b: 8e-5, r: 287 };

/** Gas constant of petrol vapour, about 108 g/mol. @source combustion/gas-fresh */
export const PETROL_VAPOUR_R = 77;

/**
 * Air and fuel vapour before the flame; fuelPerAir by mass, vapourR the vapour's own gas constant (8314 over its molar mass).
 * Petrol's is four times heavier than air, so it leaves almost all the room to the air; methanol's is as light as air.
 * @source combustion/gas-fresh
 */
export function freshMixture(fuelPerAir: number, vapourR: number): Gas {
  return { a: 1.383, b: 9.5e-5, r: 287 - ((287 - vapourR) * fuelPerAir) / (1 + fuelPerAir) };
}

/**
 * Exhaust gas behind the flame. Leaner than stoichiometric it is part air; richer it holds more and lighter molecules, and
 * two-atom CO and H2 in place of CO2 and water, which take up less heat. The line follows gas of a fixed make-up (NIST-JANAF,
 * within 1.5 % of its enthalpy from 1500 to 2800 K): what dissociation takes on top is dissociation.ts, not a steeper γ.
 * @source combustion/gas-burnt
 */
export function burntGas(lambda: number): Gas {
  const lean = Math.max(0, 1 - 1 / lambda);
  const rich = Math.max(0, 1 / lambda - 1);
  return { a: 1.347 + 0.045 * lean + 0.04 * rich, b: 4.55e-5, r: 286 * (1 + 0.2 * rich) };
}

export const gamma = (gas: Gas, t: number): number => gas.a - gas.b * t;

/** J/(kg·K) */
export function heatCapacity(gas: Gas, t: number): number {
  const g = gas.a - gas.b * t;
  return (gas.r * g) / (g - 1);
}

/** ∫cp dT from REFERENCE_K. */
export const enthalpy = (gas: Gas, t: number): JoulesPerKg =>
  (gas.r * (t - REFERENCE_K - Math.log((gas.a - 1 - gas.b * t) / (gas.a - 1 - gas.b * REFERENCE_K)) / gas.b)) as JoulesPerKg;

/** h − R·T */
export const internalEnergy = (gas: Gas, t: number): JoulesPerKg => (enthalpy(gas, t) - gas.r * t) as JoulesPerKg;
