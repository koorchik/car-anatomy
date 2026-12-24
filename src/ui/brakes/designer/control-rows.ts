// A row of a panel for one control of the brakes: its name, what sets it, why it goes no further, and «?» with what it is.
// The designer's panel (controls.ts) and the one of the types' pages (../brakes-panel.ts) are made of these, so a
// control reads alike in both. The limits and the choices are the model's (paramRange, choicesOf).

import { choicesOf, paramRange, VANES_MIN, type NumericKey } from '../../../brake-designer/constraints.ts';
import { controlTries, type BrakeControl } from '../../../brake-designer/controls.ts';
import { axleKeyOf, type BrakeDesign, type DesignKey } from '../../../brake-designer/design.ts';
import type { ControlEffects } from '../../../brake-designer/sensitivity.ts';
import { t } from '../../../i18n/t.ts';
import { esc } from '../words.ts';
import { fieldHelp, fieldName, fullName, lookOf, numberText, ONLY, optionName, REASONS, tryText } from './words.ts';
import './control-rows.css';

export type DesignValue = BrakeDesign[DesignKey];

/** What a row asks of the panel it stands in. */
export interface RowHost {
  /** The design the rows show now. */
  readonly design: BrakeDesign;
  edit(key: DesignKey, value: DesignValue): void;
  /** What every try of a control would change, for «?»; without it «?» says only what the control is. */
  readonly preview?: {
    /** Works it out in idle time; the answer comes once, or never if dropped. */
    work(control: BrakeControl, done: (tries: readonly ControlEffects[]) => void): () => void;
    /** The changes of one try, biggest first: markup. */
    html(effects: ControlEffects['effects'], limit: number): string;
  };
}

/** Steps of a slider over its range. */
const SLIDER_STEPS = 100;
/** Fewer choices than this stand side by side when their words are short. */
const SIDE_BY_SIDE: ReadonlySet<string> = new Set(['brake', 'material', 'calliper', 'pullBy', 'boosterCircuit']);
/** Tries told behind «?», and figures of each. */
const PREVIEWS = 4;
const PREVIEW_FIGURES = 4;
export const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', html = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (html) node.innerHTML = html;
  return node;
};

export interface ControlRow {
  readonly control: BrakeControl;
  readonly root: HTMLElement;
  sync(d: BrakeDesign): void;
  /** Writes an open «?» anew for the design as it now stands. */
  explain(): void;
}

/** A slider's step: a hundredth of the range, rounded to what the figure shows. */
export function stepOf(d: BrakeDesign, key: NumericKey): number {
  const { min, max } = paramRange(d, key);
  const { by, digits } = lookOf(key);
  const least = 1 / (by * 10 ** digits);
  return Math.max(least, Math.ceil((max - min) / SLIDER_STEPS / least - 1e-9) * least);
}

/**
 * The value a slider sets when it is moved to `to`. A disc has no vanes or a dozen, so below that a slider jumps the way
 * it is going: one step of an arrow key would otherwise come back to where it was.
 */
export function slid(d: BrakeDesign, key: NumericKey, to: number): number {
  const { min, max } = paramRange(d, key);
  if (axleKeyOf(key)?.[0] === 'vanes' && to < VANES_MIN) return to > (d[key] as number) ? VANES_MIN : 0;
  return Math.min(max, Math.max(min, to));
}

/** Why the slider goes no further from where it stands; nothing between its ends or where the end is only a usual figure. */
export function limitText(d: BrakeDesign, key: NumericKey): string {
  const { min, max, minWhy, maxWhy } = paramRange(d, key);
  const value = d[key] as number;
  const near = (max - min) * 1e-3;
  const why = value >= max - near ? maxWhy : value <= min + near ? minWhy : undefined;
  return why ? REASONS[why]() : '';
}

export const option = (value: string, name: string): string => `<option value="${esc(value)}">${esc(name)}</option>`;

/** A row for a control; `ids` begins the ids of what is in it, for two panels may stand in the page. */
export function controlRow(host: RowHost, control: BrakeControl, ids: string): ControlRow {
  const { key, kind } = control;
  const root = make('div', 'bkd-ctl');
  root.dataset.key = key;
  const id = `${ids}${key}`;
  if (kind === 'toggle') {
    root.innerHTML = `<div class="bkd-ctl-head"><label class="check" for="${id}"><input type="checkbox" id="${id}" /><span>${fieldName(key)}</span></label></div>`;
    const box = root.querySelector('input')!;
    box.addEventListener('change', () => host.edit(key, box.checked));
    return { control, root, explain: help(host, root, control), sync: (d) => void (box.checked = d[key] as boolean) };
  }
  if (kind === 'choice') return choice(host, control, root, id);
  const number = key as NumericKey;
  root.innerHTML = `<div class="bkd-ctl-head"><label for="${id}">${fieldName(key)}</label><output for="${id}"></output></div><input type="range" id="${id}" /><p class="bkd-note bkd-limit"></p>`;
  const slider = root.querySelector('input')!;
  const output = root.querySelector('output')!;
  const limit = root.querySelector<HTMLElement>('.bkd-limit')!;
  slider.addEventListener('input', () => host.edit(key, slid(host.design, number, Number(slider.value))));
  return {
    control,
    root,
    explain: help(host, root, control),
    sync: (d) => {
      const { min, max } = paramRange(d, number);
      slider.min = String(min);
      slider.max = String(max);
      slider.step = String(stepOf(d, number));
      slider.disabled = max - min < 1e-9;
      slider.value = String(d[number]);
      const text = numberText(d, number);
      if (output.textContent !== text) output.textContent = text;
      slider.setAttribute('aria-valuetext', text);
      limit.textContent = limitText(d, number);
    },
  };
}

function choice(host: RowHost, control: BrakeControl, root: HTMLElement, id: string): ControlRow {
  const { key } = control;
  const side = SIDE_BY_SIDE.has(axleKeyOf(key)?.[0] ?? key);
  root.innerHTML = side
    ? `<div class="bkd-ctl-head"><span id="${id}">${fieldName(key)}</span></div><div class="segmented bkd-segmented" role="group" aria-labelledby="${id}"></div>`
    : `<div class="bkd-ctl-head"><label for="${id}">${fieldName(key)}</label></div><select id="${id}" class="bkd-select"></select>`;
  const box = root.lastElementChild as HTMLElement;
  let drawn = '';
  // Every option is text on the page, and one of the lists is of numbers.
  const set = (text: string): void => {
    const value = choicesOf(host.design, key).find((v) => String(v) === text);
    if (value !== undefined) host.edit(key, value as DesignValue);
  };
  if (!side) box.addEventListener('change', () => set((box as HTMLSelectElement).value));
  return {
    control,
    root,
    explain: help(host, root, control),
    sync: (d) => {
      const options = choicesOf(d, key).map((v) => [String(v), optionName(d, key, v)] as const);
      const now = options.join();
      if (now !== drawn) {
        drawn = now;
        box.innerHTML = options.map(([v, name]) => (side ? `<button type="button" data-v="${v}">${esc(name)}</button>` : option(v, name))).join('');
        if (side) for (const b of box.querySelectorAll('button')) b.addEventListener('click', () => set(b.dataset.v!));
      }
      const value = String(d[key]);
      if (side) for (const b of box.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.v === value));
      else (box as HTMLSelectElement).value = value;
    },
  };
}

/** «?» beside a control: what it is, and what the model says moving it would do. */
function help(host: RowHost, root: HTMLElement, control: BrakeControl): () => void {
  const { key } = control;
  const button = make('button', 'bkd-help-button', '?');
  button.type = 'button';
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-label', t('Що це: {name}', { name: fullName(key) }));
  const text = make('div', 'bkd-help');
  text.hidden = true;
  root.querySelector('.bkd-ctl-head')!.append(button);
  root.append(text);
  let drop = (): void => {};
  const explain = (): void => {
    drop();
    if (text.hidden) return;
    const { design, preview } = host;
    const about = `<p>${esc(fieldHelp(key))}</p>`;
    if (!preview) {
      text.innerHTML = about;
      return;
    }
    if (control.only) {
      text.innerHTML = `${about}<p>${esc(ONLY[control.only]())}</p>`;
      return;
    }
    text.innerHTML = `${about}<p>${t('Рахую, що змінилося б…')}</p>`;
    const values = controlTries(design, control);
    drop = preview.work(control, (tries) => {
      text.innerHTML = `${about}${tries
        .slice(0, PREVIEWS)
        .map(({ label, effects }, i) => `<p><b>${esc(tryText(design, key, label, values[i]!.value))}</b></p>${effects.length ? preview.html(effects, PREVIEW_FIGURES) : `<p>${nothing(control)}</p>`}`)
        .join('')}`;
    });
  };
  button.addEventListener('click', () => {
    text.hidden = !text.hidden;
    button.setAttribute('aria-expanded', String(!text.hidden));
    explain();
  });
  return explain;
}

export const nothing = (control?: BrakeControl): string => (control?.only ? ONLY[control.only]() : t('У цих гальмах майже нічого не змінилося б.'));
