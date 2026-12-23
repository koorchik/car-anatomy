// The keys of the engine pages, as bindings for the shell's KeyMap. Without the DOM, so the test of the keys binds them
// as the section does and checks them against the shell's. ← → and T are the shell's (nav.ts), from the catalogue.

import { t } from '../../i18n/t.ts';
import type { KeyBinding } from '../../shell/section.ts';

export type LayerKey = 'oil' | 'coolant' | 'fuel' | 'air';

/** What the keys do; the section wires them to its pages. */
export interface EngineKeyActions {
  /** The gas held down by a key, and let go. */
  gas(on: boolean): void;
  ignition(): void;
  mute(): void;
  layer(id: LayerKey): void;
  /** Closes the dyno's help, if it is open. */
  closeHelp(): void;
  /** The oil page's lap takes the key: true when it did something with it. */
  lap(event: KeyboardEvent): boolean;
  /** The cylinder page's cycle takes the key, as the lap does. */
  cycle(event: KeyboardEvent): boolean;
}

/** The contexts of the engine pages, the most specific first, as each page puts them in use. */
export const ENGINE_KEY_CONTEXTS = {
  catalogue: ['engines'],
  sump: ['engines/sump', 'engines'],
  cylinder: ['engines/cylinder', 'engines'],
} as const satisfies Record<string, readonly string[]>;

export function engineKeys(actions: EngineKeyActions): { engines: KeyBinding[]; sump: KeyBinding[]; cylinder: KeyBinding[] } {
  const gas: Pick<KeyBinding, 'label' | 'down' | 'up'> = {
    label: t('Газ'),
    down: (event) => {
      event.preventDefault();
      if (!event.repeat) actions.gas(true);
    },
    up: (event) => {
      event.preventDefault();
      actions.gas(false);
    },
  };
  const layer = (code: string, id: LayerKey, label: string): KeyBinding => ({ codes: [code], label, down: () => actions.layer(id) });
  const engines: KeyBinding[] = [
    // Esc closes the dyno's help and then goes on to the shell, which closes the table: Esc closes whatever is open.
    {
      codes: ['Escape'],
      label: t('Закрити'),
      reach: 'always',
      down: () => {
        actions.closeHelp();
        return false;
      },
    },
    // Space works on a slider too: it is the gas wherever the visitor is.
    { codes: ['Space'], reach: 'controls', hint: t('газ'), ...gas },
    { codes: ['ArrowUp'], ...gas },
    { codes: ['KeyS'], label: t('Запустити двигун'), hint: t('запуск'), down: () => actions.ignition() },
    { codes: ['KeyM'], label: t('Вимкнути звук'), down: () => actions.mute() },
    layer('Digit4', 'oil', t('Олива')),
    layer('Digit5', 'coolant', t('Охолодження')),
    layer('Digit6', 'fuel', t('Паливо')),
    layer('Digit7', 'air', t('Повітря')),
  ];
  // The oil page plays its lap with Space and moves through it with , and . (← → are the shell's: another engine of
  // the page's list); M is its sound; its engine is the lap's to drive.
  const lap = (event: KeyboardEvent): boolean => {
    if (!actions.lap(event)) return false;
    event.preventDefault();
    return true;
  };
  const sump: KeyBinding[] = [
    { codes: ['Space'], label: t('Поїхали або пауза'), down: lap },
    { codes: ['Comma', 'Period'], label: t('На 5 с назад або вперед'), down: lap },
    { codes: ['KeyM'], label: t('Вимкнути звук'), down: lap },
    // Held back: the layers, the gas and the ignition are the lap's here. The views by number are the shell's, as its
    // tool row's.
    { codes: ['Digit4', 'Digit5', 'Digit6', 'Digit7', 'ArrowUp', 'KeyS'], label: null, down: lap },
  ];
  // The cylinder page plays its cycle with the same keys, a degree a step. It has no engine to start, hear or feed.
  const cycle = (event: KeyboardEvent): boolean => {
    if (!actions.cycle(event)) return false;
    event.preventDefault();
    return true;
  };
  const cylinder: KeyBinding[] = [
    { codes: ['Space'], label: t('Крутити або пауза'), hint: t('пауза'), down: cycle },
    { codes: ['Comma', 'Period'], label: t('На градус назад або вперед'), down: cycle },
    { codes: ['Digit4', 'Digit5', 'Digit6', 'Digit7', 'ArrowUp', 'KeyS', 'KeyM'], label: null, down: cycle },
  ];
  return { engines, sump, cylinder };
}
