// The row of tools under the stage (src/shell/tool-row.ts, the plan of one layout, ToolRow): «Вигляд», «Швидкість»,
// «Розібрати», then the section's switches, in that order on every page; the speed always has its four modes, and one
// the page lacks is inactive with the reason in its hint, while the rest say what they do. The status cards over the stage (status-cards.ts) share one
// strip on a phone.

import { describe, expect, it } from 'vitest';
import { statusCardHtml, statusStripText } from '../src/shell/status-cards.ts';
import { modeWords, STILL_REASON, timeButtons } from '../src/shell/time.ts';
import { TOOL_GROUPS, toolGroupLabel, toolRowHtml } from '../src/shell/tool-row.ts';

const row = (offer: Parameters<typeof timeButtons>[0], mode: Parameters<typeof timeButtons>[1] = 'readable') => toolRowHtml({ solid: 'Двигун', time: timeButtons(offer, mode) });

/** Every match of a pattern's first group, in order. */
const all = (html: string, pattern: RegExp): string[] => [...html.matchAll(pattern)].map((m) => m[1]!);

describe('the tool row', () => {
  const html = row({ modes: ['slow', 'readable', 'real'] });

  it('has its groups in the one order: view, speed, the tools', () => {
    expect(all(html, /data-group="([a-z]+)"/g)).toEqual([...TOOL_GROUPS]);
    expect(TOOL_GROUPS).toEqual(['view', 'time', 'more']);
    // The controls inside follow the same order, «Розібрати» before the section's box.
    const at = (needle: string): number => html.indexOf(needle);
    expect(at('id="view"')).toBeLessThan(at('id="speed"'));
    expect(at('id="speed"')).toBeLessThan(at('id="tool-speed-extra"'));
    // A control of the speed (the slow mode's revs) lives in the speed's group, before «Розібрати».
    expect(at('id="tool-speed-extra"')).toBeLessThan(at('data-group="more"'));
    expect(at('id="tool-speed-extra"')).toBeLessThan(at('id="explode"'));
    expect(at('id="explode"')).toBeLessThan(at('id="tool-section"'));
  });

  it('gives a phone three menu buttons named after the groups, in the same order', () => {
    expect(all(html, /data-tool-menu="([a-z]+)"/g)).toEqual([...TOOL_GROUPS]);
    const words = all(html, /<button class="btn tool-menu-open"[^>]*>([^<]*)<\/button>/g);
    expect(words).toEqual(['Вигляд ▾', 'Швидкість ▾', '⋯ Інструменти']);
    expect(TOOL_GROUPS.map(toolGroupLabel)).toEqual(['Вигляд', 'Швидкість', 'Інструменти']);
  });

  it('shows the four speeds in their order, whatever the page offers', () => {
    for (const offer of [{ modes: ['slow', 'readable', 'real'] as const }, { modes: ['real', 'slowdown'] as const, slowdown: [0.1, 0.25] }, { modes: [] as const }]) {
      expect(all(row(offer, 'real'), /data-v="(slow|readable|real|slowdown)"/g)).toEqual(['slow', 'readable', 'real', 'slowdown']);
    }
  });

  it('marks a speed the page lacks inactive, with a reason in its hint', () => {
    const buttons = [...row({ modes: ['slow', 'readable', 'real'], unavailable: { slow: 'Стенд не працює на 40 об/хв' } }).matchAll(/<button type="button" data-v="(slow|readable|real|slowdown)"([^>]*)>/g)];
    const inactive = buttons.filter((b) => b[2]!.includes('aria-disabled="true"'));
    expect(inactive.map((b) => b[1])).toEqual(['slow', 'slowdown']);
    for (const b of inactive) expect(b[2]).toMatch(/title="[^"]+"/);
    expect(inactive[0]![2]).toContain('title="Стенд не працює на 40 об/хв"');
    // A speed that can be chosen says what it does and is not inactive; the one shown is pressed.
    const active = buttons.filter((b) => !b[2]!.includes('aria-disabled'));
    expect(active.map((b) => b[1])).toEqual(['readable', 'real']);
    for (const b of active) expect(b[2]).toContain(`title="${modeWords(b[1] as 'readable' | 'real')}"`);
    expect(active.map((b) => b[2]!.includes('aria-pressed="true"'))).toEqual([true, false]);
  });

  it('presses no speed on a page without motion in time, whose one line stands for them (shell-time.test.ts)', () => {
    const buttons = [...row({ modes: [] }).matchAll(/<button type="button" data-v="(slow|readable|real|slowdown)"([^>]*)>/g)];
    expect(buttons.every((b) => b[2]!.includes(`title="${STILL_REASON()}"`) && b[2]!.includes('aria-pressed="false"'))).toBe(true);
    expect(STILL_REASON()).toBe('Тут модель нерухома');
  });

  it('names the first view after the section', () => {
    expect(toolRowHtml({ solid: 'Коробка', time: timeButtons({ modes: ['real'] }, 'real') })).toContain('data-v="solid" aria-pressed="false">Коробка<');
  });
});

describe('the status cards', () => {
  it('writes a card in one style: its title, then its line', () => {
    expect(statusCardHtml({ title: 'На підйомнику', text: 'Колеса вільні' })).toBe('<h3 class="status-title">На підйомнику</h3><p class="status-text">Колеса вільні</p>');
    expect(statusCardHtml({ text: 'a < b' })).toBe('<p class="status-text">a &lt; b</p>');
  });

  it('folds the cards into one strip on a phone: the worst first, then how many more', () => {
    expect(statusStripText([])).toEqual({ text: '', tone: 'info' });
    expect(statusStripText([{ title: 'Коло 2' }])).toEqual({ text: 'Коло 2', tone: 'info' });
    expect(statusStripText([{ title: 'Коло 2' }, { title: 'Перегрів', tone: 'bad' }, { title: 'Олива', tone: 'warn' }])).toEqual({ text: 'Перегрів · ще 2', tone: 'bad' });
  });
});
