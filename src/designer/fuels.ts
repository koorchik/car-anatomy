import { t } from '../i18n/t.ts';
import { mixedShare, smokeLimit } from '../shared/diesel-mixing.ts';
import { Celsius, KelvinDifference, KilogramsPerLitre, MegajoulesPerKg } from '../shared/units.ts';

export type FuelId = 'ai92' | 'ai95' | 'ai98' | 'race' | 'e85' | 'methanol' | 'diesel';

export interface FuelData {
  name: string;
  /** Mass of air per mass of fuel for complete combustion. */
  afr: number;
  /** Lower heating value, MJ/kg. */
  lhv: MegajoulesPerKg;
  /** kg/L */
  density: KilogramsPerLitre;
  /** Knock resistance for the ignition-delay correlation. Zero for compression ignition. */
  octane: number;
  /** Cooling of the charge by evaporating fuel, K, net of the air its vapour pushes out: that takes most of methanol's back. */
  chargeCooling: KelvinDifference;
  /** And how much more it cools the end gas when it is sprayed into the cylinder instead of the port, K at λ 1. */
  directCooling: KelvinDifference;
  /** Compression-ignition fuel. */
  diesel: boolean;
}

/**
 * By so much hotter could the air of an engine measured with both injections be, on petrol, to knock at the same point with
 * the fuel in the cylinder: about a unit of compression, as makers use it. On E85 it was 49 K, with the air heated for it.
 * @source combustion/direct-cooling
 */
export const PETROL_COOLS = KelvinDifference(14);
/**
 * Methanol was not measured. A kilogram of its charge would take twice the heat of E85's to turn all of it to vapour, but a
 * charge cooled by about as much as E85's is full of its vapour already: it takes E85's number [estimate].
 * @source combustion/direct-cooling
 */
export const ALCOHOL_COOLS = KelvinDifference(49);

// Stoichiometry, heating value and density follow published fuel tables. Methanol's and E85's octane
// are effective values, because standard octane tests don't describe neat oxygenates well.
/** @source engines/fuels */
export const FUELS: Record<FuelId, FuelData> = {
  ai92: { name: t('Бензин А-92'), afr: 14.6, lhv: MegajoulesPerKg(43), density: KilogramsPerLitre(0.74), octane: 92, chargeCooling: KelvinDifference(6), directCooling: PETROL_COOLS, diesel: false },
  ai95: { name: t('Бензин А-95'), afr: 14.6, lhv: MegajoulesPerKg(43), density: KilogramsPerLitre(0.75), octane: 95, chargeCooling: KelvinDifference(6), directCooling: PETROL_COOLS, diesel: false },
  ai98: { name: t('Бензин А-98'), afr: 14.6, lhv: MegajoulesPerKg(43), density: KilogramsPerLitre(0.75), octane: 98, chargeCooling: KelvinDifference(6), directCooling: PETROL_COOLS, diesel: false },
  race: { name: t('Гоночний бензин'), afr: 14.5, lhv: MegajoulesPerKg(43), density: KilogramsPerLitre(0.72), octane: 104, chargeCooling: KelvinDifference(6), directCooling: PETROL_COOLS, diesel: false },
  e85: { name: t('Етанол E85'), afr: 9.8, lhv: MegajoulesPerKg(29), density: KilogramsPerLitre(0.78), octane: 108, chargeCooling: KelvinDifference(22), directCooling: ALCOHOL_COOLS, diesel: false },
  methanol: { name: t('Метанол'), afr: 6.4, lhv: MegajoulesPerKg(20), density: KilogramsPerLitre(0.79), octane: 112, chargeCooling: KelvinDifference(22), directCooling: ALCOHOL_COOLS, diesel: false },
  diesel: { name: t('Дизель'), afr: 14.5, lhv: MegajoulesPerKg(42.7), density: KilogramsPerLitre(0.84), octane: 0, chargeCooling: KelvinDifference(0), directCooling: KelvinDifference(0), diesel: true },
};

/**
 * What the burn is worth to the piston per unit of stoichiometric fuel energy, as a function of lambda. A petrol engine
 * makes its best power near lambda 0.88: the extra fuel uses up the last of the air, and more moles of gas push. The
 * heat itself falls there, see releasedHeatFactor. A diesel gains nothing there: under its smoke limit the spray no longer
 * finds the air that is left.
 * @source engines/rich-burn
 */
export function heatReleaseFactor(lambda: number, diesel: boolean, smoke = smokeLimit(0)): number {
  if (diesel) return 0.98 * mixedShare(lambda, smoke) * airBound(lambda);
  const table: Array<[number, number]> = [
    [0.6, 0.8],
    [0.7, 0.9],
    [0.8, 0.97],
    [0.88, 1],
    [1, 0.96],
    [1.1, 0.875],
    [1.2, 0.8],
    [1.4, 0.68],
    [1.6, 0.56],
  ];
  if (lambda <= table[0]![0]) return table[0]![1];
  for (let i = 1; i < table.length; i++) {
    const [x1, y1] = table[i]!;
    const [x0, y0] = table[i - 1]!;
    if (lambda <= x1) return y0 + ((lambda - x0) / (x1 - x0)) * (y1 - y0);
  }
  return table[table.length - 1]![1];
}

/**
 * Exhaust temperature the hot side takes for long, C: valves, ports, manifold, turbine. Petrol turbines are cast for 950 to
 * 1050 C, diesel ones, in cheaper alloys, for 760 to 850 [estimate]. The warning and the reliability verdict both read it.
 * @source engines/exhaust-limit
 */
export const exhaustLimitC = (diesel: boolean): Celsius => (diesel ? Celsius(850) : Celsius(1050));

/** Energy that leaves in the carbon monoxide and hydrogen of a rich burn, per unit of the fuel's energy in excess of the air. @source combustion/rich-heat */
const CO_H2_LOSS = 1.39;
/** What the air lets burn, per unit of stoichiometric fuel energy. */
const airBound = (lambda: number): number => {
  const excess = 1 / lambda - 1;
  return 1 + excess - CO_H2_LOSS * Math.max(0, excess);
};

/**
 * Heat the burn releases per unit of stoichiometric fuel energy. Unlike the work it is greatest at lambda 1: with too
 * little oxygen part of the carbon stops at CO and part of the hydrogen stays free, and each keeps its own heat. The
 * exhaust, the walls and the unburned share are counted from this.
 */
export function releasedHeatFactor(lambda: number, diesel: boolean, smoke?: number): number {
  if (diesel || lambda >= 1) return heatReleaseFactor(lambda, diesel, smoke);
  return heatReleaseFactor(1, false) * airBound(lambda);
}
