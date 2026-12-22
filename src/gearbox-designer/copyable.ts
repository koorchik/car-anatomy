// Which catalogue gearboxes the designer opens as that very gearbox (designFromRecord, presets.ts). Kept apart from the
// presets, which bring the engines' torque maps, because the gearboxes' catalogue asks it for the link of every page's
// title block. No DOM.

import { driveCarById } from '../data/drive-cars.ts';
import type { GearboxRecord } from '../drivetrain/catalogue.ts';

/**
 * Whether the designer can copy the record: a layshaft box, a transaxle or a dual-clutch box in a car of the site that
 * has its driveline. A dual-clutch copy also takes every ratio, reverse and the final drive from the published figures.
 * An automatic, a CVT and a power split are types the designer does not build, and a motorcycle's dog box sits in no car.
 */
export function hasDesignCopy(record: GearboxRecord): boolean {
  if (!record.car || !driveCarById(record.car)) return false;
  const { layout, published } = record;
  if (layout.kind === 'dct') return published.ratios.length === layout.desc.speeds.length && published.reverse !== null && !!published.finalDrive;
  return layout.kind === 'layshaft' || layout.kind === 'transaxle';
}
