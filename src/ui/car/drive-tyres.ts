// The tyres of the drive (tyres plan, stage T5a). Until the visitor switches the heat on they hold the same however hot
// they are, as in every figure of the site; then the load's own heat (src/tyres/car-heat.ts) runs them, and this shows
// it: the dash's column with the four treads and pressures, and the car's tyres painted on the same scale (tyre-tint.ts).
// The panel's «Setup» holds the switch, the weather, the type and the cold pressures. The weather goes to the car under
// way as a command; another type or pressure is another build, which the drive prepares anew (`rebuild`).

import * as THREE from 'three';
import type { Drive } from '../../audio/drive.ts';
import type { BuildTyre, CarBuild } from '../../car-designer/build.ts';
import { buildTyres, onTyres } from '../../car-designer/drive-tyres.ts';
import { pressureRange, PRESSURE_STEP } from '../../car-designer/tyres.ts';
import { TYRE_NAMES, TYRE_OPTIONS } from '../../data/tyre-names.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { CarAssembly } from '../../scene/car/assembly.ts';
import { TyreTint } from '../../scene/car/tyre-tint.ts';
import { treadColour } from '../../scene/tyres/heat-colour.ts';
import type { SectionContext } from '../../shell/section.ts';
import { BarGauge, type Celsius } from '../../shared/units.ts';
import { usualPressure } from '../../tyres/refit.ts';
import { treadMarks, treadState, type TreadState } from '../../tyres/warmth.ts';
import type { VehicleFrame } from '../../vehicle/vehicle-frame.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { attackHref } from '../tyres/pages.ts';
import { AIR, TEMPERATURE } from '../tyres/state-code.ts';
import { optionsHtml } from '../widgets/options.ts';
import { AS_MADE, queryOfTyres, tyresOfQuery, type DriveTyreState } from './drive-tyre-state.ts';
import './drive-tyres.css';
import type { QueryText } from '../../shell/routes.ts';

const FORMATS = [0, 1, 2].map((d) => new Intl.NumberFormat(numberLocale, { minimumFractionDigits: d, maximumFractionDigits: d }));
const num = (v: number, digits = 0): string => FORMATS[digits]!.format(v).replace('-', '−');
const degrees = (c: number): string => t('{t} °C', { t: num(c) });

/** Real milliseconds between two drawings: a tread takes longer to change by what one can read. */
const DRAW_EVERY_MS = 200;

/** As the car stands on them, its front up: the load's order of wheels. */
const wheelNames = (): readonly string[] => [t('переднє ліве'), t('переднє праве'), t('заднє ліве'), t('заднє праве')];

const stateText = (state: TreadState): string =>
  ({
    cold: () => t('холодна'),
    working: () => t('у вікні'),
    overheated: () => t('перегріта'),
  })[state]();

const columnHtml = (): string => `<div class="brake-head"><h3>${t('Шини')}</h3><span data-tyre="share"></span></div>
    <div class="brake-wheels" role="img" data-tyre="wheels">${wheelNames().map((_, w) => `<span class="brake-wheel drive-tyre" data-tyre="${w}"><i></i><span><b></b><small></small></span></span>`).join('')}</div>
    <p class="brake-line" data-tyre="window"></p>`;

type SliderKey = 'front' | 'rear' | 'air' | 'road';

const slider = (key: SliderKey, label: string, { min, max, step }: { min: number; max: number; step: number }): string => `<div class="drive-ctl">
      <label class="drive-ctl-head" for="drive-tyre-${key}"><span>${label}</span><output id="drive-tyre-${key}-value" for="drive-tyre-${key}"></output></label>
      <input type="range" id="drive-tyre-${key}" min="${min}" max="${max}" step="${step}" />
      <p class="note" id="drive-tyre-${key}-note"></p>
    </div>`;

const panelHtml = (): string => `<div class="panel-scroll car-panel drive-tyres-panel shared-ui" id="drive-tyres-panel" data-panel-tab="settings" tabindex="0">
    <h3>${t('Шини')}</h3>
    <div class="drive-ctl">
      <label class="drive-warm"><input type="checkbox" id="drive-tyre-warm" /> ${t('Шини гріються')}</label>
      <p class="note" id="drive-tyre-warm-note"></p>
    </div>
    ${slider('air', t('Температура повітря'), AIR)}
    ${slider('road', t('Температура дороги'), TEMPERATURE)}
    <div class="drive-ctl">
      <label class="drive-ctl-head" for="drive-tyre-type"><span>${t('Тип шин')}</span></label>
      <select id="drive-tyre-type">${optionsHtml(TYRE_OPTIONS.map(({ id, name, group }) => [id, name, { group }]))}</select>
      <p class="note" id="drive-tyre-type-note"></p>
    </div>
    ${slider('front', t('Холодний тиск спереду'), { min: 0, max: 5, step: PRESSURE_STEP })}
    ${slider('rear', t('Холодний тиск ззаду'), { min: 0, max: 5, step: PRESSURE_STEP })}
    <p class="note">${t('Вікно температур, нагрів, знос і звичайний тиск оцінено для типу шин, а не виміряно на якійсь моделі.')} <a id="drive-tyre-compare" href="#/tyres">${t('Порівняти з іншими шинами')}</a></p>
    <p class="note">${t('Водій-автомат не їде на самій межі шин, тож тут вони гріються менше, ніж на колах, де авто весь час на межі.')} <a id="drive-tyre-attack" href="#/tyres" hidden>${t('На час')}</a></p>
    <button type="button" class="btn" id="drive-tyre-reset">${t('Скинути')}</button>
  </div>`;

const fromHtml = (html: string): HTMLElement => {
  const holder = document.createElement('div');
  holder.innerHTML = html;
  return holder.firstElementChild as HTMLElement;
};

/** The driver of the lap on tyres that hold less than usual, for the lap's caption; nothing while they hold it all. */
export function tyresText(holds: number): string {
  const pct = 5 * Math.round(20 * holds);
  return pct >= 100 ? '' : t('Шини зараз дають близько {pct} % звичайного зчеплення, тож водій повільніше проходить повороти й гальмує раніше.', { pct: num(pct) });
}

export class DriveTyres {
  /** The column, for the mode's dash; hidden while the tyres do not warm. */
  readonly column: HTMLElement;
  /** The panel's tab with the settings, in the page while the drive is. */
  readonly panel: HTMLElement;
  /** What the visitor set. */
  state: DriveTyreState = AS_MADE;
  private readonly ctx: SectionContext;
  private readonly drive: () => Drive | null;
  private readonly rebuild: () => void;
  private readonly changed: () => void;
  private readonly found = new Map<string, HTMLElement>();
  /** The build the visitor put on the road, and the tyres it is asked to stand on; null off the road. */
  private build: CarBuild | null = null;
  private now: Required<BuildTyre> | null = null;
  private tint: TyreTint | null = null;
  private drawn = 0;
  private readonly colour = new THREE.Color();

  /** `drive`: the drive with the car on its crank. `rebuild`: the car needs the tyres `state` now asks for. `changed`: buttonText may be another. */
  constructor(ctx: SectionContext, drive: () => Drive | null, rebuild: () => void, changed: () => void) {
    this.ctx = ctx;
    this.drive = drive;
    this.rebuild = rebuild;
    this.changed = changed;
    this.column = fromHtml(`<section class="dash-col brake-col tyre-col shared-ui" id="drive-tyres" aria-label="${t('Шини')}" hidden>${columnHtml()}</section>`);
    this.panel = fromHtml(panelHtml());
    this.$('drive-tyre-warm').addEventListener('change', (e) => this.set({ on: (e.target as HTMLInputElement).checked }));
    for (const key of ['air', 'road'] as const) {
      // The figure follows the hand; the car hears of the weather once it lets go, for other air puts cold tyres on it.
      this.$(`drive-tyre-${key}`).addEventListener('input', (e) => this.write(key, degrees(Number((e.target as HTMLInputElement).value))));
      this.$(`drive-tyre-${key}`).addEventListener('change', (e) => this.set({ [key]: Number((e.target as HTMLInputElement).value) as Celsius }));
    }
    for (const key of ['front', 'rear'] as const) {
      this.$(`drive-tyre-${key}`).addEventListener('input', (e) => this.write(key, this.barText(Number((e.target as HTMLInputElement).value))));
      this.$(`drive-tyre-${key}`).addEventListener('change', (e) => {
        const bar = BarGauge(Number((e.target as HTMLInputElement).value));
        const [front, rear] = this.now!.bar;
        this.set({ bar: key === 'front' ? [bar, rear] : [front, bar] });
      });
    }
    this.$('drive-tyre-type').addEventListener('change', (e) => {
      const id = (e.target as HTMLSelectElement).value as TyreId;
      // Each type has a usual pressure of its own.
      this.set({ id: id === this.ownType ? undefined : id, bar: undefined });
    });
    this.$('drive-tyre-reset').addEventListener('click', () => this.set({ ...AS_MADE, id: undefined, bar: undefined }));
  }

  private $<T extends HTMLElement = HTMLElement>(id: string): T {
    let el = this.found.get(id);
    if (!el) this.found.set(id, (el = this.panel.querySelector<HTMLElement>(`#${id}`)!));
    return el as T;
  }

  /** The type the build comes on. */
  private get ownType(): TyreId {
    return buildTyres(this.build!).id;
  }

  /** What an address asks for, before the car is prepared. */
  read(query: QueryText): void {
    this.state = tyresOfQuery(query, this.state);
  }

  /** The car is on the road already, and another address of the same drive opens: it follows what that one says. */
  follow(query: QueryText): void {
    this.apply(tyresOfQuery(query, this.state));
  }

  private set(change: Partial<DriveTyreState>): void {
    this.apply({ ...this.state, ...change });
  }

  private apply(next: DriveTyreState): void {
    const { state } = this;
    if (!this.build) return;
    this.state = next;
    this.now = buildTyres(onTyres(this.build, next));
    const other = next.id !== state.id || String(next.bar) !== String(state.bar);
    this.writeAddress();
    if (other) this.rebuild();
    else if (next.on !== state.on || next.air !== state.air || next.road !== state.road) this.resend();
    this.draw();
  }

  /** The build on the crank, prepared on the tyres of `state`, and the car drawn for it. */
  setCar(build: CarBuild, model: CarAssembly): void {
    this.putAway();
    this.tint = new TyreTint(model.chassisModel);
    this.build = build;
    this.now = buildTyres(onTyres(build, this.state));
    this.writeAddress();
    this.resend();
    this.draw();
  }

  putAway(): void {
    this.tint?.clear();
    this.tint = this.build = this.now = null;
    this.column.hidden = true;
  }

  /** The switch and the weather again, for a new load of the same car. */
  resend(): void {
    if (!this.now) return;
    const { on, air, road } = this.state;
    this.drive()?.loadCommand({ kind: 'vehicle', action: 'tyreHeat', on, air, road });
    this.drawn = 0;
    if (!on) this.tint?.clear();
  }

  private writeAddress(): void {
    const { router } = this.ctx;
    const { query } = router.current;
    const { t: type, y } = queryOfTyres(this.state);
    if ((query.t ?? null) !== type || (query.y ?? null) !== y) router.amend('car', { t: type, y });
  }

  private barText(v: number): string {
    const bar = t('{n} бар', { n: num(v, 1) });
    return Math.abs(v - usualPressure(this.now!.id)) < PRESSURE_STEP / 2 ? t('{bar}, звичайний', { bar }) : bar;
  }

  private write(key: SliderKey, text: string): void {
    this.$(`drive-tyre-${key}-value`).textContent = text;
  }

  /** The settings, and the column's own words, which only they change. */
  private draw(): void {
    const { on, air, road } = this.state;
    const { id, bar } = this.now!;
    this.column.hidden = !on;
    this.$<HTMLInputElement>('drive-tyre-warm').checked = on;
    this.$('drive-tyre-warm-note').textContent = on
      ? t('Ковзання гріє гуму, а від її температури залежать зчеплення, тиск і знос. Колеса пофарбовано за температурою протектора.')
      : t('Зараз шина тримає однаково, холодна вона чи гаряча: так сайт рахує всі цифри авто. Увімкни, і авто дістане холодні нові шини.');
    for (const [key, value] of [['air', air], ['road', road]] as const) {
      const input = this.$<HTMLInputElement>(`drive-tyre-${key}`);
      input.value = String(value);
      input.disabled = !on;
      this.write(key, degrees(value));
    }
    this.$('drive-tyre-air-note').textContent = on ? t('За іншої температури повітря авто знову стає на холодні нові шини, а їхній холодний тиск виставлено саме за неї.') : t('Діє, коли ввімкнено «Шини гріються».');
    this.$('drive-tyre-road-note').textContent = on ? t('Температуру дороги можна міняти на ходу: шини лишаються такими теплими, як були.') : t('Діє, коли ввімкнено «Шини гріються».');
    this.$<HTMLSelectElement>('drive-tyre-type').value = id;
    this.$('drive-tyre-type-note').textContent = id === this.ownType
      ? t('На таких шинах авто сюди й приїхало. Зміни тип або тиск, і все рахуватиметься заново, а авто повернеться на старт.')
      : t('Авто приїхало сюди на інших шинах: {name}. Цифри на панелі пораховано вже для нових.', { name: TYRE_NAMES[this.ownType] });
    this.$<HTMLAnchorElement>('drive-tyre-compare').href = this.ctx.router.href({ section: 'tyres', page: 'compare', path: [], query: { t: id, car: this.build!.donor } });
    const attack = attackHref(id, this.build!.donor);
    const link = this.$<HTMLAnchorElement>('drive-tyre-attack');
    link.hidden = !attack;
    if (attack) link.href = attack;
    const range = pressureRange(id);
    (['front', 'rear'] as const).forEach((key, axle) => {
      const input = this.$<HTMLInputElement>(`drive-tyre-${key}`);
      input.min = String(range.min);
      input.max = String(range.max);
      input.value = String(bar[axle]);
      this.write(key, this.barText(bar[axle]!));
    });
    const { from, to } = treadMarks(id);
    this.part('window').textContent = t('Робоче вікно {from}–{to} °C', { from: num(from), to: num(to) });
    this.changed();
  }

  private part(name: string): HTMLElement {
    let el = this.found.get(name);
    if (!el) this.found.set(name, (el = this.column.querySelector<HTMLElement>(`[data-tyre="${name}"]`)!));
    return el;
  }

  /** The car's tyres show how warm they are. */
  get painted(): boolean {
    return this.tint !== null && this.state.on;
  }

  /** The words of the drive card's button into this panel. */
  get buttonText(): string {
    const name = TYRE_NAMES[this.now?.id ?? 'street'];
    return this.state.on ? t('Шини: {name}, гріються', { name }) : t('Шини: {name}', { name });
  }

  frame({ tyres }: VehicleFrame): void {
    // Just switched, the load may not have heard of it yet.
    if (!this.now || !this.state.on || !tyres?.on) return;
    const real = performance.now();
    if (real - this.drawn < DRAW_EVERY_MS) return;
    this.drawn = real;
    const { id } = this.now;
    this.tint?.show(id, tyres.tread);
    let said = '';
    let share = 0;
    const names = wheelNames();
    for (let w = 0; w < names.length; w++) {
      const tread = tyres.tread[w]! as Celsius;
      const temp = degrees(tread);
      const bar = t('{n} бар', { n: num(tyres.pressure[w]!, 2) });
      const words = `${names[w]!}: ${temp}, ${bar}, ${stateText(treadState(id, tread))}`;
      said += `${said && '; '}${words}`;
      share += tyres.share[w]! / names.length;
      const el = this.part(String(w));
      if (el.title === words) continue;
      el.title = words;
      el.querySelector('b')!.textContent = temp;
      el.querySelector('small')!.textContent = bar;
      el.querySelector('i')!.style.background = `#${treadColour(id, tread, this.colour).getHexString()}`;
    }
    this.part('wheels').setAttribute('aria-label', said);
    const holds = t('зчеплення {pct} %', { pct: num(100 * share) });
    const el = this.part('share');
    if (el.textContent !== holds) el.textContent = holds;
  }
}
