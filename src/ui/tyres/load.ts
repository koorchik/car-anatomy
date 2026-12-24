// What the tyres section needs before it can show an address: its host with the page the address asks for, each page a
// chunk of its own after its English.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import type { Route } from '../../shell/routes.ts';
import type { Section } from '../../shell/section.ts';

export async function loadTyres(route: Route): Promise<Section> {
  const { TyresHost } = await withDictionaries(['driving'], () => import('./host.ts'));
  const host = new TyresHost();
  await host.prepare(route);
  return host;
}
