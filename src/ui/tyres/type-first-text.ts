// What a tyre type's page says before its 3D is here (SectionEntry.text): its name, the wheel under it and its article,
// the same the page itself writes. A chunk of data and text without styles or Three.js.

import { carBodyById } from '../../data/car-bodies.ts';
import { TYRE_NAMES } from '../../data/tyre-names.ts';
import { t } from '../../i18n/t.ts';
import type { FirstText } from '../../shell/boot-frame.ts';
import { modelNoteHtml } from '../../shell/model-note.ts';
import type { Route } from '../../shell/routes.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { typeOfRoute } from './catalogue.ts';
import { carOn } from './lanes.ts';
import { patchStateOf } from './patch-state.ts';
import type { CompareState } from './state.ts';
import { typeArticleHtml, typeModelHtml } from './type-article.ts';
import { esc, sizeText } from './words.ts';

/** The page's name and the line under it: whose wheel the tyre is on, and its size there. */
export const typeHeading = (type: TyreId, state: CompareState): { title: string; sub: string } => ({
  title: TYRE_NAMES[type],
  sub: [esc(carBodyById(state.car)!.name), state.axle === 0 ? t('переднє колесо') : t('заднє колесо'), sizeText(carOn(state, type).set.sizes[state.axle])].join(' · '),
});

export function firstText(route: Route): FirstText | null {
  const type = typeOfRoute(route);
  if (!type) return null;
  return { ...typeHeading(type, patchStateOf(type, route.query)), panel: { heading: t('Про шини'), tabs: true, note: modelNoteHtml(), html: typeArticleHtml(type) + typeModelHtml() } };
}
