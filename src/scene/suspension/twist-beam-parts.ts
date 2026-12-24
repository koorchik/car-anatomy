// Cards of a twist beam's parts (twist-beam-model.ts): the beam, its arms, the bar inside it and the wheel end shared
// with the corners (parts.ts). Only the keys the axle draws get a card. English: src/i18n/en/suspension.ts.

import { t } from '../../i18n/t.ts';
import type { PartInfo } from '../parts-info.ts';
import { SUSPENSION_PARTS } from './parts.ts';
import { keysOf } from '../../shared/keys.ts';
import type { PartKey } from '../part-keys.ts';

export const TWIST_BEAM_PARTS = {
  'susp.twist-beam': {
    name: t('Скручувана балка'),
    text: t('Поперечка між двома важелями, жорстка на згин і м’яка на кручення: зазвичай профіль, відкритий донизу. Коли обидва колеса йдуть угору разом, вона лише повертається з важелями. Коли одне колесо йде вгору, а друге ні, вона закручується, і цей опір працює як стабілізатор. Жовта смужка на ній показує закручування.'),
  },
  'susp.twist-beam-arm': {
    name: t('Поздовжній важіль балки'),
    text: t('Тягнеться від сайлентблока на кузові назад до маточини. Обидва важелі приварено до балки, тож у спільному ході вони хитаються, як звичайні поздовжні важелі, а на крені кожен повертається навколо лінії від свого сайлентблока до центра згину балки.'),
  },
  'susp.twist-beam-bar': {
    name: t('Стабілізатор у балці'),
    text: t('Сталевий пруток або труба всередині профілю балки, приварена до неї біля важелів. Закручується разом із балкою й додає їй жорсткості на кручення, тож окремого стабілізатора з тягами не треба.'),
  },
  'susp.bush': {
    name: t('Сайлентблок'),
    text: t('Гумова втулка у вушку важеля на кузові. Двома такими втулками вісь тримається на кузові, і від них же залежить, як вона піддається бічній силі.'),
  },
  'susp.spring': {
    name: t('Пружина'),
    text: t('Стоїть на майданчику важеля біля маточини й упирається в кузов. Важелі з балкою тримають колесо, тож пружина лише несе вагу й приймає удари.'),
  },
  'susp.damper': {
    name: t('Амортизатор'),
    text: t('Нижнім вушком кріпиться до важеля біля маточини, верхнім до кузова. Гасить коливання кузова й підскакування колеса.'),
  },
  'susp.hub': {
    name: t('Маточина'),
    text: t('Обертається на підшипнику на цапфі, привареній до кінця важеля. Розвал і сходження задано кутом цієї цапфи, тож регулювати їх нічим.'),
  },
  'susp.caliper': {
    name: t('Супорт'),
    text: t('Закріплений на кінці важеля й охоплює диск. На багатьох легких авто ззаду стоять барабанні гальма, тут намальовано диск.'),
  },
  'susp.body': {
    name: t('Кузов'),
    text: t('Підлога над віссю, кронштейни сайлентблоків і чашки пружин та амортизаторів.'),
  },
} satisfies Record<string, PartInfo>;

const SHARED = ['susp.tyre', 'susp.wheel', 'susp.brake-disc'] as const;

/** Cards of the parts a twist beam draws, under the keys it tags them with (`key` adds the axle's space). */
export function twistBeamParts(bar: boolean, key: (k: PartKey) => PartKey = (k) => k): Record<string, PartInfo> {
  const out: Record<string, PartInfo> = {};
  for (const k of keysOf(TWIST_BEAM_PARTS)) if (bar || k !== 'susp.twist-beam-bar') out[key(k)] = TWIST_BEAM_PARTS[k];
  for (const k of SHARED) out[key(k)] = SUSPENSION_PARTS[k];
  return out;
}
