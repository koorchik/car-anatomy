// Dissociation: above about 2000 K part of the CO2 falls back into CO and O2 and takes its heat of burning with it, and
// gives it back only as the expansion cools the gas. It is why a slightly rich mixture makes the most torque: the CO a
// rich mixture leaves over (and the O2 of a lean one) pushes the reaction back, so at λ = 1 the most heat is tied up.
//
// Equilibrium of CO2 ⇌ CO + ½O2 in the burnt gas, in moles per kilogram of it, with y dissociated:
//   (y + spareCO)·√((y/2 + spareO2)·M·p) = K(T)·(CO2 − y),   p in atmospheres.
// K comes from the NIST-JANAF tables. Water, OH, H and NO tie up heat too; they behave alike, so one global constant,
// DISSOCIATION, multiplies K to stand for all of them (docs/in-cylinder-model.md).

import type { JoulesPerKg } from '../shared/units.ts';

/** ln K = LN_K0 − ACTIVATION_K/T, through log Kf of CO and CO2 at 2000 and 3000 K (NIST-JANAF; at 2500 K within 0.02). @source combustion/co2-equilibrium */
const LN_K0 = 9.94;
/** @source combustion/co2-equilibrium */
const ACTIVATION_K = 33150;
/** Heat of CO + ½O2 → CO2, J/mol. @source combustion/co2-equilibrium */
const CO_HEAT = 283e3;
/** Moles of O2 in a kilogram of air. @source combustion/burnt-makeup */
const O2_IN_AIR = 7.23;
/** Moles of carbon per mole of O2 burnt with it: petrol, CH1.87. @source combustion/burnt-makeup */
const CARBON_PER_O2 = 0.68;
/** @source combustion/standard-atmosphere */
const PA_PER_ATM = 101325;
/** Below this the tied heat is under 0.01 % of the fuel's. @source combustion/numerics */
const COLD_K = 1200;

/**
 * The apparent equilibrium constant over that of CO2 alone. It stands for water, OH, H and NO, which fall apart too, and
 * for what the reaction does not regain in time as the gas cools. The one constant fitted here: with it the mixture of
 * best torque lies at λ 0.95 at 3000 rpm and 0.94 at 6000 instead of 1. It ties up about twice the heat of the full
 * equilibrium (2600 K, 40 bar), so it also stands for what else favours a rich mixture and is not modelled.
 * @source combustion/dissociation-fit
 */
export const DISSOCIATION = 8;
const LN_K = LN_K0 + Math.log(DISSOCIATION);

/** What the burnt gas of one mixture is made of, for the equilibrium. mol/kg, and M in kg/mol. */
export interface BurntMakeup {
  co2: number;
  spareCo: number;
  spareO2: number;
  molarKg: number;
}

/** fuelPerAir is the mass ratio of the mixture as burnt; r the gas constant of its burnt gas, J/(kg·K). @source combustion/burnt-makeup */
export function burntMakeup(lambda: number, fuelPerAir: number, r: number): BurntMakeup {
  const o2 = O2_IN_AIR / (1 + fuelPerAir);
  // Short of O2 the carbon ends as CO, two of them for every O2 missing: the same bookkeeping as releasedShare().
  const spareCo = 2 * o2 * Math.max(0, 1 / lambda - 1);
  const carbon = CARBON_PER_O2 * o2 / lambda;
  return { co2: Math.max(carbon - spareCo, 0.05 * carbon), spareCo, spareO2: o2 * Math.max(0, 1 - 1 / lambda), molarKg: 8.314 / r };
}

/** Heat tied up in a kilogram of burnt gas and how it changes with temperature and pressure at equilibrium. */
export interface TiedHeat {
  heat: JoulesPerKg;
  /** J/(kg·K) */
  perKelvin: number;
  /** J/(kg·Pa) */
  perPascal: number;
}
export const newTiedHeat = (): TiedHeat => ({ heat: 0 as JoulesPerKg, perKelvin: 0, perPascal: 0 });

/** Writes the equilibrium at a temperature (K) and pressure (Pa) into out. @source combustion/co2-equilibrium */
export function tiedHeat(m: BurntMakeup, t: number, p: number, out: TiedHeat): TiedHeat {
  if (t < COLD_K) {
    out.heat = 0 as JoulesPerKg;
    out.perKelvin = 0;
    out.perPascal = 0;
    return out;
  }
  // Newton in u = ln y on the logarithm of the equation, which is nearly straight there: slope 1.5 with nothing to
  // spare, 0.5 with spare CO, 1 with spare O2.
  const target = LN_K - ACTIVATION_K / t - 0.5 * Math.log((m.molarKg * p) / PA_PER_ATM);
  const lnCo2 = Math.log(m.co2);
  let u = Math.min(lnCo2 - 0.1, (target + lnCo2 + 0.35) / 1.5);
  let y = Math.exp(u);
  let slope = 1.5;
  for (let i = 0; i < 12; i++) {
    const f = Math.log(y + m.spareCo) + 0.5 * Math.log(y / 2 + m.spareO2) - Math.log(m.co2 - y) - target;
    slope = y / (y + m.spareCo) + (0.25 * y) / (y / 2 + m.spareO2) + y / (m.co2 - y);
    const du = -f / slope;
    u = Math.min(u + du, lnCo2 - 1e-3);
    y = Math.exp(u);
    if (Math.abs(du) < 1e-6) break;
  }
  const perLnK = (CO_HEAT * y) / slope;
  out.heat = (CO_HEAT * y) as JoulesPerKg;
  out.perKelvin = (perLnK * ACTIVATION_K) / (t * t);
  out.perPascal = (-0.5 * perLnK) / p;
  return out;
}
