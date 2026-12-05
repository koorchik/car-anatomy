// The side panels' shared frame (src/shell/panels.ts, the plan of one layout, PanelFrame): one width for each panel,
// «Про …» and «Налаштувати» on a catalogue page with settings, «Параметри» in a designer, and the phone's buttons
// named after them whatever the section asked for.

import { describe, expect, it } from 'vitest';
import { framedSizes, PANEL_LEFT_W, PANEL_RIGHT_W, panelTabs, panelTabsHtml, rightLabel } from '../src/shell/panels.ts';

const words = { about: () => 'Про коробку' };
const asked = { right: 400, left: 340, dash: 212, rightLabel: 'Налаштування' };

describe('the panels’ frame', () => {
  it('gives every framed page the same widths and the phone’s button its fixed name', () => {
    expect(framedSizes({ kind: 'catalogue', settings: true, left: true }, asked, words)).toEqual({ right: PANEL_RIGHT_W, left: PANEL_LEFT_W, dash: 212, rightLabel: 'Про коробку' });
    expect(framedSizes({ kind: 'catalogue' }, asked, words).left).toBe(0);
    expect(framedSizes({ kind: 'designer', left: true }, asked, words).rightLabel).toBe('Параметри');
    expect([PANEL_RIGHT_W, PANEL_LEFT_W]).toEqual([380, 320]);
  });

  it('gives a page with «Показники» on a phone only the left panel where its layout asks for one', () => {
    expect(framedSizes({ kind: 'catalogue', left: 'phone' }, asked, words).left).toBe(PANEL_LEFT_W);
    expect(framedSizes({ kind: 'catalogue', left: 'phone' }, { ...asked, left: 0 }, words).left).toBe(0);
  });

  it('has the tabs «Про …» and «Налаштувати» only on a catalogue page with settings', () => {
    expect(panelTabs({ kind: 'catalogue', settings: true }, words).map((x) => x.label)).toEqual(['Про коробку', 'Налаштувати']);
    expect(panelTabs({ kind: 'catalogue' }, words)).toEqual([]);
    expect(panelTabs({ kind: 'designer', settings: true }, words)).toEqual([]);
    expect(rightLabel({ kind: 'catalogue' }, words)).toBe('Про коробку');
  });

  it('marks the chosen tab', () => {
    const html = panelTabsHtml(panelTabs({ kind: 'catalogue', settings: true }, words), 'settings');
    expect(html).toContain('data-panel-tab-button="settings" aria-selected="true"');
    expect(html).toContain('data-panel-tab-button="about" aria-selected="false"');
  });
});
