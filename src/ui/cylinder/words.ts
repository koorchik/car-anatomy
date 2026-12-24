// The page's numbers in words, in the page's language. Formatters are made once: toLocaleString with options builds a
// new one on every call.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { signedAngle } from '../../scene/cylinder/moment.ts';

const FORMATS = [0, 1, 2].map((d) => new Intl.NumberFormat(numberLocale, { minimumFractionDigits: d, maximumFractionDigits: d }));
/** A minus only where a digit is left: the force swings about nothing and must not read -0.0. */
export const fmt = (v: number, digits = 0): string => FORMATS[digits]!.format(Math.abs(v) < 0.5 / 10 ** digits ? 0 : v);

/** 'the angle 20° before TDC' as the page says it; whole degrees. */
export function angleText(angle: number): string {
  const a = Math.round(signedAngle(angle));
  if (a === 0) return t('у ВМТ');
  return a < 0 ? t('{n}° до ВМТ', { n: fmt(-a) }) : t('{n}° після ВМТ', { n: fmt(a) });
}

/** A valve event as people say it: from the dead centre the valve works around. */
export function eventText(angle: number, centre: 'top' | 'bottom'): string {
  if (centre === 'top') return angleText(angle - 360);
  const a = Math.round(((((angle - 180) % 360) + 540) % 360) - 180);
  if (a === 0) return t('у НМТ');
  return a < 0 ? t('{n}° до НМТ', { n: fmt(-a) }) : t('{n}° після НМТ', { n: fmt(a) });
}

/** The strokes from the one that fires, in the order of the angle. */
export const STROKES = [t('Робочий хід'), t('Випуск'), t('Впуск'), t('Стиск')] as const;
export const strokeAt = (angle: number): string => STROKES[Math.min(3, Math.floor(angle / 180))]!;

export const celsius = (kelvin: number): string => t('{n} °C', { n: fmt(kelvin - 273.15) });
export const percent = (share: number): string => t('{n} %', { n: fmt(share * 100) });
export const bar = (pascals: number, digits = 0): string => t('{n} бар', { n: fmt(pascals / 1e5, digits) });

/** Said wherever the pre-chamber is chosen: what of it is a picture, and what its shorter burn rests on. */
export const jetsCaption = (): string => t('Це ілюстрація: струменів модель не рахує, а те, наскільки коротше горить заряд, узято з вимірів одного двигуна (MAHLE).');
