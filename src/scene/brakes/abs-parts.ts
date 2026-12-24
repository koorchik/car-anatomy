// The cards of the scene 'ABS': the disc brake's and the modulator's own, and what only this scene draws. Its English is
// the 'brakes-abs' dictionary, beside 'brakes-corner' and 'brake-hydraulics'.

import type { BrakeSpec } from '../../brakes/spec.ts';
import { t } from '../../i18n/t.ts';
import type { PartDictionary } from '../parts-registry.ts';
import { CORNER_BRAKE_PARTS } from './corner-parts.ts';
import { hydraulicParts } from './hydraulic-parts.ts';

export const ABS_PARTS = {
  'brk.patch': {
    name: t('Пляма контакту'),
    text: t('Тут шина торкається дороги, і все гальмування йде через цю пляму завбільшки з долоню. Зелена частина протектора тримається за асфальт, червона вже ковзає. Коли колесо заблоковано, ковзає вся пляма. На малюнку вона довша, ніж насправді: її довжину взято як хорду круглого колеса.'),
  },
  'brk.slip-marks': {
    name: t('Мітки ковзання'),
    text: t('Відстань між мітками на шині й на дорозі однакова. Коли колесо котиться, кожна його мітка лягає на мітку дороги. Коли воно ковзає, його мітки відстають.'),
  },
} satisfies PartDictionary;

export const absParts = (spec: BrakeSpec): PartDictionary => ({ ...CORNER_BRAKE_PARTS, ...hydraulicParts(spec), ...ABS_PARTS });
