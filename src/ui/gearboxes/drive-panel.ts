// The drive panel of the car mode (stage K3b; gearboxes plan, the dash): in the left panel, where the table has its
// settings. The helpers (the auto clutch, rev matching, shift hints), the road (grade and surface), the sound (where
// it is heard from, "Gearbox only" and the teeth cut straight, stage K5), the clutch's
// figures (slip, the plate's temperature, the heat of the last pull-away), the times to 100 km/h and over 400 m, the
// traction chart and the strip of the last ten seconds. Everything it shows comes from drive.snapshot() through
// DriveMeter and DriveStrip; the controls only send commands to the car on the crank.

import type { ListenPosition } from '../../audio/synth.ts';
import type { CarDrive } from '../../drivetrain/car-model.ts';
import { tractionGapS } from '../../drivetrain/control/amt.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { percentText } from '../../i18n/units.ts';
import { dashKeys } from '../../shell/key-words.ts';
import { shodShare, shoeOf, type Shoe } from '../../tyres/shoes.ts';
import { ROAD_SURFACE_IDS, type RoadSurfaceId } from '../../vehicle/surface.ts';
import type { VehicleFrame } from '../../vehicle/vehicle-frame.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import type { DynoRuns } from '../dyno/dyno-panel.ts';
import { shoeNote, shoeSelectHtml, tyresHref } from '../widgets/shoe.ts';
import { StripChart, TractionChart } from './drive-charts.ts';
import { DriveMeter, DriveStrip } from './drive-meter.ts';
import { forceNow, traction } from './traction.ts';
import type { PageLookup } from './page-scope.ts';

/** The grade slider's range, %. */
export const GRADE_MAX = 30;
/** The charts are drawn this often, s: a figure a frame would cost more than it shows. */
const DRAW_S = 0.1;

const SURFACE_NAMES: Record<RoadSurfaceId, () => string> = {
  dry: () => t('Сухий асфальт'),
  wet: () => t('Мокрий'),
  snow: () => t('Сніг'),
  ice: () => t('Лід'),
};

const fmt = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });

export interface DriveSettings {
  autoClutch: boolean;
  revMatch: boolean;
  hints: boolean;
  /** Grade, %, uphill positive. */
  gradePct: number;
  surface: RoadSurfaceId;
  /** The tyres on it: shod for the weather (SURFACE_MU), or one type. */
  tyre: Shoe;
  /** Where the sound is heard from, "Gearbox only", and the teeth cut straight (stage K5, demonstration 5). */
  listen: ListenPosition;
  gearOnly: boolean;
  spur: boolean;
  /** A box with an automated manual (GearboxRecord.amt): its actuator shifts, not the driver (stage K17b). */
  amt: boolean;
}

export const DEFAULT_DRIVE_SETTINGS: DriveSettings = {
  autoClutch: true, revMatch: false, hints: true, gradePct: 0, surface: 'dry', tyre: 'weather', listen: 'exhaust', gearOnly: false, spur: false,
  amt: false,
};

const LISTEN_IDS: readonly ListenPosition[] = ['exhaust', 'bay', 'cabin'];
const LISTEN_NAMES: Record<ListenPosition, () => string> = {
  exhaust: () => t('Біля вихлопу'),
  bay: () => t('Під капотом'),
  cabin: () => t('У салоні'),
};

/** The road under every wheel of a car modelled on tyre `mounted`, as a share of its dry friction. */
export const roadMu = ({ surface, tyre }: Pick<DriveSettings, 'surface' | 'tyre'>, mounted: TyreId): number => shodShare(tyre, surface, mounted);

/** The grade as an angle, rad: a 15 % grade rises 15 m in 100 m along the level. */
export const gradeRad = (pct: number): number => Math.atan(pct / 100);

/** The panel's content, put into its empty column (#gbx-drive, markup.ts) when the car mode loads. */
export const drivePanelHtml = (): string => `<section class="gbx-drive-block" id="gbx-drive-amt" hidden>
      <h3>${t('Керування')}</h3>
      <div class="segmented gbx-control" role="group" aria-label="${t('Керування')}" id="gbx-control-pick">
        <button type="button" data-control="manual" aria-pressed="true">${t('Педаль і важіль')}</button>
        <button type="button" data-control="amt" aria-pressed="false" id="gbx-control-amt"></button>
      </div>
      <p class="note" id="gbx-control-note"></p>
    </section>
    <section class="gbx-drive-block">
      <h3>${t('Помічники')}</h3>
      <label class="check"><input type="checkbox" id="gbx-auto-clutch" checked /> ${t('Автозчеплення')}</label>
      <p class="note" id="gbx-auto-clutch-note">${t('Вимкни його, щоб рушати самому педаллю зчеплення{clutch} і газом.', dashKeys())}</p>
      <label class="check"><input type="checkbox" id="gbx-rev-match" /> ${t('Підгазовка')}</label>
      <p class="note">${t('Під час перемикання вниз система піднімає оберти до тих, які потрібні на нижчій передачі, і зчеплення замикається без ривка.')}</p>
      <p class="note" id="gbx-rev-match-factory" hidden>${t('У цьому авто підгазовка заводська: її передбачив виробник, а вимкнути її можна в налаштуваннях авто.')}</p>
      <p class="note">${t('ABS у моделі немає: гальмо до підлоги блокує колеса, навіть якщо справжнє авто має ABS.')}</p>
      <label class="check"><input type="checkbox" id="gbx-hints" checked /> ${t('Підказки перемикання')}</label>
    </section>
    <section class="gbx-drive-block">
      <h3>${t('Дорога')}</h3>
      <label class="gbx-drive-range">
        <span>${t('Ухил')} <b id="gbx-grade-value">0 %</b></span>
        <input type="range" id="gbx-grade" min="0" max="${GRADE_MAX}" step="1" value="0" />
      </label>
      <p class="gbx-drive-label">${t('Покриття')}</p>
      <div class="segmented gbx-surface" role="group" aria-label="${t('Покриття')}" id="gbx-surface">
        ${ROAD_SURFACE_IDS.map((id) => `<button type="button" data-surface="${id}" aria-pressed="${id === 'dry'}">${SURFACE_NAMES[id]()}</button>`).join('')}
      </div>
      <label class="gbx-drive-label gbx-tyre"><span>${t('Шини')}</span> ${shoeSelectHtml('gbx-tyre')}</label>
      <p class="note"><span id="gbx-tyre-note"></span> <a id="gbx-tyre-link" href="#/" hidden>${t('Порівняти шини')}</a></p>
    </section>
    <section class="gbx-drive-block">
      <h3>${t('Звук')}</h3>
      <div class="segmented gbx-listen" role="group" aria-label="${t('Звідки слухати')}" id="gbx-listen">
        ${LISTEN_IDS.map((id) => `<button type="button" data-listen="${id}" aria-pressed="${id === 'exhaust'}">${LISTEN_NAMES[id]()}</button>`).join('')}
      </div>
      <label class="check"><input type="checkbox" id="gbx-gear-only" /> ${t('Лише коробка')}</label>
      <p class="note">${t('Двигун замовкає, і чути самі шестерні, як в електромобілі: кожна пара завиває на частоті своїх зубців, і тон росте з обертами. За звуком двигуна їх майже не чути.')}</p>
      <p class="gbx-drive-label">${t('Зубці')}</p>
      <div class="segmented gbx-teeth" role="group" aria-label="${t('Зубці')}" id="gbx-teeth">
        <button type="button" data-spur="false" aria-pressed="true">${t('Косі, як у коробці')}</button>
        <button type="button" data-spur="true" aria-pressed="false">${t('Прямі')}</button>
      </div>
      <p class="note">${t('Прямі зубці на тих самих шестернях: так звучала б коробка з прямозубими шестернями, як у гоночного авто чи на задньому ході. Змінюється лише звук.')}</p>
    </section>
    <section class="gbx-drive-block">
      <h3>${t('Зчеплення')}</h3>
      <dl class="gbx-shafts gbx-drive-figures">
        <div><dt>${t('Ковзання')}</dt><dd id="gbx-clutch-slip">0</dd></div>
        <div><dt>${t('Температура диска')}</dt><dd id="gbx-clutch-temp"></dd></div>
        <div><dt>${t('Енергія за рушання')}</dt><dd id="gbx-clutch-launch"></dd></div>
        <div><dt>${t('Усього в диск')}</dt><dd id="gbx-clutch-total"></dd></div>
      </dl>
    </section>
    <section class="gbx-drive-block">
      <h3>${t('Розгін з місця')}</h3>
      <dl class="gbx-shafts gbx-drive-figures">
        <div><dt>${t('0–100 км/год')}</dt><dd id="gbx-to100">—</dd></div>
        <div><dt>${t('0–400 м')}</dt><dd id="gbx-to400">—</dd></div>
      </dl>
    </section>
    <section class="gbx-drive-block">
      <h3>${t('Тяга')}</h3>
      <p class="note">${t('Сила на колесах залежно від швидкості: повний газ на кожній передачі, кН. Пунктир — опір руху на цьому ухилі, крапка — авто зараз.')}</p>
      <canvas class="gbx-traction" id="gbx-traction" role="img" aria-label="${t('Тяга')}"></canvas>
      <p class="note" id="gbx-traction-source"></p>
    </section>
    <section class="gbx-drive-block">
      <h3>${t('Останні 10 с')}</h3>
      <canvas class="gbx-strip" id="gbx-strip" role="img" aria-label="${t('Останні 10 с')}"></canvas>
    </section>`;

export interface DrivePanelHost {
  settings(s: DriveSettings): void;
  /** The engine's page, for the note on where the traction curve comes from. */
  engineHref(): string;
  /** The last dyno runs in the shell's store, if any. */
  runs(): DynoRuns | undefined;
}

export class DrivePanel {
  readonly meter = new DriveMeter();
  readonly strip = new DriveStrip();
  readonly settings: DriveSettings = { ...DEFAULT_DRIVE_SETTINGS };
  private readonly root: PageLookup;
  private readonly host: DrivePanelHost;
  private readonly tractionChart: TractionChart;
  private readonly stripChart: StripChart;
  private cd: CarDrive | null = null;
  /** The run and the grade the curves were built for. */
  private builtFor: { run: unknown; grade: number } = { run: undefined, grade: Number.NaN };
  private sinceDraw = DRAW_S;
  private shown = { slip: '', temp: '', launch: '', total: '', to100: '', to400: '' };

  constructor(root: PageLookup, host: DrivePanelHost) {
    this.root = root;
    this.host = host;
    this.el('gbx-drive').innerHTML = drivePanelHtml();
    this.tractionChart = new TractionChart(this.el<HTMLCanvasElement>('gbx-traction'));
    this.stripChart = new StripChart(this.el<HTMLCanvasElement>('gbx-strip'));
    const changed = (): void => host.settings({ ...this.settings });
    this.el<HTMLInputElement>('gbx-auto-clutch').addEventListener('change', (event) => {
      this.settings.autoClutch = (event.target as HTMLInputElement).checked;
      changed();
    });
    this.el<HTMLInputElement>('gbx-rev-match').addEventListener('change', (event) => {
      this.settings.revMatch = (event.target as HTMLInputElement).checked;
      changed();
    });
    this.el<HTMLInputElement>('gbx-hints').addEventListener('change', (event) => {
      this.settings.hints = (event.target as HTMLInputElement).checked;
      changed();
    });
    this.el<HTMLInputElement>('gbx-grade').addEventListener('input', (event) => {
      this.settings.gradePct = Number((event.target as HTMLInputElement).value);
      this.showSettings();
      changed();
    });
    this.el('gbx-control-pick').addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-control]');
      if (!button) return;
      this.settings.amt = button.dataset.control === 'amt';
      if (this.settings.amt) this.settings.autoClutch = true;
      this.showSettings();
      changed();
    });
    this.el('gbx-surface').addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-surface]');
      if (!button) return;
      this.settings.surface = button.dataset.surface as RoadSurfaceId;
      this.showSettings();
      changed();
    });
    this.el<HTMLSelectElement>('gbx-tyre').addEventListener('change', (event) => {
      this.settings.tyre = shoeOf((event.target as HTMLSelectElement).value);
      this.showSettings();
      changed();
    });
    this.el('gbx-listen').addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-listen]');
      if (!button) return;
      this.settings.listen = button.dataset.listen as ListenPosition;
      this.showSettings();
      changed();
    });
    this.el<HTMLInputElement>('gbx-gear-only').addEventListener('change', (event) => {
      this.settings.gearOnly = (event.target as HTMLInputElement).checked;
      changed();
    });
    this.el('gbx-teeth').addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-spur]');
      if (!button) return;
      this.settings.spur = button.dataset.spur === 'true';
      this.showSettings();
      changed();
    });
  }

  /** The road under every wheel on the tyres chosen, as shares of the dry friction of the car's own (`mounted`). */
  surfaceMu(mounted: TyreId): [number, number, number, number] {
    const mu = roadMu(this.settings, mounted);
    return [mu, mu, mu, mu];
  }

  /** Sets the controls (a demonstration changes them too) and tells the car. */
  set(patch: Partial<DriveSettings>): void {
    Object.assign(this.settings, patch);
    this.showSettings();
    this.host.settings({ ...this.settings });
  }

  /** A car on the crank: its curves, and the counters from zero. */
  enter(cd: CarDrive): void {
    this.cd = cd;
    this.el('gbx-rev-match-factory').hidden = !cd.drive.revMatch;
    const amt = cd.gearbox.amt;
    this.el('gbx-drive-amt').hidden = !amt;
    if (amt) this.el('gbx-control-amt').textContent = amt.name;
    this.meter.reset();
    this.strip.clear();
    this.builtFor = { run: undefined, grade: Number.NaN };
    this.showSettings();
    this.sinceDraw = DRAW_S;
  }

  leave(): void {
    this.cd = null;
  }

  /** The frame shown now: the counters, the figures and, a few times a second, the charts. */
  frame(f: VehicleFrame, rpm: number, dt: number, visible: boolean): void {
    const cd = this.cd;
    if (!cd) return;
    const fig = this.meter.step(f, dt);
    this.strip.step(f, rpm, dt);
    if (!visible) return;
    const s = this.shown;
    const set = (id: string, key: keyof typeof s, text: string): void => {
      if (text === s[key]) return;
      s[key] = text;
      this.el(id).textContent = text;
    };
    // An open clutch passes nothing: the engine and the input shaft turning apart is not slip that heats the disc
    // (open as car-readings.ts has it).
    set('gbx-clutch-slip', 'slip', f.clutch <= 0 ? t('розімкнене') : t('{rpm} об/хв', { rpm: fmt(Math.abs((f.clutchSlip * 30) / Math.PI)) }));
    set('gbx-clutch-temp', 'temp', t('{c} °C', { c: fmt(f.clutchC) }));
    set('gbx-clutch-launch', 'launch', t('{kj} кДж', { kj: fmt(fig.launchJ / 1000, 1) }));
    set('gbx-clutch-total', 'total', t('{kj} кДж', { kj: fmt(f.clutchJ / 1000, 1) }));
    set('gbx-to100', 'to100', fig.to100 === null ? '—' : t('{s} с', { s: fmt(fig.to100, 1) }));
    set('gbx-to400', 'to400', fig.to400 === null ? '—' : t('{s} с, {kmh} км/год', { s: fmt(fig.to400, 1), kmh: fmt(fig.kmhAt400 ?? 0) }));
    if ((this.sinceDraw += dt) < DRAW_S) return;
    this.sinceDraw = 0;
    this.buildCurves();
    this.tractionChart.draw(Math.abs(f.speed) * 3.6, forceNow(cd, f.driveNm), f.gear);
    this.stripChart.draw(this.strip);
  }

  /** The curves again when the grade or the latest dyno run changed. */
  private buildCurves(): void {
    const cd = this.cd!;
    const run = this.host.runs()?.current ?? null;
    const grade = this.settings.gradePct;
    if (run === this.builtFor.run && grade === this.builtFor.grade) return;
    this.builtFor = { run, grade };
    const tr = traction(cd, gradeRad(grade), run);
    this.tractionChart.setTraction(tr);
    this.el('gbx-traction-source').innerHTML =
      tr.source === 'dyno'
        ? t('Звідки ця крива: двигун на стенді. Момент узято з останнього заміру на сторінці двигуна.')
        : t('Момент узято з моделі двигуна. Зроби замір на стенді на <a href="{href}">сторінці двигуна</a> на повному газі, і криву буде побудовано за ним.', { href: this.host.engineHref() });
  }

  private showSettings(): void {
    const s = this.settings;
    this.el<HTMLInputElement>('gbx-auto-clutch').checked = s.autoClutch;
    const amt = this.cd?.gearbox.amt && s.amt ? this.cd.gearbox.amt : null;
    // The actuator has the clutch: no pedal to give the driver, no blip of the driver's own.
    this.el<HTMLInputElement>('gbx-auto-clutch').disabled = !!amt;
    this.el<HTMLInputElement>('gbx-rev-match').disabled = !!amt;
    for (const button of this.el('gbx-control-pick').querySelectorAll<HTMLButtonElement>('button')) button.setAttribute('aria-pressed', String((button.dataset.control === 'amt') === !!amt));
    const name = this.cd?.gearbox.amt?.name ?? '';
    this.el('gbx-control-note').textContent = amt
      ? t('{name}: педалі зчеплення немає. Привід сам скидає момент двигуна, розмикає зчеплення, перемикає передачу й знову замикає зчеплення, а нога лишається на газі. Без тяги {gap} мс на перемикання. Нижчу передачу, на якій оберти вийшли б за відсічку, привід не вмикає. У справжньому авто важіль послідовний (на себе — вгору, від себе — вниз) і є пелюстки на кермі; тут передачу вибирають тією самою кулісою.', { name, gap: fmt(tractionGapS(amt.timing) * 1000) })
      : t('Та сама коробка, але зчеплення й важіль твої; автозчеплення допомагає. Перемкни на {name}, щоб перемикав привід.', { name });
    this.el<HTMLInputElement>('gbx-rev-match').checked = s.revMatch;
    this.el<HTMLInputElement>('gbx-hints').checked = s.hints;
    this.el<HTMLInputElement>('gbx-grade').value = String(s.gradePct);
    this.el('gbx-grade-value').textContent = percentText(fmt(s.gradePct));
    for (const button of this.el('gbx-surface').querySelectorAll<HTMLButtonElement>('button')) button.setAttribute('aria-pressed', String(button.dataset.surface === s.surface));
    this.el<HTMLSelectElement>('gbx-tyre').value = s.tyre;
    this.el('gbx-tyre-note').textContent = shoeNote(s.tyre, s.surface);
    const link = this.el<HTMLAnchorElement>('gbx-tyre-link');
    const href = this.cd && tyresHref(s.tyre, s.surface, this.cd.car.id);
    link.hidden = !href;
    if (href) link.href = href;
    for (const button of this.el('gbx-listen').querySelectorAll<HTMLButtonElement>('button')) button.setAttribute('aria-pressed', String(button.dataset.listen === s.listen));
    this.el<HTMLInputElement>('gbx-gear-only').checked = s.gearOnly;
    for (const button of this.el('gbx-teeth').querySelectorAll<HTMLButtonElement>('button')) button.setAttribute('aria-pressed', String(button.dataset.spur === String(s.spur)));
  }

  private el<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.root.querySelector<T>(`#${id}`)!;
  }
}
