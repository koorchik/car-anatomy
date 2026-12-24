// The beginning of a layout page's article: all of it that stands over the car's figures. Apart from the rest
// (article.ts), because it needs only the article's own text and the car's name, so it comes before the page
// (first-text.ts).

import { LAYOUT_CARS, type LayoutArticle } from '../../../data/drive-layouts.ts';
import { t } from '../../../i18n/t.ts';
import type { CarBody } from '../../../vehicle/car.ts';
import { esc } from '../words.ts';

export const list = (items: ReadonlyArray<() => string>): string => items.map((item) => `<li>${item()}</li>`).join('');

/** The car that stands for the layout, or a variant with words of its own, down to its figures. */
export function carOpening(article: LayoutArticle, car: Pick<CarBody, 'id' | 'name'>): string {
  const { note } = LAYOUT_CARS[car.id]!;
  return `<h3>${esc(car.name)}</h3>
    <p>${(article.variants?.[car.id] ?? article).car()}</p>
    ${note ? `<p class="note">${note()}</p>` : ''}`;
}

/** What the layout is, on any car. */
export const layoutOpening = (article: LayoutArticle): string => `
    <p class="lead">${article.lead()}</p>
    <h3>${t('Як це влаштовано')}</h3>
    <p>${article.how()}</p>
    <h3>${t('Чому саме так')}</h3>
    <p>${article.why()}</p>
    <div class="pros-cons">
      <div><h3>${t('Сильні сторони')}</h3><ul>${list(article.pros)}</ul></div>
      <div><h3>${t('Слабкі сторони')}</h3><ul>${list(article.cons)}</ul></div>
    </div>`;

/** The article down to the car's figures: a variant speaks for itself first, the page's own car after the layout. */
export const articleOpening = (article: LayoutArticle, car: Pick<CarBody, 'id' | 'name'>): string =>
  article.variants?.[car.id] ? carOpening(article, car) : `${layoutOpening(article)}
    ${carOpening(article, car)}`;
