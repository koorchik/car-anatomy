// The dash's column of the centre differential (stage V3b), on a car whose centre lock is set in levels: the WRX STI's
// DCCD. In the drive it is one bar of the torque the two axles share out, with the gears' own split marked on it; on the
// lift, where hanging wheels take no torque to speak of, how fast each axle turns. Under it the level, by its buttons
// or − and +, and whether the axles turn as one. The figures are the car's own (centre-readings.ts); the level is the
// driver's, sent as the load's commands (centre-level.ts), and a car starts with the centre open.

import type { Drive } from '../../audio/drive.ts';
import type { AwdDrive } from '../../drivetrain/awd.ts';
import { centreCommand, clampLevel, levelNm, type CentreLevels } from '../../drivetrain/control/centre-level.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { percentText } from '../../i18n/units.ts';
import type { SectionContext } from '../../shell/section.ts';
import type { VehicleFrame } from '../../vehicle/vehicle-frame.ts';
import { CENTRE_KEY_CONTEXT, centreKeys } from './centre-keys.ts';
import { CentreMeter, whole, type CentreReadings } from './centre-readings.ts';
import './centre-dash.css';

const FORMAT = new Intl.NumberFormat(numberLocale, { maximumFractionDigits: 0 });
const num = (v: number): string => FORMAT.format(whole(v));

/** Axles this close in speed turn as one, whatever the clutch between them was doing a moment ago. */
const TOGETHER_RPM = 0.5;

/** What the column is told of the car: its drive, whose centre has the levels. */
interface Car {
  cd: AwdDrive;
  levels: CentreLevels;
  meter: CentreMeter;
}

/** The state under the level, in words. Pure, so the test reads every state of it. */
export function centreState(levels: CentreLevels, level: number, held: boolean, frontShare: number): string {
  if (level === 0) return t('Вільний: момент ділять шестерні, {front}:{rear}', { front: num(100 * frontShare), rear: num(100 * (1 - frontShare)) });
  if (level === levels.levels) return t('Заблоковано: осі крутяться разом');
  if (held) return t('Муфта тримає: осі крутяться разом');
  return t('Муфта ковзає й передає {nm} Н·м (оцінка)', { nm: num(levelNm(levels, level)) });
}

const barHtml = (): string => `<div class="centre-names"><span>${t('перед')} <b data-centre="front"></b></span><span><b data-centre="rear"></b> ${t('зад')}</span></div>
    <div class="centre-bar" data-centre="bar"><i class="centre-front" data-centre="fill"></i><i class="centre-mark" data-centre="mark"></i></div>`;

const speedsHtml = (): string => `<dl class="centre-speeds">
      <div><dt>${t('Передня вісь')}</dt><dd data-centre="front"></dd></div>
      <div><dt>${t('Задня вісь')}</dt><dd data-centre="rear"></dd></div>
    </dl>`;

export class CentreDash {
  /** The column, for the mode's dash; hidden on a car without the levels. */
  readonly column: HTMLElement;
  /** The level the driver has set, 0 open … levels.levels locked. */
  level = 0;
  private readonly shows: 'torque' | 'speed';
  private readonly ctx: SectionContext;
  private readonly drive: () => Drive | null;
  private readonly parts = new Map<string, HTMLElement>();
  private car: Car | null = null;
  private readonly shown = new Map<string, string>();
  private unbind: (() => void) | null = null;

  /** `shows`: the torque split of the drive, or the axles' speeds of the lift; `drive`: the drive with the car on its crank. */
  constructor(ctx: SectionContext, id: string, shows: 'torque' | 'speed', drive: () => Drive | null) {
    this.ctx = ctx;
    this.shows = shows;
    this.drive = drive;
    const el = document.createElement('section');
    el.className = 'dash-col centre-col shared-ui';
    el.id = id;
    el.hidden = true;
    el.setAttribute('aria-label', t('Міжосьовий диференціал'));
    el.innerHTML = `<h3 class="centre-title">${shows === 'torque' ? t('Момент на осях') : t('Міжосьовий диференціал')}</h3>
    ${shows === 'torque' ? barHtml() : speedsHtml()}
    <div class="centre-level" role="group" data-centre="level">
      <button class="btn" type="button" data-step="-1">−</button>
      <span class="centre-value" data-centre="value"></span>
      <button class="btn" type="button" data-step="1">+</button>
      <span class="centre-pips" data-centre="pips" aria-hidden="true"></span>
    </div>
    <p class="centre-state" data-centre="state" aria-live="polite"></p>`;
    for (const part of el.querySelectorAll<HTMLElement>('[data-centre]')) this.parts.set(part.dataset.centre!, part);
    el.querySelector('.centre-level')!.addEventListener('click', (event) => {
      const by = (event.target as HTMLElement).closest<HTMLElement>('[data-step]')?.dataset.step;
      if (by) this.step(by === '1' ? 1 : -1);
    });
    this.column = el;
  }

  /** Another car on the crank, its centre open; null, or a car without the levels, puts the column away. */
  setCar(cd: AwdDrive | null, levels: CentreLevels | null): void {
    this.unbind?.();
    this.unbind = null;
    this.car = cd && levels ? { cd, levels, meter: new CentreMeter(cd) } : null;
    this.level = 0;
    this.column.hidden = !this.car;
    if (!this.car || !levels) return;
    this.unbind = this.ctx.keys.bind(CENTRE_KEY_CONTEXT, centreKeys((by) => this.step(by)));
    this.shown.clear();
    this.part('level').setAttribute('aria-label', t('Рівень {name}', { name: levels.name }));
    const [down, up] = this.column.querySelectorAll('button');
    down!.title = t('Блокування слабше (−)');
    up!.title = t('Блокування сильніше (+)');
    down!.setAttribute('aria-label', t('Блокування слабше'));
    up!.setAttribute('aria-label', t('Блокування сильніше'));
    this.part('pips').innerHTML = '<i></i>'.repeat(levels.levels);
    if (this.shows === 'torque') {
      const { frontShare } = this.car.cd.centre;
      const mark = this.part('mark');
      mark.style.left = `${100 * frontShare}%`;
      mark.title = t('Розподіл моменту шестернями: {front}:{rear}', { front: num(100 * frontShare), rear: num(100 * (1 - frontShare)) });
    }
    this.drawLevel();
  }

  /** The key contexts the mode puts in use after its own: the levels' keys on a car that has them. */
  get keys(): readonly string[] {
    return this.car ? [CENTRE_KEY_CONTEXT] : [];
  }

  /** The driver's level again, for a new load of the same car. */
  resend(): void {
    if (this.car && this.level) this.send();
  }

  private step(by: -1 | 1): void {
    if (!this.car) return;
    const next = clampLevel(this.car.levels, this.level + by);
    if (next === this.level) return;
    this.level = next;
    this.send();
    this.drawLevel();
  }

  private send(): void {
    const { clutch, locked } = centreCommand(this.car!.levels, this.level);
    const drive = this.drive();
    drive?.loadCommand({ kind: 'vehicle', action: 'centreClutch', level: clutch });
    drive?.loadCommand({ kind: 'vehicle', action: 'centreLock', locked });
  }

  /** The car's frame drawn; the readings for the mode's own words, null on a car without the levels. */
  frame(v: VehicleFrame): CentreReadings | null {
    const car = this.car;
    const r = car?.meter.step(v);
    if (!car || !r) return null;
    if (this.shows === 'torque') {
      const pct = r.frontShare === null ? null : Math.round(100 * r.frontShare);
      this.write('front', pct === null ? '—' : percentText(pct));
      this.write('rear', pct === null ? '—' : percentText(100 - pct));
      const width = `${pct ?? 0}%`;
      if (this.shown.get('fill') !== width) {
        this.shown.set('fill', width);
        this.part('fill').style.width = width;
        this.part('bar').classList.toggle('centre-idle', pct === null);
      }
    } else {
      this.write('front', t('{rpm} об/хв', { rpm: num(r.frontRpm) }));
      this.write('rear', t('{rpm} об/хв', { rpm: num(r.rearRpm) }));
    }
    // A clutch slips only with its axles apart: a level set on a standing car holds before the meter has settled on it.
    const together = r.held || Math.abs(r.frontRpm - r.rearRpm) < TOGETHER_RPM;
    this.write('state', centreState(car.levels, this.level, together, car.cd.centre.frontShare));
    return r;
  }

  private drawLevel(): void {
    const { levels } = this.car!;
    this.write('value', t('{name}: {n} з {of}', { name: levels.name, n: this.level, of: levels.levels }));
    [...this.part('pips').children].forEach((pip, i) => pip.classList.toggle('on', i < this.level));
    const [down, up] = this.column.querySelectorAll('button');
    down!.disabled = this.level === 0;
    up!.disabled = this.level === levels.levels;
  }

  private part(name: string): HTMLElement {
    return this.parts.get(name)!;
  }

  private write(name: string, text: string): void {
    if (this.shown.get(name) === text) return;
    this.shown.set(name, text);
    this.part(name).textContent = text;
  }
}
