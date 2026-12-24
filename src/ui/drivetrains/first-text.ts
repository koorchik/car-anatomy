// What the comparison of drives (#/drivetrains) says before its 3D is here (SectionEntry.text): its name, the line under
// it and its article, the same the page itself writes. A chunk of data and text without styles or Three.js.

import { carBodyById } from '../../data/car-bodies.ts';
import type { LayoutCarId } from '../../data/drive-layouts.ts';
import { t } from '../../i18n/t.ts';
import { oneOf } from '../../shared/parse.ts';
import type { FirstText } from '../../shell/boot-frame.ts';
import { modelNoteHtml } from '../../shell/model-note.ts';
import { sectionQuery, type QueryText, type Route } from '../../shell/routes.ts';
import { shoeOf, type Shoe } from '../../tyres/shoes.ts';
import { ROAD_SURFACE_IDS, type RoadSurfaceId } from '../../vehicle/surface.ts';
import { shoeName } from '../widgets/shoe.ts';
import { articleHtml } from './article.ts';
import { compareCarOf } from './race.ts';
import { esc, surfaceName } from './words.ts';

export interface CompareChoice {
  car: LayoutCarId;
  surface: RoadSurfaceId;
  tyre: Shoe;
}

/** The car, the road and its tyres an address asks for. */
export function compareChoice(query: QueryText): CompareChoice {
  const asked = sectionQuery('drivetrains', query);
  return { car: compareCarOf(query), surface: oneOf(ROAD_SURFACE_IDS, asked.g) ?? 'dry', tyre: shoeOf(asked.t) };
}

/** The page's name and the line under it. */
export const compareHeading = ({ car, surface, tyre }: CompareChoice): { title: string; sub: string } => ({
  title: t('Передній, задній чи повний: хто рушить першим'),
  sub: `${esc(carBodyById(car)!.name)} · ${esc(surfaceName(surface).toLowerCase())}${tyre === 'weather' ? '' : ` · ${esc(t('шини: {name}', { name: shoeName(tyre).toLowerCase() }))}`}`,
});

export const firstText = (route: Route): FirstText => ({
  ...compareHeading(compareChoice(route.query)),
  panel: { heading: t('Про привід'), tabs: true, note: modelNoteHtml(), html: articleHtml() },
});
