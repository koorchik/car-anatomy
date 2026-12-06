// The four-wheel-drive page (stage K16b): `#/gearboxes/awd` with the Subaru WRX STI, `#/gearboxes/awd/<car>` with the
// Toyota GR Yaris or the Toyota Land Cruiser 100.
//
// The driveline runs on the page's own thread: the scene of awd-rig.ts steps the car's AWD drive (the engine held at
// 2000 rpm in first, the clutch, the transfer case, the centre device, both axles, the halfshafts and the wheels on
// the longitudinal chassis) at 1/3000 s, as many steps a frame as the time shown asks. No sound: the driveline is what
// is shown, as on the differential page. The visitor switches the centre device, puts each wheel on asphalt, ice or
// in the air, sets a grade and, on the Land Cruiser, the range, and lets the car go; the left panel reads the model's
// figures and the limit grades the scene computes. `?demo=ice` runs demonstration 14 (demo.ts), whose last step
// moves to the Land Cruiser.
//
// The readable time slows the scene itself (fewer steps a frame), so the picture, the figures and the demonstration
// stay one motion.

import { awdCarById } from '../../../data/awd-cars.ts';
import { buildAwdDrive } from '../../../data/car-drive.ts';
import { carById } from '../../../data/cars.ts';
import { gearboxById } from '../../../data/gearboxes.ts';
import { overallRatio, type Range } from '../../../drivetrain/awd.ts';
import { AwdRig, iceLimitGrade, newAwdAngles, rangeForces, AWD_RIG_RPM, type AwdGround, type AwdReadings, type CentreMode } from '../../../drivetrain/awd-rig.ts';
import { peakTorque } from '../../../engine/torque-map.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import { AWD_PARTS } from '../../../scene/gearbox/awd-parts.ts';
import { AwdModel, type AwdFrame } from '../../../scene/gearbox/awd-model.ts';
import { registerParts } from '../../../scene/parts-registry.ts';
import type { FreezeOptions } from '../../../shell/freeze.ts';
import type { PanelSizes, Route, Section, SectionContext, TimeCapabilities, Viewport } from '../../../shell/section.ts';
import type { CarRecord } from '../../../vehicle/car.ts';
import { awdArticleHtml } from './article.ts';
import { applyAwdScene, awdDemo, awdDemoFacts, LAND_CRUISER, STI, type AwdDemoControls, type AwdDemoFacts, type AwdDemoScene, type AwdDemoStep } from './demo.ts';
import { dashHtml, panelHtml, resultsHtml, statusHtml } from './markup.ts';
import { ActionColumn } from '../../widgets/action-column.ts';
import { figuresAction, GearboxDemoMenu, ownPageFrame, ToolsHeight } from '../page-frame.ts';
import '../../engines/engines.css';
import '../gearboxes.css';
import './awd.css';
import { pageLookup, type PageLookup } from '../page-scope.ts';

const BASE_CAR = STI;
const PHONE = 860;
const BOTH_PANELS = 1200;
const DEMO_WITH_ARTICLE = 1800;
/** The driveline from the front left and above. */
const HOME: [number, number, number] = [-0.8, 0.75, -0.85];
const FIT = 0.92;
const FIT_PHONE = 0.95;
const READABLE = 0.5;
const MAX_STEP_S = 1 / 20;
const FIGURES_EVERY = 0.1;
const RPM = 30 / Math.PI;
const GROUND_ORDER: AwdGround[] = ['dry', 'ice', 'air'];

/** A live reading: a value that rounds to zero shows as 0, not as "-0,00" from a car settling back and forth. */
const num = (v: number, digits = 0): string =>
  (Number(v.toFixed(digits)) === 0 ? 0 : v).toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });

/** The car's id from the address: the base car without a variant, null for an id no AWD car has. */
export function awdCarOfRoute(route: Route): string | null {
  const id = route.path[1];
  if (id === undefined) return BASE_CAR;
  return awdCarById(id) ? id : null;
}

export class AwdSection implements Section {
  readonly id = 'gearboxes' as const;
  readonly solidLabel = t('Трансмісія');
  private ctx!: SectionContext;
  private root!: PageLookup;
  private carId = BASE_CAR;
  private car!: CarRecord;
  private rig!: AwdRig;
  private model: AwdModel | null = null;
  private facts: AwdDemoFacts | null = null;
  private away = false;
  private explode = 0;
  private readonly angles = newAwdAngles();
  private readings: AwdReadings | null = null;
  private readonly frameState: AwdFrame = {
    angles: this.angles,
    mode: 'open',
    locked: false,
    coupling: 0,
    range: 'high',
    grounds: ['dry', 'dry', 'dry', 'dry'],
    glowWheels: [0, 0, 0, 0],
    glowFront: 0,
    glowRear: 0,
  };
  private sinceFigures = Number.POSITIVE_INFINITY;
  private demo: { steps: AwdDemoStep[]; at: number } | null = null;
  private readonly demoControls: AwdDemoControls;
  private homedFor: FreezeOptions | null = null;
  private fitScaleBefore = 0.68;
  private readonly lent = new Map<HTMLElement, { text?: string; hidden?: boolean }>();
  private readonly shown: Record<string, string> = {};
  private glowWheelNm = 1;
  private glowShaftNm = 1;
  /** The menu of the page's demonstrations (the TitleBlock's 'Demonstrations: N ▾'). */
  private demoMenu!: GearboxDemoMenu;
  /** The dash's action column: 'Drive' / 'Stop' and 'From the start'. */
  private action!: ActionColumn;
  private sub = '';
  /** --tools-h for the callout and the scale bar above the row of view tools. */
  private toolsHeight!: ToolsHeight;

  constructor() {
    this.demoControls = {
      setMode: (mode, openAxles) => {
        this.rig.setMode(mode, openAxles);
        this.rig.restart();
        this.rig.go(true);
        this.syncControls();
      },
      setRange: (range) => {
        this.rig.restart();
        this.rig.setRange(range);
        this.rig.go(true);
        this.syncControls();
      },
    };
  }

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    this.root = pageLookup(ctx);
    registerParts(AWD_PARTS);
    const { slots } = ctx;
    slots.status.add(statusHtml());
    this.demoMenu = new GearboxDemoMenu(slots.status, 'gbw-demo-menu');
    slots.panel.add(panelHtml());
    slots.results.add(resultsHtml());
    slots.dash.add(dashHtml());
    this.toolsHeight = new ToolsHeight(slots.tools.parent);
    // The cars are the shell's VariantList, from the section's catalogue (catalogue.ts).
    this.action = new ActionColumn(this.el('gbw-action'), {
      primary: () => {
        this.leaveDemoForHands();
        this.rig.go(!this.rig.isGoing);
        this.syncControls();
      },
    });
    this.listen();
    this.setCar(BASE_CAR, false);
    this.present();
  }

  enter(route: Route, from: Route | null): void {
    // The shell's 'Take apart' is the section's, for each of its pages: another page clears it.
    if (from === null) this.explode = 0;
    this.ctx.tools.explode((x) => {
      this.explode = x;
      this.model?.setExplode(x);
    });
    if (this.away) {
      this.away = false;
      this.present();
    }
    const car = awdCarOfRoute(route) ?? BASE_CAR;
    const demo = route.query.demo === 'ice';
    // Compared with the page's own state rather than `from`: the demonstration writes its address with replace(), which
    // the shell does not see, so a car link clicked during it comes from a route that never had demo=ice.
    if (!demo) this.closeDemo();
    if (car !== this.carId && !this.demo && !demo) this.setCar(car, true);
    if (demo && !this.demo) this.startDemo();
    if (from === null) {
      this.ctx.time.refresh();
      this.ctx.panels.relayout();
    }
    this.showTitle();
  }

  /** What the page says of itself in the shared TitleBlock: its name, the car's driveline and its demonstration. */
  private showTitle(): void {
    if (this.away) return;
    this.demoMenu.set([{ id: 'ice', title: t('Повний привід на льоду'), run: () => this.routeDemo(true) }]);
    this.ctx.title.set({ title: t('Повний привід'), sub: this.sub, actions: [this.demoMenu.action()!, figuresAction(this.ctx.panels, BOTH_PANELS)] });
  }

  leave(): void {
    this.away = true;
    this.closeDemo();
    this.ctx.keys.use([]);
    this.demoMenu.open(false);
    this.ctx.slots.partCard.hidden = true;
    this.ctx.stage.fitScale = this.fitScaleBefore;
    this.toolsHeight.stop();
    this.model = null;
    for (const [el, was] of this.lent) {
      if (was.text !== undefined) el.textContent = was.text;
      if (was.hidden !== undefined) el.hidden = was.hidden;
    }
    this.lent.clear();
  }

  layout({ width, small }: Viewport): PanelSizes {
    const narrow = width < 1500;
    const right = narrow ? 360 : 400;
    const card = this.demo && !small ? this.el('gbw-demo').getBoundingClientRect() : null;
    // The card stands 18 px left of the article panel (gearboxes.css, .gbx-demo). The shell sets the panel's width only
    // after this call, so the card's own left edge is still where the last layout put it: measured from the panel
    // the page is being laid out with instead, the model is framed beside the card rather than beside its old place.
    const panelW = this.ctx.panels.isOpen('right') ? right : 0;
    return {
      right,
      left: narrow ? 330 : 370,
      dash: this.ctx.slots.dash.parent.offsetHeight,
      rightLabel: t('Про привід'),
      ...(card && card.width > 0 ? { cover: { right: Math.round(panelW + 18 + card.width + 8) } } : {}),
    };
  }

  time(): TimeCapabilities {
    return { modes: ['readable', 'real'] };
  }

  // ---- The car ----

  /** Builds the scene for a car: its rig, the facts of the page and, when shown, its model. */
  private setCar(id: string, build: boolean): void {
    this.carId = id;
    this.car = carById(id)!;
    this.rig = new AwdRig({ build: (o) => buildAwdDrive(id, o) });
    const ad = this.rig.ad;
    const first = ad.gears[0]!;
    this.glowWheelNm = (peakTorque(ad.map).nm * overallRatio(ad, first.name)) / 4;
    this.glowShaftNm = peakTorque(ad.map).nm * first.ratio;
    this.showPage();
    for (const k of Object.keys(this.shown)) delete this.shown[k];
    this.readings = null;
    if (build && !this.away) this.buildModel();
  }

  private demoFactsNow(): AwdDemoFacts {
    this.facts ??= awdDemoFacts(buildAwdDrive(STI), buildAwdDrive(LAND_CRUISER));
    return this.facts;
  }

  private modeName(mode: CentreMode): string {
    const coupled = this.rig.ad.awd.centre.device.kind === 'coupling';
    switch (mode) {
      case 'open':
        return coupled ? t('Муфта розімкнена') : t('Вільний');
      case 'locked':
        return t('Заблокований');
      case 'torsen':
        return t('Torsen (порівняння)');
      case 'coupling':
        return coupled ? t('Муфта (заводська)') : t('Муфта (порівняння)');
    }
  }

  private showPage(): void {
    const ad = this.rig.ad;
    const gearbox = gearboxById(ad.awd.gearbox)!;
    this.sub =
      this.carId === STI
        ? t('{car}: планетарний міжосьовий 41:59 із DCCD', { car: this.car.name })
        : this.carId === LAND_CRUISER
          ? t('{car}: роздавальна коробка зі зниженою передачею {low} і блокуванням міжосьового', { car: this.car.name, low: num(ad.awd.transfer!.low, 3) })
          : t('{car}: муфта підключення заднього моста GR-Four', { car: this.car.name });
    this.showTitle();
    const pctOr = (g: number | null) => (g === null ? null : 100 * g);
    const modes = this.rig.modes;
    this.el('gbw-article').innerHTML = awdArticleHtml({
      carId: this.carId,
      car: { name: this.car.name, years: this.car.years.replace('-', '–') },
      gearbox: { name: gearbox.name, ratios: gearbox.published.ratios, reverse: gearbox.published.reverse },
      finals: { front: ad.awd.front.finalDrive.ratio, rear: ad.awd.rear.finalDrive.ratio },
      transfer: ad.awd.transfer,
      frontShare: ad.awd.centre.frontShare,
      limits: {
        open: ad.awd.centre.device.kind === 'coupling' ? null : pctOr(iceLimitGrade(ad, 'open')),
        locked: modes.includes('locked') ? pctOr(iceLimitGrade(ad, 'locked')) : null,
        torsen: modes.includes('torsen') ? pctOr(iceLimitGrade(ad, 'torsen')) : null,
      },
      sources: [...new Set([...ad.awd.sources, ...gearbox.sources, ...this.car.sources])],
    });
    this.el('gbw-mode').innerHTML = modes.map((m) => `<button type="button" data-value="${m}" aria-pressed="false">${this.modeName(m)}</button>`).join('');
    this.el('gbw-range-col').hidden = !this.rig.hasLowRange;
    this.el('gbw-fig-range-row').hidden = !this.rig.hasLowRange;
    this.el('gbw-range-block').hidden = !this.rig.hasLowRange;
    this.el('gbw-limits').innerHTML = modes
      .map((m) => {
        const g = iceLimitGrade(ad, m);
        return `<div><dt>${this.modeName(m)}</dt><dd>${g === null ? t('до ємності муфти') : `${num(100 * g, 1)} %`}</dd></div>`;
      })
      .join('');
    this.el('gbw-limit-note').textContent =
      ad.awd.centre.device.kind === 'coupling'
        ? t('Без шестерень задня вісь отримує стільки, скільки тримає муфта, а не частку від передньої. Розімкнена муфта лишає авто передньопривідним.')
        : t('Передні шини тягнуть свій пік на льоду під навантаженням на ухилі; задня вісь отримує частку від цього за шестернями міжосьового (вільний), TBR разів більше (Torsen) або все, що тримають її шини (заблокований).');
    if (this.rig.hasLowRange) {
      const f = rangeForces(ad);
      this.el('gbw-range-forces').innerHTML = [
        [t('Пряма, {rpm} об/хв', { rpm: num(AWD_RIG_RPM) }), t('{n} Н', { n: num(f.high) })],
        [t('Знижена, {rpm} об/хв', { rpm: num(AWD_RIG_RPM) }), t('{n} Н', { n: num(f.low!) })],
        [t('У скільки разів'), num(f.low! / f.high, 3)],
      ]
        .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`)
        .join('');
    }
    this.syncControls();
  }

  private present(): void {
    const { stage, panels } = this.ctx;
    // The shared frame names the panels: 'About the drive' on the right, 'Performance' on the left.
    panels.frame(ownPageFrame(t('Про привід')));
    this.lend('#panel-toggle-closed', t('Про привід'));
    this.lendHidden('#results-panel', false);
    this.lendHidden('#hint', true);
    document.title = t('{title}. Анатомія авто', { title: t('Повний привід') });
    this.fitScaleBefore = stage.fitScale;
    this.toolsHeight.start();
    this.model = null;
    this.buildModel();
    const small = window.innerWidth <= PHONE;
    panels.setOpen('right', !small && window.innerWidth >= BOTH_PANELS);
    panels.setOpen('left', !small);
    panels.relayout();
    this.ctx.keys.use([]);
    this.sinceFigures = Number.POSITIVE_INFINITY;
  }

  private buildModel(): void {
    const phone = window.innerWidth <= PHONE;
    const model = new AwdModel(this.car, this.rig.ad.awd, { quality: phone ? 'low' : 'high' });
    this.ctx.stage.setModel(model, { home: HOME, fitScale: phone ? FIT_PHONE : FIT });
    this.model = model;
    model.setView(this.ctx.view.mode);
    model.setExplode(this.explode);
    this.ctx.slots.partCard.hidden = true;
    this.draw();
  }

  // ---- Controls ----

  private listen(): void {
    this.ctx.view.onChange((mode) => {
      if (!this.away) this.model?.setView(mode);
    });
    this.el('gbw-mode').addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-value]');
      if (!button) return;
      this.leaveDemoForHands();
      this.rig.setMode(button.dataset.value as CentreMode, false);
      this.syncControls();
    });
    this.el('gbw-range').addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-value]');
      if (!button || !this.rig.hasLowRange) return;
      this.leaveDemoForHands();
      this.rig.setRange(button.dataset.value as Range);
      this.syncControls();
    });
    this.el('gbw-dash-wheels').addEventListener('click', (event) => {
      const wheel = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-slot]');
      const preset = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-value]');
      if (!wheel && !preset) return;
      this.leaveDemoForHands();
      if (wheel) {
        const slot = Number(wheel.dataset.slot);
        const next = GROUND_ORDER[(GROUND_ORDER.indexOf(this.rig.ground(slot)) + 1) % GROUND_ORDER.length]!;
        this.rig.setGround(slot, next);
      } else {
        const set: Record<string, AwdGround[]> = { dry: ['dry', 'dry', 'dry', 'dry'], 'front-ice': ['ice', 'ice', 'dry', 'dry'], diagonal: ['air', 'dry', 'dry', 'air'] };
        set[preset!.dataset.value!]!.forEach((g, k) => this.rig.setGround(k, g));
      }
      this.syncControls();
    });
    this.el<HTMLInputElement>('gbw-grade').addEventListener('input', (event) => {
      this.leaveDemoForHands();
      this.rig.setGrade(Number((event.target as HTMLInputElement).value) / 100);
      this.syncControls();
    });
    this.el('gbw-restart').addEventListener('click', () => {
      this.rig.restart();
      if (this.demo) this.rig.go(true);
      this.syncControls();
    });
    this.el('gbw-article').addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('[data-demo]');
      if (!button) return;
      if (window.innerWidth <= PHONE) {
        this.ctx.panels.setOpen('right', false);
        this.ctx.panels.relayout();
      }
      this.routeDemo(true);
    });
    this.el('gbw-demo-close').addEventListener('click', () => this.routeDemo(false));
    this.el('gbw-demo-prev').addEventListener('click', () => this.stepDemo(-1));
    this.el('gbw-demo-next').addEventListener('click', () => this.stepDemo(1));
    this.el('gbw-demo-again').addEventListener('click', () => this.stepDemo(0));
  }

  private leaveDemoForHands(): void {
    if (this.demo) this.routeDemo(false);
  }

  private syncControls(): void {
    const press = (id: string, value: string): void => {
      for (const b of this.el(id).querySelectorAll<HTMLButtonElement>('button[data-value]')) b.setAttribute('aria-pressed', String(b.dataset.value === value));
    };
    const rig = this.rig;
    press('gbw-mode', rig.mode);
    press('gbw-range', rig.range);
    const names: Record<AwdGround, string> = { dry: t('асфальт'), ice: t('лід'), air: t('у повітрі') };
    for (let k = 0; k < 4; k++) {
      const g = rig.ground(k);
      const el = this.el(`gbw-wheel-${k}`);
      el.textContent = names[g];
      el.parentElement!.dataset.ground = g;
    }
    const grade = this.el<HTMLInputElement>('gbw-grade');
    const pct = Math.round(rig.grade * 1000) / 10;
    if (Number(grade.value) !== pct) grade.value = String(pct);
    this.el('gbw-grade-value').textContent = num(100 * rig.grade, 1);
    this.action.setLabel(rig.isGoing ? t('Стоп') : t('Їхати'), rig.isGoing);
    this.el('gbw-go').setAttribute('aria-pressed', String(rig.isGoing));
    this.sinceFigures = Number.POSITIVE_INFINITY;
  }

  // ---- Demonstration ----

  private routeDemo(on: boolean): void {
    this.ctx.router.replace({ query: { demo: on ? 'ice' : null } });
    if (on) this.startDemo();
    else this.closeDemo();
  }

  private startDemo(): void {
    this.demo = { steps: awdDemo(this.demoFactsNow()), at: 0 };
    this.el('gbw-demo').hidden = false;
    if (window.innerWidth > PHONE) {
      const { panels } = this.ctx;
      panels.setOpen('left', true);
      if (window.innerWidth < DEMO_WITH_ARTICLE) panels.setOpen('right', false);
      panels.relayout();
    }
    this.showDemoStep();
  }

  private closeDemo(): void {
    if (!this.demo) return;
    this.demo = null;
    this.el('gbw-demo').hidden = true;
    if (!this.away) this.ctx.panels.relayout();
    // The diagonal step's open axle differentials belong to the demonstration: the visitor's axles are the car's own.
    if (this.rig.openAxles) {
      this.rig.setMode(this.rig.mode, false);
      this.syncControls();
    }
  }

  private stepDemo(delta: number): void {
    const demo = this.demo;
    if (!demo) return;
    demo.steps = awdDemo(this.demoFactsNow());
    demo.at = Math.max(0, Math.min(demo.steps.length - 1, demo.at + delta));
    this.showDemoStep();
  }

  private showDemoStep(): void {
    const demo = this.demo;
    if (!demo) return;
    const step = demo.steps[demo.at]!;
    this.el('gbw-demo-count').textContent = t('{title} · {n} з {count}', { title: t('Повний привід на льоду'), n: demo.at + 1, count: demo.steps.length });
    this.el('gbw-demo-title').textContent = step.title;
    this.el('gbw-demo-text').textContent = step.text;
    this.el('gbw-demo-result').hidden = true;
    this.el<HTMLButtonElement>('gbw-demo-prev').disabled = demo.at === 0;
    this.el<HTMLButtonElement>('gbw-demo-next').disabled = demo.at === demo.steps.length - 1;
    this.applyScene(step.scene);
  }

  private applyScene(scene: AwdDemoScene): void {
    if (scene.car !== this.carId) {
      this.ctx.router.replace({ path: scene.car === BASE_CAR ? ['awd'] : ['awd', scene.car] });
      this.setCar(scene.car, true);
    }
    applyAwdScene(this.rig, scene);
    this.syncControls();
  }

  // ---- Frame ----

  frame(dt: number): void {
    const { stage, time } = this.ctx;
    const frozen = time.frozen;
    const step = frozen ? 0 : Math.min(MAX_STEP_S, dt * (time.mode === 'readable' ? READABLE : 1));
    if (step > 0) this.rig.advance(step);
    this.readings = this.rig.readings(this.readings ?? undefined);
    this.draw();
    if (!frozen) this.homedFor = null;
    else if (frozen !== this.homedFor) {
      this.homedFor = frozen;
      stage.freeze({ quality: frozen.quality, orbit: frozen.orbit });
    }
    this.sinceFigures += dt;
    if (this.sinceFigures >= FIGURES_EVERY) {
      this.sinceFigures = 0;
      this.figures();
      this.demoFrame();
    }
  }

  private draw(): void {
    if (!this.model) return;
    this.rig.angles(this.angles);
    const r = this.readings;
    const f = this.frameState;
    const dev = this.rig.ad.centre.device;
    f.mode = this.rig.mode;
    f.locked = r?.locked ?? false;
    f.coupling = dev.kind === 'coupling' && r ? r.couplingNm / dev.maxNm : 0;
    f.range = this.rig.range;
    const grounds = f.grounds as AwdGround[];
    const glow = f.glowWheels as number[];
    for (let k = 0; k < 4; k++) {
      grounds[k] = this.rig.ground(k);
      glow[k] = r ? Math.min(1, Math.abs(r.torque[k]) / this.glowWheelNm) : 0;
    }
    f.glowFront = r ? Math.min(1, Math.abs(r.frontShaftNm) / this.glowShaftNm) : 0;
    f.glowRear = r ? Math.min(1, Math.abs(r.rearShaftNm) / this.glowShaftNm) : 0;
    this.model.update(f);
  }

  private demoFrame(): void {
    const demo = this.demo;
    if (!demo) return;
    const step = demo.steps[demo.at]!;
    const result = step.result({ rig: this.readings, car: this.carId }, this.demoControls);
    const el = this.el('gbw-demo-result');
    if (result !== el.textContent) el.textContent = result;
    el.hidden = !result;
  }

  private figures(): void {
    const r = this.readings;
    if (!r) return;
    const nw = (part: string): string => `<span class="gba-nw">${part}</span>`;
    const rpm = (w: number): string => t('{rpm} об/хв', { rpm: num(Math.abs(w * RPM)) });
    this.put('gbw-fig-car', `${nw(t('{kmh} км/год', { kmh: num(r.v * 3.6, 1) }))} · ${nw(t('{a} м/с²', { a: num(r.ax, 2) }))}`, true);
    this.put('gbw-fig-front', `${nw(rpm(r.frontOmega))} · ${nw(t('{nm} Н·м', { nm: num(r.frontShaftNm) }))}`, true);
    this.put('gbw-fig-rear', `${nw(rpm(r.rearOmega))} · ${nw(t('{nm} Н·м', { nm: num(r.rearShaftNm) }))}`, true);
    const mode = this.rig.mode;
    const coupled = this.rig.ad.centre.device.kind === 'coupling';
    const centre =
      mode === 'coupling'
        ? t('муфта тримає {nm} Н·м{slip}', { nm: num(r.couplingNm), slip: r.couplingSlipping ? t(', ковзає') : '' })
        : mode === 'locked'
          ? r.locked
            ? t('заблокований: вали крутяться як один')
            : t('блокування вмикається…')
          : mode === 'torsen'
            ? t('Torsen 50:50, TBR 4')
            : coupled
              ? t('муфта розімкнена: веде лише передня вісь')
              : t('вільний: моменти валів {a}:{b}', { a: num(100 * this.rig.ad.centre.frontShare), b: num(100 * (1 - this.rig.ad.centre.frontShare)) });
    this.put('gbw-fig-centre', centre);
    if (this.rig.hasLowRange) this.put('gbw-fig-range', r.range === 'low' ? t('знижена, {k}', { k: num(this.rig.ad.awd.transfer!.low, 3) }) : t('пряма, 1,000'));
    const names = [t('ПЛ'), t('ПП'), t('ЗЛ'), t('ЗП')];
    const wheels = names
      .map((name, k) => {
        const slip = Math.abs(r.slip[k]) > 0.3 && this.rig.ground(k) !== 'air' ? [t('ковзає {v} м/с', { v: num(r.slip[k], 1) })] : [];
        const parts = [rpm(r.omega[k]), t('{nm} Н·м', { nm: num(r.torque[k]) }), t('{n} Н', { n: num(r.force[k]) }), ...slip].map(nw).join(' · ');
        return `<div><dt>${name}</dt><dd>${parts}</dd></div>`;
      })
      .join('');
    this.put('gbw-wheels', wheels, true);
    const limit = iceLimitGrade(this.rig.ad, mode);
    const frontIce = this.rig.ground(0) === 'ice' && this.rig.ground(1) === 'ice' && this.rig.ground(2) === 'dry' && this.rig.ground(3) === 'dry';
    const state = !this.rig.isGoing
      ? t('Авто стоїть на гальмах. Натисніть «Їхати».')
      : frontIce && this.rig.grade > 0 && limit !== null
        ? t('Ухил {grade} %, межа з цим міжосьовим {limit} %. Авто {state}.', {
            grade: num(100 * this.rig.grade, 1),
            limit: num(100 * limit, 1),
            state: r.v > 0.02 ? t('їде вгору') : r.v < -0.02 ? t('сповзає назад') : t('стоїть'),
          })
        : t('Їде: {kmh} км/год.', { kmh: num(r.v * 3.6, 1) });
    this.put('gbw-state', state);
  }

  // ---- Helpers ----

  private put(id: string, text: string, html = false): void {
    if (this.shown[id] === text) return;
    this.shown[id] = text;
    if (html) this.el(id).innerHTML = text;
    else this.el(id).textContent = text;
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

