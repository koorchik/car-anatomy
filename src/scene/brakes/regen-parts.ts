// Cards of the parts that the scene 'Regeneration' has over the driveline's own: the battery, and the disc in the words of
// its false colours. English: src/i18n/en/brakes-regen.ts.

import { t } from '../../i18n/t.ts';
import type { PartDictionary } from '../parts-registry.ts';
import { BRAKE_PARTS } from './parts.ts';

/** The model's own part. */
export const REGEN_PARTS = {
  'brk.battery': {
    name: t('Тягова батарея'),
    text: t('Лежить у підлозі між осями. Зеленим заповнено стільки, скільки в ній заряду, а кульки — це енергія цього гальмування. Майже повна або холодна батарея приймає менше, а повна не бере нічого. Розмір і місце намальовано приблизно.'),
  },
} satisfies PartDictionary;

/** The model's cards beside the driveline's. */
export const regenParts = (): PartDictionary => ({
  ...REGEN_PARTS,
  'brk.disc': {
    name: t('Гальмівний диск'),
    text: t('Приймає те, чого не взяли мотори, і перетворює на тепло. Колір умовний: він показує температуру, а не світіння, бо в цій сцені диски для нього захолодні.'),
  },
  'brk.caliper': BRAKE_PARTS['brk.caliper']!,
});
