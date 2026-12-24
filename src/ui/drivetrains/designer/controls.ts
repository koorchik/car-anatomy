// The designer's panel of parameters (stage V9b): where to start from, the actions every designer has, then the design's
// controls in the model's groups (src/drive-layout/designer/controls.ts). It shows only the controls that say something
// about the design as it stands, and only reports what the visitor asked for: the limits are the model's (rangeOf,
// optionsOf), and what a control does is computed, both under it after a move and behind its «?» before one.

import { isFlag, optionsOf, rangeOf } from '../../../drive-layout/designer/constraints.ts';
import { DONOR_IDS } from '../../../drive-layout/designer/donors.ts';
import { CONTROL_GROUPS, controlsOf, triesOf, type ControlGroup, type DesignValue, type DrivelineControl } from '../../../drive-layout/designer/controls.ts';
import type { DesignKey, DrivelineDesign, NumberKey } from '../../../drive-layout/designer/design.ts';
import { ENGINE_AXES, engineAxisOf, type EngineAxis } from '../../../drive-layout/designer/engine-axis.ts';
import { DRIVELINE_PRESETS } from '../../../drive-layout/designer/presets.ts';
import type { DriveChange } from '../../../drive-layout/designer/sensitivity.ts';
import { DESIGNER_ACTIONS } from '../../../i18n/designer-actions.ts';
import { t } from '../../../i18n/t.ts';
import type { RouteTarget } from '../../../shell/router.ts';
import { DESIGNER_WORDS, designerActionsRow } from '../../widgets/designer-actions.ts';
import { esc } from '../words.ts';
import { effectsHtml } from './figures.ts';
import { AXIS_NAMES, ENGINE_HELP, ENGINE_NAME, fieldHelp, fieldName, GROUP_INTROS, GROUP_NAMES, NUMBER_LOOKS, optionName, presetName, TRANSVERSE_NOTE, valueText } from './words.ts';

export interface ControlsHost {
  edit(key: DesignKey, value: DesignValue): void;
  /** The engine the other way: another car with the same drive. */
  turn(axis: EngineAxis): void;
  preset(id: string): void;
  random(): void;
  reset(): void;
  link(): RouteTarget;
  /** Keeps the design shown to compare with, or lets the kept one go. */
  pin(): void;
  /** What setting a control to `value` would change, without setting it. */
  preview(key: DesignKey, value: DesignValue): DriveChange[];
}

/** Steps of a slider over its range. */
const SLIDER_STEPS = 100;
/** Fewer choices than this, in short words, stand side by side. */
const SIDE_BY_SIDE: ReadonlySet<DesignKey> = new Set<DesignKey>(['driven', 'primary', 'couplingPlace']);
/** Options tried behind «?». */
const PREVIEWS = 4;
/** An open «?» is written anew this long after the last change. */
const HELP_MS = 300;
/** Groups closed at first: what most visitors come for is above them. */
const CLOSED: ReadonlySet<ControlGroup> = new Set<ControlGroup>(['brakes', 'gears']);

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', html = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (html) node.innerHTML = html;
  return node;
};

interface Row {
  control: DrivelineControl;
  /** As the row names it: a field another unit reads another way gets a row anew. */
  name: string;
  root: HTMLElement;
  sync(d: DrivelineDesign): void;
  /** Writes an open «?» anew for the design as it now stands. */
  explain(): void;
}

/** A slider's step: a hundredth of the range, rounded to what the figure shows. */
export function stepOf(d: DrivelineDesign, key: NumberKey): number {
  const { min, max } = rangeOf(d, key);
  const { by, digits } = NUMBER_LOOKS[key];
  const least = 1 / (by * 10 ** digits);
  return Math.max(least, Math.ceil((max - min) / SLIDER_STEPS / least - 1e-9) * least);
}

/** A number as its slider names it; the lowest one may stand for 'none'. */
export function numberText(d: DrivelineDesign, key: NumberKey): string {
  const { none } = NUMBER_LOOKS[key];
  return none && d[key] <= rangeOf(d, key).min ? none() : valueText(key, d[key]);
}

export class ControlsPanel {
  readonly root = make('div', 'panel-scroll dld-panel');
  private readonly host: ControlsHost;
  private readonly start: HTMLSelectElement;
  private readonly note: HTMLElement;
  private readonly pinButton: HTMLButtonElement;
  private readonly body = make('div');
  private helpTimer = 0;
  private readonly groups = new Map<ControlGroup, { node: HTMLDetailsElement; body: HTMLElement }>();
  private rows: Row[] = [];
  /** Which way the engine lies: no field of the design, for it is the car's (engine-axis.ts). */
  private readonly engine = make('div', 'dl-ctl dld-ctl');
  private readonly transverse = make('p', 'dl-note');
  private signature = '';
  private design!: DrivelineDesign;
  private effects: { key: DesignKey; node: HTMLElement } | null = null;

  constructor(host: ControlsHost) {
    this.host = host;
    this.root.id = 'dld-panel';
    this.root.tabIndex = 0;
    const options = (factory: boolean): string =>
      DRIVELINE_PRESETS.filter((p) => p.factory === factory)
        .map((p) => `<option value="${p.id}">${esc(presetName(p))}</option>`)
        .join('');
    const head = make(
      'div',
      'dld-head',
      `<label class="dl-ctl-head" for="dld-start"><span>${DESIGNER_ACTIONS.startFrom()}</span></label>
      <select id="dld-start" class="dld-select">
        <option value="" hidden>${t('Свій привід')}</option>
        <optgroup label="${t('Як зробив виробник')}">${options(true)}</optgroup>
        <optgroup label="${t('Що, якби')}">${options(false)}</optgroup>
      </select>`,
    );
    this.start = head.querySelector('select')!;
    this.start.addEventListener('change', () => host.preset(this.start.value));
    this.note = make('p', 'dl-note');
    this.note.id = 'dld-note';
    this.note.setAttribute('role', 'status');
    const actions = designerActionsRow({ random: { label: DESIGNER_ACTIONS.random(), run: () => host.random() }, reset: () => host.reset(), link: () => host.link() });
    this.pinButton = make('button', 'btn designer-pin');
    this.pinButton.type = 'button';
    this.pinButton.addEventListener('click', () => host.pin());
    actions.append(this.pinButton);
    this.setPinned(false);
    head.append(this.note, actions);
    this.root.append(head, this.body);
    for (const id of CONTROL_GROUPS) {
      const node = make('details', 'dld-group');
      node.open = !CLOSED.has(id);
      node.dataset.group = id;
      const intro = GROUP_INTROS[id]?.();
      node.innerHTML = `<summary>${GROUP_NAMES[id]()}</summary>${intro ? `<p class="dl-note">${intro}</p>` : ''}`;
      const body = make('div');
      node.append(body);
      this.body.append(node);
      this.groups.set(id, { node, body });
    }
    this.engine.innerHTML = `<div class="dl-ctl-head"><span id="dld-engine-axis">${ENGINE_NAME()}</span></div><div class="segmented dld-segmented" role="group" aria-labelledby="dld-engine-axis">${ENGINE_AXES.map((axis) => `<button type="button" data-v="${axis}">${AXIS_NAMES[axis]()}</button>`).join('')}</div>`;
    for (const button of this.engine.querySelectorAll('button')) button.addEventListener('click', () => host.turn(button.dataset.v as EngineAxis));
    this.explainButton(this.engine, ENGINE_NAME(), () => `<p>${ENGINE_HELP()}</p>`);
    this.transverse.textContent = TRANSVERSE_NOTE();
    this.groups.get('layout')!.body.before(this.transverse);
  }

  setNote(text: string): void {
    this.note.textContent = text;
  }

  setPinned(on: boolean): void {
    this.pinButton.textContent = on ? DESIGNER_WORDS.unpin() : DESIGNER_WORDS.pin();
    this.pinButton.setAttribute('aria-pressed', String(on));
  }

  /** Every control as the design has it; a row stays as it is, with its open «?», while its control applies. `preset` is the starting design shown, if it still is one. */
  sync(d: DrivelineDesign, preset: string | null): void {
    this.design = d;
    const controls = controlsOf(d);
    const signature = `${d.donor}|${controls.map((c) => fieldName(d, c.key)).join('|')}`;
    if (signature !== this.signature) {
      this.signature = signature;
      // The control being moved keeps the focus, for the arrow keys.
      const focused = this.rows.find((r) => r.root.contains(document.activeElement))?.control.key;
      const turning = this.engine.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
      const kept = new Map(this.rows.map((r) => [r.control.key, r]));
      this.rows = controls.map((c) => {
        const row = kept.get(c.key);
        return row?.name === fieldName(d, c.key) ? row : this.row(c);
      });
      for (const [id, { node, body }] of this.groups) {
        const mine = this.rows.filter((r) => r.control.group === id);
        const roots = mine.map((r) => r.root);
        // Right after the car it belongs to.
        if (id === 'car') roots.splice(1, 0, this.engine);
        body.replaceChildren(...roots);
        node.hidden = mine.length === 0;
      }
      this.placeEffects();
      turning?.focus({ preventScroll: true });
      if (focused) this.focusRow(this.rowOf(focused));
    }
    for (const row of this.rows) row.sync(d);
    const axis = engineAxisOf(d);
    this.engine.hidden = axis === null;
    this.transverse.hidden = axis !== 'transverse';
    for (const b of this.engine.querySelectorAll<HTMLElement>('[data-v]')) b.setAttribute('aria-pressed', String(b.dataset.v === axis));
    this.start.value = preset ?? '';
    // What an open «?» says a move would do is true of one design only. Each try runs the model, so it waits for a pause.
    window.clearTimeout(this.helpTimer);
    this.helpTimer = window.setTimeout(() => {
      for (const row of this.rows) row.explain();
    }, HELP_MS);
  }

  /** What the last move of a control did, under it. */
  showEffects(key: DesignKey, changes: readonly DriveChange[]): void {
    const control = this.rowOf(key)?.control;
    this.clearEffects();
    const node = make('div', 'dld-changed', changes.length ? effectsHtml(changes) : `<p class="dl-note">${this.nothing(control)}</p>`);
    this.effects = { key, node };
    this.placeEffects();
  }

  clearEffects(): void {
    this.effects?.node.remove();
    this.effects = null;
  }

  /** Marks the controls the design moved by itself after another one. */
  flash(keys: readonly DesignKey[]): void {
    for (const key of keys) {
      const root = this.rowOf(key)?.root;
      if (!root) continue;
      root.classList.remove('dld-moved');
      void root.offsetWidth;
      root.classList.add('dld-moved');
    }
  }

  /** Brings a control into sight, for a figure that names it as its cause. */
  show(key: DesignKey): void {
    const row = this.rowOf(key);
    if (!row) return;
    this.groups.get(row.control.group)!.node.open = true;
    row.root.scrollIntoView({ block: 'center' });
    this.focusRow(row);
    this.flash([key]);
  }

  /** The control itself, the chosen one of several buttons, and not the «?» that stands before it in the row. */
  private focusRow(row: Row | undefined): void {
    row?.root.querySelector<HTMLElement>('input, select, [aria-pressed="true"]')?.focus({ preventScroll: true });
  }

  private rowOf(key: DesignKey): Row | undefined {
    return this.rows.find((r) => r.control.key === key);
  }

  private placeEffects(): void {
    if (this.effects) this.rowOf(this.effects.key)?.root.append(this.effects.node);
  }

  private nothing(control?: DrivelineControl): string {
    if (control?.only === 'place') return t('Змінює лише місце муфти в моделі: на ці цифри не впливає.');
    return control?.only === 'overrun' ? t('Діє, коли колеса крутять двигун: на ці цифри не впливає.') : t('На цьому приводі майже нічого не змінилося.');
  }

  // ---- The rows ----

  private row(control: DrivelineControl): Row {
    const { key } = control;
    const name = fieldName(this.design, key);
    const root = make('div', 'dl-ctl dld-ctl');
    root.dataset.key = key;
    const id = `dld-${key}`;
    if (isFlag(key)) {
      root.innerHTML = `<div class="dl-ctl-head"><label class="check" for="${id}"><input type="checkbox" id="${id}" /><span>${name}</span></label></div>`;
      const box = root.querySelector('input')!;
      box.addEventListener('change', () => this.host.edit(key, box.checked));
      return { control, name, root, explain: this.help(root, control), sync: (d) => void (box.checked = d[key]) };
    }
    if (choicesOf(this.design, key)) return this.choice(control, root, id);
    const number = key as NumberKey;
    root.innerHTML = `<div class="dl-ctl-head"><label for="${id}">${name}</label><output for="${id}"></output></div>
      <span class="dl-track"><input type="range" id="${id}" /></span>`;
    const slider = root.querySelector('input')!;
    const output = root.querySelector('output')!;
    slider.addEventListener('input', () => {
      const { min, max } = rangeOf(this.design, number);
      this.host.edit(key, Math.min(max, Math.max(min, Number(slider.value))));
    });
    const explain = this.help(root, control);
    return {
      control,
      name,
      root,
      explain,
      sync: (d) => {
        const { min, max } = rangeOf(d, number);
        slider.min = String(min);
        slider.max = String(max);
        slider.step = String(stepOf(d, number));
        slider.disabled = max - min < 1e-9;
        slider.value = String(d[number]);
        const text = numberText(d, number);
        if (output.textContent !== text) output.textContent = text;
        slider.setAttribute('aria-valuetext', text);
      },
    };
  }

  private choice(control: DrivelineControl, root: HTMLElement, id: string): Row {
    const { key } = control;
    const name = fieldName(this.design, key);
    const side = SIDE_BY_SIDE.has(key);
    root.innerHTML = side
      ? `<div class="dl-ctl-head"><span id="${id}">${name}</span></div><div class="segmented dld-segmented" role="group" aria-labelledby="${id}"></div>`
      : `<div class="dl-ctl-head"><label for="${id}">${name}</label></div><select id="${id}" class="dld-select"></select>`;
    const box = root.lastElementChild as HTMLElement;
    let drawn = '';
    if (!side) box.addEventListener('change', () => this.host.edit(key, (box as HTMLSelectElement).value as DesignValue));
    const explain = this.help(root, control);
    return {
      control,
      name,
      root,
      explain,
      sync: (d) => {
        const options = choicesOf(d, key)!;
        if (options.join() !== drawn) {
          drawn = options.join();
          box.innerHTML = options.map((v) => (side ? `<button type="button" data-v="${v}">${esc(optionName(key, v))}</button>` : `<option value="${v}">${esc(optionName(key, v))}</option>`)).join('');
          if (side) for (const b of box.querySelectorAll('button')) b.addEventListener('click', () => this.host.edit(key, b.dataset.v as DesignValue));
        }
        if (side) for (const b of box.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.v === d[key]));
        else (box as HTMLSelectElement).value = String(d[key]);
      },
    };
  }

  /** «?» beside a control: what it is, and what the model says moving it would do. */
  private help(root: HTMLElement, control: DrivelineControl): () => void {
    const { key } = control;
    return this.explainButton(root, fieldName(this.design, key), () => `<p>${fieldHelp(this.design, key)}</p>${this.previews(control)}`);
  }

  private explainButton(root: HTMLElement, name: string, html: () => string): () => void {
    const button = make('button', 'dld-help-button', '?');
    button.type = 'button';
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-label', t('Що це: {name}', { name }));
    const text = make('div', 'dld-help');
    text.hidden = true;
    root.querySelector('.dl-ctl-head')!.append(button);
    root.append(text);
    const explain = (): void => {
      if (!text.hidden) text.innerHTML = html();
    };
    button.addEventListener('click', () => {
      text.hidden = !text.hidden;
      button.setAttribute('aria-expanded', String(!text.hidden));
      explain();
    });
    return explain;
  }

  private previews(control: DrivelineControl): string {
    const { key } = control;
    if (control.only) return `<p>${this.nothing(control)}</p>`;
    return triesOf(this.design, key)
      .slice(0, PREVIEWS)
      .map((value) => {
        const changes = this.host.preview(key, value);
        return `<p><b>${esc(tryText(this.design, key, value))}</b></p>${changes.length ? effectsHtml(changes, 4) : `<p>${this.nothing(control)}</p>`}`;
      })
      .join('');
  }
}

/** What a control chooses from: the design's options, and the donors, which no design limits. */
const choicesOf = (d: DrivelineDesign, key: DesignKey): readonly string[] | null => (key === 'donor' ? DONOR_IDS : optionsOf(d, key));

/** What a try of a control is called: the option, the figure, on or off. */
export function tryText(d: DrivelineDesign, key: DesignKey, value: DesignValue): string {
  if (typeof value === 'boolean') return value ? t('Якщо ввімкнути') : t('Якщо вимкнути');
  if (typeof value === 'string') return optionName(key, value);
  const text = valueText(key as NumberKey, value);
  return value > (d[key] as number) ? t('Більше: {value}', { value: text }) : t('Менше: {value}', { value: text });
}
