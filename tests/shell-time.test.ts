// The time control of the shell (src/shell/time.ts): a page only ever runs in a mode it offers, so that a section can
// read `time.mode` without checking it against its own list.

import { describe, expect, it, vi } from 'vitest';
import type { TimeCapabilities, TimeMode } from '../src/shell/section.ts';
import { beforeStartWords, clockLabel, factorChoice, factorLabel, modeWords, ShellTime, STILL_REASON, TIME_MODES, timeButtons } from '../src/shell/time.ts';

/** A button of the segmented control, as much of it as the control touches. */
interface FakeButton {
  dataset: { v: TimeMode };
  hidden: boolean;
  title: string;
  textContent: string;
  attrs: Map<string, string>;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
}

/** A segmented control with a button per mode, as the skeleton has it, without a DOM. */
function setup(offer: TimeCapabilities) {
  const buttons: FakeButton[] = TIME_MODES.map((v) => ({
    dataset: { v },
    hidden: false,
    title: '',
    textContent: '',
    attrs: new Map(),
    setAttribute(name: string, value: string) {
      this.attrs.set(name, value);
    },
    removeAttribute(name: string) {
      this.attrs.delete(name);
    },
  }));
  const group = { hidden: false, addEventListener: () => undefined, querySelectorAll: () => buttons } as unknown as HTMLElement;
  const line = () => ({ hidden: true, textContent: '', classList: { toggle: () => undefined } }) as unknown as HTMLElement;
  const what = line();
  const note = line();
  const still = { on: false };
  const box = { classList: { toggle: (_: string, on: boolean) => (still.on = on) } } as unknown as HTMLElement;
  const state = { offer };
  const time = new ShellTime(group, () => state.offer, { what, note, box });
  const heard: TimeMode[] = [];
  time.onChange((mode) => heard.push(mode));
  return { time, state, heard, buttons, group, what, note, still };
}

/** Each button as 'mode:on', 'mode:off' (inactive) or 'mode:hidden'. */
const looks = (buttons: readonly FakeButton[]): string[] => buttons.map((b) => `${b.dataset.v}:${b.hidden ? 'hidden' : b.attrs.get('aria-disabled') === 'true' ? 'off' : 'on'}`);

describe('ShellTime', () => {
  it('refuses a mode the page does not offer or cannot take now', () => {
    const { time, state, heard } = setup({ modes: ['slow', 'readable', 'real'] });
    expect(time.set('slowdown')).toBe(false);
    state.offer = { modes: ['slow', 'readable', 'real'], unavailable: { slow: 'dyno' } };
    expect(time.set('slow')).toBe(false);
    expect(time.set('real')).toBe(true);
    expect([time.mode, heard]).toEqual(['real', ['real']]);
  });

  it('always shows the four modes in their order, the ones the page lacks or cannot take now inactive', () => {
    const { time, buttons } = setup({ modes: ['slow', 'readable', 'real'], unavailable: { slow: 'dyno' } });
    time.refresh();
    expect(looks(buttons)).toEqual(['slow:off', 'readable:on', 'real:on', 'slowdown:off']);
  });

  it('leaves a mode that the page stops offering for the readable one, then the real one', () => {
    const { time, state, heard } = setup({ modes: ['slow', 'readable', 'real'] });
    time.set('slow');
    state.offer = { modes: ['slow', 'readable', 'real'], unavailable: { slow: 'dyno' } };
    time.refresh();
    expect(time.mode).toBe('readable');
    // Another section: real physics slowed down, nothing readable.
    state.offer = { modes: ['real', 'slowdown'], slowdown: [0.1, 0.25] };
    time.refresh();
    expect(time.mode).toBe('real');
    expect(heard).toEqual(['slow', 'readable', 'real']);
  });

  it('falls back to the first mode a page has when it offers neither readable nor real', () => {
    const { time, state } = setup({ modes: ['readable', 'real'] });
    state.offer = { modes: ['slowdown'], slowdown: [0.25, 0.1] };
    time.refresh();
    expect([time.mode, time.factor]).toEqual(['slowdown', 0.25]);
  });

  it('keeps the mode, without telling anyone, while the page still offers it', () => {
    const { time, state, heard } = setup({ modes: ['slow', 'readable', 'real'] });
    state.offer = { modes: ['slow', 'readable', 'real'], unavailable: { slow: 'dyno' } };
    time.refresh();
    expect([time.mode, heard]).toEqual(['readable', []]);
  });

  it('gives the next section back the mode the visitor chose, which a page with fewer modes only set aside', () => {
    const { time, state } = setup({ modes: ['slow', 'readable', 'real'] });
    time.set('slow');
    // The suspensions' rig: real time only.
    state.offer = { modes: ['real'] };
    time.showSection();
    expect(time.mode).toBe('real');
    // Back on the engine pages.
    state.offer = { modes: ['slow', 'readable', 'real'] };
    time.showSection();
    expect(time.mode).toBe('slow');
  });

  it('leaves the speed a scene opened at by itself with that section', () => {
    const { time, state } = setup({ modes: ['slow', 'readable', 'real'] });
    // The suspensions' obstacle opens ten times slowed down; the race of the drives also offers that factor.
    state.offer = { modes: ['real', 'slowdown'], slowdown: [0.25, 0.1] };
    time.showSection();
    expect(time.open('slowdown', 0.1)).toBe(true);
    expect([time.mode, time.factor]).toEqual(['slowdown', 0.1]);
    state.offer = { modes: ['real', 'slowdown'], slowdown: [0.5, 0.25, 0.1] };
    time.showSection();
    expect([time.mode, time.factor]).toEqual(['real', 1]);
    // What the visitor chose himself goes with him.
    time.set('slowdown', 0.1);
    time.showSection();
    expect([time.mode, time.factor]).toEqual(['slowdown', 0.1]);
  });

  it('keeps a fallback within a page: only a change of section goes back to the chosen mode', () => {
    const { time, state } = setup({ modes: ['slow', 'readable', 'real'] });
    time.set('slow');
    state.offer = { modes: ['slow', 'readable', 'real'], unavailable: { slow: 'dyno' } };
    time.refresh();
    state.offer = { modes: ['slow', 'readable', 'real'] };
    time.refresh();
    expect(time.mode).toBe('readable');
  });

  it('gives the table back its speed when a lab that slowed it down closes', () => {
    const { time, state } = setup({ modes: ['slow', 'readable', 'real'] });
    time.set('slow');
    // The converter's lab over the automatic's table opens a hundred times slowed down.
    state.offer = { modes: ['slowdown', 'real'], slowdown: [0.05, 0.01] };
    time.refresh();
    time.open('slowdown', 0.01);
    // The lab closes.
    state.offer = { modes: ['slow', 'readable', 'real'] };
    time.restore();
    expect(time.mode).toBe('slow');
  });

  it('does not let a factor chosen in a lab take away the slow motion chosen on the engine before it', () => {
    const { time, state } = setup({ modes: ['slow', 'readable', 'real'] });
    time.set('slow');
    state.offer = { modes: ['slowdown', 'real'], slowdown: [0.05, 0.01] };
    time.showSection();
    time.open('slowdown', 0.05);
    // The visitor slows the lab down further by hand.
    time.set('slowdown', 0.01);
    state.offer = { modes: ['slow', 'readable', 'real'] };
    time.showSection();
    expect(time.mode).toBe('slow');
    // Where a slow-down is offered, their latest choice is that one.
    state.offer = { modes: ['slowdown', 'real'], slowdown: [0.05, 0.01] };
    time.showSection();
    expect([time.mode, time.factor]).toEqual(['slowdown', 0.01]);
  });

  it('gives the reason a mode cannot be chosen in its hint, and takes it away once it can', () => {
    const { time, state, buttons } = setup({ modes: ['slow', 'readable', 'real'], unavailable: { slow: 'Стенд не працює на 40 об/хв' } });
    time.refresh();
    expect(buttons.map((b) => b.title)).toEqual(['Стенд не працює на 40 об/хв', modeWords('readable'), modeWords('real'), 'На цій сторінці цього режиму немає']);
    state.offer = { modes: ['slow', 'readable', 'real'] };
    time.refresh();
    expect(buttons[0]!.title).toBe(modeWords('slow'));
  });

  it('keeps the factor of the slow-down the page offers, and refuses one it does not', () => {
    const { time } = setup({ modes: ['real', 'slowdown'], slowdown: [0.25, 0.1] });
    expect(time.set('slowdown', 0.1)).toBe(true);
    expect(time.factor).toBe(0.1);
    // Choosing the mode again keeps the factor; an unknown factor gives way to the one chosen.
    time.set('slowdown');
    expect(time.factor).toBe(0.1);
    time.set('slowdown', 0.5);
    expect(time.factor).toBe(0.1);
    time.set('real');
    expect(time.factor).toBe(1);
    time.set('slowdown');
    expect(time.factor).toBe(0.25);
  });

  it('gives every page the four modes, whatever it offers, each inactive one with a reason', () => {
    const offers: TimeCapabilities[] = [
      { modes: ['slow', 'readable', 'real'] },
      { modes: ['real', 'slowdown'], slowdown: [0.1, 0.25] },
      { modes: ['real'], unavailable: { slowdown: 'no steps' } },
      { modes: [] },
    ];
    for (const offer of offers) {
      const shown = timeButtons(offer, 'real');
      expect(shown.map((b) => b.mode)).toEqual(['slow', 'readable', 'real', 'slowdown']);
      for (const b of shown) expect(offer.modes.includes(b.mode) || (b.reason ?? '').length > 0, b.mode).toBe(true);
    }
    // A page's own reason wins over the plain one.
    expect(timeButtons({ modes: ['real'], unavailable: { slowdown: 'no steps' } }, 'real')[3]!.reason).toBe('no steps');
  });

  it('says under the buttons what the mode shown does, in one short sentence of its own', () => {
    const { time, state, what } = setup({ modes: ['slow', 'readable', 'real'] });
    time.refresh();
    expect([what.hidden, what.textContent]).toEqual([false, modeWords('readable')]);
    time.set('slow');
    expect(what.textContent).toBe(modeWords('slow'));
    state.offer = { modes: ['real', 'slowdown'], slowdown: [0.1] };
    time.refresh();
    expect(what.textContent).toBe(modeWords('real'));
    // The oil page's lap: no speed can be chosen, so there is nothing to explain.
    state.offer = { modes: ['real'], unavailable: { real: 'lap' } };
    time.refresh();
    expect(what.hidden).toBe(true);
    const sentences = TIME_MODES.map((m) => modeWords(m));
    expect(new Set(sentences).size).toBe(4);
    for (const s of sentences) expect(s.length, s).toBeLessThanOrEqual(52);
  });

  it('calls the visual mode a slow-down of everything where the page plays a computed run, which has no live picture apart', () => {
    const { time, state, what, buttons } = setup({ modes: ['slow', 'readable', 'real'] });
    time.refresh();
    const live = what.textContent;
    state.offer = { modes: ['readable', 'real', 'slowdown'], slowdown: [0.1] };
    time.refresh();
    expect(what.textContent).not.toBe(live);
    expect(what.textContent).not.toContain('лише');
    expect(buttons[1]!.title).toBe(what.textContent);
  });

  it('does not call the show before the start the true speed', () => {
    const { time, state, what, buttons } = setup({ modes: ['slow', 'readable', 'real'], words: beforeStartWords() });
    time.refresh();
    time.set('real');
    expect(what.textContent).toBe('Після запуску двигуна швидкість буде справжня');
    expect(buttons[2]!.title).toBe(what.textContent);
    state.offer = { modes: ['slow', 'readable', 'real'] };
    time.refresh();
    expect(what.textContent).toBe(modeWords('real'));
  });

  it('puts one line that says the model stands still in place of the buttons on a page without motion in time', () => {
    const { time, state, buttons, heard, group, what, note, still } = setup({ modes: ['slow', 'readable', 'real'] });
    time.set('slow');
    state.offer = { modes: [] };
    time.refresh();
    expect([group.hidden, still.on, what.hidden, note.hidden, note.textContent]).toEqual([true, true, true, false, STILL_REASON()]);
    expect(looks(buttons)).toEqual(['slow:off', 'readable:off', 'real:off', 'slowdown:off']);
    expect(new Set(buttons.map((b) => b.title))).toEqual(new Set([STILL_REASON()]));
    expect(buttons.map((b) => b.attrs.get('aria-pressed'))).toEqual(['false', 'false', 'false', 'false']);
    // The mode the visitor chose waits for the next page that has it.
    expect(heard).toEqual(['slow']);
    state.offer = { modes: ['slow', 'readable', 'real'] };
    time.showSection();
    expect(time.mode).toBe('slow');
    expect([group.hidden, still.on, note.hidden]).toEqual([false, false, true]);
  });

  it('takes the factor list and clock of the slow-down away on a page where the model stands still', () => {
    const buttons = TIME_MODES.map((v) => ({ dataset: { v }, hidden: false, title: '', textContent: '', setAttribute: () => undefined, removeAttribute: () => undefined }));
    const group = { addEventListener: () => undefined, querySelectorAll: () => buttons } as unknown as HTMLElement;
    // A list already holding two factors, as the catalogue of suspensions leaves it.
    const factor = { hidden: true, value: '', options: { length: 2 }, addEventListener: () => undefined, replaceChildren: () => undefined } as unknown as HTMLSelectElement;
    const clock = { hidden: true, textContent: '' } as unknown as HTMLElement;
    const state: { offer: TimeCapabilities } = { offer: { modes: ['real', 'slowdown'] } };
    const time = new ShellTime(group, () => state.offer, { factor, clock });
    time.set('slowdown', 0.1);
    time.clock(0.25);
    expect([factor.hidden, clock.hidden]).toEqual([false, false]);
    // The suspension designer: nothing moves, so nothing of the slow-down stays in sight.
    state.offer = { modes: [] };
    time.refresh();
    expect([factor.hidden, clock.hidden, clock.textContent]).toEqual([true, true, '']);
  });

  it('keeps a valid mode through every refresh, whatever the page offers next', () => {
    const offers: TimeCapabilities[] = [
      { modes: ['slow', 'readable', 'real'] },
      { modes: ['slow', 'readable', 'real'], unavailable: { slow: 'dyno' } },
      { modes: ['real', 'slowdown'], slowdown: [0.1] },
      { modes: ['slowdown'], slowdown: [0.25, 0.1] },
      { modes: ['readable'] },
      { modes: ['real'], unavailable: { readable: 'x' } },
    ];
    const { time, state, buttons } = setup(offers[0]!);
    for (const [i, offer] of [...offers, ...offers.reverse()].entries()) {
      state.offer = offer;
      time.refresh();
      expect(offer.modes.includes(time.mode) && offer.unavailable?.[time.mode] === undefined, `step ${i}: ${time.mode}`).toBe(true);
      // The pressed button is the mode, and it is one that can be chosen.
      const pressed = buttons.filter((b) => b.attrs.get('aria-pressed') === 'true');
      expect(pressed.map((b) => b.dataset.v), `step ${i}`).toEqual([time.mode]);
    }
  });

  it('says why beside the buttons when a mode that cannot be chosen is clicked, since a phone shows no hint', () => {
    vi.useFakeTimers();
    try {
      const buttons = TIME_MODES.map((v) => ({ dataset: { v }, setAttribute: () => undefined, removeAttribute: () => undefined }));
      let click: ((event: { target: unknown }) => void) | null = null;
      const group = {
        addEventListener: (_: string, listener: typeof click) => (click = listener),
        querySelectorAll: () => buttons,
      } as unknown as HTMLElement;
      const classes = new Set<string>();
      const note = { textContent: '', hidden: true, classList: { toggle: (c: string, on: boolean) => (on ? classes.add(c) : classes.delete(c)) } } as unknown as HTMLElement;
      const offer: TimeCapabilities = { modes: ['slow', 'readable', 'real'], unavailable: { slowdown: 'Двигун крутиться разом зі звуком' } };
      const time = new ShellTime(group, () => offer, { note });
      const press = (mode: TimeMode): void => click!({ target: { closest: () => ({ dataset: { v: mode } }) } });
      press('slowdown');
      expect([time.mode, note.hidden, note.textContent, classes.has('why')]).toEqual(['readable', false, 'Двигун крутиться разом зі звуком', true]);
      // A mode chosen takes the reason away, and so does time.
      press('real');
      expect([time.mode, note.hidden]).toEqual(['real', true]);
      press('slowdown');
      vi.advanceTimersByTime(10_000);
      expect(note.hidden).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('names the slow-down by its factor when the page has only one', () => {
    expect(timeButtons({ modes: ['real', 'slowdown'], slowdown: [0.1] }, 'real')[3]!.label).toBe('Уповільнення: у 10 разів повільніше');
    expect(timeButtons({ modes: ['real', 'slowdown'], slowdown: [0.1, 0.25] }, 'real')[3]!.label).toBe('Уповільнення');
    expect(timeButtons({ modes: ['real'] }, 'real')[3]!.label).toBe('Уповільнення');
  });

  it('prints the factor and the clock of the slow-down', () => {
    expect([1 / 2, 1 / 4, 1 / 8, 0.05, 0.001].map(factorLabel)).toEqual(['удвічі повільніше', 'у 4 рази повільніше', 'у 8 разів повільніше', 'у 20 разів повільніше', 'у 1000 разів повільніше']);
    expect([1 / 2, 1 / 4, 1 / 8, 0.01].map(factorChoice)).toEqual(['удвічі', 'в 4 рази', 'в 8 разів', 'в 100 разів']);
    expect(clockLabel(0.3124)).toBe('0,312 с');
  });
});
