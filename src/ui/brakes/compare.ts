// The table that says what became of the remembered A, at the top of a scene's 'Readings': the same few figures of both
// cars, put through the same (stage B8b).

import { t } from '../../i18n/t.ts';
import { esc } from './words.ts';

export interface Compared {
  readonly label: string;
  readonly a: string;
  readonly now: string;
}

/** The place of the table in a scene's part of the left panel. */
export const comparePlace = (id: string): string => `<div class="brk-ab" id="${id}" hidden></div>`;

/** Fills the place; null puts the table away. */
export function showCompared(place: HTMLElement, rows: readonly Compared[] | null): void {
  place.hidden = rows === null;
  const html = rows ? comparedHtml(rows) : '';
  if (place.innerHTML !== html) place.innerHTML = html;
}

export const comparedHtml = (rows: readonly Compared[]): string =>
  `<table><thead><tr><td></td><th scope="col">A</th><th scope="col">${t('Зараз')}</th></tr></thead><tbody>${rows
    .map(({ label, a, now }) => `<tr${a === now ? '' : ' class="changed"'}><th scope="row">${esc(label)}</th><td>${esc(a)}</td><td>${esc(now)}</td></tr>`)
    .join('')}</tbody></table>`;
