// Names of the vehicle core's ids, for pages to show. The core (src/vehicle/) holds ids only and never imports t(),
// so a module that reaches the audio worklet or loads before a section's dictionary never carries text.

import { t } from '../i18n/t.ts';
import type { TestSectorId } from '../vehicle/track.ts';
import type { TyreId } from '../vehicle/vehicle.ts';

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

export const SECTOR_NAMES: Record<TestSectorId, string> = {
  'start-finish': t('Пряма старт-фініш'),
  hairpin: t('Шпилька'),
  chicane: t('Шикана'),
  slalom: t('Слалом'),
  'fast-sweeper': t('Швидка дуга'),
  'back-straight': t('Задня пряма з горбом'),
  carousel: t('Карусель'),
  'right-hander': t('Правий'),
};

/** A sector's name for a page; an id of another circuit shows as it is. */
export const sectorName = (id: string): string => SECTOR_NAMES[id as TestSectorId] ?? id;

export const TRACK_NAMES: Record<string, string> = {
  test: t('Тестове коло'),
};
