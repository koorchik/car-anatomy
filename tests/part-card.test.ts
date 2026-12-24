// When the card of a part closes by itself (src/shell/part-card.ts).

import { describe, expect, it, vi } from 'vitest';
import { fillPartCard, PartCard, partCardPlace } from '../src/shell/part-card.ts';
import { parseRoute } from '../src/shell/routes.ts';

describe('the place an open card belongs to', () => {
  const at = (hash: string, demo: { id: string; step: number } | null = null): string => partCardPlace(parseRoute(hash), demo);

  it('changes with the page, the step, the mode, the scene, the focus and the demonstration', () => {
    const pairs: Array<[string, string]> = [
      ['#/engines/i4', '#/engines/i6'],
      ['#/how/fuel', '#/how/piston'],
      ['#/car/bmw-m3-e30', '#/car/bmw-m3-e30?m=lift'],
      ['#/car/bmw-m3-e30?focus=engine', '#/car/bmw-m3-e30'],
      ['#/suspensions/macpherson?s=bump', '#/suspensions/macpherson?s=road'],
    ];
    for (const [a, b] of pairs) expect(at(a), `${a} ${b}`).not.toBe(at(b));
    const page = '#/gearboxes/manual-rwd';
    expect(new Set([at(page), at(page, { id: 'teeth', step: 0 }), at(page, { id: 'teeth', step: 1 })]).size).toBe(3);
  });

  it('stays while a lap moves its moment and a designer writes its code', () => {
    expect(at('#/suspensions/macpherson?s=lap&ls=10')).toBe(at('#/suspensions/macpherson?s=lap&ls=940'));
    expect(at('#/gearboxes/designer/abc')).toBe(at('#/gearboxes/designer/abd'));
  });
});

describe('the card', () => {
  const make = () => {
    let click: (event: unknown) => void = () => {};
    const element = { hidden: true, innerHTML: '', addEventListener: vi.fn((_: string, on: (event: unknown) => void) => (click = on)) };
    let place = 'a';
    const card = new PartCard(element as unknown as HTMLElement, () => place);
    return { element, card, go: (to: string) => (place = to), click: (onClose: boolean) => click({ target: { closest: () => (onClose ? {} : null) } }) };
  };

  it('stays where it was opened and closes at the first look from elsewhere', () => {
    const { element, card, go } = make();
    card.update();
    go('b');
    element.hidden = false;
    card.update();
    card.update();
    expect(element.hidden).toBe(false);
    go('c');
    card.update();
    expect(element.hidden).toBe(true);
  });

  it('has a named «×», which closes it, while a click on its words does not', () => {
    const { element, click } = make();
    fillPartCard(element as unknown as HTMLElement, { name: 'Поршень', text: 'Рухається.' });
    expect(element.innerHTML).toMatch(/<button[^>]*data-part-close[^>]*aria-label="[^"]+"/);
    element.hidden = false;
    click(false);
    expect(element.hidden).toBe(false);
    click(true);
    expect(element.hidden).toBe(true);
  });
});
