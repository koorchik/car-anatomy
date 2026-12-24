// From a scene of the brakes back to the scene of the suspensions it goes on from (stage B7c, src/data/brake-links.ts): the
// split between the axles comes from the weight that moves to the front, which the pitch scene shows in the springs, and
// the braking in a turn is the handling scene's.

import { SUSPENSION_SCENE_OF, type LinkedBrakeScene } from '../../data/brake-links.ts';
import { suspensionCarLink, SUSPENSION_CAR_LINKS } from '../../data/suspension-links.ts';
import { t } from '../../i18n/t.ts';
import { addressOf } from '../../shell/routes.ts';
import type { BodyCarId } from '../../data/ids.ts';

/** The page for a car the suspensions do not have: its typical car has every scene. */
const TYPICAL_PAGE = 'macpherson';

const LABEL: Readonly<Record<LinkedBrakeScene, () => string>> = {
  balance: () => t('Підвіски: як кузов клює під час гальмування'),
  'mu-split': () => t('Підвіски: як авто гальмує в повороті'),
};

export function suspensionLink(scene: string, car: BodyCarId): { href: string; label: string } | null {
  if (!Object.hasOwn(SUSPENSION_SCENE_OF, scene)) return null;
  const id = scene as LinkedBrakeScene;
  // A car on two pages is asked for on the one with its front axle, or on the typical page if that one has it.
  const own = suspensionCarLink(TYPICAL_PAGE, car) ?? SUSPENSION_CAR_LINKS.find((l) => l.car === car);
  return {
    href: addressOf({ section: 'suspensions', page: 'catalogue', path: own ? [own.page, own.car] : [TYPICAL_PAGE], query: { s: SUSPENSION_SCENE_OF[id] } }),
    label: LABEL[id](),
  };
}

/** Fills its place in the panel; a scene the suspensions have nothing for hides it. */
export function showSuspensionLink(a: HTMLAnchorElement, scene: string, car: BodyCarId): void {
  const link = suspensionLink(scene, car);
  a.parentElement!.hidden = !link;
  if (!link) return;
  a.setAttribute('href', link.href);
  a.textContent = link.label;
}
