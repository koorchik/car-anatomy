// A chart's value under a mouse and under a finger (src/ui/widgets/chart-pointer.ts). The events are the ones a phone's
// browser sends: a tap is pointerdown, pointerup, pointerleave with no move at all.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bindChartPointer } from '../src/ui/widgets/chart-pointer.ts';

type Handler = (event: unknown) => void;

function bound() {
  const own: Record<string, Handler> = {};
  const page = new Set<Handler>();
  vi.stubGlobal('window', {
    addEventListener: (_: string, h: Handler) => void page.add(h),
    removeEventListener: (_: string, h: Handler) => void page.delete(h),
  });
  const canvas = {
    style: {} as Record<string, string>,
    getBoundingClientRect: () => ({ left: 100, top: 50 }),
    addEventListener: (type: string, h: Handler) => void (own[type] = h),
  };
  let value: number | null = null;
  bindChartPointer(canvas as unknown as HTMLElement, (at) => (value = at && at.x));
  const send = (pointerType: 'mouse' | 'touch' | 'pen', ...types: string[]) => {
    for (const type of types) own[type]?.({ pointerType, clientX: 140, clientY: 60, target: canvas });
  };
  return { canvas, send, page, elsewhere: () => [...page].forEach((h) => h({ target: {} })), value: () => value };
}

afterEach(() => vi.unstubAllGlobals());

describe('reading a chart', () => {
  it('a tap shows the value and lifting the finger keeps it, until a tap elsewhere', () => {
    const { canvas, send, elsewhere, value, page } = bound();
    // Else the browser takes a sideways drag for itself and cancels the pointer after two moves.
    expect(canvas.style.touchAction).toBe('pan-y');
    send('touch', 'pointerdown', 'pointerup', 'pointerleave');
    expect(value()).toBe(40);
    send('touch', 'pointerdown', 'pointermove', 'pointercancel', 'pointerleave');
    expect(value()).toBe(40);
    elsewhere();
    expect(value()).toBeNull();
    expect(page.size).toBe(0);
  });

  it('a mouse reads by moving over it and lets go as it leaves', () => {
    const { send, value, page } = bound();
    send('mouse', 'pointermove');
    expect(value()).toBe(40);
    send('mouse', 'pointerdown', 'pointerleave');
    expect(value()).toBeNull();
    expect(page.size).toBe(0);
  });

  it('a stylus reads as it hovers and lets go as it leaves, and its tap stays as a finger\'s does', () => {
    const { send, value, elsewhere, page } = bound();
    send('pen', 'pointermove', 'pointerleave');
    expect(value()).toBeNull();
    send('pen', 'pointermove', 'pointerdown', 'pointerup', 'pointerleave');
    expect(value()).toBe(40);
    elsewhere();
    expect(value()).toBeNull();
    expect(page.size).toBe(0);
  });

  it('no chart reads by hover in its own way', () => {
    const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : [join(dir, n)]));
    // The car's own canvas asks the pointer's type itself: a touch there tints a system and a second one opens it.
    const own = files('src/ui').filter((f) => f.endsWith('.ts') && readFileSync(f, 'utf8').includes("'pointerleave'"));
    expect(own.sort()).toEqual(['src/ui/car/section.ts', 'src/ui/widgets/chart-pointer.ts']);
  });
});
