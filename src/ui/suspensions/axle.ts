// Which axle of a car a suspension page shows. A page stands for one layout, so it shows the axle that has it; a car
// whose both axles are of that layout (the Cayman's struts) has the two on one page, and `axle=front|rear` in the
// address says which. A car whose axles are of two layouts has them on two pages (the Civic's). Either way the visitor
// picks the axle in the same place, the chips 'Front axle / Rear axle' under the page's name.

import { suspensionCarLink, SUSPENSION_CAR_LINKS, type SuspensionCarLink } from '../../data/suspension-links.ts';
import { t } from '../../i18n/t.ts';
import type { RouteTarget } from '../../shell/router.ts';
import type { PageAction } from '../../shell/title-block.ts';
import type { PageCar } from '../../suspension-designer/page-cars.ts';
import { defaultSceneOf, pageScenesOf, scenesOf, type SceneId } from './scenes.ts';
import { suspensionPage } from '../../data/suspensions.ts';

/** An axle as the address names it (`axle=`). */
export type Axle = 'front' | 'rear';

export const asAxle = (value: string | undefined): Axle | null => (value === 'front' || value === 'rear' ? value : null);

const axleOfEnd = (end: 'F' | 'R'): Axle => (end === 'F' ? 'front' : 'rear');

/** A page's car seen on the other of its axles, one object an axle: the scenes tell a new choice by its identity. */
const otherAxle = new WeakMap<PageCar, PageCar>();

/** The page's car with `link.end` at the axle asked for: its corner, its scenes and its words all follow that field. */
export function onAxle(car: PageCar, axle: Axle): PageCar {
  if (axleOfEnd(car.link.end) === axle) return car;
  let other = otherAxle.get(car);
  if (!other) {
    other = { ...car, link: { ...car.link, end: axle === 'front' ? 'F' : 'R' } };
    otherAxle.set(car, other);
  }
  return other;
}

/** The scenes that show one axle alone; the others show the whole car, with a switch of its axles of their own (the
 *  roll), its front wheels steering, or a tyre. */
const AXLE_SCENES: ReadonlySet<SceneId> = new Set(['bump', 'road', 'shaker', 'travel', 'springs', 'active', 'axle']);

/** Where each axle of a listed car stands: the page, and the key when one page has both. */
function axlePlaces(link: SuspensionCarLink): Partial<Record<Axle, { page: string; key: boolean }>> {
  if (link.both) return { front: { page: link.page, key: true }, rear: { page: link.page, key: true } };
  const places: Partial<Record<Axle, { page: string; key: boolean }>> = {};
  for (const l of SUSPENSION_CAR_LINKS) if (l.car === link.car) places[axleOfEnd(l.end)] = { page: l.page, key: false };
  return places;
}

/**
 * The chips 'Front axle / Rear axle' of a car the section shows on both axles; none for a type's own corner, for a car
 * with one axle here and in a scene of the whole car. The scene goes along when the other page has it.
 */
export function axleActions(car: PageCar | null, scene: SceneId, go: (target: RouteTarget) => void): PageAction[] {
  if (!car || !AXLE_SCENES.has(scene)) return [];
  const places = axlePlaces(suspensionCarLink(car.link.page, car.link.car) ?? car.link);
  if (!places.front || !places.rear) return [];
  return (['front', 'rear'] as const).map((axle) => {
    const { page, key } = places[axle]!;
    const kind = pageScenesOf(suspensionPage(page)!);
    const kept = scene !== defaultSceneOf(kind) && scenesOf(kind).includes(scene);
    return {
      key: `axle-${axle}`,
      label: axle === 'front' ? t('Передня вісь') : t('Задня вісь'),
      chips: t('Вісь'),
      pressed: axleOfEnd(car.link.end) === axle,
      run: () => go({ section: 'suspensions', page: 'catalogue', path: [page, car.link.car], query: { ...(kept ? { s: scene } : {}), ...(key ? { axle } : {}) } }),
    };
  });
}
