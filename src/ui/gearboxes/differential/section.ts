// The differential page (stage K6b): `#/gearboxes/differential`, the BMW M3 E30's rear axle with its propshaft.
//
// The axle runs on the page's own thread: the scene of diff-rig.ts steps the car's drivetrain (engine held at
// 2000 rpm in first, the clutch, the propshaft, the final drive, the device switched in, the halfshafts and the
// wheels on the longitudinal chassis) at 1/3000 s, as many steps a frame as the time shown asks. No sound: the axle
// is what is shown, and the engine of the other gearbox pages stays off. The visitor switches the device in the case,
// puts each wheel on asphalt, ice or in the air, chooses a turn and a grade and lets the car go; the left panel reads
// the model's figures and the limit grade the scene computes. `?v=cardan` shows the Cardan bench of demonstration 17
// instead of the axle; `?demo=diff` and `?demo=cardan` run demonstrations 6 and 17 (demo.ts).
//
// The readable time slows the scene itself (fewer steps a frame), so the picture, the figures and the demonstrations
// stay one motion.

import { carById } from '../../../data/cars.ts';
import { buildCarDrive } from '../../../data/car-drive.ts';
import { driveCarById } from '../../../data/drive-cars.ts';
import type { CarDrive } from '../../../drivetrain/car-model.ts';
import { DIFF_DEVICES, DiffRig, type DiffDevice, type LimitGrade, type RigAngles, type RigReadings, type WheelGround } from '../../../drivetrain/diff-rig.ts';
import type { DriveCar } from '../../../drivetrain/drive-car.ts';
import { HELICAL_TBR_ESTIMATE } from '../../../drivetrain/final-drive.ts';
import { propshaftLayout, type PropshaftLayout } from '../../../drivetrain/propshaft-pose.ts';
import type { DifferentialDef } from '../../../drivetrain/spec.ts';
import { peakTorque } from '../../../engine/torque-map.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import { DIFF_AXLE_PARTS } from '../../../scene/gearbox/axle-parts.ts';
import { AxleModel, SIDE_TO_SPIDER } from '../../../scene/gearbox/axle-model.ts';
import { CardanBenchModel, type BenchMode } from '../../../scene/gearbox/cardan-bench-model.ts';
import { registerParts } from '../../../scene/parts-registry.ts';
import type { FreezeOptions } from '../../../shell/freeze.ts';
import type { PanelSizes, Route, Section, SectionContext, TimeCapabilities, Viewport } from '../../../shell/section.ts';
import type { CarRecord } from '../../../vehicle/car.ts';
import { DIFFERENTIAL_PAGE_CAR } from '../../../vehicle/car-systems.ts';
import { cardanChartSvg, benchSpeeds } from './cardan-chart.ts';
import { differentialArticleHtml } from './article.ts';
import { applyAxleScene, cardanDemo, DEMO_TURN_M, demoFacts, differentialDemo, type DemoControls, type DemoScene, type DemoStep, type DiffDemoFacts } from './demo.ts';
import { dashHtml, panelHtml, resultsHtml, statusHtml } from './markup.ts';
import { ActionColumn } from '../../widgets/action-column.ts';
import { figuresAction, GearboxDemoMenu, ownPageFrame, queryModeHref, ToolsHeight } from '../page-frame.ts';
import '../../engines/engines.css';
import '../gearboxes.css';
import './differential.css';
import { pageLookup, type PageLookup } from '../page-scope.ts';

const CAR_ID = DIFFERENTIAL_PAGE_CAR;
const PHONE = 860;
const BOTH_PANELS = 1200;
/** Below this width a demonstration closes the article, so the card does not cover the axle. */
const DEMO_WITH_ARTICLE = 1800;
/** The axle from the front right and above; the bench from the side, its dial toward the camera. */
const HOME_AXLE: [number, number, number] = [0.85, 0.6, -0.75];
const HOME_BENCH: [number, number, number] = [0.75, 0.3, 0.75];
const FIT = 0.9;
const FIT_PHONE = 0.92;
/** The readable time runs the scene at this share of real time. */
const READABLE = 0.5;
/** A frame steps at most this much of the scene, s: a slow frame does not make the page slower still. */
const MAX_STEP_S = 1 / 20;
/** Figures and the chart are written at most this often, s. */
const FIGURES_EVERY = 0.1;
const RPM = 30 / Math.PI;
const DEG = Math.PI / 180;

type Scene = 'axle' | 'bench';
type DemoId = 'diff' | 'cardan';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });

export class DifferentialSection implements Section {
  readonly id = 'gearboxes' as const;
  readonly solidLabel = t('Міст');
  private ctx!: SectionContext;
  private root!: PageLookup;
  private car!: CarRecord;
  private driveCar!: DriveCar;
  private rig!: DiffRig;
  private layoutProp!: PropshaftLayout;
  private limits!: Readonly<Record<DiffDevice, LimitGrade>>;
  private facts!: DiffDemoFacts;
  private axle: AxleModel | null = null;
  private bench: CardanBenchModel | null = null;
  private scene: Scene = 'axle';
  private away = false;
  private explode = 0;
  private readonly angles: RigAngles = { propFront: 0, pinion: 0, diffCase: 0, sides: [0, 0], wheels: [0, 0], roads: [0, 0] };
  private readings: RigReadings | null = null;
  private readonly glow: [number, number] = [0, 0];
  /** The axle's frame, filled in place each frame. */
  private readonly axleFrame: { angles: RigAngles; device: DiffDevice; grounds: [WheelGround, WheelGround]; glow: [number, number] } = {
    angles: this.angles,
    device: 'plate',
    grounds: ['dry', 'dry'],
    glow: this.glow,
  };
  private benchMode: BenchMode = 'single';
  private beta = 30 * DEG;
  private benchRpm = 20;
  private theta = 0;
  private sinceFigures = Number.POSITIVE_INFINITY;
  private demo: { id: DemoId; steps: DemoStep[]; at: number } | null = null;
  private readonly demoControls: DemoControls;
  private homedFor: FreezeOptions | null = null;
  private fitScaleBefore = 0.68;
  private readonly lent = new Map<HTMLElement, { text?: string; hidden?: boolean }>();
  private readonly shown: Record<string, string> = {};
  /** The torque scale of the glow: the engine's peak through first and the final drive, split in two. */
  private glowScaleNm = 1;
  /** The menu of the page's demonstrations (the TitleBlock's 'Demonstrations: N ▾'). */
  private demoMenu!: GearboxDemoMenu;
  /** The dash's action column: 'Drive' / 'Stop' and 'From the start'. */
  private action!: ActionColumn;
  private sub = '';
  /** --tools-h for the callout and the scale bar above the row of view tools. */
  private toolsHeight!: ToolsHeight;

  constructor() {
    this.demoControls = {
      setDevice: (device, preloadNm) => {
        this.rig.setDevice(device, preloadNm);
        this.rig.restart();
        this.rig.go(true);
        this.syncControls();
      },
    };
  }

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    this.root = pageLookup(ctx);
    registerParts(DIFF_AXLE_PARTS);
    this.car = carById(CAR_ID)!;
    this.driveCar = driveCarById(CAR_ID)!;
    const build = (differential: DifferentialDef): CarDrive => buildCarDrive(CAR_ID, { differential });
    this.rig = new DiffRig({ build, factory: this.driveCar.differential });
    const cd = this.rig.cd;
    this.layoutProp = propshaftLayout(this.driveCar.driveline.propshaft!.points);
    this.facts = demoFacts(cd, this.layoutProp);
    this.limits = this.facts.limits;
    this.glowScaleNm = (peakTorque(cd.map).nm * cd.gears[0]!.ratio * cd.axle.ratio) / 2;
    const { slots } = ctx;
    slots.status.add(statusHtml());
    this.demoMenu = new GearboxDemoMenu(slots.status, 'gbf-demo-menu');
    slots.panel.add(panelHtml());
    slots.results.add(resultsHtml());
    slots.dash.add(dashHtml());
    this.toolsHeight = new ToolsHeight(slots.tools.parent);
    this.action = new ActionColumn(this.el('gbf-action'), {
      primary: () => {
        this.leaveDemoForHands();
        this.rig.go(!this.rig.isGoing);
        this.syncControls();
      },
    });
    this.listen();
    this.showPage();
    this.present();
  }

  enter(route: Route, from: Route | null): void {
    // The shell's 'Take apart' is the section's, for each of its pages: another page clears it.
    if (from === null) this.explode = 0;
    if (this.away) {
      this.away = false;
      this.present();
    }
    const demo = route.query.demo === 'diff' || route.query.demo === 'cardan' ? (route.query.demo as DemoId) : null;
    const scene: Scene = route.query.v === 'cardan' ? 'bench' : 'axle';
    if (from === null || route.query.demo !== from.query.demo) {
      if (demo) this.startDemo(demo);
      else {
        this.closeDemo();
        this.setScene(scene);
      }
    } else if (!this.demo) this.setScene(scene);
    if (from === null) {
      this.ctx.time.refresh();
      // The shell laid the page out before the section knew this page was the one shown: its panel names are this page's.
      this.ctx.panels.relayout();
    }
    this.showExplode();
    this.showTitle();
  }

  /**
   * The shell's 'Take apart' takes the axle apart; the bench has nothing to take apart. The shell forgets the slider's
   * value when the page hides it, so the axle comes back from the bench assembled, as the slider will show it.
   */
  private showExplode(): void {
    if (this.away) return;
    if (this.scene === 'bench') this.explode = 0;
    this.ctx.tools.explode(
      this.scene === 'bench'
        ? null
        : (x) => {
            this.explode = x;
            this.axle?.setExplode(x);
          },
    );
  }

  /** What the page says of itself in the shared TitleBlock: its name and line, its scenes and its demonstrations. */
  private showTitle(): void {
    if (this.away) return;
    this.demoMenu.set([
      { id: 'diff', title: t('Диференціал у повороті'), run: () => this.routeDemo('diff') },
      { id: 'cardan', title: t('Кардан і ШРУС'), run: () => this.routeDemo('cardan') },
    ]);
    const route = this.ctx.router.current;
    // The scenes keep their address: the bench is ?v=cardan, as before the shared tabs.
    const modes = [
      { key: 'axle', label: t('Міст'), href: queryModeHref(route, 'v', null), current: this.scene === 'axle' },
      { key: 'bench', label: t('Кардан на стенді'), href: queryModeHref(route, 'v', 'cardan'), current: this.scene === 'bench' },
    ];
    this.ctx.title.set({ title: t('Диференціал і кардан'), sub: this.sub, modes, actions: [this.demoMenu.action()!, figuresAction(this.ctx.panels, BOTH_PANELS)] });
  }

  leave(): void {
    this.away = true;
    this.closeDemo();
    this.ctx.keys.use([]);
    this.demoMenu.open(false);
    this.ctx.slots.partCard.hidden = true;
    this.ctx.stage.fitScale = this.fitScaleBefore;
    this.toolsHeight.stop();
    this.axle = null;
    this.bench = null;
    for (const [el, was] of this.lent) {
      if (was.text !== undefined) el.textContent = was.text;
      if (was.hidden !== undefined) el.hidden = was.hidden;
    }
    this.lent.clear();
  }

  layout({ width, small }: Viewport): PanelSizes {
    const narrow = width < 1500;
    const right = narrow ? 360 : 400;
    // On a desktop the demonstration's card stands at the stage's right, over the bench's dial and the axle's wheel:
    // the model is framed beside it. On a phone it spans the stage's bottom and the stage keeps its frame.
    const card = this.demo && !small ? this.el('gbf-demo').getBoundingClientRect() : null;
    // The card stands 18 px left of the article panel (gearboxes.css, .gbx-demo). The shell sets the panel's width only
    // after this call, so the card's own left edge is still where the last layout put it: measured from the panel
    // the page is being laid out with instead, the model is framed beside the card rather than beside its old place.
    const panelW = this.ctx.panels.isOpen('right') ? right : 0;
    return {
      right,
      left: narrow ? 330 : 370,
      dash: this.ctx.slots.dash.parent.offsetHeight,
      rightLabel: t('Про міст'),
      ...(card && card.width > 0 ? { cover: { right: Math.round(panelW + 18 + card.width + 8) } } : {}),
    };
  }

  time(): TimeCapabilities {
    return { modes: ['readable', 'real'] };
  }

  // ---- The page ----

  private showPage(): void {
    const fd = this.driveCar.finalDrive;
    this.sub = t('задній міст {car}: головна передача {ratio}, пакетний самоблок', { car: this.car.name, ratio: num(fd.ratio, 2) });
    const lock = this.facts.plateLock;
    this.el('gbf-article').innerHTML = differentialArticleHtml({
      car: { name: this.car.name, years: this.car.years.replace('-', '–') },
      finalDrive: { ratio: fd.ratio, teeth: fd.teeth },
      lockPct: 100 * lock,
      helicalTbr: HELICAL_TBR_ESTIMATE,
      limits: { open: 100 * this.limits.open.grade, plate: 100 * this.limits.plate.grade, helical: 100 * this.limits.helical.grade, locked: 100 * this.limits.locked.grade },
      propAnglesDeg: [this.layoutProp.angles[0] / DEG, this.layoutProp.angles[1] / DEG],
      propSwingPct: (100 * this.facts.propSwing) / 2,
      sources: this.driveCar.sources,
    });
    const names: Record<DiffDevice, string> = { open: t('вільний'), plate: t('пакетний'), helical: t('гвинтовий'), locked: t('заблокований') };
    this.el('gbf-limits').innerHTML = DIFF_DEVICES.map((d) => `<div><dt>${names[d]}</dt><dd>${num(100 * this.limits[d].grade, 1)} %</dd></div>`).join('');
    const o = this.limits.open;
    this.el('gbf-limit-calc').textContent = t('Лід тримає {ice} Н під навантаженням колеса, кочення {roll} Н, маса {m} кг. Вільний дає обом колесам момент льоду: sin θ = (2·{ice} − {roll}) / ({m}·9,81). Самоблок дає сухому колесу TBR моментів льоду, заблокований — усе, що воно тримає.', {
      ice: num(o.iceN),
      roll: num(o.rollN),
      m: num(o.massKg),
    });
    this.el('gbf-e30-prop').textContent = t('Кути шарнірів {a}° і {b}° (за точками сцени, оцінка), вилки задньої труби в одній площині: задня труба крутиться нерівномірно на ±{swing} %, фланець моста — рівно.', {
      a: num(this.layoutProp.angles[0] / DEG, 1),
      b: num(this.layoutProp.angles[1] / DEG, 1),
      swing: num((100 * this.facts.propSwing) / 2, 2),
    });
    this.syncControls();
  }

  private present(): void {
    const { stage, panels } = this.ctx;
    // The shared frame names the panels: 'About the axle' on the right, 'Performance' on the left.
    panels.frame(ownPageFrame(t('Про міст')));
    this.lend('#panel-toggle-closed', t('Про міст'));
    this.lendHidden('#results-panel', false);
    this.lendHidden('#hint', true);
    document.title = t('{title}. Анатомія авто', { title: t('Диференціал і кардан') });
    this.fitScaleBefore = stage.fitScale;
    this.toolsHeight.start();
    this.axle = null;
    this.bench = null;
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
    if (this.scene === 'axle') {
      const model = new AxleModel(this.car, this.driveCar, { quality: phone ? 'low' : 'high' });
      this.ctx.stage.setModel(model, { home: HOME_AXLE, fitScale: phone ? FIT_PHONE : FIT });
      this.axle = model;
      this.bench = null;
      model.setView(this.ctx.view.mode);
      model.setExplode(this.explode);
      this.drawAxle();
    } else {
      const model = new CardanBenchModel();
      // Its shafts are laid out by the first update: before the stage frames it.
      model.update({ theta: this.theta, beta: this.beta, mode: this.benchMode });
      this.ctx.stage.setModel(model, { home: HOME_BENCH, fitScale: phone ? FIT_PHONE : FIT });
      this.bench = model;
      this.axle = null;
      model.setView(this.ctx.view.mode);
    }
    this.ctx.slots.partCard.hidden = true;
  }

  private setScene(scene: Scene): void {
    const changed = scene !== this.scene || (scene === 'axle' ? !this.axle : !this.bench);
    this.scene = scene;
    const bench = scene === 'bench';
    this.el('gbf-axle-figures').hidden = bench;
    this.el('gbf-bench-figures').hidden = !bench;
    for (const id of ['gbf-action', 'gbf-dash-device', 'gbf-dash-wheels', 'gbf-dash-road']) this.el(id).hidden = bench;
    for (const id of ['gbf-dash-joints', 'gbf-dash-angle']) this.el(id).hidden = !bench;
    this.el('gbf-scene-text').textContent = bench
      ? t('вхідний вал крутиться рівно; жовта стрілка — вихід, сіра — рівна')
      : t('двигун тримає 2000 об/хв на першій; пристрій, колеса й дорогу вибираєте внизу');
    for (const k of Object.keys(this.shown)) delete this.shown[k];
    this.sinceFigures = Number.POSITIVE_INFINITY;
    if (changed && !this.away) this.buildModel();
    this.showExplode();
    this.showTitle();
  }

  // ---- Controls ----

  private listen(): void {
    this.ctx.view.onChange((mode) => {
      if (this.away) return;
      this.axle?.setView(mode);
      this.bench?.setView(mode);
    });
    const choice = (id: string, apply: (value: string) => void): void => {
      this.el(id).addEventListener('click', (event) => {
        const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-value]');
        if (!button) return;
        this.leaveDemoForHands();
        apply(button.dataset.value!);
        this.syncControls();
      });
    };
    choice('gbf-device', (v) => this.rig.setDevice(v as DiffDevice));
    choice('gbf-left', (v) => this.rig.setGround(0, v as WheelGround));
    choice('gbf-right', (v) => this.rig.setGround(1, v as WheelGround));
    choice('gbf-turn', (v) => this.rig.setTurn(v === 'turn' ? DEMO_TURN_M : null));
    choice('gbf-joints', (v) => {
      this.benchMode = v as BenchMode;
      this.refitBench();
    });
    this.el<HTMLInputElement>('gbf-grade').addEventListener('input', (event) => {
      this.leaveDemoForHands();
      this.rig.setGrade(Number((event.target as HTMLInputElement).value) / 100);
      this.syncControls();
    });
    this.el<HTMLInputElement>('gbf-beta').addEventListener('input', (event) => {
      this.beta = Number((event.target as HTMLInputElement).value) * DEG;
      this.syncControls();
    });
    this.el<HTMLInputElement>('gbf-bench-rpm').addEventListener('input', (event) => {
      this.benchRpm = Number((event.target as HTMLInputElement).value);
      this.syncControls();
    });
    this.el('gbf-restart').addEventListener('click', () => {
      this.rig.restart();
      if (this.demo) this.rig.go(true);
      this.syncControls();
    });
    this.el('gbf-article').addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('[data-demo]');
      if (!button) return;
      if (window.innerWidth <= PHONE) {
        this.ctx.panels.setOpen('right', false);
        this.ctx.panels.relayout();
      }
      this.routeDemo(button.dataset.demo as DemoId);
    });
    this.el('gbf-demo-close').addEventListener('click', () => this.routeDemo(null));
    this.el('gbf-demo-prev').addEventListener('click', () => this.stepDemo(-1));
    this.el('gbf-demo-next').addEventListener('click', () => this.stepDemo(1));
    this.el('gbf-demo-again').addEventListener('click', () => this.stepDemo(0));
  }

  /** The visitor's own hands on the axle's controls: a running demonstration lets go of the scene. */
  private leaveDemoForHands(): void {
    if (this.demo && this.scene === 'axle') this.routeDemo(null);
  }

  /** Shows the controls as the scene stands. */
  private syncControls(): void {
    const press = (id: string, value: string): void => {
      for (const b of this.el(id).querySelectorAll<HTMLButtonElement>('button[data-value]')) b.setAttribute('aria-pressed', String(b.dataset.value === value));
    };
    const rig = this.rig;
    press('gbf-device', rig.device);
    press('gbf-left', rig.ground(0));
    press('gbf-right', rig.ground(1));
    press('gbf-turn', rig.turnRadius ? 'turn' : 'straight');
    press('gbf-joints', this.benchMode);
    const grade = this.el<HTMLInputElement>('gbf-grade');
    const pct = Math.round(rig.grade * 1000) / 10;
    if (Number(grade.value) !== pct) grade.value = String(pct);
    this.el('gbf-grade-value').textContent = num(100 * rig.grade, 1);
    this.action.setLabel(rig.isGoing ? t('Стоп') : t('Їхати'), rig.isGoing);
    this.el('gbf-go').setAttribute('aria-pressed', String(rig.isGoing));
    const beta = this.el<HTMLInputElement>('gbf-beta');
    const deg = Math.round(this.beta / DEG);
    if (Number(beta.value) !== deg) beta.value = String(deg);
    this.el('gbf-beta-value').textContent = String(deg);
    const rpm = this.el<HTMLInputElement>('gbf-bench-rpm');
    if (Number(rpm.value) !== this.benchRpm) rpm.value = String(this.benchRpm);
    this.el('gbf-bench-rpm-value').textContent = String(this.benchRpm);
    this.sinceFigures = Number.POSITIVE_INFINITY;
  }

  // ---- Demonstrations ----

  private routeDemo(id: DemoId | null): void {
    // Closed, a demonstration leaves the scene it showed, and the address says which (the tabs' links compare with it).
    const bench = id === 'cardan' || (id === null && this.scene === 'bench');
    this.ctx.router.replace({ query: { demo: id, v: bench ? 'cardan' : null } });
    if (id) this.startDemo(id);
    else this.closeDemo();
  }

  private startDemo(id: DemoId): void {
    this.demo = { id, steps: this.demoSteps(id), at: 0 };
    this.el('gbf-demo').hidden = false;
    // The figures are half of the demonstration and the axle the other half: the article gives way where room is short.
    if (window.innerWidth > PHONE) {
      const { panels } = this.ctx;
      panels.setOpen('left', true);
      if (window.innerWidth < DEMO_WITH_ARTICLE) panels.setOpen('right', false);
      panels.relayout();
    }
    this.showDemoStep();
  }

  private demoSteps(id: DemoId): DemoStep[] {
    return id === 'diff' ? differentialDemo(this.facts) : cardanDemo(this.facts);
  }

  private closeDemo(): void {
    if (!this.demo) return;
    this.demo = null;
    this.el('gbf-demo').hidden = true;
    if (!this.away) this.ctx.panels.relayout();
    // The wheel-in-the-air step's example preload belongs to the demonstration: the visitor's plate pack is the car's own.
    if (this.rig.preloadNm !== undefined) {
      this.rig.setDevice(this.rig.device);
      this.syncControls();
    }
  }

  private stepDemo(delta: number): void {
    const demo = this.demo;
    if (!demo) return;
    demo.steps = this.demoSteps(demo.id);
    demo.at = Math.max(0, Math.min(demo.steps.length - 1, demo.at + delta));
    this.showDemoStep();
  }

  private showDemoStep(): void {
    const demo = this.demo;
    if (!demo) return;
    const step = demo.steps[demo.at]!;
    const title = demo.id === 'diff' ? t('Диференціал у повороті') : t('Кардан і ШРУС');
    this.el('gbf-demo-count').textContent = t('{title} · {n} з {count}', { title, n: demo.at + 1, count: demo.steps.length });
    this.el('gbf-demo-title').textContent = step.title;
    this.el('gbf-demo-text').textContent = step.text;
    this.el('gbf-demo-result').hidden = true;
    this.el<HTMLButtonElement>('gbf-demo-prev').disabled = demo.at === 0;
    this.el<HTMLButtonElement>('gbf-demo-next').disabled = demo.at === demo.steps.length - 1;
    this.applyScene(step.scene);
  }

  private applyScene(scene: DemoScene): void {
    if (scene.kind === 'axle') {
      this.setScene('axle');
      applyAxleScene(this.rig, scene);
    } else {
      this.benchMode = scene.mode;
      this.beta = scene.beta;
      this.setScene('bench');
      this.refitBench();
    }
    this.syncControls();
  }

  /**
   * A second joint makes the bench half as long again: it is laid out now and framed anew, or its dial would run off
   * the stage. The camera keeps its angle.
   */
  private refitBench(): void {
    if (!this.bench || this.away) return;
    this.bench.update({ theta: this.theta, beta: this.beta, mode: this.benchMode });
    this.ctx.stage.fit(false, true);
  }

  // ---- Frame ----

  frame(dt: number): void {
    const { stage, time } = this.ctx;
    const frozen = time.frozen;
    const step = frozen ? 0 : Math.min(MAX_STEP_S, dt * (time.mode === 'readable' ? READABLE : 1));
    if (this.scene === 'axle') {
      if (step > 0) this.rig.advance(step);
      this.readings = this.rig.readings(this.readings ?? undefined);
      this.drawAxle();
    } else {
      this.theta += step * this.benchRpm * (Math.PI / 30);
      this.bench?.update({ theta: this.theta, beta: this.beta, mode: this.benchMode });
    }
    if (!frozen) this.homedFor = null;
    else if (frozen !== this.homedFor) {
      this.homedFor = frozen;
      stage.freeze({ quality: frozen.quality, orbit: frozen.orbit });
    }
    this.sinceFigures += dt;
    if (this.sinceFigures >= FIGURES_EVERY) {
      this.sinceFigures = 0;
      if (this.scene === 'axle') this.axleFigures();
      else this.benchFigures();
      // The result line is written as often as the figures: its numbers are theirs.
      this.demoFrame();
    }
  }

  private drawAxle(): void {
    if (!this.axle) return;
    this.rig.angles(this.angles);
    const r = this.readings;
    this.glow[0] = r ? Math.min(1, Math.abs(r.torque[0]) / this.glowScaleNm) : 0;
    this.glow[1] = r ? Math.min(1, Math.abs(r.torque[1]) / this.glowScaleNm) : 0;
    const f = this.axleFrame;
    f.device = this.rig.device;
    f.grounds[0] = this.rig.ground(0);
    f.grounds[1] = this.rig.ground(1);
    this.axle.update(f);
  }

  private demoFrame(): void {
    const demo = this.demo;
    if (!demo) return;
    const step = demo.steps[demo.at]!;
    const view = {
      rig: this.scene === 'axle' ? this.readings : null,
      bench: this.scene === 'bench' ? { beta: this.beta, mode: this.benchMode, theta: this.theta } : null,
    };
    const result = step.result(view, this.demoControls);
    const el = this.el('gbf-demo-result');
    if (result !== el.textContent) el.textContent = result;
    el.hidden = !result;
  }

  private axleFigures(): void {
    const r = this.readings;
    if (!r) return;
    const rpm = (w: number): string => t('{rpm} об/хв', { rpm: num(Math.abs(w * RPM)) }) + (w * RPM < -2 ? ` ${t('назад')}` : '');
    // Each figure on its own unbroken span, so a narrow panel wraps between them, not inside one.
    const nw = (part: string): string => `<span class="gbd-nw">${part}</span>`;
    const wheel = (i: 0 | 1): string =>
      [rpm(r.omega[i]), t('{nm} Н·м', { nm: num(r.torque[i]) }), t('{n} Н', { n: num(r.force[i]) }), ...(Math.abs(r.wheelSlip[i]) > 0.3 && this.rig.ground(i) !== 'air' ? [t('ковзає {v} м/с', { v: num(r.wheelSlip[i], 1) })] : [])]
        .map(nw)
        .join(' · ');
    this.put('gbf-fig-car', `${nw(t('{kmh} км/год', { kmh: num(r.v * 3.6, 1) }))} · ${nw(t('{a} м/с²', { a: num(r.ax, 2) }))}`, true);
    this.put('gbf-fig-case', rpm(r.caseOmega));
    // A spider gear on its pin turns one way or the other: no forward or backward to it.
    this.put('gbf-fig-spider', t('{rpm} об/хв', { rpm: num(Math.abs(((r.sideOmega[0] - r.sideOmega[1]) / 2) * SIDE_TO_SPIDER * RPM)) }));
    this.put('gbf-fig-left', wheel(0), true);
    this.put('gbf-fig-right', wheel(1), true);
    const dev = this.rig.device;
    const device =
      dev === 'open'
        ? t('вільний: моменти рівні')
        : dev === 'locked'
          ? t('заблокований: колеса крутяться як одне')
          : r.slipping
            ? t('{name} ковзає, передає {nm} Н·м', { name: dev === 'plate' ? t('пакет') : t('гвинтовий'), nm: num(r.lsdNm) })
            : t('{name} тримає колеса разом', { name: dev === 'plate' ? t('пакет') : t('гвинтовий') });
    this.put('gbf-fig-device', device);
    const limit = this.limits[dev].grade;
    const state = !this.rig.isGoing
      ? t('Авто стоїть на гальмах. Натисніть «Їхати».')
      : this.rig.grade > 0 && this.rig.ground(0) === 'ice' !== (this.rig.ground(1) === 'ice')
        ? t('Ухил {grade} %, межа цього пристрою {limit} %.', { grade: num(100 * this.rig.grade, 1), limit: num(100 * limit, 1) })
        : t('Їде: {kmh} км/год.', { kmh: num(r.v * 3.6, 1) });
    this.put('gbf-state', state);
  }

  private benchFigures(): void {
    this.el('gbf-chart').innerHTML = cardanChartSvg(this.benchMode, this.beta, this.theta);
    const s = benchSpeeds(this.benchMode, this.beta, this.theta);
    const ratio = t('ω вих./ω вх. = {r}', { r: num(s.output, 3) });
    this.put('gbf-ratio', ratio);
    const lo = Math.cos(this.beta);
    const note =
      this.benchMode === 'single'
        ? t('Один шарнір на {deg}°: вихід від {lo} до {hi} швидкості входу, двічі за оберт.', { deg: num(this.beta / DEG), lo: num(lo, 3), hi: num(1 / lo, 3) })
        : this.benchMode === 'double'
          ? t('Два шарніри у фазі: вихід рівний (суцільна лінія), проміжний вал смикається (пунктир).')
          : this.benchMode === 'double-90'
            ? t('Вилки під 90°: нерівномірність двох шарнірів додається.')
            : t('ШРУС: вихід рівний на будь-якому куті.');
    this.put('gbf-bench-note', note);
    this.put('gbf-bench-state', ratio);
  }

  // ---- Helpers ----

  /** Writes a figure when it changed: text, or markup the page built itself (`html`). */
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
