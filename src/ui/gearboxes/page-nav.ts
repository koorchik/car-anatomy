// Beside the gearbox page's title, as on the engine pages (gearboxes plan, the entry and pages section): the real
// gearboxes of this layout when it has more than one, each named by its car. A page on the shared frame has them from
// the shell's VariantList instead (page-frame.ts), and its neighbours from the shell's ItemNav.

import { CARS } from '../../data/cars.ts';
import type { GearboxPage } from '../../drivetrain/catalogue.ts';
import { t } from '../../i18n/t.ts';

const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** The record's address: `#/gearboxes/<page>` or `#/gearboxes/<page>/<variant>` (the record id is page/variant). */
const href = (id: string): string => `#/gearboxes/${id}`;

/** The real gearboxes of the record `id`'s page, base first, when it has more than one; the record's own marked. */
export function variantListHtml(page: GearboxPage, id: string): string {
  const records = [page.base, ...page.variants];
  if (records.length < 2) return '';
  return `<nav class="variant-list gbx-variants" aria-label="${t('Коробки цієї компоновки')}">${records
    .map((r) => {
      const car = r.car ? CARS[r.car] : undefined;
      const name = car ? `${car.name} · ${r.name}` : r.name;
      const current = r.id === id;
      return `<a class="variant${current ? ' active' : ''}" href="${href(r.id)}"${current ? ' aria-current="true"' : ''}>${escapeHtml(name)}</a>`;
    })
    .join('')}</nav>`;
}
