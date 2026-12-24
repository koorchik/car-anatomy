// What the diagnoses found, as the last figure under a designer's name: the worst kind of finding and how many there
// are of it, or that the list is empty. «Clean» is said of an empty list alone, so the line never contradicts the list
// a visitor reads in 'Performance'; a press opens the list there (TitleFigure.opens).

import { t } from '../../i18n/t.ts';
import type { TitleFigure } from '../../shell/title-block.ts';

type Severity = 'fatal' | 'warning' | 'note';

/** Worst first. The words are the ones the list itself gives each finding. */
const KINDS: ReadonlyArray<{ severity: Severity; label: () => string; tone?: TitleFigure['tone'] }> = [
  { severity: 'fatal', label: () => t('Небезпечно'), tone: 'bad' },
  { severity: 'warning', label: () => t('Увага'), tone: 'warn' },
  { severity: 'note', label: () => t('Примітки') },
];

/** `opens` finds the list in 'Performance'. */
export function diagnosesFigure(diagnoses: ReadonlyArray<{ severity: Severity }>, opens: string): TitleFigure {
  for (const { severity, label, tone } of KINDS) {
    const count = diagnoses.filter((d) => d.severity === severity).length;
    if (count) return { label: `${label()}:`, value: String(count), tone, opens };
  }
  return { label: `${t('Діагнози')}:`, value: t('немає'), tone: 'ok', opens };
}
