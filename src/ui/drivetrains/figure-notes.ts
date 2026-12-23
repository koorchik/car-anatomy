// What a figure of the car on a slider is worth: the maker's or a measurement, an estimate, or the visitor's own beside
// the car's. The comparison and the layouts' pages say it in the same words (decision 14 of the plan: a height of the
// centre of mass is only shown with how it is known).

import { cgHeightOf, LAYOUT_CARS } from '../../data/drive-layouts.ts';
import { t } from '../../i18n/t.ts';
import type { CarBody } from '../../vehicle/car.ts';
import { num, weightPct } from './words.ts';

export function cgHeightNote(car: CarBody, shownM: number, stockM: number): string {
  const h = cgHeightOf(car);
  if (shownM !== stockM) return t('у цього авто {h} м', { h: num(h.m, 2) });
  if (h.method === 'measured') return car.body.measuredOn ? t('виміряна NHTSA на {car}', { car: car.body.measuredOn }) : t('виміряна');
  if (h.method === 'ssf') return t('розрахунок із коефіцієнта стійкості NHTSA {n} для {car}', { n: num(h.factor, 2), car: h.ratedCar });
  return t('оцінка за класом авто: виробник її не публікує');
}

export function frontShareNote(car: CarBody, shown: number, stock: number): string {
  if (shown !== stock) return t('у цього авто {n} %', { n: weightPct(stock) });
  if (car.body.measuredOn) return t('у спокої; виміряно NHTSA на {car}', { car: car.body.measuredOn });
  const magazine = LAYOUT_CARS[car.id]?.weighedBy;
  if (magazine) return t('у спокої; зважив журнал {name}', { name: magazine });
  return car.unverified.includes('body.frontShare') ? t('у спокої; оцінка, а не дані виробника') : t('у спокої');
}
