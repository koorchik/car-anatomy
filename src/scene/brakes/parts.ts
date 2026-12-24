// Cards of the brakes section's own parts. Keys carry the prefix `brk.`; the body they stand in is the car's (`car.`).

import { t } from '../../i18n/t.ts';
import type { PartDictionary } from '../parts-registry.ts';

export const BRAKE_PARTS = {
  'brk.tyre': {
    name: t('Шина'),
    text: t('Саме вона зупиняє авто: гальмо лише гальмує колесо, а дорога гальмує шину. Більше, ніж μ, помножене на навантаження, шина не дасть, хоч би які були гальма. Коло під нею показує цю межу зараз.'),
  },
  'brk.disc': {
    name: t('Гальмівний диск'),
    text: t('Колодки стискають диск, і тертя перетворює рух на тепло. Що більший момент і що швидше крутиться диск, то більше тепла: на сцені він світиться від потужності, яку приймає. Заблокований диск не крутиться, тож тепло в ньому не виділяється: гріється й стирається шина.'),
  },
  'brk.caliper': {
    name: t('Скоба'),
    text: t('Тримає колодки над диском і притискає їх тиском рідини. У нерухомої скоби поршні стоять з обох боків диска. У плаваючої поршень лише з боку авто, а сама скоба ковзає по пальцях і притискає другу колодку. Форму тут намальовано приблизно.'),
  },
  'brk.load': {
    name: t('Вантаж над задньою віссю'),
    text: t('Навантажує задні колеса, і вони тримають сильніше. Тому завантаженому авто потрібна інша частка гальмівної сили ззаду, ніж порожньому.'),
  },
} satisfies PartDictionary;

/**
 * The balance scene's own words for parts that another scene or section calls by the same key: a drum in one piece, and the
 * bonnet of a car without an engine.
 */
const DRUM_WHOLE = {
  'brk.drum': {
    name: t('Гальмівний барабан'),
    text: t('Крутиться разом із колесом, а всередині стоять дві колодки. Педаль розводить їх, і вони труться об барабан ізсередини. На сцені він світиться від потужності, яку приймає. Як барабан сам притискає колодку, розказано на вкладці «Про гальма».'),
  },
} satisfies PartDictionary;
const NO_ENGINE = {
  'car.bonnet': { name: t('Капот'), text: t('Двигуна під ним немає: мотор стоїть низько біля своєї осі, тож спереду лишається місце для багажника.') },
  'car.bulkhead': { name: t('Передня перегородка'), text: t('Відділяє передній багажник від салону.') },
} satisfies PartDictionary;

export const balanceParts = (engine: boolean): PartDictionary => ({ ...BRAKE_PARTS, ...DRUM_WHOLE, ...(engine ? {} : NO_ENGINE) });
