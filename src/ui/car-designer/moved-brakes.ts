// What the panel says when another car takes over a build whose brakes are not its own (stage BQ3): they stay in the car,
// and its rims may have no room for them as they were.

import { brakesMoved, type RefittedAxle } from '../../car-designer/brakes.ts';
import type { CarBuild } from '../../car-designer/build.ts';
import { donorName } from '../../data/brake-finding-words.ts';
import { t } from '../../i18n/t.ts';

function axleText({ end, kind, wasMm, nowMm }: RefittedAxle): string {
  const mm = { was: Math.round(wasMm), now: Math.round(nowMm) };
  if (kind === 'disc') return end === 'F' ? t('передній диск {was} → {now} мм', mm) : t('задній диск {was} → {now} мм', mm);
  return end === 'F' ? t('передній барабан {was} → {now} мм', mm) : t('задній барабан {was} → {now} мм', mm);
}

/** Empty where no brakes moved from one car to another. */
export function movedBrakesText(was: Pick<CarBuild, 'donor' | 'brakes'>, now: Pick<CarBuild, 'donor' | 'brakes'>): string {
  const smaller = brakesMoved(was, now);
  if (!smaller) return '';
  const stay = t('Гальма збірки лишилися, а авто тепер інше: {car}.', { car: donorName(now.donor) });
  return smaller.length
    ? `${stay} ${t('Щоб умістилися в його ободи, їх зменшено: {what}.', { what: smaller.map(axleText).join(', ') })}`
    : `${stay} ${t('У його ободи вони вміщуються без змін.')}`;
}
