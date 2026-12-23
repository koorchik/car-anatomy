// The layouts of the drive in a word or two, for the neighbours' buttons (CatalogueItem.short): on a layout's own page
// and in the comparison, which walks the same layouts by their cars.

import type { DriveLayoutId } from '../../data/drive-layouts.ts';
import { t } from '../../i18n/t.ts';

export const layoutShort = (id: DriveLayoutId): string =>
  ({
    fwd: t('Передній'),
    fr: t('Задній'),
    mr: t('Двигун у базі'),
    rr: t('Двигун ззаду'),
    'part-time': t('Підключний'),
    'full-time': t('Постійний'),
    'centre-lsd': t('Самоблок'),
    'hang-on': t('Муфта ззаду'),
    'hang-on-rear': t('Муфта спереду'),
    vectoring: t('Векторизація'),
    electric: t('Електричний'),
  })[id];
