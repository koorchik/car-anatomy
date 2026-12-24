// Cards of the wheel of the scene «Patch» (patch-model.ts): the cut tyre's layers and the patch as the suspensions tell
// them, and the wheel and the whole tyre in this section's words.

import { t } from '../../i18n/t.ts';
import type { PartInfo } from '../parts-info.ts';
import { TYRE_PARTS } from '../suspension/tyre-parts.ts';

export const PATCH_PARTS = {
  ...TYRE_PARTS,
  'susp.tyre': {
    name: t('Боковина й дно канавок'),
    text: t('Шина без блоків протектора. Унизу вона сплющена рівно на стільки, на скільки просідає під цим навантаженням, а пласка вона саме там, де намальовано пляму. Рисунок протектора показує тип шини, а не виріб якоїсь марки.'),
  },
  'susp.wheel': {
    name: t('Колесо'),
    text: t('Диск, на якому сидить шина. Діаметр тут такий, як у цього авто, а ширину взято як частку ширини шини: це оцінка для малюнка.'),
  },
} satisfies Record<string, PartInfo>;
