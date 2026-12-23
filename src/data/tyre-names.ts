// The names of the types of tyre, translated as they are shown. A module of its own, so that a page about tyres alone
// need not fetch the English of the test circuit's sectors with them (vehicle-names.ts, dictionary `lubrication`).

import type { TyreId } from '../vehicle/vehicle.ts';
import { t } from '../i18n/t.ts';

export const TYRE_NAMES: Record<TyreId, string> = {
  classic: t('Класичні'),
  street: t('Дорожні'),
  semi: t('Напівсліки'),
  slick: t('Сліки'),
  touring: t('Літні звичайні'),
  track200: t('Дорожні 200TW'),
  allseason: t('Всесезонні'),
  winter: t('Зимові'),
  nordic: t('Фрикційні'),
  studded: t('Шиповані'),
  offroad: t('Позашляхові'),
  rain: t('Гоночні дощові'),
};
