// The keys of the tyres section, as bindings for the shell's KeyMap: Space plays the page's event, the five cars into the
// bend again or the load onto the wheel of a type's page.
// A type's page puts its scene's own words on the binding (TypeScene.goLabel). ← → (other tyres), T and the views are
// the shell's. Without the DOM, so the test of the keys binds them as the section does.

import { t } from '../../i18n/t.ts';
import type { KeyBinding } from '../../shell/section.ts';

export const TYRE_KEY_CONTEXTS = ['tyres'] as const;
export const TYRE_PAGE_KEY_CONTEXTS = ['tyres/catalogue'] as const;

export const tyreKeys = (actions: { go(): void }): KeyBinding[] => [
  {
    codes: ['Space'],
    label: t('У поворот ще раз'),
    down: (event) => {
      // A focused button or link takes Space itself, as a keyboard expects.
      const el = event.target as { closest?: (selector: string) => unknown } | null;
      if (typeof el?.closest === 'function' && el.closest('button, a[href], [role="button"], select')) return false;
      event.preventDefault();
      if (!event.repeat) actions.go();
      return true;
    },
  },
];
