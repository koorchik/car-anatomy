// The keys of the laps against the clock, those of the site's other laps (the car's, the oil's): Space drives and
// pauses, , and . move by five seconds, M is the sound. ← → (other tyres) and T are the shell's. Without the DOM.

import { t } from '../../i18n/t.ts';
import type { KeyBinding } from '../../shell/section.ts';

export const ATTACK_KEY_CONTEXTS = ['tyres/attack'] as const;

export interface AttackKeyActions {
  toggle(): void;
  /** Five seconds back (−1) or ahead (1). */
  step(way: -1 | 1): void;
  mute(): void;
}

export const attackKeys = (actions: AttackKeyActions): KeyBinding[] => [
  {
    codes: ['Space'],
    label: t('Поїхали або пауза'),
    down: (event) => {
      // A focused button or link takes Space itself, as a keyboard expects.
      const el = event.target as { closest?: (selector: string) => unknown } | null;
      if (typeof el?.closest === 'function' && el.closest('button, a[href], [role="button"], select')) return false;
      event.preventDefault();
      if (!event.repeat) actions.toggle();
      return true;
    },
  },
  { codes: ['Comma', 'Period'], label: t('На 5 с назад або вперед'), down: (event) => actions.step(event.code === 'Period' ? 1 : -1) },
  { codes: ['KeyM'], label: t('Вимкнути звук'), down: () => actions.mute() },
];
