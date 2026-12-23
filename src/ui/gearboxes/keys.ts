// The keys of the gearbox pages, as bindings for the shell's KeyMap (the whole-car plan, keys). Without the DOM, so
// the test of the keys binds them as the section does. On the table: the gas, the start and the mute, as on the engine
// pages. In the car the digits are the gears, as on a gate, so the views go by V there; R reverse, N neutral, B the
// brake, C the clutch pedal held down (stage K3b).

import { t } from '../../i18n/t.ts';
import type { KeyBinding } from '../../shell/section.ts';
import { gearName, gearSelectorKeys } from '../widgets/gear-selector.ts';

export interface GearboxKeyActions {
  /** The gas held down by a key, and let go. */
  gas(on: boolean): void;
  ignition(): void;
  mute(): void;
  /** A gear by its name in the shift matrix: 'N', 'R', '1' … */
  gear(name: string): void;
  /** The brake held down by its key, and let go. */
  brake(on: boolean): void;
  /** The clutch pedal held down by its key, and let go. */
  clutch(on: boolean): void;
}

/** The contexts of the gearbox pages, the most specific first, as each mode puts them in use. */
export const GEARBOX_KEY_CONTEXTS = {
  table: ['gearboxes'],
  drive: ['gearboxes/drive', 'gearboxes'],
  /** The gearbox designer showing a dog box: its drum's E and Q over the table's keys. */
  designerDog: ['gearboxes/designer', 'gearboxes'],
} as const satisfies Record<string, readonly string[]>;

/** Contexts where the digits are gears and not the views. */
export const GEAR_KEY_CONTEXTS: readonly string[] = ['gearboxes/drive'];

/** The most forward speeds a gate has keys for. */
const GEAR_DIGITS = 8;

export function gearboxKeys(actions: GearboxKeyActions): { gearboxes: KeyBinding[]; drive: KeyBinding[] } {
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
  const gearboxes: KeyBinding[] = [
    // Space works on a slider too: it is the gas wherever the visitor is.
    { codes: ['Space'], reach: 'controls', label: t('Газ'), ...held((on) => actions.gas(on)) },
    { codes: ['ArrowUp'], label: t('Газ'), ...held((on) => actions.gas(on)) },
    { codes: ['KeyS'], label: t('Запустити двигун'), hint: t('запуск'), down: () => actions.ignition() },
    { codes: ['KeyM'], label: t('Вимкнути звук'), down: () => actions.mute() },
  ];
  const digits = Array.from({ length: GEAR_DIGITS }, (_, i) => `Digit${i + 1}`);
  const gear = (event: KeyboardEvent): void => actions.gear(event.code.slice(5));
  const drive: KeyBinding[] = [
    // The help lists the five a visitor meets first; 6 to 8 work the same for a box that has them.
    { codes: digits.slice(0, 5), label: t('Передача'), down: gear },
    { codes: digits.slice(5), label: null, down: gear },
    { codes: ['KeyR'], label: t('Задній хід'), down: () => actions.gear('R') },
    { codes: ['KeyN'], label: t('Нейтраль'), down: () => actions.gear('N') },
    { codes: ['KeyB'], label: t('Педаль гальма'), ...held((on) => actions.brake(on)) },
    { codes: ['KeyC'], label: t('Педаль зчеплення'), ...held((on) => actions.clutch(on)) },
  ];
  return { gearboxes, drive };
}

/**
 * The gearbox designer's dog box: E a gear up and Q a gear down, as its Q ▼ / E ▲ taps say and as on the sequential
 * page. Only in its own context, since the boxes with a gate take their gears by a click on the table.
 */
export function designerDogKeys(shift: (direction: 1 | -1) => void): KeyBinding[] {
  return [
    { codes: ['KeyE'], label: t('Передача вгору'), down: () => shift(1) },
    { codes: ['KeyQ'], label: t('Передача вниз'), down: () => shift(-1) },
  ];
}

// ---- The pages with a section of their own (stage U5b) ----

/** Their key contexts, each its own, so that the manual page's bindings never reach them. */
export const OWN_KEY_CONTEXTS = {
  automatic: 'gearboxes/automatic',
  /** The automatic in the car: its lever over the table's keys. */
  automaticDrive: 'gearboxes/automatic/drive',
  cvt: 'gearboxes/cvt',
  dct: 'gearboxes/dct',
  powerSplit: 'gearboxes/power-split',
  sequential: 'gearboxes/sequential',
} as const;

/** A key held down: `act(true)` once as it goes down, `act(false)` as it comes up. */
const heldKey = (act: (on: boolean) => void): Pick<KeyBinding, 'down' | 'up'> => ({
  down: (event) => {
    event.preventDefault();
    if (!event.repeat) act(true);
  },
  up: (event) => {
    event.preventDefault();
    act(false);
  },
});

export interface AutomaticDriveActions {
  select(selector: 'P' | 'R' | 'N' | 'D'): void;
  /** A gear up (1) or down (-1): from D the lever goes to M, as the paddles take it. */
  tap(direction: 1 | -1): void;
  brake(on: boolean): void;
}

/**
 * The automatic in the car: the lever's P R N D, E a gear up and Q a gear down (the gear selector's keys, with the
 * same names as on the sequential page), B the brake. The + and − it once had are gone: one key, one meaning.
 */
export function automaticDriveKeys(actions: AutomaticDriveActions): KeyBinding[] {
  const lever = gearSelectorKeys({ variant: 'auto', taps: true, current: 'P' }, { select: (gear) => actions.select(gear as 'R' | 'N'), shift: (direction) => actions.tap(direction) });
  return [
    { codes: ['KeyP'], label: gearName('P'), down: () => actions.select('P') },
    ...lever,
    // D is the demonstrations' everywhere else; on the automatic's lever it is Drive, as the plan's table of keys has it.
    { codes: ['KeyD'], label: gearName('D'), down: () => actions.select('D') },
    { codes: ['KeyB'], label: t('Педаль гальма'), ...heldKey((on) => actions.brake(on)) },
  ];
}

export interface PlaybackKeyActions {
  /** The gas pressed or let go: the run plays again from the driver's request, a silent engine starting first. */
  gas(on: boolean): void;
  ignition(): void;
  mute(): void;
}

/**
 * The pages that play a run the model computed ahead (the dual-clutch's shifts, the CVT's standing start): the gas on
 * Space and ↑, S the start (here of the engine's sound, since the run turns it anyway: one key keeps one name on every
 * page), M the mute. The gas asks for the run again.
 */
export function playbackKeys(actions: PlaybackKeyActions): KeyBinding[] {
  return [
    { codes: ['Space'], reach: 'controls', label: t('Газ'), ...heldKey((on) => actions.gas(on)) },
    { codes: ['ArrowUp'], label: t('Газ'), ...heldKey((on) => actions.gas(on)) },
    { codes: ['KeyS'], label: t('Запустити двигун'), hint: t('запуск'), down: () => actions.ignition() },
    { codes: ['KeyM'], label: t('Вимкнути звук'), down: () => actions.mute() },
  ];
}

/** The hybrid, on the table and in the car: the gas, the start and the mute as on every table, B the brake. */
export function powerSplitKeys(actions: Pick<GearboxKeyActions, 'gas' | 'ignition' | 'mute' | 'brake'>): KeyBinding[] {
  const keys = gearboxKeys({ ...actions, gear: () => {}, clutch: () => {} });
  return [...keys.gearboxes, ...keys.drive.filter((k) => k.codes.includes('KeyB'))];
}

export interface SequentialKeyActions {
  gas(on: boolean): void;
  shift(direction: 1 | -1): void;
  neutral(): void;
  brake(on: boolean): void;
  ignition(): void;
  mute(): void;
}

/** The sequential page: the gas, the lever's E and Q and N from the gear selector, B the brake, S and M. */
export function sequentialKeys(actions: SequentialKeyActions): KeyBinding[] {
  // A tap of the lever is one gear, however long the key is held.
  const lever = gearSelectorKeys({ variant: 'sequential', current: 'N' }, { select: () => actions.neutral(), shift: (direction) => actions.shift(direction) });
  return [
    { codes: ['Space'], reach: 'controls', label: t('Газ'), ...heldKey((on) => actions.gas(on)) },
    { codes: ['ArrowUp'], label: t('Газ'), ...heldKey((on) => actions.gas(on)) },
    ...lever.map((b): KeyBinding => ({ ...b, down: (event) => (event.repeat ? undefined : b.down(event)) })),
    { codes: ['KeyB'], label: t('Педаль гальма'), ...heldKey((on) => actions.brake(on)) },
    { codes: ['KeyS'], label: t('Запустити двигун'), hint: t('запуск'), down: () => actions.ignition() },
    { codes: ['KeyM'], label: t('Вимкнути звук'), down: () => actions.mute() },
  ];
}
