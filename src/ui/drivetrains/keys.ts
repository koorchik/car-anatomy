// The keys of the drivetrains section, as bindings for the shell's KeyMap: Space starts the race, pauses it and lets it
// go on; on a layout's page it sends the car off and stops it, and M mutes the page's voice; in
// the designer it drives the design and pauses the run. ← → (another drive), T and the views are the shell's. Without
// the DOM, so the test of the keys binds them as the section does.

import { t } from '../../i18n/t.ts';
import type { KeyBinding } from '../../shell/section.ts';

export const DRIVETRAIN_KEY_CONTEXTS = ['drivetrains'] as const;
export const LAYOUT_KEY_CONTEXTS = ['drivetrains/catalogue'] as const;
export const DESIGNER_KEY_CONTEXTS = ['drivetrains/designer'] as const;
export const PAIR_KEY_CONTEXTS = ['drivetrains/pair'] as const;
export const MOTION_KEY_CONTEXTS = ['drivetrains/pair-motion'] as const;

export function drivetrainKeys(actions: { toggle(): void; mute?(): boolean }, label = t('Старт або пауза')): KeyBinding[] {
  return [
    {
      codes: ['Space'],
      label,
      down: (event) => {
        // A focused button or link takes Space itself, as a keyboard expects.
        const el = event.target as { closest?: (selector: string) => unknown } | null;
        if (typeof el?.closest === 'function' && el.closest('button, a[href], [role="button"], select')) return false;
        event.preventDefault();
        if (!event.repeat) actions.toggle();
        return true;
      },
    },
    // A scene without sound leaves the key alone.
    ...(actions.mute ? [{ codes: ['KeyM'], label: t('Вимкнути звук'), down: () => actions.mute!() }] : []),
  ];
}
