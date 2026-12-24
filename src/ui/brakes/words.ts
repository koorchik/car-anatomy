// The words and numbers the brakes section writes in more than one place.

import type { AxleEnd } from '../../brakes/balance.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { BRAKING_OVER_CORNERING, TYRE_MU } from '../../vehicle/tyre-data.ts';
import type { SurfaceId } from '../../vehicle/surface.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import type { ValveKind } from './setup.ts';

/** One a number of digits: toLocaleString makes a formatter at every call, and the dash writes ten numbers a frame. */
const formats: Intl.NumberFormat[] = [];
export const num = (v: number, digits = 0): string =>
  (formats[digits] ??= new Intl.NumberFormat(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits })).format(Number(v.toFixed(digits)) === 0 ? 0 : v).replace('-', '−');

/** A share as its percent: 65.5 but 60. */
export const pct = (share: number): string => num(100 * share, Math.abs(100 * share - Math.round(100 * share)) < 0.05 ? 0 : 1);

/** Front to rear, in whole percent: 66:34. */
export const splitLabel = (front: number): string => `${Math.round(100 * front)}:${100 - Math.round(100 * front)}`;

export const inG = (g: number): string => t('{g} g', { g: num(g, 2) });

export const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export const surfaceName = (id: SurfaceId): string =>
  ({
    dry: () => t('Сухо'),
    wet: () => t('Мокро'),
    snow: () => t('Сніг'),
    ice: () => t('Лід'),
    gravel: () => t('Гравій'),
  })[id]();

export const valveName = (id: ValveKind): string =>
  ({
    none: () => t('Без регулятора'),
    limiter: () => t('Регулятор'),
    ebd: () => t('EBD'),
  })[id]();

export const axleName = (end: AxleEnd): string => (end === 'front' ? t('передня вісь') : t('задня вісь'));

/** Water, snow, ice and gravel take one share of the dry grip off every type here (SURFACE_MU), until the section goes by the type (stage T5d of the tyres). */
export const everyTyreAlike = (): string => t('Вода, сніг, лід і гравій тут поки забирають у кожної шини однакову частку сухого зчеплення. Справжні зимові й шиповані спиняють на снігу та льоду раніше за літні, а слік пізніше.');

/** Under the choice of tyres: what they hold, and what the road they are on does not know of them. */
export function tyreNote(tyre: TyreId, surfaces: readonly SurfaceId[]): string {
  const dry = t('на сухому μ {n}: стільки, за оцінкою сайту, такі шини тримають на гальмуванні', { n: num(TYRE_MU[tyre] * BRAKING_OVER_CORNERING[tyre], 2) });
  return surfaces.some((s) => s !== 'dry') ? `${dry}. ${everyTyreAlike()}` : dry;
}
