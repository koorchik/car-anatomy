// The keys of «On the lift» (stage C2), as bindings for the shell's KeyMap (the whole-car plan, keys): the gas, the
// start, the mute, the brake, the clutch and the gears (the gear selector's keys, stage U9b), the same keys as in a
// gearbox page's car. The digits are gears here, so
// the views go by V. Without the DOM, so the test of the keys binds them as the section does.

import { t } from '../../i18n/t.ts';
import type { KeyBinding } from '../../shell/section.ts';
import { gearSelectorKeys } from '../widgets/gear-selector.ts';

export interface LiftKeyActions {
  gas(on: boolean): void;
  ignition(): void;
  mute(): void;
  /** A gear by its name: 'N', 'R', '1' … */
  gear(name: string): void;
  brake(on: boolean): void;
  /** The clutch pedal held down by its key, and let go: the auto clutch lets go of it. */
  clutch(on: boolean): void;
}

/** The lift's context, before the car section's own. */
export const LIFT_KEY_CONTEXT = 'car/lift';

/** The most forward speeds the lift has keys for. */
const GEAR_DIGITS = 8;

export function liftKeys(actions: LiftKeyActions): KeyBinding[] {
  const held = (act: (on: boolean) => void): Pick<KeyBinding, 'down' | 'up'> => ({
    down: (event) => {
      event.preventDefault();
      if (!event.repeat) act(true);
    },
    up: (event) => {
      event.preventDefault();
      act(false);
    },
  });
  // The gears' keys are the gear selector's (car-dash.ts), so that they mean the same on every page with a lever.
  const gears = gearSelectorKeys({ variant: 'manual', gears: GEAR_DIGITS, current: 'N' }, { select: (name) => actions.gear(name) });
  return [
    { codes: ['Space'], reach: 'controls', label: t('Газ'), ...held((on) => actions.gas(on)) },
    { codes: ['ArrowUp'], label: t('Газ'), ...held((on) => actions.gas(on)) },
    { codes: ['KeyS'], label: t('Запустити двигун'), hint: t('запуск'), down: () => actions.ignition() },
    { codes: ['KeyM'], label: t('Вимкнути звук'), down: () => actions.mute() },
    ...gears,
    { codes: ['KeyB'], label: t('Педаль гальма'), ...held((on) => actions.brake(on)) },
    { codes: ['KeyC'], label: t('Педаль зчеплення'), ...held((on) => actions.clutch(on)) },
  ];
}
