// The brake designer's panel of parameters (stage B8c): where to start from, the actions every designer has, the car with
// its tyres and its road, then the design's controls by groups. It shows only the controls that say something about the
// design as it stands (controlsFor), and only reports what the visitor asked for: the limits and the choices are the
// model's (paramRange, choicesOf), with the reason of a limit in words where a slider stands on it, and what a control
// does is computed, both under it after a move and behind its «?» before one.

import { isNumericKey } from '../../../brake-designer/constraints.ts';
import { controlsFor, controlTries, type BrakeControl } from '../../../brake-designer/controls.ts';
import { donorIds, DEFAULT_DONOR } from '../../../brake-designer/defaults.ts';
import type { BrakeDesign, DesignKey } from '../../../brake-designer/design.ts';
import { brakePresets } from '../../../brake-designer/presets.ts';
import type { ControlEffects } from '../../../brake-designer/sensitivity.ts';
import { TYRE_NAMES } from '../../../data/vehicle-names.ts';
import { DESIGNER_ACTIONS } from '../../../i18n/designer-actions.ts';
import { t } from '../../../i18n/t.ts';
import type { RouteTarget } from '../../../shell/router.ts';
import { SURFACE_IDS, type SurfaceId } from '../../../vehicle/surface.ts';
import type { TyreId } from '../../../vehicle/vehicle.ts';
import { DESIGNER_WORDS, designerActionsRow } from '../../widgets/designer-actions.ts';
import { tyresOf } from '../tyre-list.ts';
import { surfaceName } from '../words.ts';
import { controlRow, make, nothing, option, type ControlRow, type DesignValue, type RowHost } from './control-rows.ts';
import { effectsHtml } from './figures.ts';
import { ownTyre } from './route.ts';
import { donorName, GROUP_NAMES, groupOf, GROUPS, presetName, tryText, type ControlGroup } from './words.ts';
import type { BodyCarId } from '../../../data/ids.ts';
import { oneOf } from '../../../shared/parse.ts';

export { limitText, slid, stepOf, type DesignValue } from './control-rows.ts';

export interface ControlsHost {
  edit(key: DesignKey, value: DesignValue): void;
  preset(id: string): void;
  donor(car: BodyCarId): void;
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

/** An open «?» is written anew this long after the last change. */
const HELP_MS = 500;
/** Groups open at first: what most visitors come for. */
const OPEN: ReadonlySet<ControlGroup> = new Set<ControlGroup>(['F', 'R', 'pedal']);

export class ControlsPanel {
  readonly root = make('div', 'panel-scroll bkd-panel');
  private readonly start: HTMLSelectElement;
  private readonly donor: HTMLSelectElement;
  private readonly tyre: HTMLSelectElement;
  private readonly surface: HTMLSelectElement;
  private readonly note: HTMLElement;
  private readonly made: HTMLElement;
  private readonly pinButton: HTMLButtonElement;
  private readonly groups = new Map<ControlGroup, { node: HTMLDetailsElement; body: HTMLElement }>();
  private helpTimer = 0;
  private rows: ControlRow[] = [];
  private signature = '';
  private design!: BrakeDesign;
  private readonly rowHost: RowHost;
  private effects: { key: DesignKey; node: HTMLElement } | null = null;

  constructor(host: ControlsHost) {
    const panel = this;
    this.rowHost = {
      get design(): BrakeDesign {
        return panel.design;
      },
      edit: (key, value) => host.edit(key, value),
      preview: { work: (control, done) => host.preview(control, done), html: (effects, limit) => effectsHtml(effects, [], null, limit) },
    };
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
    this.donor.addEventListener('change', () => host.donor(oneOf(donorIds(), this.donor.value) ?? DEFAULT_DONOR));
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
  setCar(car: BodyCarId, tyre: TyreId, surface: SurfaceId, made: string): void {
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
      this.rows = controls.map((c) => kept.get(c.key) ?? controlRow(this.rowHost, c, 'bkd-'));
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

  private rowOf(key: DesignKey): ControlRow | undefined {
    return this.rows.find((r) => r.control.key === key);
  }

  private placeEffects(): void {
    if (this.effects) this.rowOf(this.effects.key)?.root.append(this.effects.node);
  }
}

/** The value a control is tried at, by the label the model gave the try. */
export function triedText(d: BrakeDesign, key: DesignKey, label: string): string {
  const control = controlsFor(d).find((c) => c.key === key)!;
  const found = controlTries(d, control).find((x) => x.label === label)!;
  return isNumericKey(key) || typeof found.value !== 'object' ? tryText(d, key, label, found.value) : label;
}
