// How numbers and the gaps between firings read in the article, for its figures (article.ts) and its section on valve
// control (valvetrain-article.ts).

import { numberLocale } from '../i18n/locale.ts';

export const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });

/** Collapses a list of gaps to its repeating pattern, e.g. 150, 90. */
export const intervalPattern = (values: number[]): string => {
  const rounded = values.map((v) => Math.round(v * 10) / 10);
  for (let size = 1; size <= rounded.length; size++) {
    if (rounded.length % size !== 0) continue;
    const head = rounded.slice(0, size);
    if (rounded.every((v, i) => v === head[i % size])) return head.map((v) => `${num(v, v % 1 ? 1 : 0)}°`).join(', ');
  }
  return rounded.map((v) => `${v}°`).join(', ');
};
