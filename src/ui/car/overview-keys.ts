// The keys of the car overview, as bindings for the shell's KeyMap: T opens the table of all the cars, as on the other
// sections' pages. Without the DOM, so the test of the keys binds them as the section does. (Esc, back from a system in
// focus to the whole car, is the section's own: it goes on to the shell's when nothing is in focus.)

import { t } from '../../i18n/t.ts';
import type { KeyBinding } from '../../shell/section.ts';

export interface OverviewKeyActions {
  table(): void;
}

/** The overview's context; the lift and the drive put theirs over it. */
export const OVERVIEW_KEY_CONTEXT = 'car';

export const overviewKeys = (actions: OverviewKeyActions): KeyBinding[] => [
  { codes: ['KeyT'], label: t('Усі авто'), down: () => actions.table() },
];
