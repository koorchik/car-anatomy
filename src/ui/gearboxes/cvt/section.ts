// The CVT's page (stage K14): `#/gearboxes/cvt`, the Subaru Lineartronic TR580 of the Forester SJ 2.5i. The page
// replays a standing start, at full throttle or in eco at half throttle into a cruise, that the model computes ahead (src/drivetrain/cvt-runs.ts: the real
// engine on the torque converter, the variator, all-wheel drive, the tyres and the EPA road load), in slices of a few
// milliseconds between frames (a timer pump, so a slow renderer does not slow the computing), faster than it plays. The 3D turns the pulleys, moves the sheaves and runs the chain from the run's samples;
// the right panel has the mode (eco, sport, 7 steps), the chart and the variator's figures, the left the article.
// Demonstration 12 (`?demo=belt`) plays the sport run and the eco one with the caption that follows the run's phase.
//
// Time: real time or the shell's slow-down; the sound, once the ignition is on, is the engine at the run's revs and
// load, so it is always the real one (decision 8 of the gearbox plan).

import type { Drive } from '../../../audio/drive.ts';
import { carById } from '../../../data/cars.ts';
import { buildCvtDrive } from '../../../data/car-drive.ts';
import { engineFacts } from '../../../data/engines.ts';
import { GEARBOX_PAGES } from '../../../data/gearboxes.ts';
import { CVT_PAGE_CAR } from '../../../data/gearboxes/cvt.ts';
import type { GearboxPage } from '../../../drivetrain/catalogue.ts';
import type { CvtMode } from '../../../drivetrain/control/cvt.ts';
import type { CvtDrive } from '../../../drivetrain/cvt-car.ts';
import { CvtRun, type CvtSample } from '../../../drivetrain/cvt-runs.ts';
import { reductionRatio } from '../../../drivetrain/layouts/cvt.ts';
import { ratioLimits, variatorLength } from '../../../drivetrain/variator.ts';
import { buildEngine, type Engine } from '../../../engine/kinematics.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import { CVT_PARTS } from '../../../scene/gearbox/cvt-parts.ts';
import { CvtModel, type CvtFrame } from '../../../scene/gearbox/cvt-model.ts';
import { registerParts } from '../../../scene/parts-registry.ts';
import type { FreezeOptions } from '../../../shell/freeze.ts';
import type { PanelSizes, Route, Section, SectionContext, TimeCapabilities, Viewport } from '../../../shell/section.ts';
import { Tacho } from '../../widgets/tacho.ts';
import { EngineColumn } from '../engine-column.ts';
import { OWN_KEY_CONTEXTS, playbackKeys } from '../keys.ts';
import { figuresAction, gearboxSubHtml, ownPageFrame } from '../page-frame.ts';
import { demoTitle } from '../demo-card.ts';
import { cvtArticleHtml } from './article.ts';
import { chartSvg } from './chart.ts';
import { caption, cvtPhase, DEMO_MODES, ECO_CRUISE_KMH, ECO_PEDAL } from './demo.ts';
import { dashHtml, panelHtml, resultsHtml, toolsHtml } from './markup.ts';
import '../../engines/engines.css';
import '../gearboxes.css';
import '../automatic/automatic.css';
import './cvt.css';
import { pageLookup, type PageLookup } from '../page-scope.ts';

const PAGE_ID = 'cvt';
const KEY_CONTEXT = OWN_KEY_CONTEXTS.cvt;
const PHONE = 860;
const BOTH_PANELS = 1200;
/** The view from the model toward the camera: from the front left and above, so both pulleys and the chain show. */
const HOME: [number, number, number] = [-0.55, 0.75, 0.75];
const DEMO_ID = 'belt';
const FIT = 1.05;
const FIT_PHONE = 1.1;
/** The run: on the brake, then on the throttle for this long; one sample every SAMPLE_S. */
const RUN_S = 30;
const HOLD_S = 1;
const SAMPLE_S = 0.02;
/** The run is computed in slices of this much simulated time, s, for at most COMPUTE_MS of the main thread at a go. */
const COMPUTE_SLICE_S = 0.02;
const COMPUTE_MS = 8;
/** The slow-down's factors and the one the page opens with. */
const SLOWDOWN = [0.5, 0.25, 0.1] as const;
/** How long the end of the run stays before it plays again by itself, s. */
const END_PAUSE_S = 3;

const lerp = (p: number, q: number, w: number): number => p + (q - p) * w;
const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });

export class CvtSection implements Section {
  readonly id = 'gearboxes' as const;
  readonly solidLabel = t('Коробка');
  private ctx!: SectionContext;
  private root!: PageLookup;
  private page!: GearboxPage;
  private cd!: CvtDrive;
  private engine!: Engine;
  private model: CvtModel | null = null;
  private tacho!: Tacho;
  private ignition!: EngineColumn;
  /** The demonstration's words now: the caption of the run's phase. */
  private caption: { title: string; text: string } = { title: '', text: '' };
  /** The line under the page's name. */
  private sub = '';
  private away = false;
  private mode: CvtMode = 'sport';
  private run!: CvtRun;
  /** The sport run kept for the article's 0–100 once it is done. */
  private zeroTo100: number | null = null;
  /** Time shown, s from the start (negative on the brake). */
  private at = -HOLD_S;
  private endWait = 0;
  /** With reduced motion the run stands at its start until the visitor plays it. */
  private waiting = false;
  private demo = false;
  private explode = 0;
  private glow = true;
  private volume = 0.8;
  private muted = false;
  private engineOn = false;
  private homedFor: FreezeOptions | null = null;
  private low = 0;
  private high = 0;
  private chartAt = Number.NaN;
  private chartCount = 0;
  private readonly lent = new Map<HTMLElement, { text?: string; hidden?: boolean }>();
  private fitScaleBefore = 0.68;
  private toolsHBefore = '';
  private readonly shown: Record<string, string> = {};
  private pump: ReturnType<typeof setTimeout> | null = null;
  private readonly frameState: CvtFrame = { ratio: 1, primaryAngle: 0, secondaryAngle: 0, outputAngle: 0, chainTravel: 0, glow: 0 };
  /** The sample the frame shows, interpolated into this one object. */
  private readonly shownSample = {} as CvtSample;

  get drive(): Drive {
    return this.ctx.audio.drive(this.engine);
  }

  /** The run on the page, for the browser checks (window.__engine.gearbox). */
  get current(): CvtRun {
    return this.run;
  }

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    this.root = pageLookup(ctx);
    registerParts(CVT_PARTS);
    this.page = GEARBOX_PAGES.find((p) => p.id === PAGE_ID)!;
    this.cd = buildCvtDrive(CVT_PAGE_CAR);
    const limits = ratioLimits(this.cd.variator);
    const reduction = reductionRatio(this.cd.desc);
    this.low = limits.low * reduction;
    this.high = limits.high * reduction;
    this.engine = buildEngine(this.cd.engine);
    const { slots } = ctx;
    ctx.tools.add(toolsHtml());
    slots.panel.add(panelHtml());
    slots.results.add(resultsHtml());
    slots.dash.add(dashHtml());
    const drive = ctx.audio.drive(this.engine);
    drive.setEngine(this.engine);
    this.tacho = new Tacho();
    this.el('gbc-tacho').append(this.tacho.element);
    this.tacho.configure(this.engine.spec.redlineRpm);
    this.ignition = new EngineColumn(this.el('gbc-action'), {
      primary: () => void this.toggleIgnition(),
      mute: (muted) => {
        this.muted = muted;
        this.syncSound();
      },
      volume: (value) => {
        this.volume = value;
        this.muted = value === 0;
        this.syncSound();
      },
    });
    // The gas asks for the standing start again, a silent engine starting first; S and M as on every page with sound.
    ctx.keys.bind(
      KEY_CONTEXT,
      playbackKeys({
        gas: (on) => {
          if (!on) return;
          if (!this.engineOn) void this.toggleIgnition();
          this.again();
        },
        ignition: () => void this.toggleIgnition(),
        mute: () => this.ignition.toggleMute(),
      }),
    );
    this.listen();
    // The row of view tools wraps when the slow-down adds its own and in the longer language; the first-visit callout
    // and the scale bar stand above it through --tools-h, as on the other gearbox pages.
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => this.measureTools()).observe(slots.tools.parent);
    this.startRun();
    this.waiting = ctx.time.calm;
    this.showPage();
    this.present();
  }

  enter(_route: Route, from: Route | null): void {
    // The shell's 'Take apart' is the section's, for each of its pages: another page clears it.
    if (from === null) this.explode = 0;
    this.ctx.tools.explode((x) => {
      this.explode = x;
      this.model?.setExplode(x);
    });
    if (this.away) this.resume();
    // The section around the page asked for its time modes before this page was its current one.
    if (from === null) this.ctx.time.refresh();
    this.schedule();
    this.showTitle();
  }

  /** What the page says of itself in the shared TitleBlock: its name and line and its demonstration. */
  private showTitle(): void {
    if (this.away) return;
    // Two runs, sport and eco, whose words follow the run's phase (caption, demo.ts); Again plays the run from its start.
    const page = this;
    this.ctx.demos.offer([
      {
        id: DEMO_ID,
        title: demoTitle('cvt', DEMO_ID),
        get steps() {
          const at = DEMO_MODES.indexOf(page.mode);
          return DEMO_MODES.map((_, i) => (i === Math.max(0, at) ? page.caption : { title: '', text: '' }));
        },
        run: (step) => this.playDemo(step),
        close: () => {
          this.demo = false;
        },
      },
    ]);
    this.ctx.title.set({ title: t('Варіатор'), sub: this.sub, actions: [figuresAction(this.ctx.panels, BOTH_PANELS)] });
  }

  leave(): void {
    this.away = true;
    if (this.pump !== null) clearTimeout(this.pump);
    this.pump = null;
    const drive = this.drive;
    drive.lock(null);
    drive.setPedal(0);
    drive.stop();
    this.engineOn = false;
    this.ignition.show(false);
    this.ctx.keys.use([]);
    this.ctx.time.clock(null);
    this.ctx.slots.partCard.hidden = true;
    this.ctx.stage.fitScale = this.fitScaleBefore;
    this.model = null;
    for (const [el, was] of this.lent) {
      if (was.text !== undefined) el.textContent = was.text;
      if (was.hidden !== undefined) el.hidden = was.hidden;
    }
    this.lent.clear();
    const root = document.documentElement.style;
    if (this.toolsHBefore) root.setProperty('--tools-h', this.toolsHBefore);
    else root.removeProperty('--tools-h');
  }

  /** The height the row of view tools takes above the dash, for what stands over it (--tools-h). */
  private measureTools(): void {
    if (this.away) return;
    const row = this.ctx.slots.tools.parent;
    if (!row.offsetHeight) return;
    const style = getComputedStyle(row);
    const above = parseFloat(style.bottom) - parseFloat(style.getPropertyValue('--dash-h'));
    document.documentElement.style.setProperty('--tools-h', `${Math.round(row.offsetHeight + (Number.isFinite(above) ? above : 12))}px`);
  }

  layout({ width }: Viewport): PanelSizes {
    const narrow = width < 1500;
    return { right: narrow ? 340 : 380, left: narrow ? 330 : 370, dash: this.ctx.slots.dash.parent.offsetHeight, rightLabel: t('Про коробку') };
  }

  time(): TimeCapabilities {
    return { modes: ['slowdown', 'real'], slowdown: SLOWDOWN };
  }

  // ---- The page ----

  private resume(): void {
    this.away = false;
    this.drive.setEngine(this.engine);
    this.present();
  }

  private showPage(): void {
    const record = this.page.base;
    const car = carById(CVT_PAGE_CAR)!;
    const facts = engineFacts(car.engine);
    const engineName = facts?.engineCode ? facts.engineCode : this.engine.spec.example;
    const href = `#/engines/${car.engine}`;
    this.sub = gearboxSubHtml(record.name, car.name, { href, name: engineName, powerHp: facts?.powerHp ?? 0 }, (v) => num(v));
    this.el('gbc-article').innerHTML = cvtArticleHtml({
      page: this.page,
      desc: this.cd.desc,
      low: this.low,
      high: this.high,
      lengthMm: variatorLength(this.cd.variator),
      car: { name: car.name, years: car.years, finalDrive: this.cd.cvt.finalDrive.ratio, massKg: car.massKg, tyre: car.tyre.size, zeroTo100S: car.published.zeroTo100S, vmaxKmh: car.published.vmaxKmh },
      engine: { href, name: engineName, powerHp: facts?.powerHp ?? null },
      modelZeroTo100S: this.zeroTo100,
    });
    this.renderModes();
  }

  private present(): void {
    const { view, panels, stage, time } = this.ctx;
    // The shared frame names the panels: 'About the transmission' on the right, 'Performance' on the left.
    panels.frame(ownPageFrame());
    this.lend('#panel-toggle-closed', t('Про коробку'));
    this.lendHidden('#results-panel', false);
    this.lendHidden('#hint', true);
    document.title = t('{title}. Анатомія авто', { title: t('Варіатор') });
    this.fitScaleBefore = stage.fitScale;
    this.toolsHBefore = document.documentElement.style.getPropertyValue('--tools-h');
    this.measureTools();
    this.buildModel();
    this.model?.setView(view.mode);
    const small = window.innerWidth <= PHONE;
    panels.setOpen('right', !small);
    panels.setOpen('left', !small && window.innerWidth >= BOTH_PANELS);
    panels.relayout();
    time.refresh();
    this.ctx.keys.use([KEY_CONTEXT]);
    this.chartAt = Number.NaN;
    this.showTitle();
  }

  private buildModel(): void {
    const model = new CvtModel(this.cd.box, this.cd.desc, { quality: window.innerWidth <= PHONE ? 'low' : 'high' });
    this.ctx.stage.setModel(model, { home: HOME, fitScale: window.innerWidth <= PHONE ? FIT_PHONE : FIT });
    this.model = model;
    model.setView(this.ctx.view.mode);
    model.setExplode(this.explode);
    this.ctx.slots.partCard.hidden = true;
  }

  private renderModes(): void {
    for (const b of this.el('gbc-modes').querySelectorAll<HTMLButtonElement>('button')) b.setAttribute('aria-pressed', String(b.dataset.mode === this.mode));
    this.el('gbc-run-title').textContent = this.mode === 'eco' ? t('Пів газу з місця, далі рівно {kmh} км/год', { kmh: ECO_CRUISE_KMH }) : t('Повний газ з місця');
    this.el('gbc-mode-note').textContent =
      this.mode === 'eco'
        ? t('Економ, газ наполовину, а з {kmh} км/год рівна швидкість. Блок керування сам відкриває дросель і тримає найнижчі оберти, на яких двигун дає потрібну потужність. На рівній їзді ланцюг доходить до верхньої межі. На повному газу економ дає те саме, що «Спорт».', { kmh: ECO_CRUISE_KMH })
        : this.mode === 'sport'
          ? t('Спорт: на повному газу двигун тримається на обертах найбільшої потужності, а число варіатора зменшується разом зі швидкістю.')
          : t('7 ступенів: варіатор тримає сім сталих чисел і перемикає їх, як автомат. Числа наші, рівномірні між краями діапазону.');
  }

  /** A new run in the present mode; it is computed in slices from the next frame on. */
  private startRun(): void {
    this.run = new CvtRun(this.cd, { mode: this.mode, ...(this.mode === 'eco' ? { pedal: ECO_PEDAL, cruiseKmh: ECO_CRUISE_KMH } : {}), seconds: RUN_S, holdS: HOLD_S, every: SAMPLE_S });
    this.at = -HOLD_S;
    this.endWait = 0;
    this.waiting = false;
    this.chartAt = Number.NaN;
    this.chartCount = 0;
    this.schedule();
  }

  /** Computes the run on while it is not done and the page is shown, a few milliseconds at a go. */
  private schedule(): void {
    if (this.pump !== null || this.away || !this.run || this.run.done) return;
    this.pump = setTimeout(() => {
      this.pump = null;
      if (this.away) return;
      this.compute();
      this.schedule();
    }, 0);
  }

  private compute(): void {
    const run = this.run;
    const t0 = performance.now();
    while (!run.done && performance.now() - t0 < COMPUTE_MS) run.advance(COMPUTE_SLICE_S);
    if (run.done && this.mode === 'sport') this.noteZeroTo100(run.zeroTo100S);
  }

  private setMode(mode: CvtMode): void {
    if (mode === this.mode) {
      this.again();
      return;
    }
    this.mode = mode;
    this.renderModes();
    this.startRun();
  }

  private again(): void {
    this.at = -HOLD_S;
    this.endWait = 0;
    this.waiting = false;
    this.chartAt = Number.NaN;
  }

  // ---- Controls ----

  private listen(): void {
    const { view } = this.ctx;
    view.onChange((mode) => {
      if (!this.away) this.model?.setView(mode);
    });
    this.el('gbc-modes').addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-mode]');
      if (button) this.setMode(button.dataset.mode as CvtMode);
    });
    this.el('gbc-again').addEventListener('click', () => this.again());
    this.el<HTMLInputElement>('gbc-glow').addEventListener('change', (event) => {
      this.glow = (event.target as HTMLInputElement).checked;
    });
    this.el('gbc-article').addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('[data-demo]');
      if (!button) return;
      if (window.innerWidth <= PHONE) {
        this.ctx.panels.setOpen('right', false);
        this.ctx.panels.relayout();
      }
      this.ctx.demos.open(DEMO_ID);
    });
  }

  /** Plays a step of the demonstration from its start: the run in the step's mode. */
  private playDemo(step: number): void {
    const opened = !this.demo;
    this.demo = true;
    // The card's words come with the next frame's phase.
    this.caption = { title: '', text: '' };
    const mode = DEMO_MODES[step] ?? DEMO_MODES[0]!;
    if (mode !== this.mode) this.setMode(mode);
    this.again();
    // Slow enough to see the sheaves and read the caption; a visitor who has changed it keeps his own.
    if (opened) this.ctx.time.set('slowdown', 0.25);
  }

  private syncSound(): void {
    this.drive.setVolume(this.volume, this.muted);
    this.ignition.setMuted(this.muted);
  }

  private async toggleIgnition(): Promise<void> {
    const drive = this.drive;
    if (this.engineOn) {
      this.engineOn = false;
      drive.lock(null);
      drive.setPedal(0);
      drive.stop();
      this.ignition.show(false);
      return;
    }
    this.engineOn = true;
    this.ignition.show(true);
    await drive.ensureAudio();
    if (!this.engineOn) return;
    drive.start();
  }

  // ---- Frame ----

  frame(dt: number): void {
    const { stage, time } = this.ctx;
    const frozen = time.frozen;
    const run = this.run;
    if (!run.done) this.compute();
    const samples = run.samples;
    if (!samples.length) return;
    const play = frozen || this.waiting ? 0 : dt * (time.mode === 'slowdown' ? time.factor : 1);
    const last = samples[samples.length - 1]!;
    if (run.done && this.at >= last.t) {
      this.endWait += dt;
      if (this.endWait > END_PAUSE_S && !time.calm) this.again();
    } else {
      this.at = Math.min(this.at + play, last.t);
    }
    const x = this.sampleAt(this.at);
    this.draw(x);
    time.clock(Math.max(0, this.at));
    if (!frozen) this.homedFor = null;
    else if (frozen !== this.homedFor) {
      this.homedFor = frozen;
      stage.freeze({ quality: frozen.quality, orbit: frozen.orbit });
    }
  }

  private noteZeroTo100(s: number | null): void {
    if (s === null || this.zeroTo100 !== null) return;
    this.zeroTo100 = s;
    const car = carById(CVT_PAGE_CAR)!;
    const el = this.root.querySelector<HTMLElement>('#gbc-zero');
    if (el) el.textContent = t('Модель розганяється до 100 км/год за {model} с; опубліковано {published} с, але для європейського авто з іншою головною передачею.', { model: num(s, 1), published: num(car.published.zeroTo100S ?? 0, 1) });
  }

  /**
   * The sample at time `at`, the angles and the chain's travel interpolated between the two around it, written into
   * one object the page keeps (a frame allocates nothing).
   */
  private sampleAt(at: number): CvtSample {
    const samples = this.run.samples;
    const f = (at + HOLD_S) / SAMPLE_S;
    const k = Math.max(0, Math.min(samples.length - 1, Math.floor(f)));
    const a = samples[k]!;
    const b = samples[Math.min(samples.length - 1, k + 1)]!;
    const w = Math.max(0, Math.min(1, f - k));
    const x = Object.assign(this.shownSample, a);
    if (a === b || w === 0) return x;
    x.t = lerp(a.t, b.t, w);
    x.kmh = lerp(a.kmh, b.kmh, w);
    x.rpm = lerp(a.rpm, b.rpm, w);
    x.ratio = lerp(a.ratio, b.ratio, w);
    x.overall = lerp(a.overall, b.overall, w);
    x.rp = lerp(a.rp, b.rp, w);
    x.rs = lerp(a.rs, b.rs, w);
    x.primaryShift = lerp(a.primaryShift, b.primaryShift, w);
    x.secondaryShift = lerp(a.secondaryShift, b.secondaryShift, w);
    x.primaryAngle = lerp(a.primaryAngle, b.primaryAngle, w);
    x.secondaryAngle = lerp(a.secondaryAngle, b.secondaryAngle, w);
    x.outputAngle = lerp(a.outputAngle, b.outputAngle, w);
    x.chainTravel = lerp(a.chainTravel, b.chainTravel, w);
    return x;
  }

  private draw(x: CvtSample): void {
    const f = this.frameState;
    f.ratio = x.ratio;
    f.primaryAngle = x.primaryAngle;
    f.secondaryAngle = x.secondaryAngle;
    f.outputAngle = x.outputAngle;
    f.chainTravel = x.chainTravel;
    f.glow = this.glow && x.t >= 0 ? 1 : 0;
    this.model?.update(f);
    this.tacho.update(x.rpm, false);
    if (this.engineOn) {
      const drive = this.drive;
      drive.setPedal(x.t >= 0 ? x.charge : 0);
      drive.lock(Math.max(this.engine.spec.idleRpm, x.rpm));
    }
    this.set('gbc-ratio', num(x.overall, 3));
    this.set('gbc-speed', t('{kmh} км/год', { kmh: num(x.kmh) }));
    this.set('gbc-time', t('{s} с', { s: num(Math.max(0, x.t), 1) }));
    this.set('gbc-radii', t('первинний {rp} мм, вторинний {rs} мм', { rp: num(x.rp, 1), rs: num(x.rs, 1) }));
    this.set('gbc-shifts', t('первинна {p} мм, вторинна {s} мм', { p: num(x.primaryShift, 1), s: num(x.secondaryShift, 1) }));
    this.set('gbc-length', t('{mm} мм', { mm: num(x.length, 3) }));
    this.set('gbc-slip', t('{rpm} об/хв', { rpm: num(Math.max(0, x.slipRpm)) }));
    this.set('gbc-belt', t('{nm} / {cap} Н·м', { nm: num(Math.abs(x.beltNm)), cap: num(x.capacityNm) }));
    const phase = cvtPhase(this.mode, x, this.low, this.high);
    const steps = this.run.rig.load.control.spec.stepRatios;
    const c = caption(this.mode, phase, x, steps);
    this.set('gbc-note', c.title);
    if (this.demo && (c.title !== this.caption.title || c.text !== this.caption.text)) {
      this.caption = c;
      this.ctx.demos.follow(Math.max(0, DEMO_MODES.indexOf(this.mode)), c);
    }
    // The chart: redrawn when the cursor has moved a pixel or more samples have come.
    const count = this.run.samples.length;
    if (Math.abs(x.t - this.chartAt) > RUN_S / 300 || count - this.chartCount > 50 || Number.isNaN(this.chartAt)) {
      this.chartAt = x.t;
      this.chartCount = count;
      this.el('gbc-chart').innerHTML = chartSvg(this.run.samples, RUN_S, x.t);
    }
  }

  // ---- Helpers ----

  private set(id: string, text: string): void {
    if (this.shown[id] === text) return;
    this.shown[id] = text;
    this.el(id).textContent = text;
  }

  private el<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.root.querySelector<T>(`#${id}`)!;
  }

  private lend(selector: string, text: string): void {
    const el = this.ctx.slots.root.querySelector<HTMLElement>(selector);
    if (!el) return;
    const was = this.lent.get(el) ?? {};
    if (was.text === undefined) was.text = el.textContent ?? '';
    this.lent.set(el, was);
    el.textContent = text;
  }

  private lendHidden(selector: string, hidden: boolean): void {
    const el = this.ctx.slots.root.querySelector<HTMLElement>(selector);
    if (!el) return;
    const was = this.lent.get(el) ?? {};
    if (was.hidden === undefined) was.hidden = el.hidden === true;
    this.lent.set(el, was);
    el.hidden = hidden;
  }
}
