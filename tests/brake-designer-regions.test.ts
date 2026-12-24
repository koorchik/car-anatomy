// The brake designer on the shell's shared regions (stage B8c): its TitleBlock in the designer's form («Усі гальма: N»,
// no neighbours), three scenes as modes, the panels «Показники» and «Параметри», and one set of columns per scene.

import { describe, expect, it } from 'vitest';
import { factoryBrakes } from '../src/brake-designer/defaults.ts';
import { donorOf } from '../src/brake-designer/donor.ts';
import { evaluateBrakes } from '../src/brake-designer/evaluate.ts';
import { itemNavModel } from '../src/shell/nav.ts';
import { framedSizes, leftLabel, panelTabs } from '../src/shell/panels.ts';
import { SECTIONS } from '../src/shell/registry.ts';
import { parseRoute, RESERVED } from '../src/shell/routes.ts';
import { titleBlockHtml } from '../src/shell/title-block.ts';
import { BalanceDeck } from '../src/ui/brakes/designer/balance-deck.ts';
import { HeatDeck } from '../src/ui/brakes/designer/heat-deck.ts';
import { StopDeck } from '../src/ui/brakes/designer/stop-deck.ts';
import { designerTitle } from '../src/ui/brakes/designer/title.ts';

const regionsOf = (html: string): string[] => [...html.matchAll(/data-region="([a-z-]+)"/g)].map((m) => m[1]!).filter((r) => r !== 'title-block');

const brakes = SECTIONS.find((s) => s.id === 'brakes')!;
const catalogue = await brakes.catalogue();
const design = factoryBrakes('porsche-718-cayman-gt4');
const title = designerTitle({ design, perf: evaluateBrakes(design, donorOf(design.car)), worst: null, scene: 'heat', sceneHref: (s) => `#/brakes/designer?s=${s}` });

describe('the brake designer’s title block', () => {
  for (const hash of ['#/brakes/designer', '#/brakes/designer/from/gt4-drums', '#/brakes/designer/from/bmw-m3-e30/iron?s=stop']) {
    it(`is a designer's at ${hash}: the name, its line, «Усі гальма» and the scenes`, () => {
      const route = parseRoute(hash);
      expect(route.page).toBe('designer');
      expect(brakes.kind(route)).toBe('designer');
      const html = titleBlockHtml({ ...title, ...itemNavModel(brakes, catalogue, route) });
      expect(regionsOf(html)).toEqual(['title', 'sub', 'item-nav', 'modes']);
      expect(html).toContain('>Конструктор гальм</h1>');
      expect(html).toMatch(/>Усі гальма: \d+</);
      expect(html).not.toMatch(/item-(prev|next|designer)/);
    });
  }

  it('has a tab of the menu, and no type of brake may take its word', () => {
    expect(brakes.pages!.map((p) => p.key)).toContain('designer');
    expect(RESERVED.brakes).toContain('designer');
  });
});

describe('the brake designer’s panels', () => {
  it('are «Показники» on the left and «Параметри» on the right, without tabs', () => {
    const spec = { kind: 'designer', left: true } as const;
    const sizes = framedSizes(spec, { right: 400, left: 340, dash: 212, rightLabel: 'x' }, catalogue.words);
    expect(sizes).toMatchObject({ right: 380, left: 320, rightLabel: 'Параметри' });
    expect(leftLabel()).toBe('Показники');
    expect(panelTabs(spec, catalogue.words)).toEqual([]);
  });
});

describe('the brake designer’s dash', () => {
  const decks = [new HeatDeck(), new BalanceDeck(), new StopDeck()];

  it('starts every scene with the action column, and gives each time modes and a reason for the ones it lacks', () => {
    for (const deck of decks) {
      expect(deck.html().trimStart(), deck.id).toMatch(/^<section class="dash-col action-col/);
      const { modes, slowdown, unavailable } = deck.time();
      expect(modes).toContain(deck.opens);
      for (const mode of ['readable', 'slow', 'real', 'slowdown'] as const) expect(modes.includes(mode) || !!unavailable?.[mode], `${deck.id} ${mode}`).toBe(true);
      expect(modes.includes('slowdown')).toBe(!!slowdown);
    }
  });

  it('gives no two scenes an element of the same id', () => {
    const ids = decks.flatMap((deck) => [...deck.html().matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]!));
    expect(new Set(ids).size, ids.filter((id, i) => ids.indexOf(id) !== i).join()).toBe(ids.length);
  });
});
