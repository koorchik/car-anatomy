// What a type of brake says before its 3D is here (SectionEntry.text): its name, the car under it and its article, the
// same the page itself writes. A chunk of data and text without the section's styles or Three.js.

import { brakePage, type BrakePage } from '../../data/brakes.ts';
import { carBodyById } from '../../data/car-bodies.ts';
import { t } from '../../i18n/t.ts';
import type { FirstText } from '../../shell/boot-frame.ts';
import { modelNoteHtml } from '../../shell/model-note.ts';
import type { Route } from '../../shell/routes.ts';
import type { CarBody } from '../../vehicle/car.ts';
import { brakeArticleHtml } from './article.ts';
import { BRAKE_ARTICLES } from './articles.ts';
import { brakesOfRoute } from './pages.ts';
import { esc } from './words.ts';

/** The page's name and the line under it: the car that stands for the type and its years. */
export const brakeHeading = (page: BrakePage, car: Pick<CarBody, 'name' | 'years'>): { title: string; sub: string } => ({
  title: page.title(),
  sub: `${esc(car.name)}, ${esc(car.years.replace('-', '–'))}`,
});

export async function firstText(route: Route): Promise<FirstText | null> {
  const id = brakesOfRoute(route);
  if (id === null) return null;
  const page = brakePage(id)!;
  const car = carBodyById(page.car)!;
  const article = await BRAKE_ARTICLES[id]();
  return { ...brakeHeading(page, car), panel: { heading: t('Про гальма'), tabs: true, note: modelNoteHtml(), html: brakeArticleHtml(page, article, car) } };
}
