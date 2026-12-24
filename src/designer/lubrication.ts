// What the sump does to the designer's engine: the oil it holds, the windage it saves, the mass it adds. Pure functions
// of the design; the pan's shape and the crank height need a built engine and live in lubrication-figures.ts.
// Formulas and their status: docs/lubrication-model.md.

import type { SumpKind } from '../engine/systems-spec.ts';
import { t } from '../i18n/t.ts';
import { BarDifference, Kilograms, Litres, type MetresPerS } from '../shared/units.ts';
import { derivedOilL } from '../systems/oil-capacity.ts';
import { displacementL, isRotary, type Design } from './design.ts';
import { FUELS } from './fuels.ts';

export const SUMP_NAMES: Record<SumpKind, string> = {
  wet: t('мокрий картер'),
  baffled: t('мокрий картер із перегородками'),
  'integrated-dry': t('інтегрований сухий картер'),
  dry: t('сухий картер'),
};

/**
 * Per sump kind: the share of the crank's windage loss left (a windage screen and scraper strip the oil off the
 * crank; a dry sump keeps the bays nearly empty and under vacuum), and the hardware's mass, kg (box and screen;
 * scavenge stages; pump, tank and lines). Estimates; see docs/lubrication-model.md.
 * @source lubrication/sump-windage, lubrication/sump-mass
 */
export const SUMP_HARDWARE: Record<SumpKind, { windage: number; massKg: Kilograms }> = {
  wet: { windage: 1, massKg: Kilograms(0) },
  baffled: { windage: 0.75, massKg: Kilograms(0.6) },
  'integrated-dry': { windage: 0.7, massKg: Kilograms(2.5) },
  dry: { windage: 0.25, massKg: Kilograms(6) },
};

/**
 * Windage friction of a wet sump at 20 m/s mean piston speed, bar: what a windage screen and a dry sump take away,
 * at most WINDAGE_CAP_BAR, because the calibrated friction term already holds part of the dry sumps' gain (the fast
 * engines of tests/real-engines.ts are mostly dry). A dry sump's scavenge stages cost SCAVENGE_DRIVE_BAR back.
 * @source lubrication/sump-windage
 */
export const WINDAGE_BAR = BarDifference(0.4);
/** @source lubrication/sump-windage */
export const WINDAGE_CAP_BAR = BarDifference(0.3);
/** @source lubrication/sump-windage */
export const SCAVENGE_DRIVE_BAR = BarDifference(0.05);

export const effectiveSump = (d: Design): SumpKind => d.sump ?? 'wet';

/** Displacement as a four-stroke engine, litres. */
const litres = (d: Design): number => displacementL(d) * (isRotary(d) ? 2 : 1);

/** Oil capacity the design's size and sump imply, litres. */
export const derivedDesignOilL = (d: Design): Litres => Litres(derivedOilL(litres(d), effectiveSump(d), FUELS[d.fuel].diesel));

export const effectiveOilL = (d: Design): Litres => d.oilL ?? derivedDesignOilL(d);

/** Change of friction mean effective pressure from the sump, bar, at a mean piston speed in m/s. Zero for a rotary. @source lubrication/sump-windage */
export function sumpFrictionBar(d: Design, sp: MetresPerS): BarDifference {
  if (isRotary(d)) return BarDifference(0);
  const kind = effectiveSump(d);
  const saved = Math.min(WINDAGE_CAP_BAR, (1 - SUMP_HARDWARE[kind].windage) * WINDAGE_BAR * (sp / 20) ** 2);
  return BarDifference(-saved + (kind === 'dry' ? (SCAVENGE_DRIVE_BAR * sp) / 20 : 0));
}

/** Mass the sump hardware adds, kg. Oil is not counted, as elsewhere. Zero for a rotary, whose figures stay. */
export const sumpMassKg = (d: Design): Kilograms => (isRotary(d) ? Kilograms(0) : SUMP_HARDWARE[effectiveSump(d)].massKg);
