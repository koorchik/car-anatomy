// What a car's overview says before its 3D is here (SectionEntry.text): the car's name, the line under it and its
// article. A chunk of data and text without styles or Three.js, all of which the page needs anyway.

import { carById } from '../../data/cars.ts';
import { t } from '../../i18n/t.ts';
import type { FirstText } from '../../shell/boot-frame.ts';
import { modelNoteHtml } from '../../shell/model-note.ts';
import type { Route } from '../../shell/routes.ts';
import { carArticleHtml, escapeHtml } from './article.ts';
import { summaryLine } from './markup.ts';
import { overviewCarId } from './overview-cars.ts';
import { PAGES } from './overview-pages.ts';

export function firstText(route: Route): FirstText | null {
  const car = route.page === 'overview' ? carById(overviewCarId(route.path)) : undefined;
  if (!car) return null;
  return { title: car.name, sub: escapeHtml(summaryLine(car)), panel: { heading: t('Про авто'), tabs: false, note: modelNoteHtml(), html: carArticleHtml(car, PAGES) } };
}
