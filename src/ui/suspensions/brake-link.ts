// From a scene of the suspensions to the scene of the brakes that goes on from it (stage B7c): the pitch scene takes the
// split of the braking as given, and the brakes show where it comes from and which axle locks first; the handling scene
// brakes in a turn, and the brakes put two wheels of one car on different ground. The pairs are in
// src/data/brake-links.ts, so a scene of the brakes that is still to come has no link yet.

import { brakeSceneFor, LINKED_SCENE_PAGES, OPEN_BRAKE_PAGES, type BrakePageId } from '../../data/brake-links.ts';
import { t } from '../../i18n/t.ts';
import { formatRoute } from '../../shell/routes.ts';
import { BRAKE_PAGE_OF_CAR } from '../../vehicle/car-systems.ts';
import { isBodyCarId } from '../../data/ids.ts';
import type { SuspensionCarId } from '../../data/suspension-links.ts';

/** The page of the brakes for a car without one of its own: the calliper most road cars have. */
const TYPICAL_PAGE = 'floating';

const LABEL = {
  pitch: () => t('Гальма: звідки береться ця частка й котра вісь блокується першою'),
  handling: () => t('Гальма: коли під лівими й правими колесами різний ґрунт'),
} as const;

export function brakeLink(scene: keyof typeof LABEL, car: SuspensionCarId | null): { href: string; label: string } | null {
  const brakes = brakeSceneFor(scene);
  if (!brakes) return null;
  const own = isBodyCarId(car) ? BRAKE_PAGE_OF_CAR[car] : undefined;
  const has: readonly BrakePageId[] = LINKED_SCENE_PAGES[brakes];
  const page = OPEN_BRAKE_PAGES.find((p) => p === own && has.includes(p)) ?? TYPICAL_PAGE;
  return { href: formatRoute({ section: 'brakes', page: 'catalogue', path: [page], query: { s: brakes } }), label: LABEL[scene]() };
}

/** Its place in a scene's panel, filled by showBrakeLink. */
export const brakeLinkHtml = (id: string): string => `<p class="susp-caption" hidden><a id="${id}" href="#/brakes"></a></p>`;

export function showBrakeLink(a: HTMLAnchorElement, scene: keyof typeof LABEL, car: SuspensionCarId | null): void {
  const link = brakeLink(scene, car);
  a.parentElement!.hidden = !link;
  if (!link) return;
  if (a.getAttribute('href') !== link.href) a.setAttribute('href', link.href);
  if (a.textContent !== link.label) a.textContent = link.label;
}
