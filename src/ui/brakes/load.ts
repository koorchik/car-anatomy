// What the brakes section needs before it can show an address: its host with the page the address asks for, each page a
// chunk of its own after its English.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import type { FirstText } from '../../shell/boot-frame.ts';
import type { Route } from '../../shell/routes.ts';
import type { Section } from '../../shell/section.ts';

export async function loadBrakes(route: Route): Promise<Section> {
  const { BrakesHost } = await withDictionaries([], () => import('./host.ts'));
  const host = new BrakesHost();
  await host.prepare(route);
  return host;
}

/** What the route's page says before its 3D is here (SectionEntry.text). The designer is named by the menu. */
export async function brakeText(route: Route): Promise<FirstText | null> {
  if (route.page === 'designer') return null;
  if (route.page === 'stop') return withDictionaries(['brakes', 'brakes-stop', 'drive-names', 'driving'], () => import('./stop/first-text.ts')).then((m) => m.firstText(route));
  return withDictionaries(['brakes', 'drive-names', 'driving'], () => import('./first-text.ts')).then((m) => m.firstText(route));
}
