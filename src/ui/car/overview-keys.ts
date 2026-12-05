// The car overview's key context: the lift and the drive put theirs over it. Its own key is Esc, back from a system in
// focus to the whole car (the section binds it, and it goes on to the shell's when nothing is in focus); T, the table
// of all the cars, ← →, the next car, and [ ], the next mode, are the shell's (nav.ts), from the catalogue and the
// page's ModeTabs.

import { t } from '../../i18n/t.ts';
import type { KeyBinding } from '../../shell/section.ts';

/** The overview's context; the lift and the drive put theirs over it. */
export const OVERVIEW_KEY_CONTEXT = 'car';

/** The overview's keys. `back` leaves the system in focus: false when none is, so Esc goes on to the shell. */
export function overviewKeys(back: () => boolean): KeyBinding[] {
  return [{ codes: ['Escape'], label: t('Назад до авто'), down: () => back() }];
}
