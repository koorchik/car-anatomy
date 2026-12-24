// What the suspensions section needs before it can show an address. The loader (src/main.ts) carries this, so it holds
// nothing but the section's chunk, fetched after its English. A designer address (#/suspensions/designer) fetches the
// designer's chunk alongside, so its first view is the designer; the host asks for that chunk again should it fail.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import type { Route } from '../../shell/routes.ts';
import type { Section } from '../../shell/section.ts';

export async function loadSuspensions(route: Route): Promise<Section> {
  // The designer starts from the pages' cars too, whose facts are in the pages' dictionaries.
  const designer =
    route.page === 'designer'
      ? withDictionaries(
          ['suspension', 'suspension-common', 'suspension-macpherson', 'suspension-double-wishbone', 'suspension-multilink', 'suspension-trailing-arm', 'suspension-semi-trailing', 'suspension-swing-axle', 'suspension-twist-beam', 'suspension-live-axle', 'suspension-de-dion', 'suspension-pushrod', 'suspension-designer', 'driving', 'car-common'],
          () => import('../suspension-designer/page.ts'),
        ).catch(() => null)
      : null;
  const [{ SuspensionSection }, { SuspensionsHost }, designerModule] = await Promise.all([
    withDictionaries(
      ['suspension', 'suspension-common', 'suspension-macpherson', 'suspension-double-wishbone', 'suspension-multilink', 'suspension-trailing-arm', 'suspension-semi-trailing', 'suspension-swing-axle', 'suspension-twist-beam', 'suspension-live-axle', 'suspension-de-dion', 'suspension-pushrod', 'car-common', 'suspension-tyre', 'suspension-steering', 'lubrication-common', 'driving'],
      () => import('./section.ts'),
    ),
    withDictionaries([], () => import('./host.ts')),
    designer,
  ]);
  return new SuspensionsHost(new SuspensionSection(), designerModule);
}
