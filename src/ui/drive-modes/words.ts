// What the pages say of a car's drive modes (stage W10): one sentence of what a mode changes and what it does not, and the
// figures of it that are ours. Built from the set itself (src/data/drive-modes.ts), so a box whose modes only shift
// differently does not speak of its pedal. Shared by the scene of two cars and by the drive: their dictionary is drive-modes.

import type { DriveModeSet } from '../../data/drive-modes.ts';
import type { DriveModeDef } from '../../drivetrain/control/drive-mode.ts';
import { t } from '../../i18n/t.ts';

/** A list in words: «a», «a and b», «a, b and c». */
const listed = (parts: readonly string[]): string => (parts.length < 2 ? (parts[0] ?? '') : t('{list} й {last}', { list: parts.slice(0, -1).join(', '), last: parts[parts.length - 1]! }));

const some = (set: DriveModeSet, changes: (m: DriveModeDef) => boolean): boolean => set.modes.some(changes);

/** What a mode of this set changes, and that the engine's full torque is not among it. */
export function modeSentence(set: DriveModeSet): string {
  const parts = [
    ...(some(set, (m) => m.pedalPower !== 1) ? [t('відгук на педаль газу')] : []),
    ...(some(set, (m) => m.shift.later > 0 || m.shift.topGear !== null) ? [t('перемикання')] : []),
    ...(some(set, (m) => m.coupling.gain !== 1 || m.coupling.preloadNm > 0) ? [t('муфту другої осі')] : []),
  ];
  return t('Режим міняє {parts}, а не повну потужність двигуна.', { parts: listed(parts) });
}

/** By the figure of a mode, or by the part it belongs to. */
const ESTIMATE: Readonly<Record<string, () => string>> = {
  pedalPower: () => t('відгук на педаль газу'),
  'shift.later': () => t('точки перемикання'),
  'shift.hysteresis': () => t('точки перемикання'),
  'shift.cornerMs2': () => t('коли коробка тримає передачу на повороті'),
  'shift.time': () => t('час перемикання'),
  coupling: () => t('сила стискання муфти'),
  idleRaiseRpm: () => t('оберти холостого ходу'),
  espBands: () => t('поріг спрацювання ESP'),
};

/** The set's figures no maker publishes, by their names. Throws for a path without a name. */
export function modeEstimates(set: DriveModeSet): string[] {
  const names = set.unverified.map((path) => {
    const figure = path.replace(/^modes\[\d+\]\./, '');
    const name = ESTIMATE[figure] ?? ESTIMATE[figure.split('.')[0]!];
    if (!name) throw new Error(`drive modes: no name for the estimate ${path}`);
    return name();
  });
  return [...new Set(names)];
}

/** That a mode's figures are ours, in one sentence. */
export const estimateSentence = (set: DriveModeSet): string => t('Чисел для своїх режимів виробник не публікує, тож тут наша оцінка: {list}.', { list: modeEstimates(set).join(', ') });

/** The buttons of the car's switch, the chosen one pressed. */
export const modeButtonsHtml = (set: DriveModeSet, chosen: string): string => set.modes.map((m) => `<button type="button" data-v="${m.id}" aria-pressed="${m.id === chosen}">${m.name}</button>`).join('');
