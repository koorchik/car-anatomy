// The dash on a touch screen and on a phone (dash-edges.ts, key-words.ts): which edges have more behind them, which
// addresses start the dash anew, and the sentences without their keys.

import { describe, expect, it } from 'vitest';
import { dashEdges, dashMode, dashPage } from '../src/shell/dash-edges.ts';
import { dashKeys, keyMark, keyNote } from '../src/shell/key-words.ts';
import { parseRoute } from '../src/shell/routes.ts';

describe('the edges of a dash that scrolls sideways', () => {
  it('points at the side with more behind it, and at none when all is in sight', () => {
    expect(dashEdges(0, 390, 390)).toEqual({ left: false, right: false });
    expect(dashEdges(0, 390, 924)).toEqual({ left: false, right: true });
    expect(dashEdges(200, 390, 924)).toEqual({ left: true, right: true });
    expect(dashEdges(534, 390, 924)).toEqual({ left: true, right: false });
    // A few pixels are a rounding, not a column.
    expect(dashEdges(0, 390, 394)).toEqual({ left: false, right: false });
  });

  it('starts another page, mode or scene at its first column, and leaves the dash alone within one', () => {
    const page = (hash: string): string => dashPage(parseRoute(hash));
    const drive = page('#/car/civic-type-r-fk8?m=drive');
    expect(page('#/car/civic-type-r-fk8?m=lift')).not.toBe(drive);
    expect(page('#/car/civic-type-r-fk8')).not.toBe(drive);
    expect(page('#/car/bmw-m3-e30?m=drive')).not.toBe(drive);
    expect(page('#/suspensions/macpherson?s=roll')).not.toBe(page('#/suspensions/macpherson?s=pitch'));
    expect(page('#/car/civic-type-r-fk8?m=drive&focus=engine')).toBe(drive);
    // A page that writes its own mode (a demonstration in the car) starts anew; a designer writing its code does not.
    const mode = (hash: string): string => dashMode(parseRoute(hash));
    expect(mode('#/gearboxes/power-split?m=drive')).not.toBe(mode('#/gearboxes/power-split'));
    expect(mode('#/gearboxes/designer/a1')).toBe(mode('#/gearboxes/designer/b2'));
  });
});

describe('the keys named in a sentence', () => {
  it('stand after the word they work, and are left out where there is no keyboard', () => {
    expect([keyNote('KeyS', false), keyNote('Space', false), keyMark('KeyB', false)]).toEqual([' (S)', ' (пробіл)', 'B']);
    expect([keyNote('KeyS', true), keyMark('KeyB', true)]).toEqual(['', '']);
    expect(Object.values(dashKeys(true)).join('')).toBe('');
    // Node has no pointer: the tests read the sentences with their keys.
    expect(dashKeys().start).toBe(' (S)');
  });
});
