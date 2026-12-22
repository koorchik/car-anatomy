// What the drivetrains section needs before it can show an address: its chunk, after its English.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import type { Route } from '../../shell/routes.ts';
import type { Section } from '../../shell/section.ts';

export async function loadDrivetrains(_route: Route): Promise<Section> {
  const { DrivetrainsSection } = await withDictionaries(['drivetrains'], () => import('./section.ts'));
  return new DrivetrainsSection();
}
