// What the shell gives every designer (docs/superpowers/plans/2026-12-05-ux-unify.md, stage X9): one name in the menu,
// on the home card and over the page; on a phone 'Change parameters' as its main button, with 'All …: N' in a quieter
// look; and the parameters on a sheet over the lower half of the screen, whose sizes params-sheet.ts decides.

import { describe, expect, it } from 'vitest';
import { DEFAULT_GEARBOX_DESIGN } from '../src/gearbox-designer/design.ts';
import { designerCards } from '../src/home/home-cards.ts';
import { tabLabel } from '../src/shell/menu-model.ts';
import { itemNavModel } from '../src/shell/nav.ts';
import { settleSheet, sheetHeight } from '../src/shell/params-sheet.ts';
import { SECTIONS } from '../src/shell/registry.ts';
import { parseRoute } from '../src/shell/routes.ts';
import { figuresHtml, titleBlockHtml, type PageAction } from '../src/shell/title-block.ts';
import { carDesignerTitle } from '../src/ui/car-designer/title.ts';
import { designerFigures, designerTitle } from '../src/ui/engines/designer-title.ts';
import { gearboxDesignerTitle } from '../src/ui/gearbox-designer/title.ts';

const designers = SECTIONS.flatMap((entry) => (entry.pages ?? []).filter((page) => entry.kind(parseRoute(page.href)) === 'designer').map((page) => ({ entry, page })));
const change: PageAction = { key: 'params', label: 'Змінити параметри', run: () => undefined };

describe('a designer in the shell', () => {
  it('is there in every section that has one', () => {
    expect(designers.map((d) => d.entry.id).sort()).toEqual(['brakes', 'car', 'drivetrains', 'engines', 'gearboxes', 'suspensions']);
  });

  it('has one name: the menu, the home card and the page say the same', () => {
    for (const card of designerCards()) {
      expect(card.title, card.section).toBe(tabLabel(`${card.section}/${card.page}`));
      // The card's small line then says the section alone, not the name twice.
      expect(card.where, card.section).not.toContain(card.title);
    }
    expect(designerTitle('Мій V8', '5,0 л', false).title).toBe(tabLabel('engines/designer'));
    expect(gearboxDesignerTitle(DEFAULT_GEARBOX_DESIGN, []).title).toBe(tabLabel('gearboxes/designer'));
    expect(carDesignerTitle({ perf: null, diagnoses: [], drive: () => undefined }).title).toBe(tabLabel('car/designer'));
  });

  it('offers its parameters first, and the list of ready things as a quiet button', async () => {
    for (const { entry, page } of designers) {
      const shared = itemNavModel(entry, await entry.catalogue(), parseRoute(page.href));
      const html = titleBlockHtml({ title: 'x', nav: { ...shared.nav!, change } });
      const nav = html.match(/<nav class="item-nav"[^>]*>(.*?)<\/nav>/)![1]!;
      expect(nav, entry.id).toMatch(/^<button class="btn primary item-change" type="button" data-action="params">Змінити параметри<\/button><button class="btn item-all"/);
    }
    // On a catalogue page the list is what the page is for.
    const engines = SECTIONS.find((s) => s.id === 'engines')!;
    expect(titleBlockHtml({ title: 'x', ...itemNavModel(engines, await engines.catalogue(), parseRoute('#/engines/i4')) })).toContain('class="btn btn-catalogue item-all"');
  });

  it('says the engine’s power, torque and verdict, and a dead one’s zeros', () => {
    const point = (powerHp: number, torqueNm: number) => ({ powerHp, torqueNm }) as never;
    const doomed = { verdict: 'doomed', verdictName: 'Приречений' } as const;
    expect(designerFigures({ peakPower: point(169.6, 0), peakTorque: point(0, 190.7) }, { verdict: 'solid', verdictName: 'Надійний' }).map((f) => f.value)).toEqual(['170 к. с.', '191 Н·м', 'Надійний']);
    expect(designerFigures({ peakPower: point(-3, 0), peakTorque: point(0, -8) }, doomed)).toEqual([{ value: '0 к. с.' }, { value: '0 Н·м' }, { value: 'Приречений', tone: 'bad', opens: '.reliability' }]);
    expect(figuresHtml([{ label: '<b>', value: 'a & b', tone: 'warn' }])).toBe('<span class="title-figure" data-tone="warn"><small>&lt;b&gt;</small> a &amp; b</span>');
  });
});

describe('the sheet of parameters', () => {
  it('takes the lower half of a phone, and more of one lying on its side, never more than the window', () => {
    expect(sheetHeight('half', 844)).toBe(422);
    expect(sheetHeight('full', 844)).toBe(844);
    expect(sheetHeight('half', 390)).toBe(300);
    expect(sheetHeight('half', 260)).toBe(260);
  });

  it('comes to rest at the nearer size, and closes when it is dragged down', () => {
    expect(settleSheet(422, 844)).toBe('half');
    expect(settleSheet(600, 844)).toBe('half');
    expect(settleSheet(660, 844)).toBe('full');
    expect(settleSheet(844, 844)).toBe('full');
    expect(settleSheet(300, 844)).toBe('half');
    expect(settleSheet(240, 844)).toBe('closed');
    // Where the half is the whole window there is nothing between the two.
    expect(settleSheet(250, 260)).toBe('full');
  });
});
