// The time controls (TimeControl in section.ts): always the same four buttons in the same order, 'Slow · Visual ·
// Real · Slow motion ×k' (the plan of one layout, TimeControl). A mode the page lacks, or cannot take now, stays in
// its place inactive, with the reason in its hint; a page without motion in time has the one line 'The model stands
// still here' instead of them. Under the buttons stands what the mode shown does, in one short sentence, which is also
// each button's hint. The slow-down ×k has its factors beside it and a clock of the simulated time, which the page sets.

import { numberLocale } from '../i18n/locale.ts';
import { plural, t } from '../i18n/t.ts';
import type { FreezeOptions } from './freeze.ts';
import { onSegment, setSegment } from './segmented.ts';
import type { TimeCapabilities, TimeControl, TimeMode } from './section.ts';

/**
 * How fast a shaft turns on screen in the readable mode, degrees a second. It rises with rpm but stays followable: the
 * same rule for every page, so that the parts of one assembly, each slowed by readable/(6·rpm), stay in mesh.
 */
export function readableDegreesPerSecond(rpm: number, idleRpm: number, redlineRpm: number): number {
  const x = Math.min(1, Math.max(0, (rpm - idleRpm) / (redlineRpm - idleRpm)));
  const shownRpm = 42 * Math.pow(8.5, x);
  return (rpm < idleRpm ? (shownRpm * rpm) / idleRpm : shownRpm) * 6;
}

/** Where a visitor goes on from a mode the page does not offer, in this order. */
const FALLBACK: readonly TimeMode[] = ['readable', 'real'];

/** The modes in the order the control always shows them. */
export const TIME_MODES: readonly TimeMode[] = ['slow', 'readable', 'real', 'slowdown'];

/** A time button as the control draws it (timeButtons). */
export interface TimeButtonState {
  mode: TimeMode;
  label: string;
  pressed: boolean;
  /** Why the mode cannot be chosen here or now; absent on a mode that can. */
  reason?: string;
}

/** What a page without motion in time says instead of its speeds. */
export const STILL_REASON = (): string => t('Тут модель нерухома');

/**
 * What `mode` does on a page: the slow mode turns the engine itself at a crawl, the visual one slows only the picture,
 * the slow-down plays the whole computed run slower. A page that has the slow-down plays such a run, and there the
 * visual mode is a fixed slow-down of everything, figures included. The page's own words (TimeCapabilities.words) win.
 */
export function modeWords(mode: TimeMode, offered?: TimeCapabilities): string {
  const own = offered?.words?.[mode];
  if (own !== undefined) return own;
  if (mode === 'readable' && offered?.modes.includes('slowdown')) return t('Усе сповільнено настільки, щоб устежити оком');
  return {
    slow: t('Двигун ледь крутиться, і звук такий самий повільний'),
    readable: t('Сповільнено лише картинку, щоб устежити оком'),
    real: t('Справжня швидкість, нічого не сповільнено'),
    slowdown: t('Уся модель, як на сповільненому відео'),
  }[mode];
}

/** The words of a page whose model turns gently for show until its engine is started: no mode of it is the true speed yet. */
export const beforeStartWords = (): TimeCapabilities['words'] => ({ real: t('Після запуску двигуна швидкість буде справжня') });

/** A factor of the slow-down in words, for a visitor who does not read 0.125 as an eighth: '8 times slower'. */
export function factorLabel(factor: number): string {
  const n = Math.round(1 / factor);
  if (n === 2) return t('удвічі повільніше');
  return plural(n, { one: t('у {n} раз повільніше', { n }), few: t('у {n} рази повільніше', { n }), many: t('у {n} разів повільніше', { n }) });
}

/**
 * The same factor in the list beside the pressed 'Slow motion' button, which already says 'slower': '8 times'. The short
 * words keep the list on the line of its buttons between two open panels.
 */
export function factorChoice(factor: number): string {
  const n = Math.round(1 / factor);
  if (n === 2) return t('удвічі');
  return plural(n, { one: t('в {n} раз', { n }), few: t('в {n} рази', { n }), many: t('в {n} разів', { n }) });
}

/** The clock beside the slow-down, the seconds of the model: '0.312 s', in the page's language. */
export const clockLabel = (seconds: number): string => t('{s} с', { s: seconds.toLocaleString(numberLocale, { minimumFractionDigits: 3, maximumFractionDigits: 3 }) });

/** The slow-down's factor chooser and clock beside the mode buttons. */
export interface TimeExtras {
  /** A list of the factors k, shown while the slow-down is on and has more than one. */
  factor?: HTMLSelectElement | null;
  /** The simulated time, shown while the slow-down is on and the page sets it. */
  clock?: HTMLElement | null;
  /** 'The model stands still here', shown while the page has no motion in time, and why a mode clicked cannot be chosen. */
  note?: HTMLElement | null;
  /** What the mode shown does (modeWords), under the buttons. */
  what?: HTMLElement | null;
  /** The speed's whole group in the tool row, marked `still` while the page has no motion in time. */
  box?: HTMLElement | null;
}

/** Whether the page offers `mode` and it can be chosen now. */
function choosable(offered: TimeCapabilities, mode: TimeMode): boolean {
  return offered.modes.includes(mode) && offered.unavailable?.[mode] === undefined;
}

/** How long the reason for a mode clicked that cannot be chosen stays beside the buttons, ms. */
const WHY_MS = 6000;

/** The reason in the hint of a mode the page lacks and gives no reason for. */
function lackReason(): string {
  return t('На цій сторінці цього режиму немає');
}

/**
 * The four buttons for a page's capabilities and the mode shown: every mode, in TIME_MODES order. One that cannot be
 * chosen carries the page's reason (TimeCapabilities.unavailable), else a plain one; with no mode at all, every button
 * says the model stands still, and the control hides them behind that one line. Pure, for the tests and the tool row's
 * markup.
 */
export function timeButtons(offered: TimeCapabilities, mode: TimeMode): TimeButtonState[] {
  const still = offered.modes.length === 0;
  const factors = offered.slowdown ?? [];
  return TIME_MODES.map((m) => {
    const reason = still ? STILL_REASON() : choosable(offered, m) ? undefined : (offered.unavailable?.[m] ?? lackReason());
    // With one factor the button names it; with more, the list beside it does.
    const k = m === 'slowdown' && offered.modes.includes(m) && factors.length === 1 ? `: ${factorLabel(factors[0]!)}` : '';
    const label = { slow: t('Повільно'), readable: t('Наочно'), real: t('Реально'), slowdown: t('Уповільнення') }[m] + k;
    return { mode: m, label, pressed: !still && m === mode && reason === undefined, ...(reason === undefined ? {} : { reason }) };
  });
}

/** The buttons' markup, for the tool row (tool-row.ts). */
export function timeButtonsHtml(buttons: readonly TimeButtonState[]): string {
  const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  return buttons
    .map((b) => `<button type="button" data-v="${b.mode}" aria-pressed="${b.pressed}"${b.reason === undefined ? '' : ' aria-disabled="true"'} title="${esc(b.reason ?? modeWords(b.mode))}">${esc(b.label)}</button>`)
    .join('');
}

export class ShellTime implements TimeControl {
  mode: TimeMode = 'readable';
  factor = 1;
  frozen: FreezeOptions | null = null;
  private readonly motion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  /**
   * The modes the visitor has chosen (or a page's set() for them), the latest first and each once: open() and a fallback
   * in refresh() leave them alone. More than the latest, since a slow-down chosen in a lab must not lose the 'slow' of
   * the pages that have no slow-down.
   */
  private chosen: ReadonlyArray<{ mode: TimeMode; factor: number }> = [{ mode: 'readable', factor: 1 }];
  private readonly group: HTMLElement;
  private readonly capabilities: () => TimeCapabilities;
  private readonly listeners = new Set<(mode: TimeMode) => void>();
  private readonly extras: TimeExtras;
  /** The factors the list holds now, so that it is rebuilt only when a page offers others. */
  private listed = '';
  private seconds: number | null = null;
  /** Takes away the reason shown for a mode clicked that cannot be chosen. */
  private whyTimer: ReturnType<typeof setTimeout> | null = null;

  /** `group` is the segmented control with a button per mode (data-v). */
  constructor(group: HTMLElement, capabilities: () => TimeCapabilities, extras: TimeExtras = {}) {
    this.group = group;
    this.capabilities = capabilities;
    this.extras = extras;
    onSegment(group, (value) => {
      // An inactive mode says why beside the buttons: its hint shows only under a mouse, never on a phone.
      if (!this.set(value as TimeMode)) this.explain(value as TimeMode);
    });
    extras.factor?.addEventListener('change', () => this.set('slowdown', Number(extras.factor!.value)));
  }

  /**
   * The line beside the buttons: why `mode` cannot be chosen, for a few seconds, or (null) what the page says without
   * a choice ('The model stands still here').
   */
  private explain(mode: TimeMode | null): void {
    const note = this.extras.note;
    if (!note) return;
    if (this.whyTimer !== null) clearTimeout(this.whyTimer);
    this.whyTimer = null;
    const offered = this.capabilities();
    const still = offered.modes.length === 0;
    const reason = mode === null ? undefined : timeButtons(offered, this.mode).find((b) => b.mode === mode)?.reason;
    const why = reason !== undefined && !still;
    this.showWords(offered);
    const text = reason ?? (still ? STILL_REASON() : '');
    if (note.textContent !== text) note.textContent = text;
    note.hidden = text === '';
    note.classList.toggle('why', why);
    if (why) this.whyTimer = setTimeout(() => this.explain(null), WHY_MS);
  }

  /** What the mode shown does, under the buttons; nothing where the page has none of them to choose. */
  private showWords(offered: TimeCapabilities): void {
    const what = this.extras.what;
    if (!what) return;
    const text = choosable(offered, this.mode) ? modeWords(this.mode, offered) : '';
    if (what.textContent !== text) what.textContent = text;
    what.hidden = text === '';
  }

  get calm(): boolean {
    return this.motion?.matches ?? false;
  }

  set(mode: TimeMode, factor?: number): boolean {
    if (!this.apply(mode, factor)) return false;
    this.chosen = [{ mode, factor: this.factor }, ...this.chosen.filter((c) => c.mode !== mode)];
    return true;
  }

  open(mode: TimeMode, factor?: number): boolean {
    return this.apply(mode, factor);
  }

  /** set() without remembering the mode as chosen: a scene's own start, a fallback for a page that does not offer the chosen one. */
  private apply(mode: TimeMode, factor?: number): boolean {
    const offered = this.capabilities();
    if (!choosable(offered, mode)) return false;
    const factors = offered.slowdown ?? [];
    // A factor the page does not offer gives way to the one chosen before, then to the page's first.
    const keep = (k: number | undefined): k is number => k !== undefined && (factors.includes(k) || (!factors.length && k > 0 && k <= 1));
    this.factor = mode !== 'slowdown' ? 1 : keep(factor) ? factor : this.mode === 'slowdown' && keep(this.factor) ? this.factor : (factors[0] ?? 1);
    this.mode = mode;
    setSegment(this.group, mode);
    this.explain(null);
    this.showExtras();
    for (const listener of this.listeners) listener(mode);
    return true;
  }

  onChange(listener: (mode: TimeMode) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  refresh(): void {
    const offered = this.capabilities();
    const states = timeButtons(offered, this.mode);
    // Nothing moves here: one line says so, instead of four buttons that could never be pressed.
    const still = offered.modes.length === 0;
    this.group.hidden = still;
    this.extras.box?.classList.toggle('still', still);
    for (const button of this.group.querySelectorAll<HTMLButtonElement>('button[data-v]')) {
      const state = states.find((s) => s.mode === button.dataset.v);
      if (!state) continue;
      // Every mode keeps its place: one that cannot be chosen stays reachable, inactive, and its hint says why.
      button.hidden = false;
      if (state.reason === undefined) button.removeAttribute('aria-disabled');
      else button.setAttribute('aria-disabled', 'true');
      button.title = state.reason ?? modeWords(state.mode, offered);
      if (button.textContent !== state.label) button.textContent = state.label;
    }
    this.explain(null);
    this.listFactors(offered.slowdown ?? []);
    // A page never runs in a mode it does not offer, such as the readable mode carried over from another section,
    // or slow motion once the dyno is on: the visitor goes on in the readable or the real mode, else the page's first.
    if (choosable(offered, this.mode)) {
      setSegment(this.group, this.mode);
      this.showExtras();
      return;
    }
    const next = FALLBACK.find((mode) => choosable(offered, mode)) ?? offered.modes.find((mode) => choosable(offered, mode));
    if (next) this.apply(next);
    // A page without motion in time: no mode is pressed, and the one chosen waits for the next page. The slow-down's
    // factor list and clock, left from a page that ran slowed down, go with it.
    else {
      setSegment(this.group, '');
      if (this.extras.factor) this.extras.factor.hidden = true;
      this.clock(null);
    }
  }

  /** The shell shows another section. */
  showSection(): void {
    this.restore();
  }

  /**
   * refresh(), and back to the mode the visitor chose if this page offers it. A section that offers fewer modes (the
   * suspensions' rig, only the real time) does not take the engine pages' slow or readable mode away for good.
   */
  restore(): void {
    this.refresh();
    const offered = this.capabilities();
    const own = this.chosen.find((c) => choosable(offered, c.mode));
    if (own && ((own.mode === this.mode && own.factor === this.factor) || this.apply(own.mode, own.factor))) return;
    // The chosen mode is not here, and the one that is came from the page before (open(), a fallback): this page starts
    // where any page without the chosen mode does.
    const next = FALLBACK.find((m) => choosable(offered, m));
    if (next && next !== this.mode) this.apply(next);
  }

  clock(seconds: number | null): void {
    this.seconds = seconds;
    const clock = this.extras.clock;
    if (!clock) return;
    const text = seconds === null || this.mode !== 'slowdown' ? '' : clockLabel(seconds);
    if (clock.textContent !== text) clock.textContent = text;
    clock.hidden = text === '';
  }

  /** The factors of the slow-down in its list, rebuilt when the page offers others. */
  private listFactors(factors: readonly number[]): void {
    const select = this.extras.factor;
    const key = factors.join(',');
    if (!select || key === this.listed) return;
    this.listed = key;
    select.replaceChildren(
      ...factors.map((k) => {
        const option = document.createElement('option');
        option.value = String(k);
        option.textContent = factorChoice(k);
        return option;
      }),
    );
  }

  /** The factor list and the clock follow the mode. */
  private showExtras(): void {
    const select = this.extras.factor;
    if (select) {
      select.hidden = this.mode !== 'slowdown' || select.options.length < 2;
      select.value = String(this.factor);
    }
    this.clock(this.seconds);
  }

  /** Holds the page still for a snapshot, or lets it go (null). Each call is a new freeze, even with the same options. */
  freeze(options: FreezeOptions | null): void {
    this.frozen = options && { ...options };
  }
}
