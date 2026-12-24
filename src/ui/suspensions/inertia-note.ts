// Where the moments of inertia of a scene's car come from: the roll, the pitch and the handling scenes say it.

import { t } from '../../i18n/t.ts';
import type { InertiaSource } from '../../suspension-designer/roll-cars.ts';

export const inertiaNote = (source: InertiaSource): string =>
  source === 'nhtsa'
    ? t('Маса, центр мас і моменти інерції цього авто виміряла NHTSA.')
    : source === 'maker'
      ? t('Моменти інерції від виробника.')
      : t('Моменти інерції оцінено з маси, бази й колії за середніми відношеннями шістнадцяти авто, які виміряла NHTSA.');
