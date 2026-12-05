// The power-split hybrid's page (stage K15b): `#/gearboxes/power-split`, the Toyota P410 of the Prius 3.
//
// On the table the box has two free motions, so two things turn it: the car's speed from a slider and the engine, which
// the visitor starts and revs on the shared Drive's free path (stopped, it stands). MG1, the ring and MG2 follow the
// sets' equation (power-split-view.ts), and the nomogram in the left panel shows the three points of each set on one
// line. In the car (`?m=drive`) the Prius stands on the crank (HybridLoad, stage K15a): the ignition switches the
// system on, the pedal and the brake are the driver's, and the control decides when MG1 starts the engine and what
// speed it holds; the dash and the nomogram read the load's readings. Demonstration 13 (`?demo=split`, demo.ts) drives
// the car itself, step by step.
//
// The 3D turns every member by its row of P times the engine's and the output's angles, which move on at the shown
// speeds; in the readable time both speeds are slowed by one factor, so the picture stays a true motion of the box
// while the sound and the figures stay real.

import type { Drive } from '../../../audio/drive.ts';
import { buildPowerSplitDrive } from '../../../data/car-drive.ts';
import { engineFacts } from '../../../data/engines.ts';
import { GEARBOX_PAGES } from '../../../data/gearboxes.ts';
import type { GearboxPage } from '../../../drivetrain/catalogue.ts';
import type { PowerSplitDesc } from '../../../drivetrain/layouts/power-split.ts';
import { hybridLoadSpec, type PowerSplitDrive } from '../../../drivetrain/power-split-car.ts';
import { mg1StillKmh, outputOfRoad, readableScale, SplitAngles } from '../../../drivetrain/power-split-view.ts';
import type { Gearbox } from '../../../drivetrain/topology.ts';
import { buildEngine, type Engine } from '../../../engine/kinematics.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import { POWER_SPLIT_PARTS } from '../../../scene/gearbox/power-split-parts.ts';
import { PowerSplitModel } from '../../../scene/gearbox/power-split-model.ts';
import { registerParts } from '../../../scene/parts-registry.ts';
import type { FreezeOptions } from '../../../shell/freeze.ts';
import type { PanelSizes, Route, Section, SectionContext, TimeCapabilities, Viewport } from '../../../shell/section.ts';
import { readableDegreesPerSecond } from '../../../shell/time.ts';
import { drivenTyreRadiusM } from '../../../vehicle/car.ts';
import type { HybridLoadSpec, HybridReadings } from '../../../vehicle/hybrid-load.ts';
import { Ignition } from '../../widgets/ignition.ts';
import { Pedal } from '../../widgets/pedal.ts';
import { Tacho } from '../../widgets/tacho.ts';
import { gearboxKeys } from '../keys.ts';
import { SVG_SOUND_OFF, SVG_SOUND_ON } from '../markup.ts';
import { powerSplitArticleHtml } from './article.ts';
import { powerSplitDemo, type SplitControls, type SplitDemoStep, type SplitView } from './demo.ts';
import { dashHtml, panelHtml, resultsHtml, statusHtml, titleHtml, toolsHtml } from './markup.ts';
import { powerSplitNomogramSvg } from './nomogram-svg.ts';
import '../../engines/engines.css';
import '../gearboxes.css';
import '../automatic/automatic.css';
import './power-split.css';
import { pageLookup, type PageLookup } from '../page-scope.ts';

const PAGE_ID = 'power-split';
const CAR_ID = 'toyota-prius-xw30';
const KEY_CONTEXT = 'gearboxes/power-split';
const PHONE = 860;
const BOTH_PANELS = 1200;
/** The view from the model toward the camera: from the front right and above, the axis across the picture. */
const HOME: [number, number, number] = [1, 0.5, 0.45];
const FIT = 0.95;
const FIT_PHONE = 0.9;
const DEMO_ID = 'split';
const RPM = 30 / Math.PI;
/** The brake key eases the pedal toward this far, of floored, at these rates, 1/s (as on the manual car). */
const KEY_BRAKE = 0.6;
const KEY_RATE_ON = 5;
const KEY_RATE_OFF = 12;
/** The nomogram is drawn at most this often, s. */
const NOMOGRAM_EVERY = 0.1;

type Mode = 'table' | 'drive';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });

export class PowerSplitSection implements Section {
  readonly id = 'gearboxes' as const;
  readonly solidLabel = t('Коробка');
  private ctx!: SectionContext;
  private root!: PageLookup;
  private page!: GearboxPage;
  private desc!: PowerSplitDesc;
  private pd!: PowerSplitDrive;
  private box!: Gearbox;
  private spec!: HybridLoadSpec;
  private engine!: Engine;
  private radius = 0.3;
  /** The engine's most torque, N·m, the scale of its arrow on the nomogram. */
  private engineMaxNm = 1;
  private angles!: SplitAngles;
  private model: PowerSplitModel | null = null;
  private tacho!: Tacho;
  private pedal!: Pedal;
  private ignition!: Ignition;
  private mode: Mode = 'table';
  private away = false;
  private starting = false;
  /** The car is on the crank with its system on (the car mode's ignition). */
  private ready = false;
  private tableKmh = 30;
  private explode = 0;
  private glow = true;
  private volume = 0.8;
  private muted = false;
  private homedFor: FreezeOptions | null = null;
  private latest: { load: HybridReadings; engineNm: number } | null = null;
  private brakePointer = 0;
  private brakeKey = false;
  private brakeKeyValue = 0;
  private brakeSent = -1;
  /** The visitor's gas pedal, 0–1, resent to every fresh car: a pedal held while the system comes on is not lost. */
  private pedalValue = 0;
  private demo: { steps: SplitDemoStep[]; at: number; done: boolean } | null = null;
  private readonly demoControls: SplitControls;
  private readonly demoView: SplitView = { engineRpm: 0, running: false, speed: 0, mg1Rpm: 0, mg2Rpm: 0, ringRpm: 0 };
  private sinceNomogram = Number.POSITIVE_INFINITY;
  private readonly meshPower: number[] = [];
  /** The motors' and the engine's torques of the latest reading, N·m: one object, filled each frame. */
  private readonly torqueNow = { mg1: 0, engine: 0, mg2: 0 };
  private readonly lent = new Map<HTMLElement, { text?: string; hidden?: boolean }>();
  private fitScaleBefore = 0.68;
  private toolsHBefore = '';
  private readonly shown: Record<string, string> = {};

  constructor() {
    this.demoControls = {
      pedal: (value) => this.drive.loadCommand({ kind: 'hybrid', action: 'pedal', value }),
      brake: (value) => this.drive.loadCommand({ kind: 'hybrid', action: 'brake', value }),
      hold: (rpm) => this.drive.loadCommand({ kind: 'hybrid', action: 'hold', rpm, share: 0.85 }),
      reset: () => this.putCar(),
    };
  }

  get drive(): Drive {
    return this.ctx.audio.drive(this.engine);
  }

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    this.root = pageLookup(ctx);
    registerParts(POWER_SPLIT_PARTS);
    this.page = GEARBOX_PAGES.find((p) => p.id === PAGE_ID)!;
    if (this.page.base.layout.kind !== 'power-split') throw new Error(`${PAGE_ID}: not a power-split box`);
    this.desc = this.page.base.layout.desc;
    this.pd = buildPowerSplitDrive(CAR_ID);
    this.box = this.pd.box;
    this.spec = hybridLoadSpec(this.pd);
    this.radius = drivenTyreRadiusM(this.pd.car);
    this.angles = new SplitAngles(this.box);
    this.meshPower.length = this.box.meshes.length;
    this.meshPower.fill(0);
    this.engine = buildEngine(this.pd.engine);
    this.engineMaxNm = Math.max(...this.pd.map.wotNm);
    const { slots } = ctx;
    slots.title.add(titleHtml());
    slots.tools.add(toolsHtml());
    slots.status.add(statusHtml());
    slots.panel.add(panelHtml());
    slots.results.add(resultsHtml());
    slots.dash.add(dashHtml());
    const drive = ctx.audio.drive(this.engine);
    drive.setEngine(this.engine);
    this.tacho = new Tacho();
    this.el('gbp-tacho').append(this.tacho.element);
    this.tacho.configure(this.engine.spec.redlineRpm);
    this.pedal = new Pedal(this.el('gbp-pedal-col'), { setThrottle: (value) => this.setPedal(value), press: () => void this.pressThrottle() });
    this.ignition = new Ignition(this.el('gbp-control'), () => void this.toggleIgnition());
    this.listen();
    const keys = gearboxKeys({
      gas: (on) => this.pedal.holdKey(on),
      ignition: () => void this.toggleIgnition(),
      mute: () => {
        this.muted = !this.muted;
        this.syncSound();
      },
      gear: () => {},
      brake: (on) => (this.brakeKey = on),
      clutch: () => {},
    });
    // The gas, the start and the mute as on every table; the brake on B (the drive's own binding).
    ctx.keys.bind(KEY_CONTEXT, [...keys.gearboxes, ...keys.drive.filter((k) => k.codes.includes('KeyB'))]);
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => this.measureTools()).observe(slots.tools.parent);
    this.showPage();
    this.present();
    this.showMode();
  }

  enter(route: Route, from: Route | null): void {
    if (this.away) this.resume();
    const demo = route.query.demo === DEMO_ID;
    const mode: Mode = route.query.m === 'drive' || demo ? 'drive' : 'table';
    if (mode !== this.mode) this.setMode(mode);
    if (from === null || route.query.demo !== from.query.demo) {
      if (demo) this.startDemo();
      else if (this.demo) this.closeDemo();
    }
    // The shell asked for the time modes before this page was the one shown (its chunk came later): it offers its own.
    if (from === null) this.ctx.time.refresh();
  }

  leave(): void {
    this.away = true;
    this.closeDemo();
    this.pedal.reset();
    this.takeCarOff();
    const drive = this.drive;
    drive.lock(null);
    drive.stop();
    this.ctx.keys.use([]);
    this.ctx.slots.partCard.hidden = true;
    this.ctx.stage.fitScale = this.fitScaleBefore;
    this.model = null;
    for (const [el, was] of this.lent) {
      if (was.text !== undefined) el.textContent = was.text;
      if (was.hidden !== undefined) el.hidden = was.hidden;
    }
    this.lent.clear();
    document.body.classList.remove('gbp-car');
    const root = document.documentElement.style;
    if (this.toolsHBefore) root.setProperty('--tools-h', this.toolsHBefore);
    else root.removeProperty('--tools-h');
  }

  private resume(): void {
    this.away = false;
    this.drive.setEngine(this.engine);
    this.present();
    this.showMode();
  }

  layout({ width }: Viewport): PanelSizes {
    const narrow = width < 1500;
    return { right: narrow ? 360 : 400, left: narrow ? 330 : 370, dash: this.ctx.slots.dash.parent.offsetHeight, rightLabel: t('Про коробку') };
  }

  time(): TimeCapabilities {
    return { modes: ['readable', 'real'] };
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

  // ---- The page ----

  private showPage(): void {
    const record = this.page.base;
    const facts = engineFacts(this.pd.car.engine);
    const engineName = facts?.engineCode ? facts.engineCode : this.engine.spec.example;
    const href = `#/engines/${this.pd.car.engine}`;
    const carName = `${this.pd.car.name} (XW30)`;
    this.el('gbp-title').textContent = t('Гібрид із розподілом потужності');
    this.el('gbp-sub').innerHTML = t('{gearbox} · на авто {car} · {engine}', {
      gearbox: record.name,
      car: carName,
      engine: `<a href="${href}">${t('двигун {name}, {hp} к.с.', { name: engineName, hp: num(facts?.powerHp ?? 0) })}</a>`,
    });
    const kin = this.pd.kin;
    this.el('gbp-article').innerHTML = powerSplitArticleHtml({
      page: this.page,
      desc: this.desc,
      ringToDiff: kin.ring,
      mg2Reduction: Math.abs(kin.mg2 / kin.ring),
      stillKmh: [mg1StillKmh(kin, 1000, this.radius), mg1StillKmh(kin, 2000, this.radius)],
      battery: this.pd.hybrid.battery,
      systemKw: this.pd.hybrid.control.systemKw,
      evMaxKmh: this.pd.hybrid.control.evMaxKmh,
      car: { name: carName, years: this.pd.car.years.replace('-', '–') },
      engine: { href, name: engineName, powerHp: facts?.powerHp ?? null },
    });
    (this.el('gbp-speed') as HTMLInputElement).value = String(this.tableKmh);
    this.el('gbp-speed-value').textContent = String(this.tableKmh);
  }

  private present(): void {
    const { view, panels, stage } = this.ctx;
    this.lend('#results-open', t('Номограма'));
    this.lend('.results-head h2', t('Номограма'));
    this.lend('#panel-toggle-closed', t('Про коробку'));
    this.lendHidden('#results-panel', false);
    this.lendHidden('#hint', true);
    this.ctx.slots.panelTitle.textContent = t('Про коробку');
    document.title = t('{title}. Анатомія авто', { title: t('Гібрид із розподілом потужності') });
    this.fitScaleBefore = stage.fitScale;
    this.toolsHBefore = document.documentElement.style.getPropertyValue('--tools-h');
    this.measureTools();
    this.buildModel();
    this.model?.setView(view.mode);
    const small = window.innerWidth <= PHONE;
    panels.setOpen('right', !small && window.innerWidth >= BOTH_PANELS);
    panels.setOpen('left', !small);
    panels.relayout();
    this.ctx.keys.use([KEY_CONTEXT]);
    this.sinceNomogram = Number.POSITIVE_INFINITY;
  }

  private buildModel(): void {
    const model = new PowerSplitModel(this.box, { quality: window.innerWidth <= PHONE ? 'low' : 'high' });
    this.ctx.stage.setModel(model, { home: HOME, fitScale: window.innerWidth <= PHONE ? FIT_PHONE : FIT });
    this.model = model;
    model.setView(this.ctx.view.mode);
    model.setExplode(this.explode);
    this.ctx.slots.partCard.hidden = true;
  }

  // ---- Modes ----

  private routeMode(mode: Mode): void {
    this.ctx.router.replace({ query: { m: mode === 'drive' ? 'drive' : null, demo: null } });
    this.closeDemo();
    this.setMode(mode);
  }

  private setMode(mode: Mode): void {
    if (mode === this.mode) return;
    const drive = this.drive;
    this.pedal.reset();
    drive.setPedal(0);
    if (mode === 'drive') {
      // The free engine of the table stops; the car comes on the crank when the visitor switches its system on.
      drive.stop();
      this.ignition.show(false);
    } else {
      this.closeDemo();
      this.takeCarOff();
    }
    // The car's speed is its own: the readable time slows only the picture, so both times are offered in both modes.
    this.mode = mode;
    this.showMode();
  }

  private showMode(): void {
    const car = this.mode === 'drive';
    for (const b of this.el('gbp-modes').querySelectorAll<HTMLButtonElement>('button')) b.setAttribute('aria-pressed', String(b.dataset.mode === this.mode));
    this.el('gbp-mode-text').textContent = car
      ? t('керування саме вирішує, коли MG1 запустить двигун і на яких обертах його тримати')
      : t('швидкість авто задає повзунок, двигун крутить водило, MG1 крутиться так, як велить ряд');
    this.el('gbp-speed-tool').hidden = car;
    this.el('gbp-kmh-row').hidden = !car;
    this.el('gbp-brake').hidden = !car;
    this.el('gbp-battery-row').hidden = !car;
    this.el('gbp-fig-battery-row').hidden = !car;
    this.el<HTMLButtonElement>('gbp-demo-open').hidden = false;
    document.body.classList.toggle('gbp-car', car);
    this.showIgnition();
    for (const k of Object.keys(this.shown)) delete this.shown[k];
    this.sinceNomogram = Number.POSITIVE_INFINITY;
  }

  private showIgnition(): void {
    if (this.mode === 'drive') {
      this.ignition.show(this.ready);
      this.el('gbp-control').querySelector<HTMLElement>('#ignition')!.textContent = this.ready ? t('Вимкнути систему') : t('Увімкнути систему');
      return;
    }
    // Back on the table the button starts the engine again: its own words, not the car's system.
    const snap = this.ctx.audio.snapshot;
    this.ignition.show(snap !== null && (snap.state === 'running' || snap.state === 'cranking'));
  }

  /** A fresh car on the crank, standing, its engine stopped; the old one's engine runs down under the new car's MG1. */
  private putCar(): void {
    const drive = this.drive;
    drive.setTorqueMap(this.pd.map);
    drive.setLoad(this.spec);
    this.brakeSent = -1;
    this.latest = null;
    if (!(this.demo && !this.demo.done) && this.pedalValue > 0) drive.loadCommand({ kind: 'hybrid', action: 'pedal', value: this.pedalValue });
  }

  private takeCarOff(): void {
    if (!this.ready) return;
    this.ready = false;
    const drive = this.drive;
    drive.setLoad(null);
    drive.setTorqueMap(null);
    drive.stop();
    this.latest = null;
    this.showIgnition();
  }

  // ---- Controls ----

  private listen(): void {
    const { view } = this.ctx;
    view.onChange((mode) => {
      if (!this.away) this.model?.setView(mode);
    });
    this.el('gbp-modes').addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-mode]');
      if (button) this.routeMode(button.dataset.mode as Mode);
    });
    this.el<HTMLInputElement>('gbp-speed').addEventListener('input', (event) => {
      this.tableKmh = Number((event.target as HTMLInputElement).value);
      this.el('gbp-speed-value').textContent = String(this.tableKmh);
    });
    this.el<HTMLInputElement>('gbp-explode').addEventListener('input', (event) => {
      this.explode = Number((event.target as HTMLInputElement).value);
      this.model?.setExplode(this.explode);
    });
    this.el<HTMLInputElement>('gbp-glow').addEventListener('change', (event) => {
      this.glow = (event.target as HTMLInputElement).checked;
    });
    this.el<HTMLInputElement>('gbp-volume').addEventListener('input', (event) => {
      this.volume = Number((event.target as HTMLInputElement).value);
      this.muted = this.volume === 0;
      this.syncSound();
    });
    this.el('gbp-mute').addEventListener('click', () => {
      this.muted = !this.muted;
      this.syncSound();
    });
    this.el('gbp-levers-toggle').addEventListener('click', () => this.toggleLevers());
    this.el('gbp-demo-open').addEventListener('click', () => this.routeDemo(true));
    this.el('gbp-article').addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('[data-demo]');
      if (!button) return;
      if (window.innerWidth <= PHONE) {
        this.ctx.panels.setOpen('right', false);
        this.ctx.panels.relayout();
      }
      this.routeDemo(true);
    });
    this.el('gbp-demo-close').addEventListener('click', () => this.routeDemo(false));
    this.el('gbp-demo-prev').addEventListener('click', () => this.stepDemo(-1));
    this.el('gbp-demo-next').addEventListener('click', () => this.stepDemo(1));
    this.el('gbp-demo-again').addEventListener('click', () => this.stepDemo(0));
    const brake = this.el('gbp-brake');
    const fromPointer = (event: PointerEvent): void => {
      const r = brake.getBoundingClientRect();
      this.brakePointer = Math.min(1, Math.max(0, (r.bottom - event.clientY) / r.height));
    };
    brake.addEventListener('pointerdown', (event) => {
      brake.setPointerCapture(event.pointerId);
      fromPointer(event);
    });
    brake.addEventListener('pointermove', (event) => {
      if (brake.hasPointerCapture(event.pointerId)) fromPointer(event);
    });
    const release = (): void => {
      this.brakePointer = 0;
    };
    brake.addEventListener('pointerup', release);
    brake.addEventListener('pointercancel', release);
  }

  private toggleLevers(): void {
    const { panels } = this.ctx;
    const open = !panels.isOpen('left');
    panels.setOpen('left', open);
    if (open && window.innerWidth < BOTH_PANELS) panels.setOpen('right', false);
    panels.relayout();
  }

  private syncSound(): void {
    this.drive.setVolume(this.volume, this.muted);
    const button = this.el('gbp-mute');
    button.innerHTML = this.muted ? SVG_SOUND_OFF : SVG_SOUND_ON;
    button.setAttribute('aria-pressed', String(this.muted));
    button.setAttribute('aria-label', this.muted ? t('Увімкнути звук') : t('Вимкнути звук'));
  }

  private setPedal(value: number): void {
    this.pedalValue = value;
    if (this.mode === 'table') {
      this.drive.setPedal(value);
      return;
    }
    // While a step of the demonstration drives, the car is its.
    if (this.demo && !this.demo.done) return;
    if (this.ready) this.drive.loadCommand({ kind: 'hybrid', action: 'pedal', value });
  }

  private async toggleIgnition(): Promise<void> {
    const drive = this.drive;
    if (this.mode === 'drive') {
      if (this.ready) {
        this.closeDemo();
        this.takeCarOff();
        return;
      }
      this.ready = true;
      this.showIgnition();
      await drive.ensureAudio();
      this.syncSound();
      if (!this.ready || this.mode !== 'drive' || this.away) return;
      this.putCar();
      return;
    }
    const state = drive.snapshot().state;
    if (state === 'running' || state === 'cranking') {
      drive.stop();
      this.ignition.show(false);
      return;
    }
    this.starting = true;
    this.ignition.show(true);
    await drive.ensureAudio();
    this.syncSound();
    if (this.mode === 'table' && !this.away) drive.start();
    this.starting = false;
  }

  private async pressThrottle(): Promise<void> {
    if (this.mode === 'drive') {
      if (!this.ready && !(this.demo && !this.demo.done)) await this.toggleIgnition();
      return;
    }
    const state = this.drive.snapshot().state;
    if (state === 'off' || state === 'stopping') await this.toggleIgnition();
  }

  // ---- Demonstration 13 ----

  private routeDemo(on: boolean): void {
    this.ctx.router.replace({ query: { demo: on ? DEMO_ID : null, m: on ? 'drive' : this.mode === 'drive' ? 'drive' : null } });
    if (on) {
      if (this.mode !== 'drive') this.setMode('drive');
      this.startDemo();
    } else this.closeDemo();
  }

  private startDemo(): void {
    if (this.mode !== 'drive') this.setMode('drive');
    const kin = this.pd.kin;
    this.demo = { steps: powerSplitDemo({ kin, radiusM: this.radius, evMaxKmh: this.pd.hybrid.control.evMaxKmh }), at: 0, done: false };
    this.el('gbp-demo').hidden = false;
    // The nomogram is half of the demonstration: open it where there is room.
    if (window.innerWidth > PHONE && !this.ctx.panels.isOpen('left')) {
      this.ctx.panels.setOpen('left', true);
      if (window.innerWidth < BOTH_PANELS) this.ctx.panels.setOpen('right', false);
      this.ctx.panels.relayout();
    }
    this.showDemoStep();
  }

  private closeDemo(): void {
    if (!this.demo) return;
    this.demo = null;
    this.el('gbp-demo').hidden = true;
    if (this.ready) {
      this.demoControls.hold(null);
      this.demoControls.pedal(0);
    }
  }

  /** −1 back, +1 on, 0 the same step again (each starts from a fresh state of its own). */
  private stepDemo(delta: number): void {
    const demo = this.demo;
    if (!demo) return;
    // Steps keep their state: a new set of steps, so the step shown starts afresh.
    const at = Math.max(0, Math.min(demo.steps.length - 1, demo.at + delta));
    const kin = this.pd.kin;
    demo.steps = powerSplitDemo({ kin, radiusM: this.radius, evMaxKmh: this.pd.hybrid.control.evMaxKmh });
    demo.at = at;
    this.showDemoStep();
  }

  private showDemoStep(): void {
    const demo = this.demo;
    if (!demo) return;
    const step = demo.steps[demo.at]!;
    demo.done = false;
    this.el('gbp-demo-count').textContent = t('Двигун, який не залежить від швидкості · {n} з {count}', { n: demo.at + 1, count: demo.steps.length });
    this.el('gbp-demo-title').textContent = step.title;
    this.el('gbp-demo-text').textContent = step.text;
    this.el('gbp-demo-result').hidden = true;
    this.el<HTMLButtonElement>('gbp-demo-prev').disabled = demo.at === 0;
    this.el<HTMLButtonElement>('gbp-demo-next').disabled = demo.at === demo.steps.length - 1;
    this.pedal.reset();
    // The demonstration drives the car: its system goes on.
    if (!this.ready) void this.toggleIgnition();
  }

  private demoFrame(dt: number, engineRpm: number, running: boolean, outputOmega: number): void {
    const demo = this.demo;
    if (!demo || !this.ready || !this.latest) return;
    const step = demo.steps[demo.at]!;
    if (!demo.done) {
      const v = this.demoView;
      const r = this.latest.load;
      v.engineRpm = engineRpm;
      v.running = running;
      v.speed = r.speed;
      v.mg1Rpm = r.mg1Rpm;
      v.mg2Rpm = r.mg2Rpm;
      v.ringRpm = outputOmega * this.pd.kin.ring * RPM;
      demo.done = step.frame(v, this.demoControls, dt);
    }
    const result = step.result();
    const el = this.el('gbp-demo-result');
    if (result !== el.textContent) el.textContent = result;
    el.hidden = !result;
  }

  // ---- Frame ----

  frame(dt: number): void {
    this.pedal.frame(dt);
    const { stage, time } = this.ctx;
    const frozen = time.frozen;
    const step = frozen ? 0 : dt;
    const snap = this.ctx.audio.snapshot;
    const running = snap !== null && snap.state === 'running';
    // In the car the crank is coupled to the box: MG1 spins the engine up to its catch, and holds it, in the state
    // 'off', so the speed counts whatever the state says.
    const coupled = this.mode === 'drive' && this.ready;
    const turning = snap !== null && (coupled || snap.state === 'running' || snap.state === 'cranking' || snap.state === 'stopping');
    const engineRpm = turning ? Math.max(0, snap!.rpm) : 0;
    const kin = this.pd.kin;
    let outputOmega: number;
    let torques: { mg1: number; engine: number; mg2: number } | null = null;
    if (this.mode === 'drive') {
      // The demonstration keeps the car's own time, not the frames': a slow frame (the shell caps dt at 0.1 s) or a
      // hidden tab would otherwise put its clock behind the car's and its "in so many seconds" with it.
      let carDt = 0;
      for (const r of this.drive.takeReadings<HybridReadings>()) {
        if (r.load?.kind !== 'hybrid' || r.load.samples === 0) continue;
        this.latest = { load: r.load, engineNm: r.engineNm };
        carDt += r.load.seconds;
      }
      this.sendBrake(dt);
      const r = this.ready ? this.latest?.load : undefined;
      outputOmega = r ? r.mg2Rpm / RPM / kin.mg2 : 0;
      if (r) {
        torques = this.torqueNow;
        torques.mg1 = r.mg1Nm;
        torques.engine = running ? this.latest!.engineNm : 0;
        torques.mg2 = r.mg2Nm;
      }
      this.demoFrame(carDt, engineRpm, running, outputOmega);
    } else {
      outputOmega = outputOfRoad(this.tableKmh / 3.6, this.radius);
    }
    const ringRpm = outputOmega * kin.ring * RPM;
    const spec = this.engine.spec;
    const scale = time.mode === 'readable' ? readableScale(engineRpm, ringRpm, (rpm) => readableDegreesPerSecond(rpm, spec.idleRpm, spec.redlineRpm)) : 1;
    this.angles.step(step, (engineRpm / RPM) * scale, outputOmega * scale);
    if (this.model) {
      this.powerShares(engineRpm, outputOmega, torques);
      this.model.update({ angles: this.angles.angles(), meshPower: this.meshPower });
    }
    if (!frozen) this.homedFor = null;
    else if (frozen !== this.homedFor) {
      this.homedFor = frozen;
      stage.freeze({ quality: frozen.quality, orbit: frozen.orbit });
    }
    this.tacho.update(engineRpm, running && snap!.fuelCut && engineRpm > spec.redlineRpm - 200);
    this.readouts(engineRpm, outputOmega, running);
    this.sinceNomogram += dt;
    // Drawn only where it can be seen: a closed panel (the phone's usual state) costs nothing.
    if (this.sinceNomogram >= NOMOGRAM_EVERY && this.ctx.panels.isOpen('left')) {
      this.sinceNomogram = 0;
      this.el('gbp-nomogram').innerHTML = powerSplitNomogramSvg({
        box: this.box,
        kin,
        engineRpm,
        outputOmega,
        torques,
        limits: { mg1: this.pd.mg1.maxNm, engine: this.engineMaxNm, mg2: this.pd.mg2.maxNm },
        mg1MaxRpm: this.desc.mg1.maxRpm,
      });
    }
    if (this.mode === 'table' && !this.starting) {
      const on = snap !== null && (snap.state === 'running' || snap.state === 'cranking');
      if (on !== this.ignition.on) this.ignition.show(on);
    }
  }

  /** The power glow: the split set carries the engine's power, the reduction set MG2's, the pairs to the wheels all of it. */
  private powerShares(engineRpm: number, outputOmega: number, torques: { mg1: number; engine: number; mg2: number } | null): void {
    const p = this.meshPower;
    if (!this.glow || !torques) {
      p.fill(0);
      return;
    }
    const full = 1000 * this.pd.hybrid.control.systemKw;
    const engine = Math.abs(torques.engine * (engineRpm / RPM)) / full;
    const mg2 = Math.abs(torques.mg2 * outputOmega * this.pd.kin.mg2) / full;
    const wheels = Math.abs((this.latest?.load.wheelNm ?? 0) * outputOmega) / full;
    this.box.meshes.forEach((m, j) => {
      const share = m.a.endsWith('-1') ? engine : m.a.endsWith('-2') ? mg2 : wheels;
      p[j] = Math.min(1, share);
    });
  }

  private readouts(engineRpm: number, outputOmega: number, running: boolean): void {
    const kin = this.pd.kin;
    const mg1 = kin.mg1[0] * engineRpm + kin.mg1[1] * outputOmega * RPM;
    const mg2 = kin.mg2 * outputOmega * RPM;
    const ring = kin.ring * outputOmega * RPM;
    const r = this.mode === 'drive' && this.ready ? this.latest?.load : undefined;
    const rpm = (v: number): string => t('{rpm} об/хв', { rpm: num(Math.abs(v)) }) + (v < -20 ? ` ${t('назад')}` : '');
    const withNm = (v: number, nm: number | undefined): string => (nm === undefined ? rpm(v) : `${rpm(v)} · ${t('{nm} Н·м', { nm: num(nm) })}`);
    this.put('gbp-mg1', rpm(mg1));
    this.put('gbp-mg2', rpm(mg2));
    this.put('gbp-fig-mg1', withNm(mg1, r?.mg1Nm));
    this.put('gbp-fig-engine', engineRpm < 1 ? t('стоїть') : rpm(engineRpm));
    this.put('gbp-fig-ring', rpm(ring));
    this.put('gbp-fig-mg2', withNm(mg2, r?.mg2Nm));
    let state: string;
    let note: string;
    if (this.mode === 'drive') {
      const kmh = num(Math.abs(r?.speed ?? 0) * 3.6);
      this.put('gbp-kmh', kmh);
      const battery = r ? t('{kw} кВт · заряд {soc} %', { kw: num(r.batteryKw, 1), soc: num(100 * r.soc) }) : '—';
      this.put('gbp-battery', battery);
      this.put('gbp-fig-battery', battery);
      const mode = !this.ready ? '' : r ? this.modeName(r.mode) : '';
      this.put('gbp-mode', mode);
      note = !this.ready
        ? t('Увімкніть систему: двигун не запуститься, доки керування його не попросить. Тисніть газ, B — гальмо.')
        : r?.mode === 'starting'
          ? t('MG1 розкручує двигун: стартера немає')
          : r?.mode === 'ev' || r?.mode === 'standby'
            ? t('Двигун стоїть: тягне лише MG2. Сильніша педаль або понад {kmh} км/год — і MG1 запустить двигун.', { kmh: num(this.pd.hybrid.control.evMaxKmh) })
            : mg1 < -20
              ? t('MG1 крутиться назад і бере струм: авто їде швидше, ніж дозволяють оберти двигуна')
              : r && r.batteryKw > 0.5
                ? t('MG1 тримає реакцію двигуна, і його струм разом зі струмом батареї живить MG2')
                : t('MG1 тримає реакцію двигуна й дає струм для MG2 і батареї');
      state = r ? t('{mode}: {kmh} км/год', { mode: this.modeName(r.mode), kmh }) : t('Система вимкнена');
    } else {
      const still = mg1StillKmh(kin, engineRpm, this.radius);
      const mg1Max = this.desc.mg1.maxRpm;
      note =
        Math.abs(mg1) > mg1Max
          ? t('MG1 — {rpm} об/хв, понад його межу {max} об/хв. В авто керування такого не допустить: воно тримає оберти двигуна так, щоб MG1 лишався в межах.', { rpm: num(Math.abs(mg1)), max: num(mg1Max) })
          : engineRpm < 1
          ? t('Двигун стоїть: MG1 крутиться назад, а коронна — з колесами')
          : mg1 < -20
            ? t('MG1 крутиться назад: авто швидше за {kmh} км/год, на яких MG1 стоїть при цих обертах', { kmh: num(still) })
            : t('MG1 крутиться вперед; він стане на {kmh} км/год при цих обертах', { kmh: num(still) });
      state = t('На столі: двигун {engine}, авто {kmh} км/год', { engine: engineRpm < 1 ? t('стоїть') : rpm(engineRpm), kmh: num(this.tableKmh) });
    }
    this.put('gbp-note', note);
    this.put('gbp-state', state);
    const still =
      engineRpm >= 1 && (running || this.mode === 'table')
        ? t('З двигуном на {rpm} об/хв MG1 стоїть на {kmh} км/год: коронна тоді крутиться в 108/78 раза швидше за двигун.', { rpm: num(engineRpm), kmh: num(mg1StillKmh(kin, engineRpm, this.radius)) })
        : t('Двигун стоїть, тож MG1 крутиться назад у 78/30 = 2,6 раза швидше за коронну.');
    this.put('gbp-still', still);
  }

  private modeName(mode: string): string {
    switch (mode) {
      case 'ev':
        return t('Електрика');
      case 'starting':
        return t('Пуск двигуна');
      case 'hybrid':
        return t('Двигун і мотори');
      case 'stopping':
        return t('Зупинка двигуна');
      default:
        return t('Стоїть');
    }
  }

  /** The brake from its pedal and its key, sent to the car when it changed. */
  private sendBrake(dt: number): void {
    const target = this.brakeKey ? KEY_BRAKE : 0;
    this.brakeKeyValue += (target - this.brakeKeyValue) * Math.min(1, (this.brakeKey ? KEY_RATE_ON : KEY_RATE_OFF) * dt);
    if (this.brakeKeyValue < 0.005) this.brakeKeyValue = 0;
    const brake = Math.round(Math.max(this.brakePointer, this.brakeKeyValue) * 100) / 100;
    if (brake === this.brakeSent) return;
    this.el('gbp-brake-fill').style.height = `${brake * 100}%`;
    this.el('gbp-brake').setAttribute('aria-valuenow', String(Math.round(brake * 100)));
    if (this.demo && !this.demo.done) return;
    this.brakeSent = brake;
    if (this.ready) this.drive.loadCommand({ kind: 'hybrid', action: 'brake', value: brake });
  }

  // ---- Helpers ----

  private put(id: string, text: string): void {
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
