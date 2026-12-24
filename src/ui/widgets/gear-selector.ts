// The gear lever of a dash (the plan of one layout, dash widgets): one selector for every gearbox. The manual's gate
// R N 1…10, the automatic's P R N D (with Q ▼ / E ▲ for its manual mode), and the sequential's Q ▼ / E ▲ with the gear
// engaged between them. The keys come from the widget, so that one key means one thing on every page: the digits are
// the gears, R reverse, N neutral, E a gear up and Q a gear down. P and D of the automatic stay its page's own, since D
// opens the demonstrations everywhere else.
//
// gearPositions(), gearSelectorHtml() and gearSelectorKeys() are pure for the tests.

import { t } from '../../i18n/t.ts';
import { keyMark } from '../../shell/key-words.ts';
import type { KeyBinding } from '../../shell/section.ts';
import './widgets.css';

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export type GearVariant = 'manual' | 'auto' | 'sequential';

/** The most forward gears a gate shows: the gearbox designer's ten-speed box. */
export const MAX_GEARS = 10;
/** The digits go up to 9: a tenth gear is picked on the gate. */
const MAX_DIGIT = 9;

export interface GearSelectorModel {
  variant: GearVariant;
  /** Forward gears, 1 to MAX_GEARS: the manual's gate and the keys of its digits. */
  gears?: number;
  /** The automatic's Q ▼ / E ▲ for its manual mode. */
  taps?: boolean;
  /** The gear engaged: 'R', 'N', '1'…'8', 'P' or 'D'. */
  current: string;
}

/** What the page does when the visitor picks a gear. */
export interface GearActions {
  select(gear: string): void;
  /** A gear up (1) or down (-1): the sequential's and the automatic's manual mode. */
  shift?(direction: 1 | -1): void;
}

const forward = (model: GearSelectorModel): number => Math.max(1, Math.min(MAX_GEARS, Math.round(model.gears ?? 5)));

/** The positions of the lever, in the order the selector shows them; the sequential has none, only its two taps. */
export function gearPositions(model: GearSelectorModel): string[] {
  if (model.variant === 'auto') return ['P', 'R', 'N', 'D'];
  if (model.variant === 'sequential') return [];
  return ['R', 'N', ...Array.from({ length: forward(model) }, (_, i) => String(i + 1))];
}

/** What a position is called, for its hint and a screen reader. */
export function gearName(gear: string): string {
  if (gear === 'P') return t('Паркування');
  if (gear === 'R') return t('Задній хід');
  if (gear === 'N') return t('Нейтраль');
  if (gear === 'D') return t('Рух уперед');
  return t('Передача {n}', { n: gear });
}

/** Whether the selector shows the taps Q ▼ / E ▲. */
const hasTaps = (model: GearSelectorModel): boolean => model.variant === 'sequential' || (model.variant === 'auto' && model.taps === true);

/** The selector's markup. */
export function gearSelectorHtml(model: GearSelectorModel, id = 'gear-selector'): string {
  const positions = gearPositions(model)
    .map((g) => `<button type="button" class="gear-pos" data-gear="${esc(g)}" aria-pressed="${g === model.current}" aria-label="${esc(gearName(g))}" title="${esc(gearName(g))}">${esc(g)}</button>`)
    .join('');
  const taps = hasTaps(model)
    ? `<div class="gear-taps"><button type="button" class="btn gear-tap" data-shift="-1" aria-label="${esc(t('Передача вниз'))}" title="${esc(t('Передача вниз'))}">${keyMark('KeyQ')} ▼</button>${model.variant === 'sequential' ? `<b class="gear-now" aria-live="polite">${esc(model.current)}</b>` : ''}<button type="button" class="btn gear-tap" data-shift="1" aria-label="${esc(t('Передача вгору'))}" title="${esc(t('Передача вгору'))}">${keyMark('KeyE')} ▲</button></div>`
    : '';
  const gate = positions ? `<div class="gear-gate gear-${model.variant}" role="group" aria-label="${esc(t('Передача'))}">${positions}</div>` : '';
  return `<section class="dash-col gear-col" id="${esc(id)}">${gate}${taps}</section>`;
}

/**
 * The selector's keys: the digits pick the manual's gears, R reverse, N neutral, E and Q a gear up and down. Each key
 * has one name whatever the variant (tests/widgets.test.ts).
 */
export function gearSelectorKeys(model: GearSelectorModel, actions: GearActions): KeyBinding[] {
  const keys: KeyBinding[] = [];
  if (model.variant === 'manual') {
    const digits = Array.from({ length: Math.min(MAX_DIGIT, forward(model)) }, (_, i) => `Digit${i + 1}`);
    keys.push({ codes: digits, label: t('Передача'), down: (event) => actions.select(event.code.slice(5)) });
  }
  if (model.variant !== 'sequential') {
    keys.push({ codes: ['KeyR'], label: t('Задній хід'), down: () => actions.select('R') });
  }
  keys.push({ codes: ['KeyN'], label: t('Нейтраль'), down: () => actions.select('N') });
  if (hasTaps(model)) {
    keys.push({ codes: ['KeyE'], label: t('Передача вгору'), down: () => actions.shift?.(1) });
    keys.push({ codes: ['KeyQ'], label: t('Передача вниз'), down: () => actions.shift?.(-1) });
  }
  return keys;
}

export class GearSelector {
  private readonly root: HTMLElement;
  private current = '';

  /** Works the selector of gearSelectorHtml that is `root`; clicks go to `actions`. */
  constructor(root: HTMLElement, actions: GearActions) {
    this.root = root;
    root.addEventListener('click', (event) => {
      const target = event.target as Element;
      const pos = target.closest<HTMLElement>('[data-gear]');
      if (pos) actions.select(pos.dataset.gear!);
      const tap = target.closest<HTMLElement>('[data-shift]');
      if (tap) actions.shift?.(Number(tap.dataset.shift) as 1 | -1);
    });
  }

  /** Shows the gear engaged. */
  set(gear: string): void {
    if (gear === this.current) return;
    this.current = gear;
    for (const pos of this.root.querySelectorAll<HTMLElement>('[data-gear]')) pos.setAttribute('aria-pressed', String(pos.dataset.gear === gear));
    const now = this.root.querySelector<HTMLElement>('.gear-now');
    if (now) now.textContent = gear;
  }
}
