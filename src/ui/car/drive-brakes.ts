// The brakes of the drive (brakes plan, stage B7a), on a car whose brakes the site has a record of: the dash's column
// with the four discs' temperatures as the wheels stand under the car, the pedal, the fluid and the switch «cold for
// ever»; the same temperatures in the parts cards of the discs; and, once the heat has taken a noticeable part of the
// brakes, a status card that says which part and leads to the scene that takes it apart. Everything shown is the
// load's own (vehicle-frame.ts, brakes); the page computes nothing.

import type { Drive } from '../../audio/drive.ts';
import { encodeBrakes } from '../../brake-designer/codec.ts';
import type { BrakeDesign } from '../../brake-designer/design.ts';
import type { LiveBrakesFrame, LiveBrakesSpec } from '../../brakes/live.ts';
import { BRAKE_PAGE_CAR, BRAKE_PAGE_IDS, OPEN_BRAKE_PAGES } from '../../data/brake-links.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { scaleColour } from '../../scene/brakes/heat-material.ts';
import type { CarAssembly } from '../../scene/car/assembly.ts';
import type { RouteTarget } from '../../shell/router.ts';
import type { SectionContext, StatusCard } from '../../shell/section.ts';
import type { VehicleFrame } from '../../vehicle/vehicle-frame.ts';
import { FL, FR, RL, RR } from '../../vehicle/wheel-bus.ts';
import { DriveAids } from './drive-aids.ts';
import './drive-brakes.css';
import type { CarId } from '../../data/ids.ts';

const FORMAT = new Intl.NumberFormat(numberLocale, { maximumFractionDigits: 0 });
const num = (v: number): string => FORMAT.format(v);
const degrees = (c: number): string => t('{t} °C', { t: num(c) });

/** Real milliseconds between two drawings of the figures: a disc takes a second to change by what one can read. */
const DRAW_EVERY_MS = 200;
/** Share of the cold force the pads must have lost for the card to come, and to go again. */
const FADE_SHOWN = 0.15;
const FADE_GONE = 0.1;
/** The faces cool between two bends, and the next braking has them hot again: the card goes by the worst of the last
 *  brakings, which fades from memory in this time, s, so that it does not blink with every bend. */
const FADE_KEPT_S = 20;
/** The share on the card is told by steps of so many per cent: it is read aloud at every change. */
const FADE_STEP = 5;
/** The driver of the lap counts on less than this share of the plan's braking: said on the card. */
const EARLIER = 0.98;

const WHEELS_SHOWN = [
  [FL, 'fl', () => t('переднє ліве')],
  [FR, 'fr', () => t('переднє праве')],
  [RL, 'rl', () => t('заднє ліве')],
  [RR, 'rr', () => t('заднє праве')],
] as const;

/** The disc's keys in the assembly, by axle, with the wheels they stand for. */
const DISC_PARTS = [
  ['susp.front.brake-disc', FL, FR],
  ['susp.rear.brake-disc', RL, RR],
] as const;

export type FadeCause = 'fluid' | 'pads';

/** The fade of the last brakings: what the pads have lost now, or a worse loss of a while ago, `dt` s after `kept`. */
export function keptFade(kept: number, b: LiveBrakesFrame, dt: number): number {
  // Brakes put back cold have nothing to remember, and a clock that went back is another car's.
  return b.coldOnly || !(dt >= 0) ? b.fade : Math.max(b.fade, kept * Math.exp(-dt / FADE_KEPT_S));
}

/** What the heat has done to the brakes, for the card; null while there is nothing to say. `fade`: keptFade. `was`: the card is up. */
export function fadeOf(b: LiveBrakesFrame, fade: number, was: boolean): FadeCause | null {
  if (b.coldOnly) return null;
  if (b.fluidC >= b.boilsC) return 'fluid';
  return fade > (was ? FADE_GONE : FADE_SHOWN) ? 'pads' : null;
}

/** The card's words. Pure, so the test reads every state of it. `counted`: LapFrame.braking, 1 off the lap. */
export function fadeText(cause: FadeCause, fade: number, counted: number): string {
  const what =
    cause === 'fluid'
      ? t('Гальмівна рідина біля коліс закипіла: пара стискається замість того, щоб передавати тиск, і педаль провалюється.')
      : t('Колодки перегрілися й тримають {pct} % того, що холодні за того самого тиску. Педаль тверда, але тиснути на неї треба сильніше.', { pct: num(FADE_STEP * Math.round((100 * (1 - fade)) / FADE_STEP)) });
  return counted < EARLIER ? `${what} ${t('Водієві вже бракує сповільнення: він розраховує на {pct} % від плану й гальмує раніше.', { pct: num(100 * counted) })}` : what;
}

/** The temperatures now, in a line of the disc's own card. */
const discLine = (b: LiveBrakesFrame, left: number, right: number): string =>
  t('Зараз: ліворуч {l} °C, праворуч {r} °C, а на самій поверхні {fl} і {fr} °C.', { l: num(b.discC[left]!), r: num(b.discC[right]!), fl: num(b.faceC[left]!), fr: num(b.faceC[right]!) });

/** Where the heat of these brakes is taken apart: the car's own on their page, a build's in the brake designer; null for brakes with neither. */
export function heatScene(car: CarId, design: BrakeDesign | null): RouteTarget<'brakes'> | null {
  if (design) return { section: 'brakes', page: 'designer', path: [encodeBrakes(design)], query: { s: 'heat', car } };
  const page = BRAKE_PAGE_IDS.find((id) => BRAKE_PAGE_CAR[id] === car && OPEN_BRAKE_PAGES.includes(id));
  return page ? { section: 'brakes', page: 'catalogue', path: [page], query: { s: 'heat', car } } : null;
}

const columnHtml = (): string => `<div class="brake-head"><h3>${t('Гальма')}</h3><span data-brake="foot"></span></div>
    <div class="brake-wheels" role="img" data-brake="wheels">${WHEELS_SHOWN.map(([, key, name]) => `<span class="brake-wheel" title="${name()}"><i data-brake="${key}-hue"></i><b data-brake="${key}"></b></span>`).join('')}</div>
    <p class="brake-line" data-brake="fluid"></p>
    <div class="brake-switches"><button class="btn brake-cold" type="button" aria-pressed="false" title="${t('Диски й колодки лишаються такими, як на старті, скільки б ви не гальмували: порівняйте з гарячими')}">${t('Холодні назавжди')}</button></div>`;

export class DriveBrakes {
  /** The column, for the mode's dash; hidden on a car whose brakes nobody has written down. */
  readonly column: HTMLElement;
  private readonly ctx: SectionContext;
  private readonly drive: () => Drive | null;
  private readonly card: StatusCard;
  /** The stability and the traction control, in this column too. */
  readonly aids: DriveAids;
  /** What the card holds under its title: its words and the way to the scene. */
  private readonly cardBody: HTMLElement;
  private readonly parts = new Map<string, HTMLElement>();
  private readonly shown = new Map<string, string>();
  private car: CarId | null = null;
  private cold = false;
  private fading = false;
  /** keptFade, and the car's time it is of, s. */
  private fade = 0;
  private fadeAt = Number.NaN;
  private drawn = 0;
  private now: LiveBrakesFrame | null = null;
  /** The cards of the discs that this has put its line in, so that one the focus writes anew gets it again. */
  private readonly told = new WeakSet<object>();

  /** `drive`: the drive with the car on its crank. */
  constructor(ctx: SectionContext, drive: () => Drive | null) {
    this.ctx = ctx;
    this.drive = drive;
    const el = document.createElement('section');
    el.className = 'dash-col brake-col shared-ui';
    el.id = 'drive-brakes';
    el.hidden = true;
    el.setAttribute('aria-label', t('Гальма'));
    el.innerHTML = columnHtml();
    for (const part of el.querySelectorAll<HTMLElement>('[data-brake]')) this.parts.set(part.dataset.brake!, part);
    el.querySelector('.brake-cold')!.addEventListener('click', () => {
      this.cold = !this.cold;
      this.drawCold();
      this.resend();
    });
    this.aids = new DriveAids(drive);
    el.querySelector('.brake-switches')!.append(this.aids.button);
    el.append(this.aids.line);
    this.column = el;
    this.card = ctx.status.card('drive-brakes');
    this.card.set({ title: t('Гальма слабшають'), tone: 'warn' });
    this.cardBody = document.createElement('div');
    this.cardBody.className = 'brake-fade shared-ui';
    this.cardBody.innerHTML = `<p class="drive-text" aria-live="polite"></p><a class="btn link" href="#/brakes">${t('Розібрати нагрів на сцені')}</a>`;
    this.card.el.append(this.cardBody);
  }

  /**
   * The car on the crank, by its id, the brakes of its load if it has its own, the build's design of them, if they are not
   * the car's, and the car drawn; null puts everything away.
   */
  setCar(car: CarId | null, own: LiveBrakesSpec | null = null, design: BrakeDesign | null = null, model: CarAssembly | null = null): void {
    this.car = own ? car : null;
    this.aids.setCar(own && (own.stability ? 'has' : 'none'), model, !design);
    this.now = null;
    this.fading = false;
    this.fade = 0;
    this.fadeAt = Number.NaN;
    this.drawn = 0;
    this.shown.clear();
    this.column.hidden = !this.car;
    this.card.show(false);
    if (!this.car) return;
    const link = this.cardBody.querySelector('a')!;
    const scene = heatScene(this.car, design);
    link.hidden = !scene;
    if (scene) link.href = this.ctx.router.href(scene);
    this.drawCold();
    this.resend();
  }

  /** The visitor's switch again, for a new load of the same car. */
  resend(): void {
    if (!this.car) return;
    this.drive()?.loadCommand({ kind: 'vehicle', action: 'brakesCold', on: this.cold });
    this.aids.resend();
  }

  /** `spare`: the draws left in the picture for a light on the braked wheels. */
  frame(v: VehicleFrame, model: CarAssembly, spare = Infinity): void {
    const b = v.brakes;
    if (!this.car || !b) return;
    this.now = b;
    this.aids.frame(b.aids, spare);
    this.tellParts(model);
    const real = performance.now();
    if (real - this.drawn < DRAW_EVERY_MS) return;
    this.drawn = real;
    let said = '';
    for (const [w, key, name] of WHEELS_SHOWN) {
      const temp = degrees(b.discC[w]!);
      said += `${said && ', '}${name()} ${temp}`;
      this.write(key, temp);
      const hue = scaleColour(Math.round(b.discC[w]! / 5) * 5);
      if (this.shown.get(`${key}-hue`) === hue) continue;
      this.shown.set(`${key}-hue`, hue);
      this.parts.get(`${key}-hue`)!.style.background = hue;
    }
    this.parts.get('wheels')!.setAttribute('aria-label', t('Температура гальмівних дисків: {wheels}', { wheels: said }));
    this.write('foot', b.antiLock ? t('Педаль {n} Н, ABS', { n: num(b.footN) }) : t('Педаль {n} Н', { n: num(b.footN) }));
    this.aids.tell(b.aids);
    this.write('fluid', t('Гальмівна рідина {t} °C', { t: num(b.fluidC) }));
    this.drawOpenCard();
    this.fade = keptFade(this.fade, b, v.time - this.fadeAt);
    this.fadeAt = v.time;
    const cause = fadeOf(b, this.fade, this.fading);
    this.fading = cause !== null;
    if (cause) {
      const text = fadeText(cause, this.fade, v.lap?.braking ?? 1);
      if (this.shown.get('fade') !== text) {
        this.shown.set('fade', text);
        this.cardBody.querySelector('p')!.textContent = text;
      }
    }
    this.card.show(this.fading);
  }

  /** The discs' own cards say how hot they are now, whichever card the focus has given them. */
  private tellParts(model: CarAssembly): void {
    for (const [key, left, right] of DISC_PARTS) {
      const info = model.parts[key];
      if (!info || this.told.has(info)) continue;
      const line = (): string => (this.car && this.now ? ` <span class="brake-now" data-brake-now="${left}">${discLine(this.now, left, right)}</span>` : '');
      const live = { name: info.name, get text() { return info.text + line(); } };
      this.told.add(live);
      model.parts[key] = live;
    }
  }

  /** A disc's card that stands open keeps up with the disc. */
  private drawOpenCard(): void {
    const line = this.ctx.slots.partCard.querySelector<HTMLElement>('[data-brake-now]');
    const part = line && DISC_PARTS.find(([, left]) => String(left) === line.dataset.brakeNow);
    if (part) line.textContent = discLine(this.now!, part[1], part[2]);
  }

  private drawCold(): void {
    this.column.querySelector('.brake-cold')!.setAttribute('aria-pressed', String(this.cold));
  }

  private write(name: string, text: string): void {
    if (this.shown.get(name) === text) return;
    this.shown.set(name, text);
    this.parts.get(name)!.textContent = text;
  }
}
