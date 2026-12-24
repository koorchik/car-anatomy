// The cars a layout is shown on, and the ways into the layouts (stage W5): the page's own car with its other ones as the
// catalogue's variants, which the shell draws as chips under the title and the table as links on the card, and the
// layouts themselves as a row of chips on the comparison. A layout with one car has no variants, so its page and its card
// say nothing of a choice there is not. Pure functions over the pages' registry (src/data/drive-layouts.ts).

import { carBodyById } from '../../data/car-bodies.ts';
import { LAYOUT_PAGES, layoutLabel, type DriveLayoutPage } from '../../data/drive-layouts.ts';
import { t } from '../../i18n/t.ts';
import type { CatalogueCardLink, CatalogueVariant } from '../../shell/catalogue.ts';
import type { Route } from '../../shell/routes.ts';
import type { PageAction } from '../../shell/title-block.ts';
import { layoutHref, layoutOfRoute, layoutOpen } from './pages.ts';
import { layoutShort } from './short-names.ts';
import type { BodyCarId } from '../../data/ids.ts';

/** The cars a page lets the visitor choose from, its own first; none while it has only one or is still to open. */
const choiceOf = ({ id, car, variants }: DriveLayoutPage): readonly BodyCarId[] => (variants.length && layoutOpen(id) ? [car, ...variants] : []);

/** The page's own car goes by the layout's id, as the own example of every section's item does. */
const variantId = (page: DriveLayoutPage, car: BodyCarId): string => (car === page.car ? page.id : car);

export const carYears = (car: BodyCarId): string => carBodyById(car)!.years.replace('-', '–');
export const carLine = (car: BodyCarId): string => `${carBodyById(car)!.name}, ${carYears(car)}`;

export const layoutVariants = (page: DriveLayoutPage): CatalogueVariant[] =>
  choiceOf(page).map((car) => ({ id: variantId(page, car), href: layoutHref(page.id, car), title: () => carLine(car) }));

/** The same cars as the links of the layout's card in the table. */
export const layoutCardLinks = (page: DriveLayoutPage): CatalogueCardLink[] =>
  choiceOf(page).map((car) => ({ id: variantId(page, car), href: layoutHref(page.id, car), title: carBodyById(car)!.name, sub: carYears(car) }));

/** The layout an address of the pages shows, and which of its cars where there is a choice. */
export function locateLayout(route: Route, pages: readonly DriveLayoutPage[] = LAYOUT_PAGES): { item: string; variant?: string } | null {
  const at = layoutOfRoute(route, pages);
  if (!at) return null;
  const page = pages.find((p) => p.id === at.id)!;
  return page.variants.length ? { item: at.id, variant: variantId(page, at.car) } : { item: at.id };
}

/**
 * A chip for every layout whose page is open, in the order of the pages, by the short name the neighbours' buttons over
 * it carry, so that all of them fit two lines; `go` opens its address.
 */
export const layoutChips = (go: (href: string) => void, pages: readonly DriveLayoutPage[] = LAYOUT_PAGES): PageAction[] =>
  pages.filter((p) => layoutOpen(p.id)).map((p) => ({ key: `layout:${p.id}`, label: layoutShort(p.id), chips: t('Відкрити тип'), named: true, hint: layoutLabel(p.id), run: () => go(layoutHref(p.id)) }));
