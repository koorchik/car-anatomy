// What the engines section needs before it can show an address. The loader (src/main.ts) carries this, so it holds
// nothing but the chunks to fetch: the section's own, the page's when the address opens the designer, the oil or the
// cylinder, and the dyno's, the layers' and the forces' when the address asks for them.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import { sectionQuery, type Route } from '../../shell/routes.ts';
import type { Section } from '../../shell/section.ts';
import { CYLINDER, DESIGNER, DYNO, FORCES, LAYER_CODE, SUMP } from './chunks.ts';
import { enginesPage, isToolPage, routeForces, routeLayers } from './routes.ts';

export async function loadEngines(route: Route): Promise<Section> {
  const page = enginesPage(route);
  // Fetched side by side, so the first view is the page asked for and not the catalogue on its way there. A page whose
  // code fails to come still leaves the section to show: the section asks for that code again when it opens the page.
  const pageCode = page === 'designer' ? DESIGNER.load() : page === 'sump' ? SUMP.load() : page === 'cylinder' ? CYLINDER.load() : null;
  // The dyno an address asks for (?m=dyno) comes alongside too; the section turns it on once it is here.
  const featureCode = !isToolPage(route) && sectionQuery('engines', route.query).m === 'dyno' ? DYNO.load() : null;
  // So do the layers (?l=oil,coolant): their code is built onto the model as soon as the section shows it.
  const layerCode = !isToolPage(route) && routeLayers(route)?.length ? LAYER_CODE.load() : null;
  // And the arrows of the inertia forces (?l=forces).
  const forcesCode = !isToolPage(route) && routeForces(route) ? FORCES.load() : null;
  const [{ EnginesSection }] = await Promise.all([
    withDictionaries(['engines', 'engine-common', 'engine-records'], () => import('./section.ts')),
    pageCode?.catch(() => null),
    featureCode?.catch(() => null),
    layerCode?.catch(() => null),
    forcesCode?.catch(() => null),
  ]);
  return new EnginesSection();
}
