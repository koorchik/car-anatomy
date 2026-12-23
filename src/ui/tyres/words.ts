// The words and numbers the tyres section writes in more than one place.

import { TYRE_NAMES } from '../../data/tyre-names.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { mpsToKmh, type Celsius, type MetresPerS } from '../../shared/units.ts';
import type { RoadSurfaceId } from '../../vehicle/surface.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';

/** One a number of digits: toLocaleString makes a formatter at every call. */
const formats: Intl.NumberFormat[] = [];
export const num = (v: number, digits = 0): string =>
  (formats[digits] ??= new Intl.NumberFormat(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits })).format(Number(v.toFixed(digits)) === 0 ? 0 : v).replace('-', '−');

export const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export const degrees = (at: Celsius): string => t('{n} °C', { n: num(at) });
export const speedText = (v: MetresPerS): string => t('{v} км/год', { v: num(mpsToKmh(v)) });

export const surfaceName = (id: RoadSurfaceId): string =>
  ({
    dry: () => t('Сухо'),
    wet: () => t('Мокро'),
    snow: () => t('Сніг'),
    ice: () => t('Лід'),
  })[id]();

/** A type's name inside a sentence: only its first letter goes down, '200TW' stays. */
export const inSentence = (id: TyreId): string => TYRE_NAMES[id].charAt(0).toLowerCase() + TYRE_NAMES[id].slice(1);
