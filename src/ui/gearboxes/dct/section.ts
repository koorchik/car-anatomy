// The dual-clutch page (stage K13): `#/gearboxes/dct` with Porsche's eight-speed PDK of the 911 Carrera T, and its
// variants `dct/vw-dq250-golf-gtd` (VW's DQ250 DSG) and `dct/porsche-718-cayman-gt4` (the GT4's seven-speed PDK),
// switched by the list under the title. The page plays shifts the model computes ahead (src/drivetrain/lab/dct-shift.ts:
// the engine's torque map, the dual-mass flywheel, both wet clutches, the sleeves and KAIST's car), each the first
// time it is asked for: the upshift 2→3 to the waiting gear and the kickdown 4→3 with third waiting or fifth waiting.
// The 3D turns every member by the run's angles, moves the sleeves, lights the power path by the share each clutch
// carries and colours the odd side blue and the even amber. Demonstration 11 (`?demo=next`) tells the three runs in
// steps; demonstration 10, the shared shift-quality lab (`?demo=lab`), adds the box's cases 1→2.
//
// Time: real time or the shell's slow-down; the sound, once the ignition is on, is the engine at the run's revs, the
// pedal dropping with the engine's torque cut in the inertia phase (the "brap").

import type { Drive } from '../../../audio/drive.ts';
import { carById } from '../../../data/cars.ts';
import { dctLabInput } from '../../../data/dct-lab-input.ts';
import { engineById, engineFacts } from '../../../data/engines.ts';
import { GEARBOX_PAGES } from '../../../data/gearboxes.ts';
import { DCT_CARS } from '../../../data/gearboxes/dct.ts';
import type { GearboxPage, GearboxRecord } from '../../../drivetrain/catalogue.ts';
import { gearboxSpec } from '../../../drivetrain/catalogue.ts';
import { DCT_LAB_CASES, runDctLab, type DctCaseId, type DctLabInput, type DctLabResult } from '../../../drivetrain/lab/dct-shift.ts';
import { gearElements, reverseSide, sideOf, type DctDesc } from '../../../drivetrain/layouts/dct.ts';
import { analyseState, buildGearbox, type Gearbox } from '../../../drivetrain/topology.ts';
import { buildEngine, type Engine } from '../../../engine/kinematics.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import { DCT_PARTS } from '../../../scene/gearbox/dct-parts.ts';
import { DctModel, type DctFrame } from '../../../scene/gearbox/dct-model.ts';
import { GEARBOX_PARTS } from '../../../scene/gearbox/parts.ts';
import { registerParts } from '../../../scene/parts-registry.ts';
import type { FreezeOptions } from '../../../shell/freeze.ts';
import type { PanelSizes, Route, Section, SectionContext, TimeCapabilities, Viewport } from '../../../shell/section.ts';
import { dctShiftCases, ShiftQualityLab } from '../../gearbox/shift-quality-lab.ts';
import { Tacho } from '../../widgets/tacho.ts';
import { EngineColumn } from '../engine-column.ts';
import { OWN_KEY_CONTEXTS, playbackKeys } from '../keys.ts';
import { figuresAction, GearboxDemoMenu, gearboxSubHtml, ownPageFrame } from '../page-frame.ts';
import { dctArticleHtml } from './article.ts';
import { chartSvg, cursorX, runWindow } from './chart.ts';
import { demoSteps, phaseNote, type DemoStep } from './demo.ts';
import { dashHtml, panelHtml, resultsHtml, statusHtml, toolsHtml, type Scene } from './markup.ts';
import '../../engines/engines.css';
import '../gearboxes.css';
import '../automatic/automatic.css';
import '../cvt/cvt.css';
import './dct.css';
import { pageLookup, type PageLookup } from '../page-scope.ts';

type Run = DctLabResult['run'];

const PAGE_ID = 'dct';
const KEY_CONTEXT = OWN_KEY_CONTEXTS.dct;
const PHONE = 860;
const BOTH_PANELS = 1200;
/** From the front left and above: the clutches, both output shafts and the reverse shaft show. */
const HOME: [number, number, number] = [-1, 0.55, 0.3];
const FIT = 1.2;
const FIT_PHONE = 1.12;
const SLOWDOWN = [0.25, 0.1, 0.05] as const;
/** The page opens slowed down this much: a shift takes a few tenths of a second. */
const START_SLOWDOWN = 0.1;
/** How long the end of a run stays before it plays again, s of page time. */
const HOLD_S = 0.8;
const DEMO_NEXT = 'next';
const DEMO_LAB = 'lab';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });
const lerp = (a: number, b: number, w: number): number => a + (b - a) * w;

export class DctSection implements Section {
  readonly id = 'gearboxes' as const;
  readonly solidLabel = t('Коробка');
  private ctx!: SectionContext;
  private root!: PageLookup;
  private page!: GearboxPage;
  private record!: GearboxRecord;
  private desc!: DctDesc;
  private box!: Gearbox;
  private engine!: Engine;
  private input: DctLabInput | null = null;
  private readonly runs = new Map<string, Run>();
  private model: DctModel | null = null;
  private tacho!: Tacho;
  private ignition!: EngineColumn;
  /** The menu of the page's demonstrations (the TitleBlock's 'Demonstrations: N ▾'), and the line under its name. */
  private demoMenu!: GearboxDemoMenu;
  private sub = '';
  private away = false;
  private scene: Scene = 'up-2-3';
  private demo: DemoStep[] | null = null;
  private demoAt = 0;
  private lab: ShiftQualityLab | null = null;
  /** Run time shown, s, and how long the end has been held. */
  private at = 0;
  private held = 0;
  private explode = 0;
  private glow = true;
  private volume = 0.8;
  private muted = false;
  private engineOn = false;
  /** The page has opened slowed down once; later visits keep the visitor's choice. */
  private slowed = false;
  /** Engine speed in the frame shown, rpm. */
  private rpmShown = 0;
  private homedFor: FreezeOptions | null = null;
  private chartKey = '';
  private cursor: SVGLineElement | null = null;
  private cursorAt = '';
  private fitScaleBefore = 0.68;
  private toolsHBefore = '';
  private readonly lent = new Map<HTMLElement, { text?: string; hidden?: boolean }>();
  private readonly shown: Record<string, string> = {};
  private readonly els = new Map<string, HTMLElement>();
  /** The power path of each gear (forward gears, then reverse): each mesh's share of the input power. */
  private gearPower: number[][] = [];
  private frameState!: DctFrame;
  /** Each synchroniser's row in a run's sleeve arrays (every run of a box lists them alike), and the lab's cases. */
  private synchroAt = new Map<string, number>();
  private readonly caseOf = new Map(DCT_LAB_CASES.map((c) => [c.id as string, c]));

  get drive(): Drive {
    return this.ctx.audio.drive(this.engine);
  }

  /** The run on show, for the browser checks (window.__engine.gearbox). */
  get current(): Run {
    return this.currentRun();
  }

  /** The record on show and the 3D model, for the browser checks. */
  get recordId(): string {
    return this.record.id;
  }

  get scene3d(): DctModel | null {
    return this.model;
  }

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    this.root = pageLookup(ctx);
    registerParts(GEARBOX_PARTS);
    registerParts(DCT_PARTS);
    this.page = GEARBOX_PAGES.find((p) => p.id === PAGE_ID)!;
    const { slots } = ctx;
    ctx.tools.add(toolsHtml());
    slots.status.add(statusHtml());
    this.demoMenu = new GearboxDemoMenu(slots.status, 'gbd-demo-menu');
    slots.panel.add(panelHtml());
    slots.results.add(resultsHtml());
    slots.dash.add(dashHtml());
    this.tacho = new Tacho();
    this.el('gbd-tacho').append(this.tacho.element);
    this.ignition = new EngineColumn(this.el('gbd-action'), {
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
    // The gas asks for the shift again from the driver's request, a silent engine starting first; S and M as on every
    // page with sound.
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
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => this.measureTools()).observe(slots.tools.parent);
    this.setRecord(this.recordFor(ctx.router.current), false);
  }

  enter(route: Route, from: Route | null): void {
    // The shell's 'Take apart' is the section's, for each of its pages: another page clears it.
    if (from === null) this.explode = 0;
    this.ctx.tools.explode((x) => {
      this.explode = x;
      this.model?.setExplode(x);
    });
    const id = this.recordFor(route);
    if (this.away) {
      this.away = false;
      if (id !== this.record.id) this.setRecord(id, false);
      this.present();
    } else if (id !== this.record.id) {
      this.setRecord(id, true);
    } else if (from === null) {
      this.present();
    }
    if (from === null) this.ctx.time.refresh();
    // The first visit opens slowed down: a shift takes a few tenths of a second.
    if (!this.slowed) this.slowed = this.ctx.time.set('slowdown', START_SLOWDOWN);
    const demo = route.query.demo ?? null;
    if (from === null || demo !== (from.query.demo ?? null)) this.setDemo(demo === DEMO_NEXT ? 'next' : demo === DEMO_LAB ? 'lab' : null);
    this.showTitle();
  }

  /** What the page says of itself in the shared TitleBlock: its name and line and its demonstrations. */
  private showTitle(): void {
    if (this.away) return;
    this.demoMenu.set([
      { id: DEMO_NEXT, title: t('Наступна передача вже крутиться'), run: () => this.routeDemo('next') },
      { id: DEMO_LAB, title: t('Якість перемикання'), run: () => this.routeDemo('lab') },
    ]);
    this.ctx.title.set({ title: t('Коробка з двома зчепленнями'), sub: this.sub, actions: [this.demoMenu.action()!, figuresAction(this.ctx.panels, BOTH_PANELS)] });
  }

  leave(): void {
    this.away = true;
    const drive = this.drive;
    drive.lock(null);
    drive.setPedal(0);
    drive.stop();
    this.engineOn = false;
    this.ignition.show(false);
    this.ctx.keys.use([]);
    this.demoMenu.open(false);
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

  layout({ width }: Viewport): PanelSizes {
    const narrow = width < 1500;
    return { right: narrow ? 340 : 380, left: narrow ? 330 : 370, dash: this.ctx.slots.dash.parent.offsetHeight, rightLabel: t('Про коробку') };
  }

  time(): TimeCapabilities {
    return { modes: ['slowdown', 'real'], slowdown: SLOWDOWN };
  }

  // ---- The record and its runs ----

  /** The record an address names: a variant of the page, else the base. */
  private recordFor(route: Route): string {
    const variant = route.page === 'catalogue' && route.path[0] === PAGE_ID ? route.path[1] : undefined;
    const id = variant ? `${PAGE_ID}/${variant}` : PAGE_ID;
    return [this.page.base, ...this.page.variants].some((r) => r.id === id) ? id : PAGE_ID;
  }

  private setRecord(id: string, show: boolean): void {
    const record = [this.page.base, ...this.page.variants].find((r) => r.id === id)!;
    if (record.layout.kind !== 'dct') throw new Error(`${id}: not a dual-clutch box`);
    this.record = record;
    this.desc = record.layout.desc;
    this.box = buildGearbox(gearboxSpec(record));
    const car = DCT_CARS[id]!;
    this.engine = buildEngine(engineById(car.engine)!);
    this.input = null;
    this.runs.clear();
    const gears: Array<number | 'R'> = [...this.desc.speeds.map((_, i) => i + 1), 'R'];
    this.gearPower = gears.map((g) => {
      const s = analyseState(this.box, gearElements(this.desc, g));
      return this.box.meshes.map((_, j) => s.meshLoads?.[j]?.power ?? 0);
    });
    this.frameState = { angles: new Float64Array(this.box.members.length), sleeves: {}, meshPower: new Float64Array(this.box.meshes.length), clutch: [0, 0] };
    this.synchroAt = new Map(this.box.spec.elements.filter((e) => e.kind === 'synchro').map((e, k) => [e.id, k]));
    this.drive.setEngine(this.engine);
    this.tacho.configure(this.engine.spec.redlineRpm);
    if (this.engineOn) this.drive.start();
    this.lab = null;
    this.el('sq-lab').hidden = true;
    if (this.demo) this.demo = this.buildDemo();
    this.showPage();
    this.again();
    if (show) this.present();
  }

  private run(id: DctCaseId): Run {
    const done = this.runs.get(id);
    if (done) return done;
    this.input ??= dctLabInput(this.record.id);
    const which = DCT_LAB_CASES.find((c) => c.id === id)!;
    const run = runDctLab(this.input, which).run;
    this.runs.set(id, run);
    return run;
  }

  private currentRun(): Run {
    if (this.lab) return this.run(this.lab.caseId as DctCaseId);
    if (this.demo) return this.run(this.demo[this.demoAt]!.scene);
    return this.run(this.scene);
  }

  /** The part of the run that plays, s. */
  private span(run: Run): [number, number] {
    const [x0, x1] = runWindow(run);
    if (this.demo && !this.lab && this.demo[this.demoAt]!.before) return [Math.max(0, run.requestS - 0.3), run.requestS - 0.01];
    return [x0, x1];
  }

  private buildDemo(): DemoStep[] {
    return demoSteps({ up: this.run('up-2-3'), ready: this.run('kick-ready'), cold: this.run('kick-cold') });
  }

  // ---- The page ----

  private showPage(): void {
    const car = DCT_CARS[this.record.id]!;
    const facts = engineFacts(car.engine);
    const engineName = facts?.engineCode ? facts.engineCode : this.engine.spec.example;
    const href = `#/engines/${car.engine}`;
    const shared = car.car ? carById(car.car) : undefined;
    this.sub = gearboxSubHtml(this.record.name, car.name, { href, name: engineName, powerHp: facts?.powerHp ?? 0 }, (v) => num(v));
    this.showTitle();
    this.el('gbd-article').innerHTML = dctArticleHtml({
      page: this.page,
      record: this.record,
      desc: this.desc,
      car: { name: car.name, href: shared ? `#/car/${shared.id}` : null },
      engine: { href, name: engineName, powerHp: facts?.powerHp ?? null },
      clutchMm: car.clutchMm,
    });
    this.renderScenes();
  }

  private present(): void {
    const { view, panels, stage, time } = this.ctx;
    // The shared frame names the panels: 'About the transmission' on the right, 'Performance' on the left.
    panels.frame(ownPageFrame());
    this.lend('#panel-toggle-closed', t('Про коробку'));
    this.lendHidden('#results-panel', false);
    this.lendHidden('#hint', true);
    document.title = t('{title}. Анатомія авто', { title: t('Коробка з двома зчепленнями') });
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
    this.chartKey = '';
    this.showTitle();
  }

  private buildModel(): void {
    const model = new DctModel(this.box, this.desc, { quality: window.innerWidth <= PHONE ? 'low' : 'high' });
    this.ctx.stage.setModel(model, { home: HOME, fitScale: window.innerWidth <= PHONE ? FIT_PHONE : FIT });
    this.model = model;
    model.setView(this.ctx.view.mode);
    model.setExplode(this.explode);
    this.ctx.slots.partCard.hidden = true;
  }

  private measureTools(): void {
    if (this.away) return;
    const row = this.ctx.slots.tools.parent;
    if (!row.offsetHeight) return;
    const style = getComputedStyle(row);
    const above = parseFloat(style.bottom) - parseFloat(style.getPropertyValue('--dash-h'));
    document.documentElement.style.setProperty('--tools-h', `${Math.round(row.offsetHeight + (Number.isFinite(above) ? above : 12))}px`);
  }

  private renderScenes(): void {
    for (const b of this.el('gbd-scenes').querySelectorAll<HTMLButtonElement>('button')) b.setAttribute('aria-pressed', String(b.dataset.scene === this.scene));
    this.set(
      'gbd-scene-note',
      this.scene === 'up-2-3'
        ? t('Третя вже ввімкнена на непарному валу: перемикання — лише обмін зчеплень.')
        : this.scene === 'kick-ready'
          ? t('Авто сповільнювалося, і блок керування приготував третю: кікдаун — знову лише обмін зчеплень.')
          : t('Блок керування чекав п’ятої: спершу муфти на непарному валу міняються, і лише тоді зчеплення.'),
    );
    this.chartKey = '';
  }

  private setScene(scene: Scene): void {
    this.scene = scene;
    this.renderScenes();
    this.again();
  }

  private again(): void {
    const run = this.currentRun();
    this.at = this.span(run)[0];
    this.held = 0;
    this.chartKey = '';
  }

  // ---- Controls ----

  private listen(): void {
    this.ctx.view.onChange((mode) => {
      if (!this.away) this.model?.setView(mode);
    });
    this.el('gbd-scenes').addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-scene]');
      if (button) this.setScene(button.dataset.scene as Scene);
    });
    this.el<HTMLInputElement>('gbd-glow').addEventListener('change', (event) => {
      this.glow = (event.target as HTMLInputElement).checked;
    });
    this.el('gbd-demo-close').addEventListener('click', () => this.routeDemo(null));
    this.el('sq-close').addEventListener('click', () => this.routeDemo(null));
    this.el('gbd-demo-again').addEventListener('click', () => this.again());
    this.el('gbd-demo-back').addEventListener('click', () => this.stepDemo(-1));
    this.el('gbd-demo-next').addEventListener('click', () => this.stepDemo(1));
    this.el('gbd-article').addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('[data-demo]');
      if (!button) return;
      if (window.innerWidth <= PHONE) {
        this.ctx.panels.setOpen('right', false);
        this.ctx.panels.relayout();
      }
      this.routeDemo(button.dataset.demo === 'lab' ? 'lab' : 'next');
    });
  }

  private routeDemo(which: 'next' | 'lab' | null): void {
    this.ctx.router.replace({ query: { demo: which === 'next' ? DEMO_NEXT : which === 'lab' ? DEMO_LAB : null } });
    this.setDemo(which);
  }

  private setDemo(which: 'next' | 'lab' | null): void {
    this.demo = which === 'next' ? this.buildDemo() : null;
    this.demoAt = 0;
    this.el('gbd-demo').hidden = which !== 'next';
    if (which === 'lab' && !this.lab) {
      this.el('sq-lab').hidden = false;
      this.lab = new ShiftQualityLab(this.root, dctShiftCases(), (id) => this.run(id as DctCaseId), undefined, (id) => t('ковзання зчеплення {id}', { id }));
    } else if (which !== 'lab' && this.lab) {
      this.lab = null;
      this.el('sq-lab').hidden = true;
    }
    if (which) this.ctx.time.set('slowdown', START_SLOWDOWN);
    this.showStep();
    this.again();
  }

  private stepDemo(by: 1 | -1): void {
    if (!this.demo) return;
    this.demoAt = Math.max(0, Math.min(this.demo.length - 1, this.demoAt + by));
    this.showStep();
    this.again();
  }

  private showStep(): void {
    if (!this.demo) return;
    const step = this.demo[this.demoAt]!;
    this.set('gbd-demo-count', t('Наступна передача вже крутиться · {k} з {n}', { k: this.demoAt + 1, n: this.demo.length }));
    this.set('gbd-demo-title', step.title);
    this.set('gbd-demo-text', step.text);
    this.el<HTMLButtonElement>('gbd-demo-back').disabled = this.demoAt === 0;
    this.el<HTMLButtonElement>('gbd-demo-next').disabled = this.demoAt === this.demo.length - 1;
    if (step.scene !== this.scene) {
      this.scene = step.scene;
      this.renderScenes();
    }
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
    // Held at the run's revs before it starts, so the engine runs at once instead of cranking under the hold.
    drive.lock(Math.max(this.engine.spec.idleRpm, this.rpmShown));
    drive.start();
  }

  // ---- Frame ----

  frame(dt: number): void {
    const { stage, time } = this.ctx;
    const frozen = time.frozen;
    const play = frozen ? 0 : dt * (time.mode === 'slowdown' ? time.factor : 1);
    let run: Run;
    if (this.lab) {
      this.lab.frame(play);
      run = this.currentRun();
      this.at = this.lab.seconds;
    } else {
      run = this.currentRun();
      const [, x1] = this.span(run);
      if (this.at < x1) this.at = Math.min(x1, this.at + play);
      else if (!frozen && (this.held += dt) > HOLD_S) this.again();
    }
    this.draw(run, this.at);
    time.clock(Math.max(0, this.at - run.requestS));
    if (!frozen) this.homedFor = null;
    else if (frozen !== this.homedFor) {
      this.homedFor = frozen;
      stage.freeze({ quality: frozen.quality, orbit: frozen.orbit });
    }
  }

  private draw(run: Run, at: number): void {
    const f = at / run.frameS;
    const k = Math.max(0, Math.min(run.frames - 2, Math.floor(f)));
    const w = Math.max(0, Math.min(1, f - k));
    const fs = this.frameState;
    const angles = fs.angles as Float64Array;
    for (let m = 0; m < angles.length; m++) angles[m] = lerp(run.angles[m]![k]!, run.angles[m]![k + 1]!, w);
    const sleeves = fs.sleeves as Record<string, number>;
    const value = (id: string | null) => (id ? run.sleeve[this.synchroAt.get(id)!]![k]! : 0);
    for (const s of this.box.spec.sleeves ?? []) sleeves[s.id] = value(s.back) - value(s.front);
    // The power path: each side's gear in, by the share of the torque its clutch carries.
    const power = fs.meshPower as Float64Array;
    power.fill(0);
    const k1 = run.clutchNm[0][k]!;
    const k2 = run.clutchNm[1][k]!;
    const total = Math.max(1, k1 + k2);
    if (this.glow) {
      const G = this.desc.speeds.length;
      for (let g = 0; g <= G; g++) {
        const speed = g === G ? 'R' : g + 1;
        if (value(`sync-${speed}`) < 1) continue;
        const side = speed === 'R' ? reverseSide(this.desc) : sideOf(speed);
        const share = (side === 0 ? k1 : k2) / total;
        if (share <= 0.01) continue;
        const p = this.gearPower[g]!;
        for (let j = 0; j < power.length; j++) power[j] = Math.max(power[j]!, share * p[j]!);
      }
    }
    const engineNm = Math.max(1, run.engineNm[k]!);
    const clutch = fs.clutch as [number, number];
    clutch[0] = this.glow ? Math.min(1, k1 / engineNm) : 0;
    clutch[1] = this.glow ? Math.min(1, k2 / engineNm) : 0;
    this.model?.update(fs);
    const rpm = lerp(run.engineRpm[k]!, run.engineRpm[k + 1]!, w);
    this.rpmShown = rpm;
    this.tacho.update(rpm, false);
    if (this.engineOn) {
      const drive = this.drive;
      const which = this.caseOf.get(run.id)!;
      const k0 = k0Of(run);
      // The engine's torque cut in the inertia phase lowers the pedal the sound hears: the "brap".
      const cut = Math.max(0.05, Math.min(1, run.engineNm[k]! / Math.max(1, run.engineNm[k0]!)));
      drive.setPedal(which.pedal * (cut < 0.9 ? cut * 0.3 : 1));
      drive.lock(Math.max(this.engine.spec.idleRpm, rpm));
    }
    const gear = run.gear[k]!;
    const waiting = run.waiting[k]!;
    const G = this.desc.speeds.length;
    const name = (g: number) => (g < 0 ? 'N' : g === G ? 'R' : String(g + 1));
    this.set('gbd-gear', name(gear));
    this.set('gbd-waiting', waiting >= 0 ? t('чекає {g}', { g: name(waiting) }) : '');
    this.set('gbd-k1', t('{nm} Н·м', { nm: num(k1) }));
    this.set('gbd-k2', t('{nm} Н·м', { nm: num(k2) }));
    const peak = 1.3 * Math.max(1, run.engineNm[k0Of(run)]!);
    this.el('gbd-k1-bar').style.width = `${Math.min(100, (100 * k1) / peak).toFixed(1)}%`;
    this.el('gbd-k2-bar').style.width = `${Math.min(100, (100 * k2) / peak).toFixed(1)}%`;
    this.set('gbd-out', t('{nm} Н·м', { nm: num(run.outputNm[k]!) }));
    this.set('gbd-speed', t('{kmh} км/год', { kmh: num(run.kmh[k]!) }));
    this.set('gbd-note', phaseNote(run, k, at));
    // The chart and the figures: drawn when the run changes; each frame only the cursor moves.
    if (run.id !== this.chartKey) {
      this.chartKey = run.id;
      this.el('gbd-chart').innerHTML = chartSvg(run, at);
      this.cursor = this.root.querySelector<SVGLineElement>('#gbd-cursor');
      let min = Infinity;
      for (let i = Math.round(run.requestS / run.frameS); i <= Math.round((Number.isNaN(run.endS) ? run.durationS : run.endS) / run.frameS); i++) min = Math.min(min, run.outputNm[i]!);
      this.set('gbd-duration', t('{s} с', { s: num(run.figures.timeS, 2) }));
      this.set('gbd-min', t('{nm} Н·м', { nm: num(min) }));
      this.set('gbd-heat', t('{kj} кДж', { kj: num(run.figures.heatKJ, 1) }));
    }
    const x = cursorX(run, at).toFixed(1);
    if (this.cursor && x !== this.cursorAt) {
      this.cursorAt = x;
      this.cursor.setAttribute('x1', x);
      this.cursor.setAttribute('x2', x);
    }
  }

  // ---- Helpers ----

  private set(id: string, text: string): void {
    if (this.shown[id] === text) return;
    this.shown[id] = text;
    this.el(id).textContent = text;
  }

  /** The page's own elements by id; they live as long as the section, so each is looked up once. */
  private el<T extends HTMLElement = HTMLElement>(id: string): T {
    let el = this.els.get(id);
    if (!el) {
      el = this.root.querySelector<HTMLElement>(`#${id}`)!;
      this.els.set(id, el);
    }
    return el as T;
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

/** The frame just before the shift is asked for. */
const k0Of = (run: Run): number => Math.max(0, Math.round(run.requestS / run.frameS) - 2);
