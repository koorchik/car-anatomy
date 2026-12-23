// The keys of the brakes section, as bindings for the shell's KeyMap: Space is the foot on the brake, held while it is
// held; in the designer it also starts and pauses a run. ← →, T, [ ], the views and the help are the shell's. Without
// the DOM, so the test of the keys binds them as the section does.

import { t } from '../../i18n/t.ts';
import type { KeyBinding } from '../../shell/section.ts';

export const BRAKE_KEY_CONTEXTS = ['brakes'] as const;
export const BRAKE_DESIGNER_KEY_CONTEXTS = ['brakes/designer'] as const;

export function brakeKeys(actions: { press(on: boolean): void }, label = t('Гальмувати, доки тримаєте')): KeyBinding[] {
  return [
    {
      codes: ['Space'],
      label,
      // After a move of a slider the foot is a press of Space away, as the gas is on the engines' pages.
      reach: 'controls',
      down: (event) => {
        // What Space itself works, a button, a link or a checkbox, takes it, as a keyboard expects.
        const el = event.target as { closest?: (selector: string) => unknown } | null;
        if (typeof el?.closest === 'function' && el.closest('button, a[href], [role="button"], select, summary, input[type="checkbox"]')) return false;
        event.preventDefault();
        if (!event.repeat) actions.press(true);
        return true;
      },
      up: () => actions.press(false),
    },
  ];
}
