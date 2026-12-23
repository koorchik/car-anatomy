// The drive of a build in words (stage V9c), for the panel, the line under the title and the drive's caption. The
// drivetrain designer has the full account of a design (src/ui/drivetrains/designer/words.ts); here one phrase says it.

import { numberLocale } from '../i18n/locale.ts';
import { t } from '../i18n/t.ts';
import type { DrivelineChoice } from './build.ts';
import { drivenOf } from './driveline.ts';

const pct = (share: number): string => (100 * share).toLocaleString(numberLocale, { maximumFractionDigits: 0 });
const split = (front: number): string => t('повний привід {split}', { split: `${pct(front)}:${pct(1 - front)}` });

/** Which wheels the build drives and what joins its axles. */
export function drivelineName(choice: DrivelineChoice): string {
  const driven = drivenOf(choice);
  if (driven !== 'both') return driven === 'front' ? t('передній привід') : t('задній привід');
  if (!('design' in choice)) return split((choice as { frontShare: number }).frontShare);
  const { cls, centreSplit } = choice.design;
  return cls === 'permanent' ? split(centreSplit) : cls === 'part-time' ? t('повний привід, який підключає водій') : t('повний привід через муфту');
}
