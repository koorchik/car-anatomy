// Where the route goes on after its last step (the walks of the first visitors, X13): the route ends with a car whose every
// part the visitor has seen, so it hands them that car to drive, the builder for a car of their own, and its engine to
// start. They stand on the card in place of «Next» (StepCard.onward), each with the way back to the step.

import { carById } from '../../data/cars.ts';
import { t } from '../../i18n/t.ts';
import type { OnwardLink } from '../../shell/demos.ts';
import { carModeHref } from '../car/modes.ts';
import { fromStep } from './others.ts';
import { HOW_CAR } from './steps.ts';

/** The ways on, the main one first. `car`: the one on the stage. */
export const onward = (car = HOW_CAR): OnwardLink[] =>
  [
    { href: carModeHref(car, 'drive'), label: t('Проїхатися цим авто') },
    { href: '#/car/designer', label: t('Зібрати своє авто') },
    { href: `#/engines/${carById(car)!.engine}`, label: t('Завести двигун') },
  ].map(({ href, label }) => ({ href: fromStep(href, 'whole'), label }));
