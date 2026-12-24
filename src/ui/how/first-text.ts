// What a step of «How a car works» says before its page is here (SectionEntry.text): the route's name and the step's card.

import { t } from '../../i18n/t.ts';
import type { FirstText } from '../../shell/boot-frame.ts';
import type { Route } from '../../shell/routes.ts';
import { HOW_STEPS, howStepAt } from './steps.ts';

export function firstText(route: Route): FirstText {
  const at = howStepAt(route.path);
  const step = HOW_STEPS[at]!;
  return {
    title: t('Як працює авто'),
    sub: t('Десять кроків від краплі пального до колеса на BMW M3 (E30)'),
    card: { count: t('Крок {n} з {count}', { n: at + 1, count: HOW_STEPS.length }), title: step.title(), text: step.text() },
  };
}
