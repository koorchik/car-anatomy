// The table 'All …' of every section in one look (the plan of one layout, CatalogueTable): one head ('All transmissions:
// 15', the search and the groups of table-search.ts, 'Close'), a line about the table, the designer's banner, one grid of cards (a sketch, the name, a line under
// it, up to three numbers and the links of the item's variants) and a note. The section gives the data
// (SectionCatalogue.table); the item shown is marked. Pure markup, so the test reads it in Node.

import { numberLocale } from '../i18n/locale.ts';
import { t } from '../i18n/t.ts';
import type { CatalogueCardData, CatalogueTableData, CatalogueWords } from './catalogue.ts';

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** 'All engines: 132', the number as the page's language writes it. */
export const allLabel = (words: CatalogueWords, count: number): string => t('{all}: {count}', { all: words.all(), count: count.toLocaleString(numberLocale) });

/** The head's words, inside the skeleton's `.cat-head-text`: the dialog's title. The head stays in sight, so the rest is in the body. */
export const catalogueHeadHtml = (words: CatalogueWords, count: number): string => `<h2>${esc(allLabel(words, count))}</h2>`;

/** The line under the head and the section's links beside its catalogue. */
function introHtml(data: Pick<CatalogueTableData, 'intro' | 'more'>): string {
  const more = data.more?.length ? `<p class="cat-more">${data.more.map((l) => `<a href="${esc(l.href)}">${esc(l.title)}</a>`).join(' ')}</p>` : '';
  return data.intro || more ? `<div class="cat-intro"><p>${esc(data.intro)}</p>${more}</div>` : '';
}

/** Cards of one group, which stand together under its heading; a table without groups is one without a title. */
export interface CardGroup {
  title: string | undefined;
  cards: CatalogueCardData[];
}

/** The cards in their groups, in the order the groups first come. */
export function cardGroups(cards: readonly CatalogueCardData[]): CardGroup[] {
  const groups: CardGroup[] = [];
  for (const card of cards) {
    const last = groups[groups.length - 1];
    if (last && last.title === card.group) last.cards.push(card);
    else groups.push({ title: card.group, cards: [card] });
  }
  return groups;
}

function cardHtml(card: CatalogueCardData, current: { item: string; variant?: string } | null): string {
  const here = current?.item === card.id;
  const head = `${card.glyph ? `<span class="cat-card-glyph">${card.glyph}</span>` : ''}<span class="cat-card-title">${esc(card.title)}</span>${card.sub ? `<span class="cat-card-sub">${esc(card.sub)}</span>` : ''}`;
  const headHtml = card.href
    ? `<a class="cat-card-head" href="${esc(card.href)}"${here && !current?.variant ? ' aria-current="page"' : ''}>${head}</a>`
    : `<div class="cat-card-head">${head}</div>`;
  const numbers = card.numbers?.length
    ? `<dl class="cat-card-numbers">${card.numbers
        .slice(0, 3)
        .map((n) => `<div><dt>${esc(n.label)}</dt><dd>${esc(n.value)}</dd></div>`)
        .join('')}</dl>`
    : '';
  // A card without a page of its own says where to go instead: its name is no link, the lines under it are.
  const below = !card.href && card.links?.some((link) => link.href) ? `<p class="cat-card-below">${t('Відкрий вузол нижче')}</p>` : '';
  const links = card.links?.length
    ? `${below}<ul class="cat-card-links">${card.links
        .map((link) => {
          const active = here && link.id !== undefined && link.id === current?.variant;
          const inner = `<span>${esc(link.title)}</span>${link.sub ? `<small>${esc(link.sub)}</small>` : ''}`;
          return `<li>${
            link.href ? `<a class="cat-card-link${active ? ' active' : ''}" href="${esc(link.href)}"${active ? ' aria-current="page"' : ''}>${inner}</a>` : `<span class="cat-card-link cat-card-none">${inner}</span>`
          }</li>`;
        })
        .join('')}</ul>`
    : '';
  return `<section class="cat-card${here ? ' current' : ''}${card.href ? '' : ' cat-card-parts'}">${headHtml}${numbers}${links}</section>`;
}

/** The table's body: the line about it, the banner, the cards under their groups' headings, the note. `current` is what locate() gave. */
export function catalogueBodyHtml(data: CatalogueTableData, current: { item: string; variant?: string } | null): string {
  const banner = data.banner ? `<a class="table-own" href="${esc(data.banner.href)}"><strong>${esc(data.banner.title)}</strong><span>${esc(data.banner.text)}</span></a>` : '';
  const grid = cardGroups(data.cards)
    .map((g) => `${g.title ? `<h3 class="cat-group">${esc(g.title)}</h3>` : ''}<div class="cat-grid">${g.cards.map((card) => cardHtml(card, current)).join('')}</div>`)
    .join('');
  const note = data.note ? `<p class="cat-note">${esc(data.note)}</p>` : '';
  return `${introHtml(data)}${banner}${grid}${note}`;
}
