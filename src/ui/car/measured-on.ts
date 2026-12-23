// What a car's record took from NHTSA's weighing of another car of the same body (VehicleBody.measuredOn), in one sentence
// for the article and the body's card. The M3 E30's whole set is a 325i's; the 911 Carrera T has only a Carrera's split.

import { t } from '../../i18n/t.ts';
import type { CarBody } from '../../vehicle/car.ts';

export function measuredOnNote({ body }: CarBody): string | null {
  if (!body.measuredOn) return null;
  const car = { car: body.measuredOn };
  return body.cgKnown?.method === 'measured' && body.inertia
    ? t('Розподіл ваги, висоту центра мас і моменти інерції NHTSA виміряла на іншому авто того самого кузова, {car}, тож для цього авто вони наближені.', car)
    : t('Розподіл ваги NHTSA виміряла на іншому авто того самого кузова, {car}, тож для цього авто він наближений.', car);
}
