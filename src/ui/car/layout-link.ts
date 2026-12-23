// What a car's link to the page of its drivetrain is called, in the table of the cars and in the overview's article.

import { t } from '../../i18n/t.ts';

/** `layout` is the drivetrains' page: a part-time drive has no centre differential to name (stage V7d). */
export const layoutLinkName = (layout: string): string =>
  layout === 'part-time' ? t('Повний привід: коробка, муфта заднього моста й обидва мости') : t('Повний привід: коробка, міжосьовий диференціал і мости');
