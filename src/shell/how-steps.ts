// The steps of the beginner's route «How a car works» as the shell knows them: their words in the address
// (#/how/<step>) and their names. The way back to a step ('← Step 5: Transmission') is drawn on pages of every section,
// so this list is apart from the page's own data (src/ui/how/steps.ts, which takes both from here) and its chunk.

import { t } from '../i18n/t.ts';

/** In the order of the route. */
export const HOW_STEP_IDS = ['fuel', 'piston', 'crank', 'clutch', 'gears', 'differential', 'tyre', 'spring', 'brakes', 'whole'] as const;
export type HowStepId = (typeof HOW_STEP_IDS)[number];

/** The heading of each step's card. */
export const HOW_STEP_TITLES: Readonly<Record<HowStepId, () => string>> = {
  fuel: () => t('Крапля пального'),
  piston: () => t('Поршень'),
  crank: () => t('Колінвал'),
  clutch: () => t('Зчеплення'),
  gears: () => t('Коробка передач'),
  differential: () => t('Диференціал'),
  tyre: () => t('Шина'),
  spring: () => t('Пружина й амортизатор'),
  // In the plural: one t() text has one English, and the singular is already the dynamometer's absorber.
  brakes: () => t('Гальма'),
  whole: () => t('Одне авто з багатьох'),
};

const RETURN_PREFIX = 'how-';

/** What `ret=` says on a page opened from a step: 'how-gears'. */
export const howReturn = (id: HowStepId): string => `${RETURN_PREFIX}${id}`;

/** The step a `ret=` leads back to; null for another value (ret=car) and for a step nobody knows. */
export function stepOfReturn(ret: string | undefined): HowStepId | null {
  if (!ret?.startsWith(RETURN_PREFIX)) return null;
  return HOW_STEP_IDS.find((id) => id === ret.slice(RETURN_PREFIX.length)) ?? null;
}

/** '← Step 5' and '← 5', where the row over the page's name has no room for more. */
export const howBackShort = (id: HowStepId): string[] => {
  const n = HOW_STEP_IDS.indexOf(id) + 1;
  return [t('← Крок {n}', { n }), `← ${n}`];
};

/** '← Step 5: Transmission', the shell's way back to a step. */
export const howBackLabel = (id: HowStepId): string => t('← Крок {n}: {title}', { n: HOW_STEP_IDS.indexOf(id) + 1, title: HOW_STEP_TITLES[id]() });
