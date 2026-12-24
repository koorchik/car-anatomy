// The drive of a build in words (stage V9c), for the panel, the line under the title and the drive's caption. The
// drivetrain designer has the full account of a design (src/ui/drivetrains/designer/words.ts); here one phrase says it.

import { t } from '../i18n/t.ts';
import type { DrivelineChoice } from './build.ts';
import { drivenOf } from './driveline.ts';

/** The rear takes what the rounded front leaves: 52.5 % reads 53:47, not 53:48. */
const split = (front: number): string => {
  const f = Math.round(100 * front);
  return t('повний привід {split}', { split: `${f}:${100 - f}` });
};

/** Which wheels the build drives and what joins its axles. */
export function drivelineName(choice: DrivelineChoice): string {
  const driven = drivenOf(choice);
  if (driven !== 'both') return driven === 'front' ? t('передній привід') : t('задній привід');
  if (!('design' in choice)) return split((choice as { frontShare: number }).frontShare);
  const { cls, centreSplit } = choice.design;
  return cls === 'permanent' ? split(centreSplit) : cls === 'part-time' ? t('повний привід, який підключає водій') : t('повний привід через муфту');
}
