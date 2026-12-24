// The demonstrations of the brakes' pages in the shell's DemoMenu (ctx.demos), a row a demonstration: the address's
// ?demo=<id>, the page and the scene it plays in, and its name. The pages, the tests and scripts/ux-walk.ts read this
// table; what the steps say and do comes with a chunk of its own when one is opened (demo-steps.ts).

import type { BrakePageId } from '../../data/brake-links.ts';
import type { BrakeSceneId } from '../../data/brakes.ts';
import { t } from '../../i18n/t.ts';

export const DEMO_IDS = ['gt3-brakes', 'lost-circuit', 'abs-cycle', 'boiling', 'warped-disc', 'same-iron'] as const;
export type BrakeDemoId = (typeof DEMO_IDS)[number];

export interface BrakeDemo {
  readonly id: BrakeDemoId;
  readonly page: BrakePageId;
  readonly scene: BrakeSceneId;
  title(): string;
}

export const BRAKE_DEMOS: readonly BrakeDemo[] = [
  { id: 'gt3-brakes', page: 'fixed', scene: 'balance', title: () => t('Гальма GT3 на іншому авто') },
  { id: 'lost-circuit', page: 'drum', scene: 'press', title: () => t('Відмовив один контур') },
  { id: 'abs-cycle', page: 'floating', scene: 'abs', title: () => t('Чому педаль дрижить') },
  { id: 'boiling', page: 'fixed', scene: 'heat', title: () => t('Рідина закипає після фінішу') },
  { id: 'warped-disc', page: 'floating', scene: 'heat', title: () => t('«Поведений» диск') },
  { id: 'same-iron', page: 'fixed', scene: 'esp', title: () => t('Те саме залізо, що й в ABS') },
];

export const demosOfPage = (page: BrakePageId): BrakeDemo[] => BRAKE_DEMOS.filter((d) => d.page === page);

/** The address of a demonstration: the page turns to the scene it plays in by itself. */
export const brakeDemoAddress = ({ id, page }: Pick<BrakeDemo, 'id' | 'page'>): string => `#/brakes/${page}?demo=${id}`;
