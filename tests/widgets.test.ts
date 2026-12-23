// The shared widgets of the dash (src/ui/widgets/): one gear selector for every gearbox, whose keys mean one thing on
// every page (the digits the gears, R reverse, N neutral, E up, Q down, the same names as the gearbox pages' own keys),
// the action column, the speed, and the few heights a dash may take.

import { describe, expect, it } from 'vitest';
import { actionColumnHtml, actionColumnKeys } from '../src/ui/widgets/action-column.ts';
import { DASH_HEIGHTS, dashHeight, PHONE_DASH_HEIGHT } from '../src/ui/widgets/dash-size.ts';
import { gearName, gearPositions, gearSelectorHtml, gearSelectorKeys, MAX_GEARS, type GearSelectorModel } from '../src/ui/widgets/gear-selector.ts';
import { speedoHtml, speedText } from '../src/ui/widgets/speedo.ts';
import type { KeyBinding } from '../src/shell/section.ts';

const VARIANTS: GearSelectorModel[] = [
  { variant: 'manual', gears: 5, current: 'N' },
  { variant: 'manual', gears: 8, current: '3' },
  { variant: 'manual', gears: 6, current: 'R' },
  { variant: 'auto', current: 'P' },
  { variant: 'auto', taps: true, current: 'D' },
  { variant: 'sequential', current: '2' },
];

const noop = { select: () => undefined, shift: () => undefined };

/** A key pressed on a binding, as the shell would. */
const press = (binding: KeyBinding, code: string): void => void binding.down({ code } as KeyboardEvent);

describe('the gear selector', () => {
  it('shows the manual gate R N 1…n, the automatic P R N D and the sequential only its taps', () => {
    expect(gearPositions({ variant: 'manual', gears: 6, current: 'N' })).toEqual(['R', 'N', '1', '2', '3', '4', '5', '6']);
    expect(gearPositions({ variant: 'manual', gears: 12, current: 'N' })).toHaveLength(2 + MAX_GEARS);
    expect(gearPositions({ variant: 'auto', current: 'P' })).toEqual(['P', 'R', 'N', 'D']);
    expect(gearPositions({ variant: 'sequential', current: '1' })).toEqual([]);
    expect(gearSelectorHtml({ variant: 'sequential', current: '3' })).toMatch(/Q ▼.*class="gear-now"[^>]*>3<.*E ▲/);
    expect(gearSelectorHtml({ variant: 'auto', current: 'P' })).not.toContain('E ▲');
    expect(gearSelectorHtml({ variant: 'auto', taps: true, current: 'D' })).toContain('E ▲');
  });

  it('marks the gear engaged and names every position for a screen reader', () => {
    const html = gearSelectorHtml({ variant: 'manual', gears: 5, current: '3' });
    expect([...html.matchAll(/data-gear="([^"]+)" aria-pressed="true"/g)].map((m) => m[1])).toEqual(['3']);
    expect(['P', 'R', 'N', 'D', '4'].map(gearName)).toEqual(['Паркування', 'Задній хід', 'Нейтраль', 'Рух уперед', 'Передача 4']);
  });

  it('takes its keys from the widget: digits, R, N, E, Q', () => {
    const picked: string[] = [];
    const shifted: number[] = [];
    const actions = { select: (g: string) => picked.push(g), shift: (d: 1 | -1) => shifted.push(d) };
    const manual = gearSelectorKeys({ variant: 'manual', gears: 6, current: 'N' }, actions);
    expect(manual.flatMap((b) => b.codes)).toEqual(['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'KeyR', 'KeyN']);
    press(manual[0]!, 'Digit4');
    press(manual[1]!, 'KeyR');
    press(manual[2]!, 'KeyN');
    expect(picked).toEqual(['4', 'R', 'N']);
    const sequential = gearSelectorKeys({ variant: 'sequential', current: '1' }, actions);
    expect(sequential.flatMap((b) => b.codes)).toEqual(['KeyN', 'KeyE', 'KeyQ']);
    for (const b of sequential.slice(1)) press(b, b.codes[0]!);
    expect(shifted).toEqual([1, -1]);
    // P and D of the automatic are its page's: D opens the demonstrations everywhere else.
    expect(gearSelectorKeys({ variant: 'auto', taps: true, current: 'D' }, noop).flatMap((b) => b.codes)).toEqual(['KeyR', 'KeyN', 'KeyE', 'KeyQ']);
  });

  it('gives each key one meaning in every variant, the one the gearbox pages give it', () => {
    const names = new Map<string, Set<string>>();
    for (const model of VARIANTS) {
      const bindings = gearSelectorKeys(model, noop);
      const codes = bindings.flatMap((b) => b.codes);
      expect(new Set(codes).size, model.variant).toBe(codes.length);
      for (const b of bindings) for (const code of b.codes) names.set(code.startsWith('Digit') ? 'Digit' : code, (names.get(code.startsWith('Digit') ? 'Digit' : code) ?? new Set()).add(b.label!));
    }
    expect(Object.fromEntries([...names].map(([code, labels]) => [code, [...labels]]))).toEqual({
      Digit: ['Передача'],
      KeyR: ['Задній хід'],
      KeyN: ['Нейтраль'],
      KeyE: ['Передача вгору'],
      KeyQ: ['Передача вниз'],
    });
    // Never a key the shell keeps for itself.
    const shell = ['ArrowLeft', 'ArrowRight', 'KeyT', 'BracketLeft', 'BracketRight', 'KeyD', 'KeyV', 'Escape', 'Slash'];
    for (const model of VARIANTS) for (const b of gearSelectorKeys(model, noop)) expect(b.codes.filter((c) => shell.includes(c))).toEqual([]);
  });
});

describe('the action column', () => {
  it('has the primary button first, then the sound, then the line of state', () => {
    const html = actionColumnHtml({ id: 'car-action', label: 'Поїхали', sound: true, status: 'Двигун заглушено' });
    const at = (needle: string): number => html.indexOf(needle);
    expect(at('action-primary')).toBeLessThan(at('action-mute'));
    expect(at('action-volume')).toBeLessThan(at('action-status'));
    expect(html).toContain('>Поїхали<');
    expect(html).toContain('role="status"');
    expect(actionColumnHtml({ id: 'bump', label: 'Наїхати' })).not.toContain('action-mute');
  });

  it("keeps a page's own button id and puts its extra markup between the sound and the line of state", () => {
    const html = actionColumnHtml({ id: 'engine-action', label: 'Запустити двигун', primaryId: 'ignition', sound: true, extra: '<div id="listen"></div>' });
    const at = (needle: string): number => html.indexOf(needle);
    expect(html).toContain('class="btn primary action-primary" type="button" id="ignition"');
    expect(at('action-volume')).toBeLessThan(at('id="listen"'));
    expect(at('id="listen"')).toBeLessThan(at('action-status'));
    expect(actionColumnHtml({ id: 'bump', label: 'Наїхати' })).not.toContain('id="ignition"');
  });

  it('says under the words of its button what it does, with the plain button after it', () => {
    const html = actionColumnHtml({ id: 'drive-control', label: 'Розгін 0–100–0', note: 'водій проїде сам', primaryId: 'drive-launch', more: [{ id: 'ignition', label: 'Запустити двигун' }], sound: true, now: true });
    expect(html).toContain('<span class="action-label">Розгін 0–100–0</span><small class="action-note">водій проїде сам</small></button>');
    // One orange action: the start stands under it as a plain button.
    expect(html.match(/btn primary/g)).toHaveLength(1);
    expect(html.indexOf('drive-launch')).toBeLessThan(html.indexOf('id="ignition"'));
    expect(html).toContain('<span class="action-now" aria-hidden="true"></span>');
    expect(actionColumnHtml({ id: 'x', label: 'Поїхали', sound: true })).not.toMatch(/action-(now|note|label)/);
  });

  it('mutes on M, as on every page with sound', () => {
    let muted = 0;
    const [m] = actionColumnKeys({ toggleMute: () => muted++ });
    expect([m!.codes, m!.label]).toEqual([['KeyM'], 'Вимкнути звук']);
    press(m!, 'KeyM');
    expect(muted).toBe(1);
  });
});

describe('the speed and the dash', () => {
  it('prints whole km/h, reverse too', () => {
    expect([0, 12.4, 99.6, -7.2].map(speedText)).toEqual(['0', '12', '100', '7']);
    expect(speedoHtml('kmh', true)).toContain('speedo-gear-now');
    expect(speedoHtml('kmh')).not.toContain('speedo-gear');
    // The figure is text a screen reader reads, not hidden behind a picture's name.
    expect(speedoHtml('kmh')).not.toContain('role="img"');
    expect(speedoHtml('kmh').replace(/<[^>]+>/g, '')).toBe('Швидкість 0 км/год');
  });

  it('takes one of the few heights, and the phone its own', () => {
    expect(DASH_HEIGHTS).toEqual([0, 168, 212, 300]);
    expect(DASH_HEIGHTS.map((h) => dashHeight(h, false))).toEqual([0, 168, 212, 300]);
    expect(DASH_HEIGHTS.map((h) => dashHeight(h, true))).toEqual([0, PHONE_DASH_HEIGHT, PHONE_DASH_HEIGHT, PHONE_DASH_HEIGHT]);
    expect(PHONE_DASH_HEIGHT).toBe(176);
  });
});
