// The car builder's panel of parameters (whole-car plan, the builder): where to start from (a donor as made or an odd
// build), the designers' shared 'Reset' and 'Copy link' (src/ui/widgets/designer-actions.ts), and every control of src/car-designer/controls.ts in its group, with the way into the unit's own
// designer under the engine, the gearbox, the drive and the suspension. What moving a control did shows under it at once; what
// each control would change (the "what this changes" pass, sensitivity.ts) comes later, when the page has been idle.
//
// The controls are drawn again only when their set or their options change (another donor, another gearbox), so a
// slider being dragged keeps its place.

import type { CarBuild } from '../../car-designer/build.ts';
import { buildControls, CONTROL_GROUPS, type BuildControl, type ControlGroup } from '../../car-designer/controls.ts';
import { myUnits } from '../../car-designer/mine.ts';
import type { ControlEffects } from '../../car-designer/sensitivity.ts';
import { DESIGNER_ACTIONS } from '../../i18n/designer-actions.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { Effect } from '../../shared/sensitivity-core.ts';
import type { RouteTarget } from '../../shell/router.ts';
import { designerActionsRow } from '../widgets/designer-actions.ts';
import { optionsHtml } from '../widgets/options.ts';
import { chainHtml, chainText } from '../tyres/chain-strip.ts';
import type { Chain } from '../../tyres/chain.ts';

export type BuildUnit = 'engine' | 'gearbox' | 'driveline' | 'suspension';

export interface PresetOption {
  id: string;
  name: string;
}

export interface PanelHandlers {
  /** A control moved: the build it gives (the control's own set(), through editBuild). */
  edit(controlId: string, next: CarBuild): void;
  preset(id: string): void;
  /** The build before the last "Put in the car", from the list of presets. */
  previous(): void;
  /** 'Reset': the donor shown as made. */
  reset(): void;
  /** The address of the build shown, for 'Copy link'. */
  link(): RouteTarget;
}

const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);

const JUMP_LABELS: Record<BuildUnit, () => string> = {
  engine: () => t('Змінити двигун у конструкторі'),
  gearbox: () => t('Змінити коробку в конструкторі'),
  driveline: () => t('Змінити привід у конструкторі'),
  suspension: () => t('Змінити підвіску в конструкторі'),
};

const UNIT_GROUP: Record<BuildUnit, ControlGroup> = { engine: 'engine', gearbox: 'gearbox', driveline: 'driveline', suspension: 'suspension' };

/** The preset that brings the build before the last "Put in the car" back. */
const PREVIOUS = 'previous';

const digitsOf = (step: number): number => (step >= 1 ? 0 : step >= 0.1 ? 1 : 2);
const numberText = (v: number, step: number): string => {
  const d = digitsOf(step);
  return v.toLocaleString(numberLocale, { minimumFractionDigits: d, maximumFractionDigits: d });
};

/** What makes the controls' markup: their ids, kinds, ranges and options. */
function shapeOf(b: CarBuild, controls: BuildControl[]): string {
  return JSON.stringify(controls.map((c) => (c.kind === 'choice' ? [c.id, c.label, c.options(b)] : [c.id, c.label, c.range(b), c.step])));
}

export class BuildPanel {
  readonly root = document.createElement('div');
  private readonly presetSelect = document.createElement('select');
  private readonly note = document.createElement('p');
  private readonly body = document.createElement('div');
  private readonly handlers: PanelHandlers;
  /** The build the controls stand for: the last one asked for, until the figures of a newer one are in (sync). */
  private build: CarBuild | null = null;
  private controls: BuildControl[] = [];
  private shape = '';
  private jumps: Partial<Record<BuildUnit, string | null>> = {};
  private hints: ControlEffects[] = [];
  private chain: { chain: Chain; title: string } | null = null;

  constructor(handlers: PanelHandlers, presets: { factory: PresetOption[]; odd: PresetOption[] }) {
    this.handlers = handlers;
    this.root.className = 'panel-scroll cd-panel';
    this.root.id = 'cd-panel';
    this.root.tabIndex = 0;
    const head = document.createElement('div');
    head.className = 'cd-head';
    const label = document.createElement('label');
    label.className = 'cd-label';
    label.htmlFor = 'cd-preset';
    label.textContent = DESIGNER_ACTIONS.startFrom();
    this.presetSelect.id = 'cd-preset';
    this.presetSelect.className = 'cd-select';
    const group = (name: string, list: PresetOption[]): string =>
      `<optgroup label="${escapeHtml(name)}">${list.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join('')}</optgroup>`;
    this.presetSelect.innerHTML = `<option value="" disabled selected>${t('Готове авто або дивна збірка…')}</option>${group(t('Готові авто'), presets.factory)}${group(t('Дивні збірки'), presets.odd)}`;
    this.presetSelect.addEventListener('change', () => {
      const id = this.presetSelect.value;
      this.presetSelect.value = '';
      if (id === PREVIOUS) handlers.previous();
      else if (id) handlers.preset(id);
    });
    const actions = designerActionsRow({ reset: () => handlers.reset(), link: () => handlers.link() });
    this.note.className = 'cd-note';
    this.note.id = 'cd-note';
    this.note.hidden = true;
    head.append(label, this.presetSelect, actions, this.note);
    this.body.className = 'cd-groups';
    this.root.append(head, this.body);
    this.body.addEventListener('input', (event) => this.onInput(event));
    this.body.addEventListener('change', (event) => this.onInput(event));
  }

  /** A note over the controls: where the build came from, what a link could not keep. Empty hides it. */
  setNote(text: string): void {
    this.note.textContent = text;
    this.note.hidden = !text;
  }

  /** Offers the build before the last "Put in the car" first in the list of presets, for as long as there is one. */
  setPrevious(on: boolean): void {
    const was = this.presetSelect.querySelector(`option[value="${PREVIOUS}"]`)?.closest('optgroup');
    if (!on) was?.remove();
    else if (!was) this.presetSelect.firstElementChild!.insertAdjacentHTML('afterend', optionsHtml([[PREVIOUS, t('Попередня збірка'), { group: t('Мої') }]]));
  }

  /** The controls of a build; the jumps under the groups lead where `jumps` says (null hides one). */
  sync(b: CarBuild, jumps: Partial<Record<BuildUnit, string | null>>): void {
    this.build = b;
    this.controls = buildControls(b, myUnits());
    const shape = shapeOf(b, this.controls) + JSON.stringify(jumps);
    if (shape !== this.shape) {
      this.shape = shape;
      this.jumps = jumps;
      this.draw();
    }
    for (const c of this.controls) {
      const el = this.body.querySelector<HTMLElement>(`[data-control="${c.id}"]`);
      if (!el) continue;
      if (c.kind === 'choice') {
        const select = el.querySelector<HTMLSelectElement>('select')!;
        if (select.value !== c.get(b)) select.value = c.get(b);
      } else {
        const input = el.querySelector<HTMLInputElement>('input')!;
        const v = c.get(b);
        if (document.activeElement !== input || Number(input.value) !== v) input.value = String(v);
        el.querySelector('output')!.textContent = numberText(v, c.step);
      }
    }
    this.drawHints();
  }

  private draw(): void {
    const b = this.build!;
    const parts: string[] = [];
    for (const group of CONTROL_GROUPS) {
      const list = this.controls.filter((c) => c.group === group.id);
      const unit = (Object.keys(UNIT_GROUP) as BuildUnit[]).find((u) => UNIT_GROUP[u] === group.id);
      const jump = unit ? this.jumps[unit] : null;
      if (!list.length && !jump) continue;
      parts.push(`<section class="cd-group" data-group="${group.id}"><h3>${escapeHtml(group.label)}</h3>`);
      if (group.id === 'tyres') parts.push('<div class="cd-chain" id="cd-tyre-chain" role="group" hidden></div>');
      for (const c of list) {
        const id = `cd-ctl-${c.id}`;
        if (c.kind === 'choice') {
          parts.push(`<div class="cd-ctl" data-control="${c.id}"><label class="cd-ctl-head" for="${id}"><span>${escapeHtml(c.label)}</span></label><select class="cd-select" id="${id}">${optionsHtml(c.options(b))}</select>`);
        } else {
          const { min, max } = c.range(b);
          parts.push(
            `<div class="cd-ctl" data-control="${c.id}"><label class="cd-ctl-head" for="${id}"><span>${escapeHtml(c.label)}</span><output></output></label><input type="range" id="${id}" min="${min}" max="${max}" step="${c.step}" />`,
          );
        }
        if (c.note) parts.push(`<p class="cd-note">${escapeHtml(c.note)}</p>`);
        parts.push(`<ul class="cd-effects" data-effects="${c.id}" hidden></ul><p class="cd-hint" data-hint="${c.id}" hidden></p></div>`);
      }
      if (unit && jump) parts.push(`<a class="btn cd-jump" id="cd-jump-${unit}" href="${escapeHtml(jump)}">${escapeHtml(JUMP_LABELS[unit]())}</a>`);
      parts.push('</section>');
    }
    this.body.innerHTML = parts.join('');
    this.drawChain();
  }

  /** What the last change of the tyres does, over their controls; null hides it. */
  setTyreChain(chain: Chain | null, title = ''): void {
    this.chain = chain && { chain, title };
    this.drawChain();
  }

  private drawChain(): void {
    const box = this.body.querySelector<HTMLElement>('#cd-tyre-chain');
    if (!box) return;
    box.hidden = !this.chain;
    if (!this.chain) return;
    const { chain, title } = this.chain;
    box.setAttribute('aria-label', `${title}: ${chainText(chain)}`);
    box.innerHTML = `<p class="cd-note">${escapeHtml(title)}</p>${chainHtml(chain)}`;
  }

  private onInput(event: Event): void {
    const target = event.target as HTMLElement;
    const box = target.closest<HTMLElement>('[data-control]');
    const b = this.build;
    if (!box || !b) return;
    const control = this.controls.find((c) => c.id === box.dataset.control);
    if (!control) return;
    // Each change builds on the last one asked for, not on the last one whose figures are in: two quick changes keep
    // both, and a slider dragged away and back asks for the build it ends on.
    let next: CarBuild;
    if (control.kind === 'choice') {
      if (event.type !== 'change') return;
      const value = (target as HTMLSelectElement).value;
      if (value === control.get(b)) return;
      next = control.set(b, value);
    } else {
      const value = Number((target as HTMLInputElement).value);
      box.querySelector('output')!.textContent = numberText(value, control.step);
      if (value === control.get(b)) return;
      next = control.set(b, value);
    }
    this.build = next;
    this.handlers.edit(control.id, next);
  }

  /** What moving a control did, under it. */
  showEffects(controlId: string, effects: Effect[]): void {
    for (const list of this.body.querySelectorAll<HTMLElement>('[data-effects]')) {
      if (list.dataset.effects !== controlId) {
        list.hidden = true;
        continue;
      }
      list.innerHTML = effects.length
        ? effects.map((e) => `<li>${escapeHtml(e.name)}: ${escapeHtml(e.text)}</li>`).join('')
        : `<li>${t('Показники майже не змінилися')}</li>`;
      list.hidden = false;
    }
  }

  clearEffects(): void {
    for (const list of this.body.querySelectorAll<HTMLElement>('[data-effects]')) list.hidden = true;
  }

  /** What each control would change from here (the idle pass); an empty list clears. */
  setHints(hints: ControlEffects[]): void {
    this.hints = hints;
    this.drawHints();
  }

  private drawHints(): void {
    for (const p of this.body.querySelectorAll<HTMLElement>('[data-hint]')) {
      const hint = this.hints.find((h) => h.id === p.dataset.hint);
      const top = hint?.effects.slice(0, 3) ?? [];
      p.hidden = !top.length;
      p.textContent = top.length ? `${t('Що це змінює ({label}):', { label: hint!.label })} ${top.map((e) => `${e.name} ${e.text}`).join('; ')}` : '';
    }
  }
}
