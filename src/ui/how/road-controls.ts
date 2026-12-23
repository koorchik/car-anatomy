// What a hand does on steps 7 to 9 of «How a car works», on the step's card: the gas, the hump and the brake, the
// switches of the road and of the damper, and beside them what the run answers with (RoadReading). Part of the page's
// own chunk, without the runs and the 3D: a button pressed before its run is worked out is remembered, and the card
// says that it is being worked out. The markup is pure, so that the page can measure the card with it.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { LIGHT_TRACE, ROAD_PUSH, SUSPENSION_FORCE } from '../../scene/palette.ts';
import type { KeyBinding } from '../../shell/section.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import { KmPerH, Metres } from '../../shared/units.ts';
import { newRoadReading, PEDAL, type RoadChoice, type RoadGas, type RoadReading, type RoadStepId, type RoadSurface, type Stop } from './road-steps.ts';

/** What Space does on each step, in the words of the step's own button. */
const PRESS_WORDS: Record<RoadStepId, () => string> = { tyre: () => t('Поїхати'), spring: () => t('Наїхати'), brakes: () => t('Гальмувати') };

/** Space does what the step's button does; without the DOM, for the test of the keys. */
export const roadKeys = (step: RoadStepId, press: () => void): KeyBinding[] => [
  {
    codes: ['Space'],
    label: PRESS_WORDS[step](),
    // After the pedal's slider has been moved too; a checkbox keeps its own Space.
    reach: 'controls',
    down: (event) => {
      if ((event.target as HTMLInputElement | null)?.type === 'checkbox') return false;
      event.preventDefault();
      if (!event.repeat) press();
      return undefined;
    },
  },
];

/** The speed a bar reaches its end at. */
const BAR_FULL = KmPerH(80);

/** Made once: the figures are written while a run plays, and a formatter made for each is slow. */
const FORMATS = [0, 1].map((digits) => new Intl.NumberFormat(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits }));
const num = (value: number, digits: 0 | 1): string => FORMATS[digits]!.format(value);
const share = (pedal: number): string => t('{n} %', { n: num(pedal * 100, 0) });

const button = (attrs: string, label: string): string => `<button type="button" class="btn how-act" ${attrs}>${label}</button>`;
const segment = (name: string, label: string, options: ReadonlyArray<readonly [string, string]>, now: string): string =>
  `<div class="segmented" role="group" aria-label="${label}" data-road="${name}">${options.map(([v, text]) => `<button type="button" data-v="${v}" aria-pressed="${v === now}">${text}</button>`).join('')}</div>`;
const surface = (c: RoadChoice): string => segment('surface', t('Дорога'), [['dry', t('Сухо')], ['snow', t('Сніг')]], c.surface);
const bar = (name: string, label: string): string =>
  `<div class="how-bar"><span>${label}</span><span class="how-bar-line"><i data-road="${name}-bar"></i></span><b data-road="${name}"></b></div>`;
const key = (colour: string, text: string): string => `<span class="how-key"><i style="--key: ${colour}"></i>${text}</span>`;

/** The controls of a step and the room for its figures. */
export function roadControlsHtml(step: RoadStepId, c: RoadChoice, sound: boolean): string {
  const hear = `<label class="how-sound"><input type="checkbox" data-road="sound"${sound ? ' checked' : ''} />${t('Чути двигун')}</label>`;
  const body = {
    tyre: () => `<div class="how-row"><span>${t('Газ:')}</span>${button('data-road-press="gentle"', t('Плавно'))}${button('data-road-press="floored"', t('До підлоги'))}${surface(c)}</div>
      ${bar('car', t('Авто їде'))}${bar('wheel', t('Колесо крутиться'))}
      <div class="how-keys">${key(SUSPENSION_FORCE.tyre, t('дорога штовхає авто'))}${key(ROAD_PUSH, t('колесо штовхає дорогу'))}</div>
      ${hear}`,
    spring: () => `<div class="how-row">${button('data-road-press', t('Наїхати'))}<span>${t('Амортизатор:')}</span>${segment('dampers', t('Амортизатор:'), [['on', t('є')], ['off', t('немає')]], c.dampers ? 'on' : 'off')}</div>
      <div class="how-keys">${key(LIGHT_TRACE.body, t('шлях кузова'))}${key(LIGHT_TRACE.wheel, t('шлях колеса'))}</div>
      ${hear}`,
    brakes: () => `<label class="how-pedal"><span>${t('Педаль')}</span><input type="range" min="${PEDAL.min}" max="${PEDAL.max}" step="${PEDAL.step}" value="${c.pedal}" data-road="pedal" aria-valuetext="${share(c.pedal)}" /><b data-road="pedal-value">${share(c.pedal)}</b></label>
      <div class="how-row">${button('data-road-press', t('Гальмувати'))}${surface(c)}${hear}</div>
      <div class="how-stop"><span class="how-metres"><b data-road="metres"></b><small>${t('з 50 км/год')}</small></span><span class="how-before" data-road="before"></span></div>`,
  }[step]();
  return `<div class="how-road" data-step="${step}" aria-live="off">${body}<p class="how-note" data-road="note"></p></div>`;
}

const stopWords = (s: Stop): string =>
  s.surface === 'snow'
    ? t('Минулого разу: {m} м, педаль {p}, сніг', { m: num(s.metres, 1), p: share(s.pedal) })
    : t('Минулого разу: {m} м, педаль {p}, сухо', { m: num(s.metres, 1), p: share(s.pedal) });

/** The line under the controls: what the visitor waits for, or what the run has just shown. */
function noteOf(r: RoadReading): string {
  if (r.state === 'failed') return t('Не вдалося порахувати заїзд.');
  if (r.state === 'waiting') return t('Рахую заїзд…');
  if (r.step === 'brakes' && (r.locked || r.stop?.locked)) return t('Колеса перестали крутитися, і авто ковзає. Сучасне авто саме попустило б гальма (це робить ABS), а в цій моделі ABS немає.');
  if (r.step === 'tyre' && r.wheel > r.car + 5) return t('Колесо крутиться швидше, ніж їде авто: шина ковзає.');
  return '';
}

/** The figures of a reading as the card prints them, by the element that shows each; pure, for the test. */
export function roadFigures(r: RoadReading): Record<string, string> {
  const kmh = (v: KmPerH): string => t('{v} км/год', { v: num(v, 0) });
  return {
    car: kmh(r.car),
    wheel: kmh(r.wheel),
    metres: r.braked === null ? t('— м') : t('{m} м', { m: num(r.braked, 1) }),
    before: r.previous ? stopWords(r.previous) : '',
    note: noteOf(r),
  };
}

/** The reading with the most to say on a step: the room the card keeps for it (HowPage.measure). */
export function fullestReading(step: RoadStepId): RoadReading {
  const stop: Stop = { metres: Metres(88.8), locked: true, pedal: 1, surface: 'snow' };
  const r = newRoadReading(step);
  return step === 'brakes' ? { ...r, state: 'done', stop, previous: stop, braked: stop.metres, locked: true } : { ...r, state: 'playing', wheel: BAR_FULL };
}

/** Writes figures into a step's controls, in a trial of the card (RoadControls writes the live ones). */
export function writeRoadFigures(host: HTMLElement, figures: Record<string, string>): void {
  for (const [name, text] of Object.entries(figures)) {
    const at = host.querySelector(`[data-road="${name}"]`);
    if (at) at.textContent = text;
  }
}

export interface RoadActions {
  /** The choice has changed under the hand. */
  chosen(): void;
  press(): void;
  sound(on: boolean): void;
}

/** The controls on the card now: listens for the hand and writes the figures, only where they have changed. */
export class RoadControls {
  private readonly host: HTMLElement;
  private readonly choice: RoadChoice;
  private readonly actions: RoadActions;
  private readonly written = new Map<string, string>();
  private pressed = false;

  constructor(host: HTMLElement, choice: RoadChoice, actions: RoadActions) {
    this.host = host;
    this.choice = choice;
    this.actions = actions;
    for (const b of host.querySelectorAll<HTMLButtonElement>('[data-road-press]')) {
      b.addEventListener('click', () => {
        if (b.dataset.roadPress) this.choice.gas = b.dataset.roadPress as RoadGas;
        actions.press();
      });
    }
    this.segment('surface', (v) => (choice.surface = v as RoadSurface));
    this.segment('dampers', (v) => (choice.dampers = v === 'on'));
    const pedal = this.$<HTMLInputElement>('pedal');
    pedal?.addEventListener('input', () => {
      choice.pedal = Number(pedal.value);
      pedal.setAttribute('aria-valuetext', share(choice.pedal));
      this.$('pedal-value')!.textContent = share(choice.pedal);
      actions.chosen();
    });
    const sound = this.$<HTMLInputElement>('sound');
    sound?.addEventListener('change', () => actions.sound(sound.checked));
  }

  /** The reading of this frame. */
  update(r: RoadReading): void {
    for (const [name, text] of Object.entries(roadFigures(r))) {
      if (this.written.get(name) === text) continue;
      this.written.set(name, text);
      const at = this.$(name);
      if (at) at.textContent = text;
    }
    this.bar('car', r.car);
    this.bar('wheel', r.wheel);
    const waiting = r.state === 'waiting';
    if (waiting !== this.pressed) this.host.toggleAttribute('data-waiting', (this.pressed = waiting));
  }

  private bar(name: string, v: KmPerH): void {
    const width = `${Math.round(Math.min(1, v / BAR_FULL) * 200) / 2}%`;
    if (this.written.get(`${name}-bar`) === width) return;
    this.written.set(`${name}-bar`, width);
    const at = this.$(`${name}-bar`);
    if (at) at.style.width = width;
  }

  private segment(name: string, pick: (value: string) => void): void {
    const group = this.$(name);
    if (!group) return;
    onSegment(group, (value) => {
      pick(value);
      setSegment(group, value);
      this.actions.chosen();
    });
  }

  private $<T extends HTMLElement = HTMLElement>(name: string): T | null {
    return this.host.querySelector<T>(`[data-road="${name}"]`);
  }
}
