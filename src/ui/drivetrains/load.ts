// What the drivetrains section needs before it can show an address: its host with the page the address asks for, each
// page a chunk of its own after its English.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import type { FirstText } from '../../shell/boot-frame.ts';
import type { Route } from '../../shell/routes.ts';
import type { Section } from '../../shell/section.ts';

export async function loadDrivetrains(route: Route): Promise<Section> {
  const { DrivetrainsHost } = await withDictionaries(['drivetrains', 'driving'], () => import('./host.ts'));
  const host = new DrivetrainsHost();
  await host.prepare(route);
  return host;
}

/** What the route's page says before its 3D is here (SectionEntry.text). Two cars side by side and the designer are named by the menu. */
export async function drivetrainText(route: Route): Promise<FirstText | null> {
  if (route.page === 'compare') return withDictionaries(['drivetrains', 'driving'], () => import('./first-text.ts')).then((m) => m.firstText(route));
  if (route.page === 'catalogue') return withDictionaries(['drivetrains', 'drivetrains-pages', 'driving'], () => import('./layout/first-text.ts')).then((m) => m.firstText(route));
  return null;
}
