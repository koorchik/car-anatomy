// The block over the stage (src/shell/title-block.ts, the plan of one layout, TitleBlock): its rows come in one order
// on every page (Crumbs, h1, sub, ItemNav, VariantList, ModeTabs, PageActions), a row with nothing to show is left out,
// ItemNav reads «‹ Попередня», «Усі …», «Наступна ›» with the neighbours' names for a screen reader, and a page has
// exactly one h1.

import { describe, expect, it } from 'vitest';
import { itemNavModel } from '../src/shell/nav.ts';
import { SECTIONS } from '../src/shell/registry.ts';
import { parseRoute } from '../src/shell/routes.ts';
import { MAX_MODE_TABS, REGIONS, titleBlockHtml, type TitleBlockModel } from '../src/shell/title-block.ts';
import { designerTitle } from '../src/ui/engines/designer-title.ts';

const regionsOf = (html: string): string[] => [...html.matchAll(/data-region="([a-z-]+)"/g)].map((m) => m[1]!).filter((r) => r !== 'title-block');

const engines = SECTIONS.find((s) => s.id === 'engines')!;
const catalogue = await engines.catalogue();

/** A whole engine page, as the shell would draw it for a section on the shared regions. */
function full(hash = '#/engines/b6/porsche-cayman-981-3-4'): TitleBlockModel {
  return {
    crumbs: { back: { href: '#/car/bmw-m3-e30', label: '← До авто' }, tabs: [{ key: 'catalogue', label: 'Каталог', href: '#/engines/v8-cross', current: true }, { key: 'designer', label: 'Конструктор двигуна', href: '#/designer', current: false }] },
    title: 'Опозитна шістка',
    sub: 'Porsche Cayman (981)',
    ...itemNavModel(engines, catalogue, parseRoute(hash)),
    modes: [
      { key: 'overview', label: 'Огляд', href: '#/engines/b6', current: true },
      { key: 'dyno', label: 'Стенд', href: '#/engines/b6?m=dyno', current: false },
    ],
    actions: [{ key: 'demos', label: 'Демонстрації: 4', run: () => undefined }],
  };
}

describe('the title block', () => {
  it('draws its rows in the one order', () => {
    expect(regionsOf(titleBlockHtml(full()))).toEqual([...REGIONS]);
  });

  it('leaves out a row with nothing to show', () => {
    expect(regionsOf(titleBlockHtml({ title: 'Конструктор двигуна' }))).toEqual(['title']);
    const designer = { title: 'Конструктор двигуна', ...itemNavModel(engines, catalogue, parseRoute('#/designer')) };
    expect(regionsOf(titleBlockHtml(designer))).toEqual(['title', 'item-nav']);
    // One mode is no choice, and one variant no list.
    expect(regionsOf(titleBlockHtml({ title: 'x', modes: [{ key: 'a', label: 'a', href: '#/', current: true }], actions: [] }))).toEqual(['title']);
  });

  it('has exactly one h1', () => {
    for (const model of [full(), { title: 'x' }]) expect(titleBlockHtml(model).match(/<h1\b/g)).toHaveLength(1);
  });

  it('gives ItemNav «Попередній», «Усі …», «Наступний» in that order, each neighbour named for a screen reader', () => {
    const html = titleBlockHtml(full('#/engines/v8-cross'));
    const nav = html.match(/<nav class="item-nav"[^>]*>(.*?)<\/nav>/)![1]!;
    const order = [...nav.matchAll(/class="btn (?:[a-z-]+ )*(item-[a-z]+)/g)].map((m) => m[1]);
    expect(order).toEqual(['item-prev', 'item-all', 'item-next', 'item-designer']);
    const items = catalogue.items();
    const at = items.findIndex((i) => i.id === 'v8-cross');
    expect(nav).toContain(`aria-label="Попередній двигун: ${items[at - 1]!.title()} (I8)"`);
    expect(nav).toContain(`aria-label="Наступний двигун: ${items[at + 1]!.title()} (V8 плоский)"`);
    // The buttons say where they lead in a word, and the line over them where this type stands among all.
    expect([...nav.matchAll(/<span class="item-short">([^<]*)</g)].map((m) => m[1])).toEqual(['I8', 'V8 плоский']);
    expect(nav).toContain(`<span class="item-types">Тип ${at + 1} з ${items.length}<span> · усього двигунів ${catalogue.count()}</span></span>`);
    expect(nav).toMatch(/>Усі двигуни: \d+</);
    expect(html).toMatch(/<nav class="item-nav" data-region="item-nav" aria-label="Двигуни: попередній і наступний">/);
    // The neighbours are links, so a key, a click and a new tab all work.
    expect(nav).toMatch(/<a class="btn item-prev" href="#\/engines\//);
  });

  it('marks the variant shown, and the mode shown', () => {
    const html = titleBlockHtml(full());
    expect([...html.matchAll(/<a class="chip" href="([^"]*)" aria-current="true">/g)].map((m) => m[1])).toEqual(['#/engines/b6/porsche-cayman-981-3-4']);
    expect(html).toMatch(/<a href="#\/engines\/b6" aria-current="page">Огляд<\/a>/);
  });

  it('says what the chips are, and has a button for those that do not fit', () => {
    const row = titleBlockHtml(full()).match(/<nav class="variant-chips"[^>]*>(.*?)<\/nav>/)!;
    expect(row[0]).toContain('aria-label="Реальні приклади: Опозитний шестициліндровий"');
    expect(row[1]).toMatch(/^<span class="chip-label" aria-hidden="true">Реальні приклади:<\/span><a class="chip"/);
    expect(row[1]).toMatch(/<button class="chip chip-more"[^>]* aria-expanded="false" hidden><\/button>$/);
  });

  it('turns more than six modes into one list behind a button', () => {
    const modes = Array.from({ length: MAX_MODE_TABS + 1 }, (_, i) => ({ key: `s${i}`, label: `Сцена ${i}`, href: `#/suspensions/macpherson?s=${i}`, current: i === 2 }));
    const html = titleBlockHtml({ title: 'Стійка Макферсон', modes, modeLabel: 'Сцена' });
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toContain('Сцена: Сцена 2 ▾');
    expect(html.match(/role="option"/g)).toHaveLength(MAX_MODE_TABS + 1);
    expect(titleBlockHtml({ title: 'x', modes: modes.slice(0, MAX_MODE_TABS) })).toContain('class="segmented mode-tabs"');
  });

  it('gives the engine designer «Усі двигуни: N» without neighbours, and its modes', () => {
    for (const hash of ['#/designer', '#/designer/from/v8-cross', '#/designer/abc?car=civic-type-r-fk8&ret=car']) {
      const route = parseRoute(hash);
      expect(engines.kind(route), hash).toBe('designer');
      const html = titleBlockHtml({ ...designerTitle('Мій двигун', '2,0 л, бензин а-95, турбо', false), ...itemNavModel(engines, catalogue, route) });
      expect(regionsOf(html), hash).toEqual(['title', 'sub', 'item-nav', 'modes']);
      const nav = html.match(/<nav class="item-nav"[^>]*>(.*?)<\/nav>/)![1]!;
      expect([...nav.matchAll(/class="btn (?:[a-z-]+ )*(item-[a-z]+)/g)].map((m) => m[1]), hash).toEqual(['item-all']);
      expect(nav).toMatch(/>Усі двигуни: \d+</);
      expect(html).not.toMatch(/item-prev|item-next|rel="(?:prev|next)"/);
    }
    const dyno = titleBlockHtml(designerTitle('Мій двигун', 'x', true));
    expect(dyno).toMatch(/<a href="#\/designer\?m=dyno" aria-current="page" data-replace>На стенді<\/a>/);
    expect(dyno).toMatch(/<a href="#\/designer" data-replace>Огляд<\/a>/);
    // The design's name is the visitor's own text, the line shows it as text.
    expect(titleBlockHtml(designerTitle('<b>V12</b>', 'x & y', false))).toContain('<h1 data-region="title">Конструктор двигуна</h1><p class="title-sub" data-region="sub">&lt;b&gt;V12&lt;/b&gt; · x &amp; y</p>');
  });

  it('shows an inactive mode without a link, with its reason, still reachable from the keyboard', () => {
    const html = titleBlockHtml({ title: 'x', modes: [{ key: 'a', label: 'Огляд', href: '#/a', current: true }, { key: 'b', label: 'Стенд', href: '#/b', current: false, disabled: 'Не тут' }] });
    expect(html).toContain('<a role="link" aria-disabled="true" tabindex="0" title="Не тут">Стенд</a>');
  });

  it('draws the actions that name a row of chips as one group of chips, after the buttons before them', () => {
    const run = () => undefined;
    const html = titleBlockHtml({
      title: 'Honda Civic Type R (FK8)',
      actions: [
        { key: 'demos', label: 'Демонстрації: 2', run },
        { key: 'system:engine', label: 'Двигун', run, pressed: true, chips: 'Системи авто' },
        { key: 'system:body', label: 'Кузов', run, pressed: false, chips: 'Системи авто' },
      ],
    });
    const actions = html.match(/<div class="page-actions" data-region="actions">(.*)<\/div><\/div>$/)![1]!;
    expect(actions).toMatch(/^<button class="btn" type="button" data-action="demos">/);
    expect(actions).toContain('<div class="action-chips" role="group" aria-label="Системи авто" data-fold-rows="1"><button class="chip" type="button" data-action="system:engine" aria-pressed="true">Двигун</button><button class="chip" type="button" data-action="system:body" aria-pressed="false">Кузов</button><button class="chip chip-more" type="button" data-chip-more aria-expanded="false" hidden></button></div>');
  });

  it('names a row of chips before them and keeps the rest of it behind «ще N ▾», where the page asks', () => {
    const html = titleBlockHtml({ title: 'x', actions: [{ key: 'type:a', label: 'Самоблок', hint: 'Повний привід, самоблок', run: () => undefined, chips: 'Відкрити тип', named: true }] });
    expect(html).toContain('<div class="action-chips" role="group" aria-label="Відкрити тип"><span class="chip-label" aria-hidden="true">Відкрити тип:</span><button class="chip" type="button" data-action="type:a" title="Повний привід, самоблок">Самоблок</button><button class="chip chip-more" type="button" data-chip-more aria-expanded="false" hidden></button></div>');
  });

  it('folds a row of chips behind one button that names the chip pressed', () => {
    const run = (): void => undefined;
    const row = (pressed: boolean): string =>
      titleBlockHtml({ title: 'x', actions: [{ key: 'system:engine', label: 'Двигун', run, pressed, chips: 'Системи авто', fold: 'Системи' }, { key: 'system:body', label: 'Кузов', run, pressed: false, chips: 'Системи авто', fold: 'Системи' }] });
    expect(row(false)).toContain('<button class="btn chips-open" type="button" aria-expanded="false" aria-label="Системи авто">Системи ▾</button>');
    expect(row(true)).toContain('aria-label="Системи авто: Двигун">Системи: Двигун ▾</button>');
    expect(row(false)).toContain('<div class="action-chips" role="group" aria-label="Системи авто" hidden>');
    // Opened, it shows them all: no 'N more ▾' inside a row that has a button of its own.
    expect(row(false)).not.toContain('data-chip-more');
  });
});
