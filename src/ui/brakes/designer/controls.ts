// The brake designer's panel of parameters (stage B8c): where to start from, the actions every designer has, the car with
// its tyres and its road, then the design's controls by groups. It shows only the controls that say something about the
// design as it stands (controlsFor), and only reports what the visitor asked for: the limits and the choices are the
// model's (paramRange, choicesOf), with the reason of a limit in words where a slider stands on it, and what a control
// does is computed, both under it after a move and behind its «?» before one.

import { choicesOf, isNumericKey, paramRange, VANES_MIN, type NumericKey } from '../../../brake-designer/constraints.ts';
import { controlsFor, controlTries, type BrakeControl } from '../../../brake-designer/controls.ts';
import { donorIds } from '../../../brake-designer/defaults.ts';
import { axleKeyOf, type BrakeDesign, type DesignKey } from '../../../brake-designer/design.ts';
import { brakePresets } from '../../../brake-designer/presets.ts';
import type { ControlEffects } from '../../../brake-designer/sensitivity.ts';
import { TYRE_NAMES } from '../../../data/vehicle-names.ts';
import { DESIGNER_ACTIONS } from '../../../i18n/designer-actions.ts';
import { t } from '../../../i18n/t.ts';
import type { RouteTarget } from '../../../shell/router.ts';
import { SURFACE_IDS, type SurfaceId } from '../../../vehicle/surface.ts';
import type { TyreId } from '../../../vehicle/vehicle.ts';
import { DESIGNER_WORDS, designerActionsRow } from '../../widgets/designer-actions.ts';
import { tyresOf } from '../setup.ts';
import { esc, surfaceName } from '../words.ts';
import { effectsHtml } from './figures.ts';
import { ownTyre } from './route.ts';
import { donorName, fieldHelp, fieldName, fullName, GROUP_NAMES, groupOf, GROUPS, lookOf, numberText, ONLY, optionName, presetName, REASONS, tryText, type ControlGroup } from './words.ts';

export type DesignValue = BrakeDesign[DesignKey];

export interface ControlsHost {
  edit(key: DesignKey, value: DesignValue): void;
  preset(id: string): void;
  donor(car: string): void;
  tyre(id: TyreId): void;
  surface(id: SurfaceId): void;
  random(): void;
  reset(): void;
  link(): RouteTarget;
  /** Keeps the design shown to compare with, or lets the kept one go. */
  pin(): void;
  /** Works out in idle time what every try of a control would change; the answer comes once, or never if dropped. */
  preview(control: BrakeControl, done: (tries: readonly ControlEffects[]) => void): () => void;
}

/** Steps of a slider over its range. */
const SLIDER_STEPS = 100;
/** Fewer choices than this stand side by side when their words are short. */
const SIDE_BY_SIDE: ReadonlySet<string> = new Set(['brake', 'material', 'calliper', 'pullBy', 'boosterCircuit']);
/** Tries told behind «?», and figures of each. */
const PREVIEWS = 4;
const PREVIEW_FIGURES = 4;
/** An open «?» is written anew this long after the last change. */
const HELP_MS = 500;
/** Groups open at first: what most visitors come for. */
const OPEN: ReadonlySet<ControlGroup> = new Set<ControlGroup>(['F', 'R', 'pedal']);

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', html = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (html) node.innerHTML = html;
  return node;
};

interface Row {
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

const option = (value: string, name: string): string => `<option value="${esc(value)}">${esc(name)}</option>`;

export class ControlsPanel {
  readonly root = make('div', 'panel-scroll bkd-panel');
  private readonly host: ControlsHost;
  private readonly start: HTMLSelectElement;
  private readonly donor: HTMLSelectElement;
  private readonly tyre: HTMLSelectElement;
  private readonly surface: HTMLSelectElement;
  private readonly note: HTMLElement;
  private readonly made: HTMLElement;
  private readonly pinButton: HTMLButtonElement;
  private readonly groups = new Map<ControlGroup, { node: HTMLDetailsElement; body: HTMLElement }>();
  private helpTimer = 0;
  private rows: Row[] = [];
  private signature = '';
  private design!: BrakeDesign;
  private effects: { key: DesignKey; node: HTMLElement } | null = null;

  constructor(host: ControlsHost) {
    this.host = host;
    this.root.id = 'bkd-panel';
    this.root.tabIndex = 0;
    const presets = (kind: 'factory' | 'idea'): string =>
      brakePresets()
        .filter((p) => p.kind === kind)
        .map((p) => option(p.id, presetName(p)))
        .join('');
    const head = make(
      'div',
      'bkd-head',
      `<label for="bkd-start">${DESIGNER_ACTIONS.startFrom()}</label>
      <select id="bkd-start" class="bkd-select">
        <option value="" hidden>${t('Свої гальма')}</option>
        <optgroup label="${t('Як зробив виробник')}">${presets('factory')}</optgroup>
        <optgroup label="${t('Що, якби')}">${presets('idea')}</optgroup>
      </select>`,
    );
    this.note = make('p', 'bkd-note');
    this.note.id = 'bkd-note';
    this.note.setAttribute('role', 'status');
    const actions = designerActionsRow({ random: { label: DESIGNER_ACTIONS.random(), run: () => host.random() }, reset: () => host.reset(), link: () => host.link() });
    this.pinButton = make('button', 'btn designer-pin');
    this.pinButton.type = 'button';
    this.pinButton.addEventListener('click', () => host.pin());
    actions.append(this.pinButton);
    this.setPinned(false);
    head.append(this.note, actions);
    const select = (id: string, name: string, options: string): string => `<div class="bkd-ctl"><div class="bkd-ctl-head"><label for="${id}">${name}</label></div><select id="${id}" class="bkd-select">${options}</select></div>`;
    const car = make(
      'details',
      'bkd-group',
      `<summary>${t('Авто, шини й дорога')}</summary>
      ${select('bkd-donor', t('Яке авто'), donorIds().map((id) => option(id, donorName(id))).join(''))}
      <p class="bkd-note" id="bkd-made"></p>
      ${select('bkd-tyre', t('Шини'), '')}
      ${select('bkd-surface', t('Дорога'), SURFACE_IDS.map((id) => option(id, surfaceName(id))).join(''))}`,
    );
    car.open = true;
    this.root.append(head, car);
    this.start = head.querySelector('select')!;
    this.start.addEventListener('change', () => host.preset(this.start.value));
    [this.donor, this.tyre, this.surface] = [...car.querySelectorAll('select')] as [HTMLSelectElement, HTMLSelectElement, HTMLSelectElement];
    this.donor.addEventListener('change', () => host.donor(this.donor.value));
    this.tyre.addEventListener('change', () => host.tyre(this.tyre.value as TyreId));
    this.surface.addEventListener('change', () => host.surface(this.surface.value as SurfaceId));
    this.made = car.querySelector('#bkd-made')!;
    for (const id of GROUPS) {
      const node = make('details', 'bkd-group', `<summary>${GROUP_NAMES[id]()}</summary>`);
      node.open = OPEN.has(id);
      node.dataset.group = id;
      const body = make('div');
      node.append(body);
      this.root.append(node);
      this.groups.set(id, { node, body });
    }
  }

  setNote(text: string): void {
    this.note.textContent = text;
  }

  setPinned(on: boolean): void {
    this.pinButton.textContent = on ? DESIGNER_WORDS.unpin() : DESIGNER_WORDS.pin();
    this.pinButton.setAttribute('aria-pressed', String(on));
  }

  /** The car, its tyres and road; `made` says what the brakes of the donor are known from. */
  setCar(car: string, tyre: TyreId, surface: SurfaceId, made: string): void {
    this.donor.value = car;
    const own = ownTyre(car);
    this.tyre.innerHTML = tyresOf(own).map((id) => option(id, id === own ? t('{name}, як у цього авто', { name: TYRE_NAMES[id] }) : TYRE_NAMES[id])).join('');
    this.tyre.value = tyre;
    this.surface.value = surface;
    this.made.textContent = made;
  }

  /** Every control as the design has it; a row stays as it is, with its open «?», while its control applies. `preset` is the starting design shown, if it still is one. */
  sync(d: BrakeDesign, preset: string | null): void {
    this.design = d;
    const controls = controlsFor(d);
    const signature = controls.map((c) => c.key).join(' ');
    if (signature !== this.signature) {
      this.signature = signature;
      // The control being moved keeps the focus, for the arrow keys.
      const focused = this.rows.find((r) => r.root.contains(document.activeElement))?.control.key;
      const kept = new Map(this.rows.map((r) => [r.control.key, r]));
      this.rows = controls.map((c) => kept.get(c.key) ?? this.row(c));
      for (const [id, { node, body }] of this.groups) {
        const mine = this.rows.filter((r) => groupOf(r.control.key) === id);
        body.replaceChildren(...mine.map((r) => r.root));
        node.hidden = mine.length === 0;
      }
      this.placeEffects();
      if (focused) this.rowOf(focused)?.root.querySelector<HTMLElement>('input, select, [aria-pressed="true"]')?.focus({ preventScroll: true });
    }
    for (const row of this.rows) row.sync(d);
    this.start.value = preset ?? '';
    // What an open «?» says a move would do is true of one design only. Each try runs the model, so it waits for a pause.
    window.clearTimeout(this.helpTimer);
    this.helpTimer = window.setTimeout(() => {
      for (const row of this.rows) row.explain();
    }, HELP_MS);
  }

  /** What the last move of a control did, under it. */
  showEffects(key: DesignKey, html: string | null): void {
    const control = this.rowOf(key)?.control;
    this.clearEffects();
    this.effects = { key, node: make('div', 'bkd-changed', html ?? `<p class="bkd-note">${nothing(control)}</p>`) };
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
      root.classList.remove('bkd-moved');
      void root.offsetWidth;
      root.classList.add('bkd-moved');
    }
  }

  /** Brings a control into sight, for a figure that names it as its cause. */
  show(key: DesignKey): void {
    const row = this.rowOf(key);
    if (!row) return;
    this.groups.get(groupOf(key))!.node.open = true;
    row.root.scrollIntoView({ block: 'center' });
    row.root.querySelector<HTMLElement>('input, select, button')?.focus({ preventScroll: true });
    this.flash([key]);
  }

  /** The page goes: nothing is worked out for a panel nobody sees. */
  rest(): void {
    window.clearTimeout(this.helpTimer);
  }

  private rowOf(key: DesignKey): Row | undefined {
    return this.rows.find((r) => r.control.key === key);
  }

  private placeEffects(): void {
    if (this.effects) this.rowOf(this.effects.key)?.root.append(this.effects.node);
  }

  // ---- The rows ----

  private row(control: BrakeControl): Row {
    const { key, kind } = control;
    const root = make('div', 'bkd-ctl');
    root.dataset.key = key;
    const id = `bkd-${key}`;
    if (kind === 'toggle') {
      root.innerHTML = `<div class="bkd-ctl-head"><label class="check" for="${id}"><input type="checkbox" id="${id}" /><span>${fieldName(key)}</span></label></div>`;
      const box = root.querySelector('input')!;
      box.addEventListener('change', () => this.host.edit(key, box.checked));
      return { control, root, explain: this.help(root, control), sync: (d) => void (box.checked = d[key] as boolean) };
    }
    if (kind === 'choice') return this.choice(control, root, id);
    const number = key as NumericKey;
    root.innerHTML = `<div class="bkd-ctl-head"><label for="${id}">${fieldName(key)}</label><output for="${id}"></output></div><input type="range" id="${id}" /><p class="bkd-note bkd-limit"></p>`;
    const slider = root.querySelector('input')!;
    const output = root.querySelector('output')!;
    const limit = root.querySelector<HTMLElement>('.bkd-limit')!;
    slider.addEventListener('input', () => this.host.edit(key, slid(this.design, number, Number(slider.value))));
    return {
      control,
      root,
      explain: this.help(root, control),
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

  private choice(control: BrakeControl, root: HTMLElement, id: string): Row {
    const { key } = control;
    const side = SIDE_BY_SIDE.has(axleKeyOf(key)?.[0] ?? key);
    root.innerHTML = side
      ? `<div class="bkd-ctl-head"><span id="${id}">${fieldName(key)}</span></div><div class="segmented bkd-segmented" role="group" aria-labelledby="${id}"></div>`
      : `<div class="bkd-ctl-head"><label for="${id}">${fieldName(key)}</label></div><select id="${id}" class="bkd-select"></select>`;
    const box = root.lastElementChild as HTMLElement;
    let drawn = '';
    // Every option is text on the page, and one of the lists is of numbers.
    const set = (text: string): void => {
      const value = choicesOf(this.design, key).find((v) => String(v) === text);
      if (value !== undefined) this.host.edit(key, value as DesignValue);
    };
    if (!side) box.addEventListener('change', () => set((box as HTMLSelectElement).value));
    return {
      control,
      root,
      explain: this.help(root, control),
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
  private help(root: HTMLElement, control: BrakeControl): () => void {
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
      const { design } = this;
      const about = `<p>${esc(fieldHelp(key))}</p>`;
      if (control.only) {
        text.innerHTML = `${about}<p>${esc(ONLY[control.only]())}</p>`;
        return;
      }
      text.innerHTML = `${about}<p>${t('Рахую, що дасть зміна…')}</p>`;
      const values = controlTries(design, control);
      drop = this.host.preview(control, (tries) => {
        text.innerHTML = `${about}${tries
          .slice(0, PREVIEWS)
          .map(({ label, effects }, i) => `<p><b>${esc(tryText(design, key, label, values[i]!.value))}</b></p>${effects.length ? effectsHtml(effects, [], null, PREVIEW_FIGURES) : `<p>${nothing(control)}</p>`}`)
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
}

const nothing = (control?: BrakeControl): string => (control?.only ? ONLY[control.only]() : t('На цих гальмах майже нічого не змінилося.'));

/** The value a control is tried at, by the label the model gave the try. */
export function triedText(d: BrakeDesign, key: DesignKey, label: string): string {
  const control = controlsFor(d).find((c) => c.key === key)!;
  const found = controlTries(d, control).find((x) => x.label === label)!;
  return isNumericKey(key) || typeof found.value !== 'object' ? tryText(d, key, label, found.value) : label;
}
