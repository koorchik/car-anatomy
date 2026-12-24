// What the car section needs before it can show an address. The loader (src/main.ts) carries this, so it holds nothing
// but the section's chunk, fetched after its English: the car's own text, and the cards of the engine, gearbox and
// suspension models it shows. A builder address (#/car/designer) fetches the builder's chunk alongside, so its first
// view is the builder; the host asks for that chunk again should it fail. «How a car works» (#/how) opens on its card's
// words, so its address fetches only the host and that page: the overview comes when the visitor goes on to it.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import type { Route } from '../../shell/routes.ts';
import type { Section } from '../../shell/section.ts';

export async function loadCar(route: Route): Promise<Section> {
  if (route.page === 'how') {
    const page = withDictionaries(['how', 'driving'], () => import('../how/page.ts'));
    // The car itself follows its page at once, rather than when the page has been drawn; should it fail, the page asks again.
    void page.then((m) => m.loadScene()).catch(() => undefined);
    const [{ CarHost }, how] = await Promise.all([withDictionaries(['how', 'driving'], () => import('./host.ts')), page]);
    return new CarHost({ how });
  }
  // The same dictionaries as the host's loadBuilderPage: the builder's chunk starts alongside the section's.
  const builder =
    route.page === 'designer'
      ? withDictionaries(['car', 'car-common', 'engine-common', 'suspension-common', 'car-designer', 'designer', 'presets', 'lubrication-common', 'gearboxes', 'gearbox-designer', 'suspension-designer', 'drivetrains', 'brakes', 'brakes-designer', 'tyres', 'engine-records', 'gearbox-records', 'driving'], () =>
          import('../car-designer/page.ts'),
        ).catch(() => null)
      : null;
  const [overview, { CarHost }, builderModule] = await Promise.all([
    withDictionaries(['car', 'car-common', 'engine-common', 'suspension-common', 'engine-records', 'gearbox-records', 'driving'], () => import('./section.ts')),
    withDictionaries(['car-common', 'engine-common', 'driving'], () => import('./host.ts')),
    builder,
  ]);
  return new CarHost({ overview, designer: builderModule });
}
