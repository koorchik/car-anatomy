// The page's numbers in words, in the page's language. Formatters are made once: toLocaleString with options builds a
// new one on every call.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { signedAngle } from '../../scene/cylinder/moment.ts';

const FORMATS = [0, 1, 2].map((d) => new Intl.NumberFormat(numberLocale, { minimumFractionDigits: d, maximumFractionDigits: d }));
export const fmt = (v: number, digits = 0): string => FORMATS[digits]!.format(v);

/** 'the angle 20° before TDC' as the page says it; whole degrees. */
export function angleText(angle: number): string {
  const a = Math.round(signedAngle(angle));
  if (a === 0) return t('у ВМТ');
  return a < 0 ? t('{n}° до ВМТ', { n: fmt(-a) }) : t('{n}° після ВМТ', { n: fmt(a) });
}

/** The strokes from the one that fires, in the order of the angle. */
export const STROKES = [t('Робочий хід'), t('Випуск'), t('Впуск'), t('Стиск')] as const;
export const strokeAt = (angle: number): string => STROKES[Math.min(3, Math.floor(angle / 180))]!;

export const celsius = (kelvin: number): string => t('{n} °C', { n: fmt(kelvin - 273.15) });
export const percent = (share: number): string => t('{n} %', { n: fmt(share * 100) });
export const bar = (pascals: number, digits = 0): string => t('{n} бар', { n: fmt(pascals / 1e5, digits) });
