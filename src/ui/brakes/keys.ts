// The keys of the brakes section, as bindings for the shell's KeyMap: Space is the foot on the brake, held while it is
// held. ← →, T, [ ], the views and the help are the shell's. Without the DOM, so the test of the keys binds them as the
// section does.

import { t } from '../../i18n/t.ts';
import type { KeyBinding } from '../../shell/section.ts';

export const BRAKE_KEY_CONTEXTS = ['brakes'] as const;

/** A focused button or link takes Space itself, as a keyboard expects. */
export function takesSpace(event: KeyboardEvent): boolean {
  const el = event.target as { closest?: (selector: string) => unknown } | null;
  return typeof el?.closest === 'function' && !!el.closest('button, a[href], [role="button"], select, summary');
}

export function brakeKeys(actions: { press(on: boolean): void }): KeyBinding[] {
  return [
    {
      codes: ['Space'],
      label: t('Гальмувати, доки тримаєте'),
      down: (event) => {
        if (takesSpace(event)) return false;
        event.preventDefault();
        if (!event.repeat) actions.press(true);
        return true;
      },
      up: () => actions.press(false),
    },
  ];
}
