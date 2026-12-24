// The choice of tyres in the drivetrain and gearbox scenes (src/tyres/shoes.ts): the options of its <select>, the line that
// says what the choice holds on the road it stands on, and the way to the pages that show tyres and stops themselves.
// Each section puts its own label and frame round them.

import { TYRE_NAMES } from '../../data/tyre-names.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { parseRoute } from '../../shell/routes.ts';
import type { Celsius } from '../../shared/units.ts';
import { surfaceGrip, treadTemperature } from '../../tyres/grip.ts';
import { SHOD_ROAD, SHOES, type Shoe } from '../../tyres/shoes.ts';
import { TYRE_TYPES } from '../../tyres/types.ts';
import { SURFACE_MU, type SurfaceId } from '../../vehicle/surface.ts';
import type { BodyCarId } from '../../data/ids.ts';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−');

export const shoeName = (shoe: Shoe): string => (shoe === 'weather' ? t('За погодою') : TYRE_NAMES[shoe]);

export const shoeSelectHtml = (id: string): string =>
  `<select id="${id}">${SHOES.map((s) => `<option value="${s}">${shoeName(s)}</option>`).join('')}</select>`;

/** What the choice holds on this road: a line under the control. */
export function shoeNote(shoe: Shoe, surface: SurfaceId, road: Celsius = SHOD_ROAD[surface]): string {
  if (shoe === 'weather') {
    return surface === 'dry'
      ? t('Штатні шини авто.')
      : t('Умовна шина для цієї дороги: {n} % зчеплення штатних шин на сухому.', { n: num(100 * SURFACE_MU[surface]) });
  }
  const tread = treadTemperature(surface, road);
  const { mu, reference } = surface === 'ice' ? { mu: null, reference: road } : TYRE_TYPES[shoe][surface];
  // Away from the temperature of the test, and on ice, the figure is our curve between the tests. One known only from
  // someone's account of a test is no measurement either: the comparison of tyres marks it as an estimate too.
  const status = mu?.status === 'measured' && tread === reference ? t('виміряно') : t('оцінка');
  return t('Тертя {mu} за {c} °C ({status}), для типу шин, а не марки. Крива ковзання лишається від штатних шин.', { mu: num(surfaceGrip(shoe, surface, tread), 2), c: num(road), status });
}

/** The comparison of tyres on this type, road and car; null while the site has no such page. */
export function tyresHref(shoe: Shoe, surface: SurfaceId, car: BodyCarId): string | null {
  const href = `#/tyres?${shoe === 'weather' ? '' : `t=${shoe}&`}g=${surface}&c=${car}`;
  return (parseRoute(href).section as string) === 'tyres' ? href : null;
}

/** The stopping distance on it; null while the site has no such page. */
export function stopHref(shoe: Shoe, surface: SurfaceId, car: BodyCarId): string | null {
  const href = `#/brakes/stop?${shoe === 'weather' ? '' : `t=${shoe}&`}g=${surface}&c=${car}`;
  return parseRoute(href).page === 'stop' ? href : null;
}
