// The head of a table 'All …' (src/shell/table-search.ts): the search over its cards and the line of its groups, on
// every section's own table.

import { describe, expect, it } from 'vitest';
import { ENGINES } from '../src/data/engines.ts';
import type { CatalogueCardData } from '../src/shell/catalogue.ts';
import { cardGroups, catalogueBodyHtml } from '../src/shell/catalogue-table.ts';
import { SECTIONS } from '../src/shell/registry.ts';
import { findCards, foundCount, foundHtml, groupsHtml, SEARCH_FROM, searchable } from '../src/shell/table-search.ts';
import { layoutGlyph } from '../src/ui/table.ts';

const tableOf = async (id: string) => (await SECTIONS.find((s) => s.id === id)!.catalogue()).table();
const linksOf = (cards: readonly CatalogueCardData[]): string[] => cards.flatMap((card) => (card.links ?? []).map((link) => link.title));

describe('the search of a table', async () => {
  const { cards } = await tableOf('engines');

  it('keeps only the engines that match, under their cards', () => {
    const found = findCards(cards, 'bmw');
    expect(linksOf(found).length).toBeGreaterThan(8);
    for (const title of linksOf(found)) expect(title).toMatch(/BMW/i);
    expect(linksOf(findCards(cards, 's54'))).toEqual(['BMW M3 E46 (S54)']);
    // The words come in any order and from the card as well as its link.
    expect(linksOf(findCards(cards, 'дизель bmw')).length).toBeGreaterThan(1);
    for (const card of findCards(cards, 'дизель bmw')) expect(card.title).toContain('дизель');
  });

  it('keeps a card whole when its own name or group is what was typed', () => {
    const v8 = findCards(cards, 'V8').filter((card) => card.title === 'V8');
    expect(v8).toHaveLength(2);
    for (const card of v8) expect(card.links).toEqual(cards.find((c) => c.id === card.id)!.links);
    expect(findCards(cards, 'роторні').map((card) => card.id)).toEqual(cards.filter((c) => c.group === 'Роторні').map((c) => c.id));
  });

  it('reads letters typed on a Ukrainian layout, without apostrophes, case or punctuation', () => {
    // The Cyrillic І and М look the same as the Latin letters of the names.
    expect(findCards(cards, 'І4')).toEqual(findCards(cards, 'i4'));
    expect(findCards(cards, 'і4').map((card) => card.id)).toContain('i4');
    expect(linksOf(findCards(cards, 'бмв'))).toEqual([]);
    expect(findCards(cards, 'п’ятициліндровий').map((card) => card.id)).toEqual(['i5']);
    expect(findCards(cards, 'пятициліндровий').map((card) => card.id)).toEqual(['i5']);
    expect(linksOf(findCards(cards, 'mercedes benz')).length).toBeGreaterThan(0);
    expect(linksOf(findCards(cards, 'citroen'))).toEqual(['Citroën 2CV (602 см³)']);
  });

  it('gives every card for nothing typed, and says so when nothing is found', () => {
    expect(findCards(cards, '  ')).toEqual(cards);
    expect(findCards(cards, 'xyzzy')).toEqual([]);
    const html = foundHtml([], ' <b> ', null);
    expect(html).toContain('«&lt;b&gt;»');
    expect(html).toContain('data-cat-all');
  });

  it('counts what it found as the table counts itself', async () => {
    expect(foundCount(findCards(cards, 's54'), cards, 138)).toBe(1);
    expect(foundCount(cards, cards, 138)).toBe(linksOf(cards).length);
    const cars = (await tableOf('car')).cards;
    const found = findCards(cars, 'cayman');
    expect(linksOf(found).length).toBeGreaterThan(found.length);
    expect(foundCount(found, cars, cars.length)).toBe(found.length);
  });

  it('is there on the long tables and not on the short ones', async () => {
    for (const id of ['engines', 'gearboxes', 'suspensions', 'car']) expect(searchable(await tableOf(id)), id).toBe(true);
    // A card without links is one thing itself: the eleven layouts of drive stand for fourteen cars.
    expect((await tableOf('drivetrains')).cards.length).toBeLessThan(SEARCH_FROM);
    expect(searchable(await tableOf('drivetrains'))).toBe(true);
    expect(searchable(await tableOf('brakes'))).toBe(false);
  });
});

describe('the line of groups of a table', () => {
  it('has a button for each heading of the table, in their order, with the number of its cards', async () => {
    for (const { id } of SECTIONS) {
      const { cards } = await tableOf(id);
      const headings = [...catalogueBodyHtml({ intro: '', cards }, null).matchAll(/<h3 class="cat-group">([^<]*)</g)].map((m) => m[1]);
      const buttons = [...groupsHtml(cards).matchAll(/data-cat-group="(\d+)">([^<]*) <span>(\d+)</g)];
      if (headings.length < 2) {
        expect(buttons, id).toEqual([]);
        continue;
      }
      expect(buttons.map((m) => m[2]), id).toEqual(headings);
      expect(buttons.map((m) => Number(m[1])), id).toEqual(headings.map((_, i) => i));
      expect(buttons.map((m) => Number(m[3])), id).toEqual(cardGroups(cards).map((g) => g.cards.length));
    }
  });
});

describe('the sketch on an engine’s card', () => {
  it('has a cylinder for each of an inline engine, so that no two rows look alike', () => {
    for (const spec of ENGINES.filter((e) => e.family === 'inline')) expect(layoutGlyph(spec).match(/glyph-bore/g), spec.id).toHaveLength(spec.cylinders);
  });
});
