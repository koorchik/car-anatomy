// The name of the comparison of tyres and the line under it: the car, the road and the speed.

import { t } from '../../i18n/t.ts';
import type { Comparison } from './compare.ts';
import { degrees, esc, inSentence, mm, speedText, surfaceName } from './words.ts';

export function compareHeading({ state, road, speed }: Comparison, carName: (id: string) => string): { title: string; sub: string } {
  return {
    title: t('П’ять шин, один поворот'),
    sub: [
      esc(carName(state.car)),
      ...(state.differ === 'type' ? [] : [esc(inSentence(state.types[0]!))]),
      `${esc(surfaceName(state.surface).toLowerCase())}, ${state.water > 0 ? `${t('вода {n}', { n: mm(state.water, state.water % 1 ? 1 : 0) })}, ` : ''}${degrees(road)}`,
      speedText(speed),
    ].join(' · '),
  };
}
