// Part cards of the tooth lab's pair (stage K8, scene/gearbox/tooth-pair-model.ts), keyed `gbx-lab-…`. The model
// carries them as its own words (SceneModel.parts); the lab's chunk registers their dictionary, gearbox-teeth.

import { t } from '../../i18n/t.ts';
import type { PartDictionary } from '../parts-registry.ts';

export const TOOTH_PARTS = {
  'gbx-lab-pinion': {
    name: t('Шестірня'),
    text: t('Менша шестерня пари, із заданими кількістю зубців, зміщенням і нахилом. Її зубці нарізала рейка, тож якщо зубців замало, рейка підрізала їх біля основи.'),
  },
  'gbx-lab-wheel': {
    name: t('Колесо'),
    text: t('Більша шестерня пари, 30 зубців. Вона бере зміщення шестірні з протилежним знаком, тож міжосьова відстань не змінюється.'),
  },
  'gbx-lab-shaft': { name: t('Вал'), text: t('Вал, на якому сидить шестерня.') },
  'gbx-lab-base-circle': {
    name: t('Основне коло'),
    text: t('Коло, з якого змотується нитка, що малює евольвенту. Нижче нього евольвенти немає.'),
  },
  'gbx-lab-line': {
    name: t('Лінія зачеплення'),
    text: t('Спільна дотична до двох основних кіл. Зубці торкаються лише на ній, і сила між ними йде вздовж неї. Помаранчева ділянка — там, де обидва профілі евольвентні: тут пара справді в контакті.'),
  },
  'gbx-lab-contact': {
    name: t('Лінія контакту'),
    text: t('Де зараз торкаються зубці. У прямозубої пари це відрізок уздовж усього зубця, у косозубої він іде навскіс, і пар у контакті більше.'),
  },
} satisfies PartDictionary;
