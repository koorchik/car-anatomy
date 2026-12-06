// The keys of the car's lap (stage U9b; the plan of one layout, keys): as on the oil page's lap, Space plays and pauses,
// , and . move by five seconds and M is the sound. ← → (the next car) and [ ] (the next mode) stay the shell's.
// Without the DOM, so the test of the keys binds them as the section does.

import { t } from '../../i18n/t.ts';
import type { KeyBinding } from '../../shell/section.ts';

/** The lap's context, over the car section's own. */
export const LAP_KEY_CONTEXT = 'car/lap';

/** `lap` handles the key: false when it did nothing (the lap not here yet), and the key goes on. */
export function lapKeys(lap: (event: KeyboardEvent) => boolean): KeyBinding[] {
  const down = (event: KeyboardEvent): boolean => {
    if (!lap(event)) return false;
    event.preventDefault();
    return true;
  };
  return [
    { codes: ['Space'], label: t('Поїхали або пауза'), down },
    { codes: ['Comma', 'Period'], label: t('На 5 с назад або вперед'), down },
    { codes: ['KeyM'], label: t('Вимкнути звук'), down },
  ];
}
