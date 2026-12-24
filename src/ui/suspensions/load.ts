// What the suspensions section needs before it can show an address. The loader (src/main.ts) carries this, so it holds
// nothing but the section's chunk, fetched after its English. A designer address (#/suspensions/designer) fetches the
// designer's chunk alongside, so its first view is the designer; the host asks for that chunk again should it fail.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import type { FirstText } from '../../shell/boot-frame.ts';
import type { Route } from '../../shell/routes.ts';
import type { Section } from '../../shell/section.ts';

const early = () =>
  withDictionaries(
    ['suspension', 'suspension-common', 'suspension-macpherson', 'suspension-double-wishbone', 'suspension-multilink', 'suspension-trailing-arm', 'suspension-semi-trailing', 'suspension-swing-axle', 'suspension-twist-beam', 'suspension-live-axle', 'suspension-de-dion', 'suspension-pushrod'],
    () => import('./first-text.ts'),
  );

/** What the route's page says before its 3D is here (SectionEntry.text). */
export const suspensionText = async (route: Route): Promise<FirstText | null> => (await early()).firstText(route);

export async function loadSuspensions(route: Route): Promise<Section> {
  // The designer starts from the pages' cars too, whose facts are in the pages' dictionaries.
  const designer =
    route.page === 'designer'
      ? withDictionaries(
          ['suspension', 'suspension-common', 'suspension-macpherson', 'suspension-double-wishbone', 'suspension-multilink', 'suspension-trailing-arm', 'suspension-semi-trailing', 'suspension-swing-axle', 'suspension-twist-beam', 'suspension-live-axle', 'suspension-de-dion', 'suspension-pushrod', 'suspension-designer', 'driving', 'car-common'],
          () => import('../suspension-designer/page.ts'),
        ).catch(() => null)
      : null;
  const section = withDictionaries(
    ['suspension', 'suspension-common', 'suspension-macpherson', 'suspension-double-wishbone', 'suspension-multilink', 'suspension-trailing-arm', 'suspension-semi-trailing', 'suspension-swing-axle', 'suspension-twist-beam', 'suspension-live-axle', 'suspension-de-dion', 'suspension-pushrod', 'car-common', 'driving'],
    () => import('./section.ts'),
  );
  // The scene of the address, whose table came with the text. It is asked for after the section, so its styles stand in
  // the document after the shell's and the section's. A scene that did not come the section asks for again.
  const scene = route.page === 'designer' ? null : early().then(({ prepareScene }) => prepareScene(route)).catch(() => null);
  const [{ SuspensionSection, SuspensionsHost }, designerModule] = await Promise.all([section, designer, scene]);
  return new SuspensionsHost(new SuspensionSection(), designerModule);
}
