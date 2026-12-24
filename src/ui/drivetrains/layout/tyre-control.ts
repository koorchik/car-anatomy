// The tyres of a layout scene that has them in its panel ('One wheel on ice', 'Gas in a turn'): one choice for all of
// them, DrivelineSetup.tyre, which the page keeps in its address (`t=`). A scene without this control plays the car on
// its own tyres for the weather, as it always did.

import { t } from '../../../i18n/t.ts';
import type { Celsius } from '../../../shared/units.ts';
import { SHOD_ROAD, shoeOf } from '../../../tyres/shoes.ts';
import type { SurfaceId } from '../../../vehicle/surface.ts';
import { shoeNote, shoeSelectHtml, tyresHref } from '../../widgets/shoe.ts';
import type { SceneHost } from './scene.ts';

/** `id` starts the ids of the scene's elements. */
export const tyreControlHtml = (id: string): string => `<div class="dl-ctl">
      <label class="dl-ctl-head" for="${id}-tyre"><span>${t('Шини')}</span></label>
      ${shoeSelectHtml(`${id}-tyre`)}
      <p class="dl-note"><span id="${id}-tyre-note"></span> <a id="${id}-tyre-link" href="#/" hidden>${t('Порівняти шини')}</a></p>
    </div>`;

export function mountTyreControl(host: SceneHost, id: string): void {
  host.el<HTMLSelectElement>(`${id}-tyre`).addEventListener('change', (event) => host.edit({ tyre: shoeOf((event.target as HTMLSelectElement).value) }));
}

/** Shows the choice, and what it holds on `surface` at the road's temperature. */
export function writeTyreControl(host: SceneHost, id: string, surface: SurfaceId, road: Celsius = SHOD_ROAD[surface]): void {
  const { tyre = 'weather' } = host.setup;
  const select = host.el<HTMLSelectElement>(`${id}-tyre`);
  if (select.value !== tyre) select.value = tyre;
  host.put(`${id}-tyre-note`, shoeNote(tyre, surface, road));
  const link = host.el<HTMLAnchorElement>(`${id}-tyre-link`);
  const href = tyresHref(tyre, surface, host.car.id);
  link.hidden = href === null;
  if (href) link.href = href;
}

export const onOwnTyres = ({ setup }: Pick<SceneHost, 'setup'>): boolean => (setup.tyre ?? 'weather') === 'weather';
