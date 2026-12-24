// What the tyres section needs before it can show an address: its host with the page the address asks for, each page a
// chunk of its own after its English.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import type { FirstText } from '../../shell/boot-frame.ts';
import type { Route } from '../../shell/routes.ts';
import type { Section } from '../../shell/section.ts';

export async function loadTyres(route: Route): Promise<Section> {
  const { TyresHost } = await withDictionaries(['tyres'], () => import('./host.ts'));
  const host = new TyresHost();
  await host.prepare(route);
  return host;
}

/** What the route's page says before its 3D is here (SectionEntry.text). */
export async function tyreText(route: Route): Promise<FirstText | null> {
  if (route.page === 'catalogue') return withDictionaries(['tyres', 'tyres-types', 'tyre-names'], () => import('./type-first-text.ts')).then((m) => m.firstText(route));
  if (route.page === 'attack') return withDictionaries(['tyres', 'tyres-attack', 'tyre-names'], () => import('./attack-first-text.ts')).then((m) => m.firstText(route));
  return withDictionaries(['tyres', 'tyres-article', 'tyre-names'], () => import('./first-text.ts')).then((m) => m.firstText(route));
}
