// The cards of what only the cylinder's page has: its gas, its flame and its plug. The metal keeps the engine's cards.

import { t } from '../../i18n/t.ts';
import type { PartDictionary } from '../parts-registry.ts';

export const CYLINDER_PARTS: PartDictionary = {
  'cyl.gas': { name: t('Газ у циліндрі'), text: t('Колір показує розраховану температуру: синій холодний заряд, фіолетовий стиснутий, помаранчевий гарячий газ. Поки горить полум’я, тут видно свіжу суміш перед ним.') },
  'cyl.flame': { name: t('Полум’я'), text: t('Поверхня, до якої дійшло полум’я від свічки. Її радіус і об’єм газу за нею беруться з розрахунку, а форма спрощена до рівної кулі, обрізаної стінками: справжній фронт зморшкуватий.') },
  'cyl.plug': { name: t('Свічка'), text: t('Підпалює суміш раніше, ніж поршень дійде до верху, бо полум’ю потрібен час. Коли саме, задає повзунок «Іскра».') },
};
