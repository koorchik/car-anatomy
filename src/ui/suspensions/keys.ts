// The keys of the suspension pages, as bindings for the shell's KeyMap (the plan of one layout, its keys): Space is
// the scene's event or its pause, since the section has no gas. [ ] (another scene, the TitleBlock's modes), ← →
// (another type of suspension) and T are the shell's (nav.ts), from the catalogue and the page's modes; the views are
// the shell's too (1/2/3, V). Without the DOM, so the test of the keys binds them as the section does.

import { t } from '../../i18n/t.ts';
import type { KeyBinding } from '../../shell/section.ts';

/** What the keys do; the section wires them to its scenes. */
export interface SuspensionKeyActions {
  /** The scene's event: drive over the obstacle again. False when the scene shown has none. */
  event(): boolean;
}

/** The section's contexts, the most specific first. */
export const SUSPENSION_KEY_CONTEXTS = ['suspensions'] as const;

export function suspensionKeys(actions: SuspensionKeyActions): KeyBinding[] {
  return [
    {
      codes: ['Space'],
      label: t('Наїхати на перешкоду'),
      down: (event) => {
        // A focused button or link takes Space itself, as a keyboard expects: the pause button pauses, a choice is chosen.
        if (inside(event.target, 'button, a[href], [role="button"]')) return false;
        if (!actions.event()) return false;
        event.preventDefault();
        return true;
      },
    },
  ];
}

/** Whether a key went to an element that matches `selector` or to something inside one. */
function inside(target: EventTarget | null, selector: string): boolean {
  const el = target as { closest?: (selector: string) => unknown } | null;
  return typeof el?.closest === 'function' && el.closest(selector) !== null;
}
