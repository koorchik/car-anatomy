// The one control of each of the first six steps of «How a car works», inside the step's card (stage H3): the drop's
// slider, the crank's handle, the engine's button with the gas, the clutch's pedal, the lever and the hand on a wheel.
// They write the visitor's hands into HowLive (live.ts) and show what the picture says back; they do not know the 3D or
// the Drive. An element is made the first time its step is shown and kept, so what it holds waits for the visitor.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { CrankDegrees, Degrees } from '../../shared/units.ts';
import { ActionColumn, actionColumnHtml } from '../widgets/action-column.ts';
import { Pedal, pedalHtml } from '../widgets/pedal.ts';
import { HAND_STROKES, handAngle, isLive, LEVER, dropShare, DROP, strokeAtHand, type HandStroke, type HowLive, type LiveStep } from './live.ts';
import type { HowStep, HowStepId } from './steps.ts';

/** One press of an arrow, or of a page key, on the crank's handle. */
const KEY_TURN = { arrow: 15, page: 90 } as const;
/** The clutch's C key lets the pedal up by itself over this long, s: slowly enough not to stall. */
const LET_UP_S = 3;
/** The end of the two speeds' bars. */
const BAR_RPM = 1100;

const ONE = new Intl.NumberFormat(numberLocale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const WHOLE = new Intl.NumberFormat(numberLocale, { maximumFractionDigits: 0 });

/** The stroke in one word, as the piston's step names what the piston does. */
export function strokeWord(stroke: HandStroke): string {
  if (stroke === 'intake') return t('набирає');
  if (stroke === 'compression') return t('стискає');
  if (stroke === 'power') return t('штовхає');
  return t('виганяє');
}

const speed = (id: string, label: string, bar = false): string =>
  `<div class="how-speed"><span>${label}</span>${bar ? `<i class="how-rev"><i data-bar="${id}"></i></i>` : ''}<span class="how-rpm"><b data-rpm="${id}">0</b> ${t('об/хв')}</span></div>`;

/** A slider under its name, between the words for its two ends. */
const slider = (act: string, name: string, ends: [string, string], range: string): string =>
  `<div class="how-slider"><p class="how-ends" aria-hidden="true"><span>${ends[0]}</span><b>${name}</b><span>${ends[1]}</span></p><input type="range" data-act="${act}" aria-label="${name}" ${range}></div>`;

/** A dial that turns as the engine or a wheel does in the picture, where neither of them is in sight. */
const dial = (id: string): string => `<svg class="how-dial" viewBox="-20 -20 40 40" aria-hidden="true"><circle r="15"/><circle r="15" pathLength="360" data-dial="${id}"/></svg>`;

/** The dial's mark at rest, degrees, and the time it is drawn out over as it turns, as on a photograph, s [our choice]. */
const DIAL = { mark: 40, exposureS: 1 / 18 } as const;

const soundHtml = (): string => `<button class="btn how-mute" type="button" data-act="sound">${t('Увімкнути звук')}</button>`;

/** The markup of a step's control. */
export function controlHtml(id: LiveStep): string {
  switch (id) {
    case 'fuel':
      return `<svg class="how-drop" viewBox="0 0 24 34" aria-hidden="true"><path d="M12 1C12 1 2 14 2 22a10 10 0 0 0 20 0C22 14 12 1 12 1z"/></svg>
        ${slider('drop', t('Пальне'), [t('пів краплі'), t('ціла крапля')], `min="${DROP.least}" max="${DROP.most}" step="0.01" value="${DROP.most}"`)}`;
    case 'piston':
      return `<div class="how-handle" role="slider" tabindex="0" aria-label="${t('Ручка колінвала')}" aria-valuemin="0" aria-valuemax="720">
          <svg viewBox="-50 -50 100 100" aria-hidden="true"><circle class="how-crank-rim" r="44"/><g data-turn><rect class="how-crank-arm" x="-8" y="-32" width="16" height="42" rx="8"/><circle class="how-crank-knob" cy="-30" r="12"/></g><circle class="how-crank-hub" r="4"/></svg>
        </div>
        <ol class="how-strokes" aria-hidden="true">${HAND_STROKES.map((s) => `<li data-stroke="${s}">${strokeWord(s)}</li>`).join('')}</ol>`;
    case 'crank':
      return `${actionColumnHtml({ id: 'how-engine', label: t('Завести'), sound: true })}
        <div class="how-gas">${pedalHtml()}</div>
        <p class="how-figure"><b data-rpm="engine">0</b> ${t('об/хв')}</p>`;
    case 'clutch':
      return `${slider('clutch', t('Педаль зчеплення'), [t('натиснута'), t('відпущена')], 'min="0" max="1" step="0.01" value="0"')}
        <div class="how-speeds">${speed('engine', t('Двигун'), true)}${speed('disc', t('Диск'), true)}</div>
        <p class="how-said" role="status"></p>${soundHtml()}`;
    case 'gears':
      return `<div class="how-lever" role="group" aria-label="${t('Передача')}">${LEVER.map((g) => `<button class="btn" type="button" data-gear="${g}" aria-pressed="false" aria-label="${t('Передача {n}', { n: g })}">${g}</button>`).join('')}</div>
        <p class="how-turns"><span>${dial('engine')}<b data-turns></b><small>${t('оберта двигуна')}</small></span><span>${dial('wheel')}<b>1</b><small>${t('оберт колеса')}</small></span></p>${soundHtml()}`;
    case 'differential':
      return `<button class="btn how-hold" type="button" data-act="hold" aria-pressed="false">${t('Притримати ліве колесо')}</button>
        <div class="how-speeds">${speed('held', t('Ліве колесо'), false)}${speed('other', t('Праве колесо'), false)}</div>${soundHtml()}`;
  }
}

/** Under the step's words: what to try, once it is there to be tried, and its control. */
export const stepExtraHtml = (step: HowStep): string =>
  step.live ? `<p class="how-try"><strong>${t('Спробуй:')}</strong> ${step.try()}</p>${isLive(step.id) ? `<div class="how-control how-${step.id}">${controlHtml(step.id)}</div>` : ''}` : '';

export interface ControlsHost {
  /** Heard or not has changed: the car's drive has to know. Inside the visitor's own press. */
  sound(): void;
  /** Turns of the engine for one of the wheels in a gear, from the drive's teeth; null until the car's data is here. */
  turns(gear: string): number | null;
}

export class HowControls {
  private readonly live: HowLive;
  private readonly host: ControlsHost;
  private readonly made = new Map<LiveStep, HTMLElement>();
  private column: ActionColumn | null = null;
  private pedal: Pedal | null = null;
  private at: LiveStep | null = null;
  /** What is written now, so a frame touches only what changed. */
  private written = new Map<Element, string>();
  /** The same of a figure, which is put into words only when it changes: Intl's formatting is slow for every frame. */
  private figures = new Map<Element, number>();
  /** The angle a dial had a frame ago, and how fast it turns, degrees a second. */
  private readonly dials = { engine: { at: 0, speed: 0 }, wheel: { at: 0, speed: 0 } };
  private clutchKey = false;
  private lettingUp = false;

  constructor(live: HowLive, host: ControlsHost) {
    this.live = live;
    this.host = host;
  }

  /** Puts the step's control into the card's extra, where stepExtraHtml has just been written. */
  mount(id: HowStepId, extra: Element): void {
    this.at = isLive(id) ? id : null;
    this.clutchKey = this.lettingUp = false;
    if (id !== 'crank') this.pedal?.reset();
    if (!this.at) return;
    const fresh = extra.querySelector<HTMLElement>('.how-control')!;
    const known = this.made.get(this.at);
    if (known) fresh.replaceWith(known);
    else {
      this.made.set(this.at, fresh);
      this.wire(this.at, fresh);
    }
    this.frame(0);
  }

  /** The page is left: nothing is held any more. */
  leave(): void {
    this.pedal?.reset();
    this.clutchKey = this.lettingUp = false;
    this.at = null;
  }

  private wire(id: LiveStep, el: HTMLElement): void {
    const { live } = this;
    // The figures change every frame, and the card is a live region: only the sentence about a stall is read out.
    el.setAttribute('aria-live', 'off');
    const on = <K extends keyof HTMLElementEventMap>(selector: string, event: K, act: (e: HTMLElementEventMap[K]) => void): void =>
      el.querySelector<HTMLElement>(selector)?.addEventListener(event, act);
    on('[data-act="sound"]', 'click', () => this.mute(!live.muted));
    if (id === 'fuel') {
      on('[data-act="drop"]', 'input', (e) => {
        live.drop = dropShare(Number((e.target as HTMLInputElement).value));
        live.crank.hurry();
      });
    }
    if (id === 'piston') this.wireCrank(el.querySelector<HTMLElement>('.how-handle')!);
    if (id === 'crank') {
      this.column = new ActionColumn(el.querySelector<HTMLElement>('#how-engine')!, {
        primary: () => this.ignition(),
        mute: (muted) => this.mute(muted),
        volume: (value) => {
          live.setVolume(value);
          this.host.sound();
        },
      });
      this.pedal = new Pedal(el, {
        setThrottle: (value) => live.driver.throttle(value),
        press: () => {
          if (!live.driver.engineOn) this.ignition();
        },
      });
    }
    if (id === 'clutch') {
      on('[data-act="clutch"]', 'input', (e) => {
        this.lettingUp = false;
        if (live.driver.stalled <= 0) live.driver.clutchHand = 1 - Number((e.target as HTMLInputElement).value);
      });
      // A key held as the window loses the focus gives no key-up: the pedal would stay down whatever the slider says.
      window.addEventListener('blur', () => {
        if (this.clutchKey) this.clutch(false);
      });
    }
    if (id === 'gears') {
      el.addEventListener('click', (e) => {
        const gear = (e.target as Element).closest<HTMLElement>('[data-gear]')?.dataset.gear;
        if (gear) live.driver.lever = gear;
      });
    }
    if (id === 'differential') on('[data-act="hold"]', 'click', () => (live.driver.held = !live.driver.held));
  }

  /** The handle: dragged round, or turned by the keys while it has the focus. */
  private wireCrank(handle: HTMLElement): void {
    const { crank } = this.live;
    let last: number | null = null;
    const angleOf = (e: PointerEvent): number => {
      const box = handle.getBoundingClientRect();
      return (Math.atan2(e.clientX - box.left - box.width / 2, box.top + box.height / 2 - e.clientY) * 180) / Math.PI;
    };
    handle.addEventListener('pointerdown', (e) => {
      handle.setPointerCapture(e.pointerId);
      last = angleOf(e);
      crank.turn(0 as CrankDegrees);
    });
    handle.addEventListener('pointermove', (e) => {
      if (last === null || !handle.hasPointerCapture(e.pointerId)) return;
      const at = angleOf(e);
      // The short way round between two moves, on or back.
      crank.turn((((((at - last + 180) % 360) + 360) % 360) - 180) as CrankDegrees);
      last = at;
    });
    const release = (): void => void (last = null);
    handle.addEventListener('pointerup', release);
    handle.addEventListener('pointercancel', release);
    handle.addEventListener('keydown', (e) => {
      const by = { ArrowRight: KEY_TURN.arrow, ArrowUp: KEY_TURN.arrow, ArrowLeft: -KEY_TURN.arrow, ArrowDown: -KEY_TURN.arrow, PageUp: KEY_TURN.page, PageDown: -KEY_TURN.page }[e.key];
      if (by === undefined) return;
      // Elsewhere the arrows walk the steps.
      e.preventDefault();
      e.stopPropagation();
      crank.turn(by as CrankDegrees);
    });
  }

  // What the keys share with the buttons. Each says whether the step has it.

  ignition(): boolean {
    const { live } = this;
    if (this.at !== 'crank' || !live.ready) return false;
    const on = !live.driver.engineOn;
    if (!on) this.pedal?.letGo();
    live.driver.ignition(on);
    // The first thing heard on the route is this press's.
    if (on && !live.silenced) this.mute(false);
    return true;
  }

  mute(muted: boolean): boolean {
    const { live } = this;
    if (!this.at || !live.ready) return false;
    live.mute(muted);
    this.host.sound();
    return true;
  }

  gas(on: boolean): boolean {
    if (this.at !== 'crank' || !this.live.ready) return false;
    if (on && !this.live.driver.engineOn) this.ignition();
    this.pedal?.holdKey(on);
    return true;
  }

  clutch(on: boolean): boolean {
    if (this.at !== 'clutch' || !this.live.ready) return false;
    this.clutchKey = on;
    this.lettingUp = !on;
    return true;
  }

  shift(direction: 1 | -1): boolean {
    const { driver } = this.live;
    if (this.at !== 'gears' || !this.live.ready) return false;
    driver.lever = LEVER[Math.min(LEVER.length - 1, Math.max(0, LEVER.indexOf(driver.lever as (typeof LEVER)[number]) + direction))]!;
    return true;
  }

  // Every frame.

  private write(el: Element | null, text: string): void {
    if (!el || this.written.get(el) === text) return;
    this.written.set(el, text);
    el.textContent = text;
  }

  /** A figure in a live element, or in the words of an attribute. */
  private figure(el: Element | null, value: number, show: (el: Element, value: number) => void): void {
    if (!el || this.figures.get(el) === value) return;
    this.figures.set(el, value);
    show(el, value);
  }

  /** A dial at its angle, its mark as long as the turn it makes in the exposure. */
  private turnDial(el: Element, id: 'engine' | 'wheel', angle: Degrees, dt: number): void {
    const d = this.dials[id];
    if (dt > 0) d.speed += (Math.abs(angle - d.at) / dt - d.speed) * Math.min(1, 6 * dt);
    d.at = angle;
    const arc = Math.min(350, DIAL.mark + d.speed * DIAL.exposureS);
    const mark = el.querySelector(`[data-dial="${id}"]`)!;
    mark.setAttribute('stroke-dasharray', `${arc.toFixed(0)} 360`);
    mark.setAttribute('transform', `rotate(${((angle % 360) - 90 - arc).toFixed(1)})`);
  }

  private attr(el: Element, name: string, value: string): void {
    if (el.getAttribute(name) !== value) el.setAttribute(name, value);
  }

  frame(dt: number): void {
    const { at, live } = this;
    if (!at) return;
    const el = this.made.get(at)!;
    const { driver, shown } = live;
    const waits = at !== 'fuel' && at !== 'piston' && !live.ready;
    for (const button of el.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button, input')) if (button.disabled !== waits) button.disabled = waits;
    this.write(el.querySelector('.how-mute'), live.muted ? t('Увімкнути звук') : t('Вимкнути звук'));
    for (const id of ['engine', 'disc', 'held', 'other'] as const) {
      this.figure(el.querySelector(`[data-rpm="${id}"]`), Math.max(0, Math.round(shown[id] / 10) * 10), (b, rpm) => (b.textContent = WHOLE.format(rpm)));
      const bar = el.querySelector<HTMLElement>(`[data-bar="${id}"]`);
      if (bar) bar.style.transform = `scaleX(${Math.min(1, Math.max(0, shown[id] / BAR_RPM)).toFixed(3)})`;
    }
    switch (at) {
      case 'fuel': {
        el.querySelector<SVGElement>('.how-drop')!.style.setProperty('--drop', Math.cbrt(live.drop).toFixed(3));
        const slider = el.querySelector<HTMLInputElement>('input')!;
        this.figure(slider, Math.round(live.drop * 100), (e, n) => e.setAttribute('aria-valuetext', t('{n} % краплі', { n: WHOLE.format(n) })));
        break;
      }
      case 'piston': {
        const angle = handAngle(shown.phase);
        const stroke = strokeAtHand(angle);
        const handle = el.querySelector<HTMLElement>('.how-handle')!;
        handle.querySelector('[data-turn]')!.setAttribute('transform', `rotate(${angle.toFixed(1)})`);
        this.attr(handle, 'aria-valuenow', String(Math.round(angle)));
        this.attr(handle, 'aria-valuetext', strokeWord(stroke));
        for (const li of el.querySelectorAll<HTMLElement>('[data-stroke]')) li.classList.toggle('on', li.dataset.stroke === stroke);
        break;
      }
      case 'crank':
        this.pedal!.frame(dt);
        this.column!.setLabel(driver.engineOn ? t('Заглушити') : t('Завести'), driver.engineOn);
        if (this.column!.muted !== live.muted) this.column!.setMuted(live.muted);
        this.column!.setVolume(live.volume);
        break;
      case 'clutch': {
        if (this.clutchKey) driver.clutchHand = 1;
        else if (this.lettingUp && driver.stalled <= 0) driver.clutchHand = Math.max(0, driver.clutchHand - dt / LET_UP_S);
        const slider = el.querySelector<HTMLInputElement>('input')!;
        const up = 1 - driver.clutchHand;
        if (Math.abs(Number(slider.value) - up) > 0.005) slider.value = String(up);
        this.figure(slider, Math.round(up * 100), (e, n) => e.setAttribute('aria-valuetext', t('відпущена на {n} %', { n: WHOLE.format(n) })));
        const stalled = driver.stalled > 0;
        if (stalled) this.lettingUp = false;
        el.classList.toggle('stalled', stalled);
        this.write(el.querySelector('.how-said'), stalled ? t('Двигун заглух: диск притиснувся надто швидко. Зараз двигун заведеться знову, а ти відпусти педаль повільніше.') : '');
        break;
      }
      case 'gears': {
        for (const b of el.querySelectorAll<HTMLElement>('[data-gear]')) this.attr(b, 'aria-pressed', String(b.dataset.gear === driver.lever));
        const turns = this.host.turns(driver.lever);
        this.figure(el.querySelector('[data-turns]'), turns ?? 0, (b, n) => (b.textContent = n ? ONE.format(n) : '…'));
        this.turnDial(el, 'engine', shown.crank, dt);
        this.turnDial(el, 'wheel', shown.wheel, dt);
        break;
      }
      case 'differential': {
        const hold = el.querySelector<HTMLElement>('.how-hold')!;
        this.attr(hold, 'aria-pressed', String(driver.held));
        this.write(hold, driver.held ? t('Відпустити ліве колесо') : t('Притримати ліве колесо'));
        break;
      }
    }
  }
}
