// The keys of «The drive» (stage C6a): the lift's (lift-keys.ts: the gas, the start, the mute, the brake, the clutch
// and the gears) and L for the straight's run, 0–100–0. Without the DOM, so a test binds them as the section does.

import { t } from '../../i18n/t.ts';
import type { KeyBinding } from '../../shell/section.ts';
import { liftKeys, type LiftKeyActions } from './lift-keys.ts';

export interface DriveKeyActions extends LiftKeyActions {
  /** The straight's run from a standstill, or the car back from it. */
  launch(): void;
}

/** The drive's context, before the car section's own. */
export const DRIVE_KEY_CONTEXT = 'car/drive';

export function driveKeys(actions: DriveKeyActions): KeyBinding[] {
  return [...liftKeys(actions), { codes: ['KeyL'], label: t('Розгін 0–100–0'), down: () => actions.launch() }];
}
