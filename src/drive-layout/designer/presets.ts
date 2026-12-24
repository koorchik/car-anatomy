// Where a visitor may start (stage V9a): every car of the section's pages as made, and three that ask a question of
// their donor: the 718 Cayman GT4 with its engine's torque at the front wheels, the Civic Type R with all four driven
// 30:70, and the LuAZ whose dog has given way to centre gears. No DOM, no text: the page has the words.

import { factoryDesign, resolveDriveline } from './constraints.ts';
import type { DrivelineDesign } from './design.ts';
import { DONOR_IDS } from './donors.ts';
import type { BodyCarId } from '../../data/ids.ts';

/** The presets no maker built: another drive in a car as made. */
export type AskedPresetId = 'gt4-fwd' | 'civic-awd-30-70' | 'luaz-full-time';

export interface DrivelinePreset {
  /** The donor's id for a car as made. */
  id: BodyCarId | AskedPresetId;
  factory: boolean;
  design(): DrivelineDesign;
}

const asked = (id: AskedPresetId, donor: BodyCarId, patch: Partial<DrivelineDesign>): DrivelinePreset => ({ id, factory: false, design: () => resolveDriveline({ ...factoryDesign(donor), ...patch }) });

/** @source drivetrains/designer-presets */
export const DRIVELINE_PRESETS: readonly DrivelinePreset[] = [
  ...DONOR_IDS.map((id): DrivelinePreset => ({ id, factory: true, design: () => factoryDesign(id) })),
  asked('gt4-fwd', 'porsche-718-cayman-gt4', { driven: 'front' }),
  asked('civic-awd-30-70', 'civic-type-r-fk8', { driven: 'both', cls: 'permanent', centreSplit: 0.3, deviceR: 'open' }),
  asked('luaz-full-time', 'luaz-969m', { cls: 'permanent', centreDevice: 'open', centreSplit: 0.5, centreLock: true }),
];

export const presetById = (id: string): DrivelinePreset | undefined => DRIVELINE_PRESETS.find((p) => p.id === id);
