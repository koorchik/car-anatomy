// Cards of the lap's car beside its body's own (src/scene/car/body-parts.ts): the tyre by its temperature, the wheel.

import { t } from '../../i18n/t.ts';
import type { PartInfo } from '../parts-info.ts';

export const ATTACK_PARTS = {
  'tyr.tyre': {
    name: t('Температура шини'),
    text: t('Колір показує, чи протектор у робочому вікні температур цього типу шин: синя шина ще холодна, зелена працює, світло-помаранчева перегріта. Ширину й діаметр узято з напису на боковині, а саме світіння мальоване: справжня гума на колі не світиться.'),
  },
  'tyr.wheel': {
    name: t('Диск і гальмо за ним'),
    text: t('Діаметр диска теж із напису на шині. Малюнок спиць і гальма умовний: на колі вони лише показують, як крутиться колесо.'),
  },
} satisfies Record<string, PartInfo>;
