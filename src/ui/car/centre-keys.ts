// The keys of a centre lock set in levels (the WRX STI's DCCD, stage V3b), on the lift and in the drive: − and + step the
// level. In a context of their own, which the modes put in use only on a car that has the levels, so the help «?» names
// them there and nowhere else. [ and ], which the section's plan had for the level, walk the page's modes on every page.
// Without the DOM, so the test of the keys binds them as the modes do.

import { t } from '../../i18n/t.ts';
import type { KeyBinding } from '../../shell/section.ts';

/** The levels' context, between the mode's own keys and the car section's. */
export const CENTRE_KEY_CONTEXT = 'car/centre';

/** `step` moves the level down (−1) or up (1). */
export function centreKeys(step: (by: -1 | 1) => void): KeyBinding[] {
  return [{ codes: ['Minus', 'Equal'], label: t('Блокування міжосьового диференціала: слабше або сильніше'), down: (event) => step(event.code === 'Minus' ? -1 : 1) }];
}
