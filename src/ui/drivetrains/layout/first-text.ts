// What a layout's page says before its 3D is here (SectionEntry.text): its name, the car under it and the beginning of
// its article, down to the car's figures. Those, and the links under them, are worked out from the car's gearbox, engine
// and drive, which come with the page: the page's own article goes on where this one stops (article.ts).

import { carBodyById } from '../../../data/car-bodies.ts';
import { layoutLabel, layoutPage, type DriveLayoutPage } from '../../../data/drive-layouts.ts';
import { t } from '../../../i18n/t.ts';
import type { FirstText } from '../../../shell/boot-frame.ts';
import { modelNoteHtml } from '../../../shell/model-note.ts';
import type { Route } from '../../../shell/routes.ts';
import type { CarBody } from '../../../vehicle/car.ts';
import { LAYOUT_ROWS, layoutOfRoute } from '../pages.ts';
import { esc, j1952Name } from '../words.ts';
import { articleOpening } from './article-opening.ts';

/** The page's name and the line under it: the car, its years and how SAE J1952 sorts the drive. */
export const layoutHeading = (page: DriveLayoutPage, car: Pick<CarBody, 'name' | 'years'>): { title: string; sub: string } => ({
  title: layoutLabel(page.id),
  sub: `${esc(car.name)}, ${esc(car.years.replace('-', '–'))}${page.j1952 ? ` · ${j1952Name(page.j1952)}` : ''}`,
});

export async function firstText(route: Route): Promise<FirstText | null> {
  const asked = layoutOfRoute(route);
  if (!asked) return null;
  const article = await LAYOUT_ROWS[asked.id].article();
  const car = carBodyById(asked.car)!;
  return { ...layoutHeading(layoutPage(asked.id)!, car), panel: { heading: t('Про привід'), tabs: true, note: modelNoteHtml(), html: articleOpening(article, car) } };
}
