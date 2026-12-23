// The key of the page of the stopping distance: Space sends the cars off and holds them. A function of its action, so
// that tests/keys.test.ts can read it.

import { t } from '../../../i18n/t.ts';
import type { KeyBinding } from '../../../shell/section.ts';
import { takesSpace } from '../keys.ts';

export const STOP_KEY_CONTEXTS = ['brakes/stop'] as const;

export function stopKeys(actions: { toggle(): void }): KeyBinding[] {
  return [
    {
      codes: ['Space'],
      label: t('Старт або пауза'),
      down: (event) => {
        if (takesSpace(event)) return false;
        event.preventDefault();
        if (!event.repeat) actions.toggle();
        return true;
      },
    },
  ];
}
