// What the gearbox designer says of its page for the shell's TitleBlock (stage U6): the design's name, the line under
// it, and 'Put in the car' as the page's primary action (src/ui/widgets/into-car.ts). The
// Crumbs, 'All transmissions: N' and the way back come from the shell. Pure, so the tests read it without a page.

import { CARS } from '../../data/cars.ts';
import type { GearboxDesign } from '../../gearbox-designer/design.ts';
import { engineSource } from '../../gearbox-designer/engine-source.ts';
import { t } from '../../i18n/t.ts';
import type { PageAction, TitleState } from '../../shell/title-block.ts';

const TYPE_WORDS: Record<GearboxDesign['type'], () => string> = {
  layshaft: () => t('з проміжним валом'),
  transaxle: () => t('двовальна'),
  dct: () => t('з двома зчепленнями'),
  dog: () => t('кулачкова послідовна'),
};

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** The design's name, or 'Design your own' while it has none. */
export const gearboxDesignTitle = (d: GearboxDesign): string => d.name || t('Своя коробка');

/** The line under the name: the gears and the type, the car and its engine. */
export function gearboxDesignSummary(d: GearboxDesign): string {
  const car = CARS[d.car]?.name ?? d.car;
  const engine = engineSource(d.engine)?.name ?? d.engine;
  return t('{gears} передач, {type} · {car} · двигун {engine}', { gears: d.gears, type: TYPE_WORDS[d.type](), car, engine });
}

/** The TitleBlock's state for a design. */
export function gearboxDesignerTitle(d: GearboxDesign, actions: PageAction[]): TitleState {
  return {
    title: gearboxDesignTitle(d),
    sub: esc(gearboxDesignSummary(d)),
    actions,
  };
}
