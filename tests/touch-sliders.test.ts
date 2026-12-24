// A slider under a finger (src/shell/touch-sliders.ts): the page hears of it once the finger has shown that it means the
// slider, and never when the finger scrolls. The browser's order of events is that of Chrome on a touch screen; the real
// touches are walked by scripts/ux-walk.ts (ux-touch.ts).

import { beforeEach, describe, expect, it } from 'vitest';
import { TouchSliders } from '../src/shell/touch-sliders.ts';

/** A range input as the browser and a page work it. */
class Slider {
  type = 'range';
  value: string;
  constructor(value: string) {
    this.value = value;
  }
  dispatchEvent = (event: Event): boolean => {
    send(event.type, { target: this, isTrusted: false });
    return true;
  };
}

let listeners: Array<[string, (event: Event) => void]>;
let timers: Array<() => void>;
/** What the page's own listeners hear, 'input 40'. */
let heard: string[];

/** Passes an event through the window; the page hears it unless it was stopped there. */
function send(type: string, init: Record<string, unknown>): void {
  let stopped = false;
  const event = { type, isTrusted: true, stopImmediatePropagation: () => (stopped = true), ...init } as unknown as Event;
  for (const [name, run] of listeners) if (name === type) run(event);
  if (!stopped && (type === 'input' || type === 'change')) heard.push(`${type} ${(event.target as unknown as Slider).value}`);
}

const finger = (type: string, target: unknown, x: number, y: number, more: Record<string, unknown> = {}): void =>
  send(type, { target, clientX: x, clientY: y, pointerId: 7, pointerType: 'touch', isPrimary: true, ...more });

/** The browser moves the thumb and says so. */
const browser = (slider: Slider, value: string, type = 'input'): void => {
  slider.value = value;
  send(type, { target: slider });
};

describe('a slider under a finger', () => {
  let slider: Slider;

  beforeEach(() => {
    listeners = [];
    timers = [];
    heard = [];
    slider = new Slider('77');
    new TouchSliders({
      addEventListener: (type: string, run: (event: Event) => void) => listeners.push([type, run]),
      setTimeout: (run: () => void) => timers.push(run),
    } as unknown as Window);
  });

  it('keeps its value, and the page hears nothing, when the browser takes the finger to scroll', () => {
    finger('pointerdown', slider, 300, 600);
    browser(slider, '52');
    finger('pointercancel', slider, 0, 0);
    expect(slider.value).toBe('77');
    // Chrome goes on: moves of the same touch, then the change as the finger lifts.
    browser(slider, '50');
    expect(slider.value).toBe('77');
    send('touchend', { target: slider });
    browser(slider, '50', 'change');
    expect(slider.value).toBe('77');
    expect(heard).toEqual([]);
  });

  it('keeps its value when the finger went up without the browser taking it', () => {
    finger('pointerdown', slider, 300, 600);
    browser(slider, '52');
    finger('pointerup', slider, 304, 440);
    browser(slider, '52', 'change');
    expect(slider.value).toBe('77');
    expect(heard).toEqual([]);
  });

  it('is set by a tap, once, as the finger lifts', () => {
    finger('pointerdown', slider, 300, 600);
    browser(slider, '52');
    expect(heard).toEqual([]);
    finger('pointerup', slider, 301, 602);
    browser(slider, '52', 'change');
    expect(heard).toEqual(['input 52', 'change 52']);
  });

  it('follows a finger that goes along it', () => {
    finger('pointerdown', slider, 300, 600);
    browser(slider, '52');
    finger('pointermove', slider, 296, 600);
    expect(heard).toEqual([]);
    finger('pointermove', slider, 283, 604);
    browser(slider, '50');
    // Down and away from it later is still the drag of the slider.
    finger('pointermove', slider, 280, 700);
    browser(slider, '48');
    finger('pointerup', slider, 280, 700);
    browser(slider, '48', 'change');
    expect(heard).toEqual(['input 52', 'input 50', 'input 48', 'change 48']);
  });

  it('is not heard of in a swipe that starts a little sideways, before the browser has taken the finger', () => {
    finger('pointerdown', slider, 300, 600);
    browser(slider, '52');
    finger('pointermove', slider, 296, 598);
    finger('pointermove', slider, 288, 596);
    finger('pointermove', slider, 286, 584);
    finger('pointercancel', slider, 0, 0);
    expect(slider.value).toBe('77');
    expect(heard).toEqual([]);
  });

  it('is left alone by the tap that stops a running panel, but not by a drag there', () => {
    const panel = { contains: (node: unknown) => node === slider };
    send('scroll', { target: panel, timeStamp: 1000 });
    finger('pointerdown', slider, 300, 600, { timeStamp: 1030 });
    browser(slider, '52');
    finger('pointerup', slider, 300, 600);
    browser(slider, '52', 'change');
    expect(slider.value).toBe('77');
    expect(heard).toEqual([]);

    finger('pointerdown', slider, 300, 600, { timeStamp: 1060 });
    browser(slider, '52');
    finger('pointermove', slider, 280, 600);
    expect(heard).toEqual(['input 52']);
  });

  it('is set by a tap once the panel stands, or while something else scrolls', () => {
    send('scroll', { target: { contains: () => true }, timeStamp: 1000 });
    finger('pointerdown', slider, 300, 600, { timeStamp: 1400 });
    browser(slider, '52');
    finger('pointerup', slider, 300, 600);
    send('scroll', { target: { contains: () => false }, timeStamp: 2000 });
    finger('pointerdown', slider, 300, 600, { timeStamp: 2010 });
    browser(slider, '60');
    finger('pointerup', slider, 300, 600);
    expect(heard).toEqual(['input 52', 'input 60']);
  });

  it('goes back, and says so, when a drag the page has heard of is taken away', () => {
    finger('pointerdown', slider, 300, 600);
    browser(slider, '52');
    finger('pointermove', slider, 280, 600);
    finger('pointercancel', slider, 0, 0);
    expect(slider.value).toBe('77');
    expect(heard).toEqual(['input 52', 'input 77']);
  });

  it('leaves a slider that follows a clock where the page has put it, under a finger that moved no thumb', () => {
    finger('pointerdown', slider, 300, 600);
    slider.value = '78';
    finger('pointercancel', slider, 0, 0);
    expect(slider.value).toBe('78');
  });

  it('works for the mouse and the keyboard as ever, right after a scroll too', () => {
    finger('pointerdown', slider, 300, 600, { pointerType: 'mouse' });
    browser(slider, '60');
    expect(heard).toEqual(['input 60']);
    finger('pointerup', slider, 300, 600, { pointerType: 'mouse' });

    finger('pointerdown', slider, 300, 600);
    finger('pointercancel', slider, 0, 0);
    send('keydown', { target: slider });
    browser(slider, '61');
    expect(heard).toEqual(['input 60', 'input 61']);
  });

  it('hears a screen reader set the slider once the scroll is over', () => {
    finger('pointerdown', slider, 300, 600);
    browser(slider, '52');
    finger('pointercancel', slider, 0, 0);
    send('touchend', { target: slider });
    for (const run of timers) run();
    browser(slider, '78');
    expect(heard).toEqual(['input 78']);
  });
});
