// The keys of «How a car works» (stage H3), as bindings for the shell's KeyMap: the gas, the start, the mute, the clutch
// and the lever, the same keys as on the lift and in a gearbox page's car. A key whose step is not shown does nothing.
// ← → between the steps are the shell's. Without the DOM, so the test of the keys binds them as the page does.

import { t } from '../../i18n/t.ts';
import type { KeyBinding } from '../../shell/section.ts';
import type { HowStepId } from './steps.ts';

/** False where the step shown has nothing for the key, which then goes on to the next context. */
export interface HowKeyActions {
  gas(on: boolean): boolean;
  ignition(): boolean;
  mute(): boolean;
  clutch(on: boolean): boolean;
  /** A gear up (1) or down (-1). */
  shift(direction: 1 | -1): boolean;
}

/** A context for each step that has keys, so the hint and the help name only what the step shown listens to. */
export const howKeyContext = (step: HowStepId): string => `car/how/${step}`;

export function howKeys(actions: HowKeyActions): Partial<Record<HowStepId, KeyBinding[]>> {
  const held = (act: (on: boolean) => boolean): Pick<KeyBinding, 'down' | 'up'> => ({
    down: (event) => {
      if (event.repeat) return true;
      if (!act(true)) return false;
      event.preventDefault();
      return true;
    },
    up: () => void act(false),
  });
  // These reach the page also from the card's own sliders (the clutch, the volume), where a mouse leaves the focus.
  const mute: KeyBinding = { codes: ['KeyM'], reach: 'controls', label: t('Вимкнути звук'), down: () => actions.mute() };
  return {
    crank: [
      { codes: ['Space'], reach: 'controls', label: t('Газ'), ...held((on) => actions.gas(on)) },
      { codes: ['ArrowUp'], label: t('Газ'), ...held((on) => actions.gas(on)) },
      { codes: ['KeyS'], reach: 'controls', label: t('Запустити двигун'), hint: t('запуск'), down: () => actions.ignition() },
      mute,
    ],
    clutch: [{ codes: ['KeyC'], reach: 'controls', label: t('Педаль зчеплення'), ...held((on) => actions.clutch(on)) }, mute],
    gears: [
      { codes: ['KeyE'], label: t('Передача вгору'), down: () => actions.shift(1) },
      { codes: ['KeyQ'], label: t('Передача вниз'), down: () => actions.shift(-1) },
      mute,
    ],
    differential: [mute],
  };
}
