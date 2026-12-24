// The gearbox section (stage K1b): `#/gearboxes/<page>[/<variant>]`, so far the manual layshaft box of the BMW M3 E30
// and the two-shaft transaxles of the Civic Type R FK8 and the 911 Carrera T (stage K6a-geom) on the table. What
// differs between the layouts (the box, its 3D model, the panel's model and words) is in table-layouts.ts.
// The car's engine runs on its free path (the shared Drive, no load) and turns the input shaft; the output turns free;
// the buttons pick N, the forward speeds and R, and the sleeves travel in 0.2 s (TableDrive). Beside it the article,
// the settings panel (owner decision A3) and demonstration 1.
//
// Time: the real mode turns the input at the engine's revs, the readable mode slows the whole box by one factor
// (readableDegreesPerSecond, so every member stays in mesh), slow motion holds the crank at walking pace through
// Drive.lock, as on the engine pages. Before the engine is first started the box turns as at idle, so the page is not
// dead on arrival.
//
// The car mode (stage K3a, car-mode.ts, its own chunk) puts the page's car on the crank: the same box, now
// driven through the clutch to the wheels; the dash shows speed and gear, and the digits are the gears. Only the real
// time there: a slowed wheel under a car at full speed would look like wheelspin. In the car, muting the sound stops
// the audio thread and the main-thread copy drives on from where it was (Drive hands the car over both ways).
//
// The page stands in the frame every gearbox page shares (page-frame.ts, the plan of one layout): its name, line,
// modes and demonstrations go to the shell's TitleBlock, which adds the way to the other gearboxes; the article and the
// settings are the right panel's tabs, the figures and the car's road and charts the left panel, 'Performance'.

import * as THREE from 'three';
import type { Drive } from '../../audio/drive.ts';
import { CARS } from '../../data/cars.ts';
import { carEngineSpec } from '../../data/car-engine.ts';
import { engineHref } from '../../data/design-engines.ts';
import { driveCarById } from '../../data/drive-cars.ts';
import { drivelineById } from '../../data/drivelines.ts';
import { engineById, engineFacts } from '../../data/engines.ts';
import { GEARBOX_PAGES } from '../../data/gearboxes.ts';
import type { GearboxPage, GearboxRecord } from '../../drivetrain/catalogue.ts';
import { TableDrive } from '../../drivetrain/table-drive.ts';
import type { Gearbox } from '../../drivetrain/topology.ts';
import { levelWhenIdle } from '../../designer/engine-level.ts';
import { buildEngine, type Engine } from '../../engine/kinematics.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { GEARBOX_PARTS } from '../../scene/gearbox/parts.ts';
import { registerParts } from '../../scene/parts-registry.ts';
import type { FreezeOptions } from '../../shell/freeze.ts';
import { phoneLayout } from '../../shell/phone.ts';
import type { DemoEntry, DemoStep as CardStep, PanelFrameSpec, PanelSizes, Route, Section, SectionContext, TimeCapabilities, Viewport } from '../../shell/section.ts';
import { beforeStartWords } from '../../shell/time.ts';
import { shoeOf, type Shoe } from '../../tyres/shoes.ts';
import { drivenTyreRadiusM } from '../../vehicle/car.ts';
import { parseTyreSize, rollingRadiusM } from '../../vehicle/tyre-size.ts';
import { hasDesignCopy } from '../../gearbox-designer/copyable.ts';
import type { GearboxDesign } from '../../gearbox-designer/design.ts';
import type { DesignRun } from '../../gearbox-designer/drive-run.ts';
import type { GearboxDesignerDash } from '../gearbox-designer/dash.ts';
import type { GearboxDesignerPage } from '../gearbox-designer/page.ts';
import { dashHeight } from '../widgets/dash-size.ts';
import { Ignition } from '../widgets/ignition.ts';
import { Pedal } from '../widgets/pedal.ts';
import { Tacho } from '../widgets/tacho.ts';
import { UnreadLink } from '../widgets/unread-link.ts';
import { gearboxArticleHtml } from './article.ts';
import type { EngineWithGearbox } from '../../scene/gearbox/engine-with-gearbox.ts';
import type { FrameState } from '../../scene/model-types.ts';
import { CAR_DEMO_IDS, carDemoIds, pullAwayDemo, shiftingDemo, usesCarDash, type CarDemo, type CarDemoId } from './car-demos.ts';
import type { TraceChart } from './trace-chart.ts';
import type { CarMode } from './car-mode.ts';
import type { PageLab, PageLabModule } from './page-lab.ts';
import { alwaysTurningSteps, type DemoStep } from './demo.ts';
import { designerDogKeys, GEARBOX_KEY_CONTEXTS, gearboxKeys } from './keys.ts';
import { GEARBOX_PAGES_SHOWN } from './load.ts';
import { dashHtml, panelHtml, resultsHtml, slowToolHtml, SLOW_RPM_DEFAULT, statusHtml, SVG_SOUND_OFF, SVG_SOUND_ON, toolsHtml } from './markup.ts';
import { GEARBOX_FRAME, gearboxSubHtml, modeText, tableDriveModes, type GearboxMode } from './page-frame.ts';
import { CardBody, demoTitle, failedStep, loadingStep, resultLine, showResult } from './demo-card.ts';
import { SetupPanel } from './setup-panel.ts';
import { ShowNote, tableRevs } from './table-show.ts';
import { tableLayout, type AnyTableDesc, type TableDesc, type TableLayout, type TableModel } from './table-layouts.ts';
import { traceChartHtml } from './trace-chart.ts';
import '../engines/engines.css';
import './gearboxes.css';
import { pageLookup, type PageLookup } from './page-scope.ts';

/** The designer in the shared panels: its parameters on the right, its figures on the left, 'Performance'. */
const DESIGNER_FRAME: PanelFrameSpec = { kind: 'designer', left: true };
/** Below this width a desktop has no room for both side panels and the stage: the settings open in place of the article. */
const BOTH_PANELS = 1200;
/** The model is rebuilt from the panel at most this often, s: the numbers follow every move, the gears a beat later. */
const REBUILD_S = 0.12;
/** The view from the model toward the camera: from the front left and above, so the gear stack shows along its length. */
const HOME: [number, number, number] = [-0.95, 0.5, 0.75];
const DEMO_ID = 'always-turning';
/** How far the camera stands back from the box's bounding sphere (Stage.fitScale): a long box leaves room at its sides. */
const FIT = 0.8;
const FIT_PHONE = 0.88;
/** The gear a demonstration step points at. */
const MARK = '#ffd27a';
/** The engine's shake in the view with the engine, as the engine pages have it by default. */
const ENGINE_SHAKE = 0.45;

/** The view with the engine, fetched the first time a visitor turns it on: the engine model is the engine pages'. */
const loadEngineView = (): Promise<typeof import('./engine-view.ts')> => withDictionaries(['engine-common'], () => import('./engine-view.ts'));

/**
 * The designer (#/gearboxes/designer, stage K10): its page, model and presets, fetched the first time it is opened or a
 * panel "Set up" carries its box there. The loader starts it alongside the section for a designer address.
 */
export const loadDesigner = (): Promise<typeof import('../gearbox-designer/page.ts')> =>
  withDictionaries(['engine-common', 'gearboxes', 'gearbox-parts', 'gearbox-designer', 'gearbox-dct', 'gearbox-sequential', 'engine-records', 'gearbox-records', 'driving', 'car-common'], () => import('../gearbox-designer/page.ts'));
type DesignerModule = Awaited<ReturnType<typeof loadDesigner>>;

/** The synchroniser's lab (stage K4, demonstration 4), fetched the first time it is opened. */
const loadSynchroLab = (): Promise<typeof import('./synchro-lab.ts')> =>
  withDictionaries(['engine-common', 'gearboxes', 'gearbox-parts', 'gearbox-synchro'], () => import('./synchro-lab.ts'));
/** The tooth lab (stage K8, demonstration 7), fetched the first time it is opened. */
const loadTeethLab = (): Promise<typeof import('./teeth-lab.ts')> =>
  withDictionaries(['engine-common', 'gearboxes', 'gearbox-teeth'], () => import('./teeth-lab.ts'));
/** The labs that take the stage, by their address (`?demo=`). */
const LABS: Record<string, () => Promise<PageLabModule>> = { synchro: loadSynchroLab, teeth: loadTeethLab };
/** The article's figures of the tooth (stage K8), fetched when an article has them. */
const loadTeethFigures = (): Promise<typeof import('./teeth-figures.ts')> => withDictionaries(['gearbox-teeth'], () => import('./teeth-figures.ts'));

/** The car mode, fetched with the catalogue's torque maps the first time a visitor gets in. */
const loadCarMode = (): Promise<typeof import('./car-mode.ts')> => withDictionaries(['engine-common', 'gearboxes', 'engine-records', 'driving'], () => import('./car-mode.ts'));

export type { GearboxMode };

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });

/** Everything a page needs that does not change with the panel. */
interface PageData {
  page: GearboxPage;
  /** The page's base gearbox or the variant the address names. */
  record: GearboxRecord;
  layout: TableLayout;
  engine: Engine;
  /** The driven tyre's rolling radius, and the reduction in the wheel hubs behind the box: 1 without one. */
  radiusM: number;
  hubRatio: number;
  tyre: string;
}

export class GearboxSection implements Section {
  readonly id = 'gearboxes' as const;
  readonly solidLabel = t('Коробка');
  private ctx!: SectionContext;
  private root!: PageLookup;
  private data!: PageData;
  private box!: Gearbox;
  /** The description the box was built from: a panel change that keeps it (the final drive) leaves the box alone. */
  private desc!: AnyTableDesc;
  private table!: TableDrive;
  private model: TableModel | null = null;
  /** The view with the engine: asked for, the module once loaded, and the composed model on the stage while it shows. */
  private withEngine = false;
  private engineView: typeof import('./engine-view.ts') | null = null;
  private composite: EngineWithGearbox | null = null;
  private readonly engineFrame: FrameState = { theta: 0, rpm: 0, load: 0, fuelCut: true, running: false, boost: 0, dt: 0, shake: ENGINE_SHAKE };
  /** The settings panel of the page shown. */
  setup!: SetupPanel<TableDesc>;
  private tacho!: Tacho;
  private pedal!: Pedal;
  /** The start button, and the designer's action column beside it while the designer shows (stage U6). */
  private ignition!: Pick<Ignition, 'on' | 'show'>;
  private away = false;
  /** The box was changed on the panel and its model waits to be rebuilt. */
  private rebuildDue = false;
  private sinceRebuild = 0;
  /** Before the first start the box turns as at idle. */
  private demoMode = true;
  private slowRpm = SLOW_RPM_DEFAULT;
  private explode = 0;
  private glow = true;
  private homedFor: FreezeOptions | null = null;
  /** The glowing shell over the gear a demonstration step is about, and that gear. */
  private marker: THREE.Mesh | null = null;
  private markerMaterial: THREE.MeshBasicMaterial | null = null;
  private markedGear: string | null = null;
  private demo: { steps: DemoStep[]; at: number } | null = null;
  /**
   * A demonstration in the car (2 and 3): which, the step shown, its steps' words, its result as last shown, and the
   * chart and the result line in the card's place under the step's words; one asked for before the car was on the
   * crank, and its step.
   */
  private carDemo: { id: CarDemoId; at: number; words: CardStep[]; result: string } | null = null;
  private carChart: HTMLElement | null = null;
  private carResult: HTMLElement | null = null;
  /** Drops what a demonstration in the car still counts (countThen). */
  private carWork: (() => void) | null = null;
  /** The tyres the address asked for, until the car is on the crank. */
  private askedTyre: Shoe | null = null;
  private pendingCarDemo: CarDemoId | null = null;
  private pendingCarStep = 0;
  /** The synchroniser's lab while it is open, and whether it was asked for while its chunk loads. */
  private lab: PageLab | null = null;
  private labWanted = false;
  /** Which lab is open or coming, and the step the card asked for. */
  private labId: string | null = null;
  private labStep = 0;
  /** The labs' host, which stands in the shell's card under the step's words while a lab is open. */
  private labBody!: CardBody;
  /** On the table or in the car, as the address has it (m=drive). */
  mode: GearboxMode = 'table';
  /** The car mode once loaded; `car.on` while the car is on the crank. */
  car: CarMode | null = null;
  /** Counts mode changes, so a car mode that loads late does not override a later choice. */
  private modeTicket = 0;
  /** The audio thread was stopped for the mute in the car (Drive.pause). */
  private pausedForMute = false;
  /** The gear the buttons show pressed, so the DOM is touched only on a change. */
  private pressedGear = '';
  /** Skeleton texts and states this section changes while it is shown, to give back on leave. */
  private readonly lent = new Map<HTMLElement, { hidden?: boolean }>();
  private fitScaleBefore = 0.68;
  /** The --tools-h the page had before this section measured its own row, to give back on leave. */
  private toolsHBefore = '';
  /** fitScaleBefore and toolsHBefore hold what the section found on coming: present() on another page keeps them. */
  private holding = false;
  /** Last texts of the readouts, so the DOM is touched only when they change. */
  private shown = { input: '', output: '', diff: '', gear: '', note: '' };
  /** What the readouts were last built from: the texts are built only when it changes, not every frame. */
  private readoutsFor = { rpm: NaN, engaged: '', selected: '', box: null as Gearbox | null, show: true };
  private showNote: ShowNote | null = null;
  /** The members' angles on the last frame, for their speeds: the teeth blur by them in real time. */
  private lastAngles: Float64Array | null = null;
  private blurSpeeds: Float64Array | null = null;
  private blurred = false;
  private readonly unlit = { angles: [] as ArrayLike<number>, sleeves: {} as Readonly<Record<string, number>>, meshPower: [] as number[] };
  /** The designer's code and page once loaded; `onDesigner` while its address is shown. */
  private designerModule: DesignerModule | null = null;
  designer: GearboxDesignerPage | null = null;
  /** The designer's dash on the shared widgets, made with its page. */
  private designerDash: GearboxDesignerDash | null = null;
  onDesigner = false;
  /** Says that a link named a design the designer cannot open. */
  private unread: UnreadLink | null = null;
  /** Counts designer entries, so a chunk that loads late does not open the designer over a later address. */
  private designerTicket = 0;
  /** The line under the page's name, markup. */
  private sub = '';
  /** The run of "Drive" being played back: its time, s, and who hears it. */
  private playback: { run: DesignRun; time: number; gear: string; at: (time: number | null) => void } | null = null;

  /** The one Drive of the site, as this section uses it. */
  get drive(): Drive {
    return this.ctx.audio.drive(this.data.engine);
  }

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    this.root = pageLookup(ctx);
    registerParts(GEARBOX_PARTS);
    const { slots } = ctx;
    ctx.tools.add(toolsHtml());
    ctx.tools.addSpeed(slowToolHtml());
    slots.status.add(statusHtml());
    this.labBody = new CardBody(this.el('gbx-lab'), this.root);
    slots.panel.add(panelHtml());
    slots.results.add(resultsHtml());
    slots.dash.add(dashHtml());
    this.data = this.pageData(this.pageId(ctx.router.current) ?? GEARBOX_PAGES_SHOWN[0]!);

    const drive = ctx.audio.drive(this.data.engine);
    drive.setEngine(this.data.engine);
    this.tacho = new Tacho();
    this.el('gbx-tacho').append(this.tacho.element);
    this.tacho.configure(this.data.engine.spec.redlineRpm);
    this.pedal = new Pedal(this.el('gbx-pedal-col'), {
      setThrottle: (value) => this.drive.setPedal(value),
      press: () => {
        this.car?.handBack();
        void this.pressThrottle();
      },
    });
    const ignition = new Ignition(this.el('gbx-control'), () => void this.toggleIgnition());
    this.ignition = {
      get on() {
        return ignition.on;
      },
      show: (on) => {
        ignition.show(on);
        this.designerDash?.engine(on);
      },
    };
    this.listen();
    const keys = gearboxKeys({
      gas: (on) => {
        // A finished demonstration's step lets go of the brake and the clutch it held when the visitor drives on.
        if (on) this.car?.handBack();
        this.pedal.holdKey(on);
      },
      ignition: () => void this.toggleIgnition(),
      mute: () => this.toggleMute(),
      gear: (name) => this.selectGear(name),
      brake: (on) => this.car?.holdBrakeKey(on),
      clutch: (on) => this.car?.holdClutchKey(on),
    });
    ctx.keys.bind('gearboxes', keys.gearboxes);
    ctx.keys.bind('gearboxes/drive', keys.drive);
    ctx.keys.bind(GEARBOX_KEY_CONTEXTS.designerDog[0], designerDogKeys((direction) => this.designerDash?.shift(direction)));
    // The row of view tools wraps on a phone and in the longer language; the first-visit callout and the scale bar stand
    // above it through --tools-h, which on the engine pages their systems view measures.
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => this.measureTools()).observe(slots.tools.parent);
    // The title block grows with a page's variants, down towards the wheel inset.
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => this.fitInset()).observe(slots.title.parent);
    this.showPage();
    this.present();
  }

  enter(route: Route, from: Route | null): void {
    // The shell's 'Take apart' is the section's, for each of its pages: another page clears it, so it is asked for on
    // every entry, and it starts assembled when this page comes after another one.
    if (from === null) this.explode = 0;
    this.ctx.tools.explode((x) => {
      this.explode = x;
      (this.composite ?? this.model)?.setExplode(x);
    });
    if (this.away) this.resume();
    if (route.page === 'designer') {
      // A car still on its way does not come over the designer, nor onto the page left while the designer loads.
      if (this.mode === 'table') this.modeTicket++;
      void this.enterDesigner(route);
      return;
    }
    this.designerTicket++;
    if (this.onDesigner) this.leaveDesigner();
    let id = this.pageId(route);
    if (!id) {
      // An address of a page not built yet, or of none: the first page, with the address saying so; an unknown
      // variant of a page shown: that page. The address is only rewritten, so the page shown follows here.
      const page = route.page === 'catalogue' && route.path[0] ? this.pageId({ ...route, path: [route.path[0]] }) : null;
      id = page ?? GEARBOX_PAGES_SHOWN[0]!;
      this.ctx.router.replace({ section: 'gearboxes', page: 'catalogue', path: [id] });
    }
    const otherPage = id !== this.data.record.id;
    if (otherPage) {
      this.data = this.pageData(id);
      // Another car of the page or another page: its own engine turns the box, running on if it ran.
      this.drive.setEngine(this.data.engine);
      this.tacho.configure(this.data.engine.spec.redlineRpm);
      this.showPage();
      this.present();
    }
    // The tyres an address names; one without them leaves the car on those it has.
    if (route.query.t !== undefined) {
      if (this.car?.on && !otherPage) this.car.panel.set({ tyre: shoeOf(route.query.t) });
      else this.askedTyre = shoeOf(route.query.t);
    }
    const carDemo = (CAR_DEMO_IDS as readonly string[]).includes(route.query.demo ?? '') ? (route.query.demo as CarDemoId) : null;
    // A demonstration in the car takes the page into the car.
    const mode: GearboxMode = route.query.m === 'drive' || carDemo ? 'drive' : 'table';
    // Another page or variant in the car puts its own car on the crank (or goes to the table if it has none to drive):
    // the old one would drive on under the new page's engine, box and gate.
    if (mode !== this.mode || (mode === 'drive' && (!this.car?.on || otherPage))) void this.setMode(mode);
    // On the table, and staying there: a car still on its way for an address left since does not come.
    else if (mode === 'table') this.modeTicket++;
    // The shell's card opens the demonstration the address names (demo-card.ts, DemoEntry.run); an address without one
    // closes what plays here first. One asked for on a page without a car to drive is dropped with the address.
    if (!route.query.demo) {
      this.closeDemo();
      this.closeCarDemo();
      this.closeLab(true);
      this.pendingCarDemo = null;
    }
  }

  leave(): void {
    this.away = true;
    this.designerTicket++;
    this.stopPlayback();
    this.designer?.leave();
    // The designer's dash columns are not in the page's scope (page-scope.ts), which hides the rest while another
    // gearbox page shows: they leave the dash with the page, and enterDesigner puts them back.
    if (this.onDesigner) {
      document.body.classList.remove('gbd-on');
      this.designerDash?.show(false, null);
    }
    this.closeDemo();
    this.closeCarDemo();
    this.closeLab(false);
    this.pendingCarDemo = null;
    this.modeTicket++;
    this.car?.leave();
    this.mode = 'table';
    if (this.pausedForMute) this.drive.pause(false);
    this.pausedForMute = false;
    this.pedal.reset();
    const drive = this.drive;
    drive.lock(null);
    drive.stop();
    this.ctx.keys.use([]);
    this.ctx.slots.partCard.hidden = true;
    this.ctx.stage.fitScale = this.fitScaleBefore;
    this.holding = false;
    // Off the stage before the next section's model comes; the box is rebuilt on return (present).
    const staged = this.composite ?? this.model;
    if (staged) {
      this.ctx.stage.release(staged);
      staged.dispose();
    }
    this.model = null;
    this.composite = null;
    for (const [el, was] of this.lent) {
      if (was.hidden !== undefined) el.hidden = was.hidden;
    }
    this.lent.clear();
    const root = document.documentElement.style;
    if (this.toolsHBefore) root.setProperty('--tools-h', this.toolsHBefore);
    else root.removeProperty('--tools-h');
  }

  private resume(): void {
    this.away = false;
    this.drive.setEngine(this.data.engine);
    // The designer's page comes back through enterDesigner, which presents it.
    if (!this.onDesigner) this.present();
  }

  layout({ width, small }: Viewport): PanelSizes {
    const narrow = width < 1500;
    return {
      right: narrow ? 360 : 400,
      // In the car the left panel holds the drive panel instead of the settings.
      left: narrow ? 300 : 340,
      dash: dashHeight(212, small),
      rightLabel: this.onDesigner ? t('Параметри') : t('Про коробку'),
    };
  }

  time(): TimeCapabilities {
    if (this.lab) return { modes: ['slowdown', 'real'], slowdown: this.labSlowdown };
    if (this.mode === 'drive') {
      const reason = t('В авто час іде справжній');
      return { modes: ['slow', 'readable', 'real'], unavailable: { slow: reason, readable: reason } };
    }
    return { modes: ['slow', 'readable', 'real'], ...(this.demoMode ? { words: beforeStartWords() } : {}) };
  }

  // ---- The page ----

  /** The gearbox record an address asks for (page or page/variant), if its page is one built so far. */
  private pageId(route: Route): string | null {
    // The gearbox designer's address (#/gearboxes/designer) comes with its own stage.
    if (route.page !== 'catalogue') return null;
    const id = route.path[0] ?? GEARBOX_PAGES_SHOWN[0]!;
    // The planetary automatic has a page of its own (pages.ts).
    const page = GEARBOX_PAGES_SHOWN.includes(id)
      ? GEARBOX_PAGES.find((p) => p.id === id && p.base.layout.kind !== 'planetary')
      : undefined;
    if (!page) return null;
    const variant = route.path[1];
    if (variant === undefined) return page.id;
    return page.variants.some((v) => v.id === `${page.id}/${variant}`) ? `${page.id}/${variant}` : null;
  }

  private pageData(id: string): PageData {
    const page = GEARBOX_PAGES.find((p) => p.id === id.split('/')[0])!;
    const record = [page.base, ...page.variants].find((r) => r.id === id)!;
    const car = record.car ? CARS[record.car] : undefined;
    const spec = car ? carEngineSpec(car.engine) : undefined;
    if (!car || !spec) throw new Error(`${id}: the page needs its car and the car's engine`);
    // A layshaft box needs its car's final drive; a transaxle has its own, in a car without a DriveCar too.
    const driveCar = driveCarById(car.id);
    // The driven wheels' tyre: the 911's rear ones are bigger than its front ones.
    const tyre = car.drive === 'fwd' ? car.tyre.size : (car.tyre.sizeRear ?? car.tyre.size);
    return {
      page,
      record,
      layout: tableLayout(record, driveCar?.finalDrive.ratio ?? null),
      engine: buildEngine(spec),
      radiusM: drivenTyreRadiusM(car),
      hubRatio: driveCar ? 1 : (drivelineById(car.id)?.front?.hubRatio ?? 1),
      tyre,
    };
  }

  /** What a page shows that the panel does not change: its title, article and settings, and the factory box. */
  private showPage(): void {
    const d = this.data;
    const { record, layout } = d;
    const car = record.car ? CARS[record.car]! : null;
    const facts = car ? engineFacts(car.engine) : undefined;
    const engineName = facts?.engineCode ? facts.engineCode : d.engine.spec.example;
    this.sub = gearboxSubHtml(record.name, car?.name ?? null, car ? { href: engineHref(car.engine), name: engineName, powerHp: facts?.powerHp ?? 0 } : null, (v) => num(v));
    // A new panel in a fresh element inside its host: the last page's panel leaves with its listeners, and the host,
    // one of the page's own elements (page-scope.ts), stays.
    const fresh = document.createElement('div');
    this.el('gbx-setup').replaceChildren(fresh);
    this.setup = new SetupPanel(
      fresh,
      {
        model: layout.setup!,
        labels: layout.labels!,
        radiusM: d.radiusM,
        hubRatio: d.hubRatio,
        tyre: d.tyre,
        redlineRpm: d.engine.spec.redlineRpm,
        reverse: layout.reverse(layout.factory),
        crawler: layout.crawler?.(layout.factory) ?? null,
        // A box the designer cannot copy (no DriveCar of its car) has no way there.
        ...(hasDesignCopy(record) ? { openDesigner: () => void this.openDesignerFromPanel() } : {}),
      },
      (desc) => this.boxChanged(desc),
      this.el('gbx-figures'),
    );
    this.el('gbx-article').innerHTML = gearboxArticleHtml({
      page: d.page,
      record,
      car,
      ratios: layout.ratios(layout.factory),
      reverse: layout.reverse(layout.factory),
      crawler: layout.crawler?.(layout.factory) ?? null,
      finalDrive: layout.finalDrive,
      hubRatio: d.hubRatio,
      engine: car ? { href: engineHref(car.engine), name: engineName, powerHp: facts?.powerHp ?? null, own: !engineById(car.engine) } : null,
      tyre: d.tyre,
      rollingRadiusMm: d.radiusM * 1000,
      demo: layout.demo,
    });
    const article = this.el('gbx-article');
    if (article.querySelector('[data-teeth-fig]')) void loadTeethFigures().then((m) => m.mountTeethFigures(article));
    this.desc = layout.factory;
    this.box = layout.build(layout.factory);
    this.table = new TableDrive(this.box, 'N');
    this.renderGears();
    // Another page or car closes the lab: it plays the box it was opened on. Only now, with the new page's box built:
    // closing puts a model of this.box on the stage, and the new page's layout cannot draw the old page's box.
    if (this.lab || this.labWanted) {
      this.ctx.demos.open(null);
      this.closeLab(true);
    }
    this.showTitle();
  }

  /**
   * What the page says of itself in the shared TitleBlock: its name and line, 'On the table / In the car' where its car can be
   * driven, the menu of the demonstrations of the mode shown, and on a desktop the button that brings 'Performance' back.
   */
  private showTitle(): void {
    if (this.away) return;
    if (this.onDesigner) {
      // The designer says what it is itself (its title.ts), 'Put in the car' its main action.
      this.ctx.demos.offer([]);
      if (this.designer) this.ctx.title.set(this.designer.titleState());
      return;
    }
    this.ctx.demos.offer(this.demos());
    this.setTitle();
  }

  private setTitle(): void {
    const figures = { key: 'gbx-figures', label: t('Показники'), run: () => this.toggleSetup() };
    this.ctx.title.set({
      title: this.data.layout.title,
      sub: this.sub,
      modes: tableDriveModes(this.ctx.router.current, this.mode, this.carModeOffered()),
      actions: [figures],
    });
  }

  /** The demonstrations and labs the menu offers: the table's on the table, the car's in the car. */
  private demos(): DemoEntry[] {
    const page = this;
    if (this.mode === 'drive') {
      const car = (id: CarDemoId): DemoEntry => ({
        id,
        title: demoTitle('manual', id),
        // The steps come from the car on the crank; until it is, the card says it is coming.
        get steps() {
          if (page.carDemo?.id === id) return page.carDemo.words;
          return (page.car?.on ? page.makeCarDemo(id).steps : [loadingStep()]).map((s) => ({ title: s.title, text: s.text, dash: usesCarDash(id) }));
        },
        run: (step, extra) => this.playCarDemo(id, step, extra),
        close: () => this.closeCarDemo(),
      });
      const { record } = this.data;
      return carDemoIds({ fourWheelDrive: !!record.car && CARS[record.car]?.drive === 'awd', amt: !!record.amt }).map(car);
    }
    if (!this.data.layout.demo) return [];
    const lab = (id: string): DemoEntry => ({
      id,
      title: demoTitle('manual', id),
      // The steps come with the lab's chunk.
      get steps() {
        return page.lab && page.labId === id ? page.lab.stepWords : [loadingStep()];
      },
      run: (step, extra) => this.playLab(id, step, extra),
      close: () => {
        this.closeLab(true);
        this.labBody.back();
      },
    });
    return [
      {
        id: DEMO_ID,
        title: demoTitle('manual', DEMO_ID),
        get steps() {
          return page.demo?.steps ?? alwaysTurningSteps(page.box, page.data.engine.spec.idleRpm);
        },
        run: (step) => this.playDemo(step),
        close: () => this.closeDemo(),
      },
      lab('synchro'),
      lab('teeth'),
    ];
  }

  /** A table's demonstration asked for from the article in the car: the page goes to the table, whose card opens it. */
  private openTableDemo(id: string): void {
    if (this.mode === 'table') {
      this.stayOnTable();
      this.ctx.demos.open(id);
      return;
    }
    this.ctx.router.replace({ query: { ...this.ctx.router.current.query, m: null, demo: id } });
    void this.setMode('table');
  }

  /** A table's demonstration while the car is still on its way: the page stays on the table, and the address says so. */
  private stayOnTable(): void {
    const { router } = this.ctx;
    if (this.mode !== 'table' || router.current.query.m !== 'drive') return;
    this.modeTicket++;
    router.replace({ query: { ...router.current.query, m: null } });
  }

  /** The line at the top of 'Performance' that says what the mode shown does; none in the designer. */
  private showModeNote(): void {
    const note = this.el('gbx-mode-note');
    note.textContent = modeText(this.mode);
    note.hidden = this.onDesigner;
  }

  /** The section on screen: the skeleton's labels for this page, the model on the stage, the panels, time and keys. */
  private present(): void {
    const { view, time, panels, stage } = this.ctx;
    const designer = this.onDesigner;
    // A catalogue page stands in the shared frame, whose panels are named alike on every page; the designer too, with
    // its 'Parameters' on the right and 'Performance' on the left (stage U6).
    panels.frame(designer ? DESIGNER_FRAME : GEARBOX_FRAME);
    this.lendHidden('#results-panel', false);
    this.lendHidden('#hint', true);
    document.title = t('{title}. Анатомія авто', { title: designer ? (this.designer?.title ?? this.data.layout.title) : this.data.layout.title });
    // Another page of the section shown in place keeps what the section found when it came.
    if (!this.holding) {
      this.holding = true;
      this.fitScaleBefore = stage.fitScale;
      this.toolsHBefore = document.documentElement.style.getPropertyValue('--tools-h');
    }
    this.measureTools();
    this.buildModel(false);
    this.model?.setView(view.mode);
    this.el('gbx-slow-tool').hidden = time.mode !== 'slow';
    // The engine in front of the box is offered in the car only: a page left in the car comes back on the table.
    this.el('gbx-engine-tool').hidden = this.mode !== 'drive';
    this.drive.lock(time.mode === 'slow' ? this.slowRpm : null);
    const small = phoneLayout();
    panels.setOpen('right', !small);
    // The figures stay open beside the page on a wide desktop, and beside the designer's parameters on every desktop
    // (the plan of one layout, LeftPanel).
    panels.setOpen('left', !small && (designer || window.innerWidth >= BOTH_PANELS));
    panels.relayout();
    this.ctx.keys.use(this.keyContexts());
    this.showTitle();
    this.showModeNote();
  }

  /** The panels or the window changed: the inset may meet the title block. */
  laidOut(): void {
    this.fitInset();
  }

  /**
   * The wheel inset stands above the view tools and the title block hangs from the top bar; where the block would reach
   * the full inset (a stage about 900 px tall with a page's variants listed), the inset takes the short stage's compact
   * form instead of covering the list, and where even that is in the way it crosses to the stage's right end.
   */
  private fitInset(): void {
    if (this.away) return;
    const inset = this.el('gbx-wheel-road');
    if (inset.hidden) return;
    const block = this.ctx.slots.title.parent;
    const crowded = (): boolean => inset.getBoundingClientRect().top < block.getBoundingClientRect().bottom + 8;
    inset.classList.remove('compact', 'aside');
    if (!crowded()) return;
    inset.classList.add('compact');
    if (crowded()) inset.classList.add('aside');
  }

  /** The height the row of view tools takes above the dash, for what stands over it (--tools-h). */
  private measureTools(): void {
    if (this.away) return;
    const row = this.ctx.slots.tools.parent;
    if (!row.offsetHeight) return;
    const style = getComputedStyle(row);
    const above = parseFloat(style.bottom) - parseFloat(style.getPropertyValue('--dash-h'));
    document.documentElement.style.setProperty('--tools-h', `${Math.round(row.offsetHeight + (Number.isFinite(above) ? above : 12))}px`);
    this.fitInset();
  }

  /** A box from the panel: the numbers now, the model on the next rebuild. */
  private boxChanged(desc: AnyTableDesc): void {
    if (desc === this.desc) return;
    this.desc = desc;
    const box = this.data.layout.build(desc);
    // Another speed count has other members: the old model cannot draw the new pose, so it goes on the next frame.
    const sameMembers = box.members.length === this.box.members.length && box.meshes.length === this.box.meshes.length;
    this.box = box;
    const gear = this.table.selected;
    const table = new TableDrive(box, box.states.some((s) => s.name === gear) ? gear : 'N');
    table.continueFrom(this.table);
    this.table = table;
    this.renderGears();
    this.rebuildDue = true;
    if (!sameMembers) this.sinceRebuild = REBUILD_S;
    if (this.demo) {
      this.demo.steps = alwaysTurningSteps(box, this.data.engine.spec.idleRpm);
      // The card tells the new box's figures.
      this.ctx.demos.follow(this.demo.at);
    }
    this.showDemoStep();
    // The panel is closed in the car, but should the box change there all the same, the car takes it, standing in neutral.
    if (this.car?.on) void this.setMode('drive');
  }

  private buildModel(keepCamera: boolean): void {
    // The lab has the stage; the box comes back when it closes.
    if (this.lab) {
      this.rebuildDue = false;
      return;
    }
    const model = this.data.layout.model(this.box, phoneLayout() ? 'low' : 'high');
    // With the engine in front only in the car: the table turns the box alone.
    const engineShown = this.withEngine && this.mode === 'drive' && this.engineView !== null;
    const composite = engineShown ? this.engineView!.withEngine(this.data.engine, model) : null;
    // The camera frames the engine too when it comes or goes.
    const keep = keepCamera && engineShown === (this.composite !== null);
    this.ctx.stage.setModel(composite ?? model, { home: HOME, keepCamera: keep, keepScale: keep, fitScale: phoneLayout() ? FIT_PHONE : FIT });
    this.model = model;
    this.composite = composite;
    (composite ?? model).setView(this.ctx.view.mode);
    (composite ?? model).setExplode(this.explode);
    this.rebuildDue = false;
    this.sinceRebuild = 0;
    this.ctx.slots.partCard.hidden = true;
    if (this.markedGear) this.mark(this.markedGear);
  }


  /** The gear buttons: R, N, the creeper of a box that has one and every forward speed. */
  private renderGears(): void {
    const { crawler } = this.box.spec;
    const speeds = this.box.states.filter((s) => s.kind === 'gear' && s.name !== 'R' && s.name !== crawler).map((s) => s.name);
    const names = ['R', 'N', ...(crawler ? [crawler] : []), ...speeds].filter((name) => name === 'N' || this.box.states.some((s) => s.name === name));
    const selected = this.table.selected;
    this.el('gbx-gears').innerHTML = names.map((name) => `<button type="button" data-gear="${name}"${name === crawler ? ` title="${t('Знижувальна передача')}" aria-label="${t('Знижувальна передача')}"` : ''} aria-pressed="${name === selected}">${name}</button>`).join('');
    this.pressedGear = selected;
    if (!this.designerDash) return;
    const sequential = this.designerDash.sequential;
    this.designerDash.gears(names, selected);
    // The dog box's drum has the keys E and Q while the designer shows it (keyContexts).
    if (sequential !== this.designerDash.sequential && this.onDesigner && !this.away && this.mode === 'table') this.ctx.keys.use(this.keyContexts());
  }

  /** The key contexts in use: the car's, the table's, and the designer's dog box on top of the table's. */
  private keyContexts(): readonly string[] {
    if (this.mode === 'drive') return GEARBOX_KEY_CONTEXTS.drive;
    return this.onDesigner && this.designerDash?.sequential ? GEARBOX_KEY_CONTEXTS.designerDog : GEARBOX_KEY_CONTEXTS.table;
  }

  private selectGear(name: string): void {
    if (!this.box.states.some((s) => s.name === name)) return;
    if (this.mode === 'drive') {
      // The car takes the gear through its auto clutch; the buttons follow what it asks for (frame).
      this.car?.gear(name);
      return;
    }
    this.table.select(name);
    this.pressGear(name);
  }

  private pressGear(name: string): void {
    if (name === this.pressedGear) return;
    this.pressedGear = name;
    for (const button of this.el('gbx-gears').querySelectorAll<HTMLButtonElement>('button')) button.setAttribute('aria-pressed', String(button.dataset.gear === name));
    this.designerDash?.gear(name);
  }

  // ---- The car ----

  /** On the table or in the car. The address says which (m=drive); a click writes it, and enter() comes here. */
  private async setMode(mode: GearboxMode): Promise<void> {
    // A page whose box the car cannot drive keeps to the table, whatever the address says.
    if (mode === 'drive' && !this.carModeOffered()) mode = 'table';
    const ticket = ++this.modeTicket;
    const { time, panels, keys } = this.ctx;
    if (mode === 'drive') {
      this.closeDemo();
      this.closeLab(true);
      const code = loadCarMode();
      this.ctx.loading.part(code);
      // Without it the page stays on the table; the shell has said so, and its button opens the address again.
      const module = await code.catch(() => null);
      if (!module) return;
      const { record } = this.data;
      if (ticket !== this.modeTicket || this.away || !record.car || !this.carModeOffered()) return;
      this.car ??= new module.CarMode(this.root, () => this.drive, this.ctx.runs, () => `#/engines/${CARS[record.car!]!.engine}?m=dyno`, (tyre) => this.writeTyre(tyre));
      this.mode = 'drive';
      if (this.askedTyre) this.car.panel.settings.tyre = this.askedTyre;
      this.askedTyre = null;
      this.car.enter(module.pageCarRecords(record.car, record, this.desc as TableDesc, this.setup.finalDrive));
      this.demoMode = false;
      if (this.pendingCarDemo) {
        this.startCarDemo(this.pendingCarDemo, this.pendingCarStep);
        this.pendingCarDemo = null;
      }
      // The drive panel takes the settings' place: open beside the article where both fit.
      panels.setOpen('left', window.innerWidth >= BOTH_PANELS);
      panels.relayout();
    } else {
      this.closeCarDemo();
      this.mode = 'table';
      this.car?.leave();
      if (this.pausedForMute) this.drive.pause(false);
      this.pausedForMute = false;
      // The buttons show the table's own gear again.
      this.pressedGear = '';
      this.pressGear(this.table.selected);
      panels.setOpen('left', !phoneLayout() && window.innerWidth >= BOTH_PANELS);
      panels.relayout();
    }
    // In the car only the real time runs; back on the table, whatever the visitor had chosen.
    time.restore();
    keys.use(this.keyContexts());
    // The modes, and the demonstrations of the mode now shown, in the TitleBlock; what the mode does over the stage.
    this.showTitle();
    this.showModeNote();
    this.el('gbx-engine-tool').hidden = mode !== 'drive';
    // The engine stands in front of the box only in the car.
    if ((this.composite !== null) !== (this.withEngine && mode === 'drive' && this.engineView !== null)) this.buildModel(false);
    this.syncSound();
  }

  /** The tyres of the car into the address; shod for the weather, as a car starts, goes unsaid. */
  private writeTyre(tyre: Shoe): void {
    const { router } = this.ctx;
    const { t: was, ...query } = router.current.query;
    if (this.away || shoeOf(was) === tyre) return;
    router.replace({ query: tyre === 'weather' ? query : { ...query, t: tyre } });
    // The way to the table and back carries the tyres: with the last ones in it, it would put them on again.
    this.setTitle();
  }

  /**
   * The car mode drives the page's car through its box: a layshaft box with the car's final drive on the axle, or a
   * transaxle with its own in the case (stage K6a). A car whose drive record has no dynamics yet stays on the table.
   */
  private carModeOffered(): boolean {
    const carId = this.data.record.car;
    return !this.onDesigner && !!carId && !!driveCarById(carId)?.dynamics;
  }

  // ---- The designer (stage K10) ----

  /** The designer's address: its page in place of the article and the panel, the design's box on the table. */
  private async enterDesigner(route: Route): Promise<void> {
    const ticket = ++this.designerTicket;
    if (!this.designerModule) {
      const code = loadDesigner();
      this.ctx.loading.page(code);
      const module = await code.catch(() => null);
      if (!module || ticket !== this.designerTicket || this.away) return;
      this.designerModule = module;
    }
    const module = this.designerModule;
    this.closeDemo();
    this.closeLab(false);
    // The lab's own slow-down goes with it, and so does the car's real time (setMode).
    if (this.mode === 'drive') void this.setMode('table');
    else this.ctx.time.restore();
    const page = (this.designer ??= this.makeDesigner(module));
    const wanted = module.GearboxDesignerPage.designFromRoute(route);
    const read = wanted !== null || (this.onDesigner && page.isActive && module.gearboxDesignerRoute(page.current).path[0] === route.path[0]);
    this.unread ??= new UnreadLink(this.ctx.status);
    this.unread.opened(route.path, read);
    // Back from another section the page was left (leave()): it comes back on the stage as on a first visit.
    if (!this.onDesigner || !page.isActive) {
      this.onDesigner = true;
      this.designerChrome(true);
      page.enter(wanted);
      this.ctx.title.set(page.titleState());
      this.present();
    } else if (wanted && module.gearboxDesignerRoute(page.current).path[0] !== route.path[0]) {
      // Another design's link opened over this one.
      page.open(wanted);
    }
  }

  private makeDesigner(module: DesignerModule): GearboxDesignerPage {
    const page = new module.GearboxDesignerPage({
      showBox: (d) => this.useDesign(d),
      soundEngine: (d) => this.designEngine(d),
      // The shell's TitleBlock names the page (and the tab's title) from what the designer says.
      heading: (state) => {
        if (!this.away && this.onDesigner) this.ctx.title.set(state);
      },
      showParams: () => this.ctx.panels.reveal('right'),
      startEngine: () => void this.pressThrottle(),
      play: (run, at) => {
        this.stopPlayback();
        this.demoMode = false;
        this.ctx.time.refresh();
        this.playback = { run, time: 0, gear: '', at };
      },
      stopPlay: () => this.stopPlayback(),
      carCard: () => this.ctx.status.card('into-car'),
    });
    this.el('gbx-designer-params').append(page.controlsHost);
    this.el('gbx-designer-results').append(page.results.root);
    this.designerDash = new module.GearboxDesignerDash(
      this.ctx.slots.dash.parent,
      {
        ignition: () => void this.toggleIgnition(),
        mute: (muted) => this.ctx.audio.level.setMuted(muted),
        volume: (value) => this.ctx.audio.level.setVolume(value),
        gear: (name) => this.selectGear(name),
      },
      this.ctx.audio.level.volume,
    );
    this.designerDash.engine(this.ignition.on);
    this.syncSound();
    return page;
  }

  private leaveDesigner(): void {
    this.stopPlayback();
    this.designer?.leave();
    this.unread?.close();
    this.onDesigner = false;
    this.designerChrome(false);
    if (!this.away) this.ctx.keys.use(this.keyContexts());
  }

  /**
   * What the catalogue shows and the designer does not, and the other way round. The designer is on the shared regions
   * (stage U6): the shell's TitleBlock names it, its panels are the frame's 'Performance' and 'Parameters', and its dash
   * has the shared action column and gear selector in place of the table's start button and gear buttons. The
   * catalogue's panel bodies are the frame's tabs, whose `hidden` the shell writes: the designer takes them out with an
   * attribute of its own instead.
   */
  private designerChrome(on: boolean): void {
    this.el('gbx-control').hidden = on;
    this.el('gbx-gears').hidden = on;
    document.body.classList.toggle('gbd-on', on);
    this.designerDash?.show(on, this.el('gbx-gears').parentElement);
    this.ctx.panels.frame(on ? DESIGNER_FRAME : GEARBOX_FRAME);
    this.el('gbx-designer-params').hidden = !on;
    this.el('gbx-designer-results').hidden = !on;
    this.el('gbx-article').toggleAttribute('data-gbx-off', on);
    this.el('gbx-setup').toggleAttribute('data-gbx-off', on);
    this.el('gbx-figures').toggleAttribute('data-gbx-off', on);
  }

  /** A design whose geometry changed: its box on the table, rebuilt in 3D on the next rebuild. */
  private useDesign(d: GearboxDesign): void {
    const module = this.designerModule!;
    const record = module.designTableRecord(d);
    const layout: TableLayout = { ...module.designTableLayout(d, record), demo: false, title: d.name || t('Своя коробка') };
    const first = this.data.record.id !== 'designer';
    const kindChanged = this.data.layout.kind !== layout.kind;
    this.data = { ...this.data, record, layout, radiusM: rollingRadiusM(parseTyreSize(d.tyreSize)), hubRatio: 1, tyre: d.tyreSize };
    if (first) {
      this.desc = layout.factory;
      this.box = layout.build(layout.factory);
      this.table = new TableDrive(this.box, 'N');
      this.renderGears();
      this.rebuildDue = true;
      return;
    }
    this.boxChanged(layout.factory);
    // Another layout draws with another model, whatever its member count.
    if (kindChanged) this.sinceRebuild = REBUILD_S;
  }

  /** The design's engine on the crank and on the dial: a catalogue engine or one built in the engine designer. */
  private designEngine(d: GearboxDesign): void {
    const spec = this.designerModule?.engineSource(d.engine)?.spec;
    if (!spec) return;
    const engine = buildEngine(spec);
    this.data = { ...this.data, engine };
    this.drive.setEngine(engine);
    this.tacho.configure(engine.spec.redlineRpm);
    this.levelEngine(engine);
  }

  /** An engine from the engine designer has no loudness of its own: it is measured while the page is idle. */
  private levelEngine(engine: Engine): void {
    levelWhenIdle(
      engine,
      (step) => this.ctx.idle.add(step),
      () => this.data.engine === engine,
      (levelled, trim) => {
        this.data = { ...this.data, engine: levelled };
        if (!this.away) this.drive.setTrim(trim);
      },
    );
  }

  private readonly designerAgain = (): void => void this.openDesignerFromPanel();

  /** The panel "Set up" carries its box to the designer, as a design of its own when it was changed. */
  private async openDesignerFromPanel(): Promise<void> {
    const ticket = this.designerTicket;
    if (!this.designerModule) {
      const code = loadDesigner();
      this.ctx.loading.part(code, this.designerAgain);
      const module = await code.catch(() => null);
      if (!module) return;
      this.designerModule = module;
      // The visitor has gone elsewhere meanwhile: they are not taken to the designer from there.
      const now = this.ctx.router.current;
      if (this.away || ticket !== this.designerTicket || now.section !== 'gearboxes' || now.page !== 'catalogue') return;
    }
    const module = this.designerModule;
    const d = module.designFromTable(this.data.record.id, this.desc as TableDesc, this.setup.finalDrive);
    if (d) this.ctx.router.push(module.gearboxDesignerRoute(d));
  }

  /** One frame of the run's playback: the engine held at the run's speed with its throttle, the box in its gear. */
  private stepPlayback(dt: number): void {
    const p = this.playback!;
    p.time += dt;
    const samples = p.run.samples;
    const last = samples[samples.length - 1];
    if (!last || p.time > last.t) {
      this.stopPlayback();
      return;
    }
    let lo = 0;
    let hi = samples.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (samples[mid]!.t <= p.time) lo = mid;
      else hi = mid - 1;
    }
    const s = samples[lo]!;
    this.drive.lock(s.rpm);
    this.drive.setPedal(s.throttle);
    const gear = p.run.gearNames[s.gear - 1] ?? 'N';
    if (gear !== p.gear) {
      p.gear = gear;
      this.table.select(gear);
      this.pressGear(gear);
    }
    p.at(p.time);
  }

  private stopPlayback(): void {
    const p = this.playback;
    if (!p) return;
    this.playback = null;
    this.drive.lock(this.ctx.time.mode === 'slow' ? this.slowRpm : null);
    this.drive.setPedal(0);
    this.table.select('N');
    this.pressGear('N');
    p.at(null);
  }

  // ---- Controls ----

  private listen(): void {
    const { view, time } = this.ctx;
    view.onChange((mode) => {
      if (this.away) return;
      (this.composite ?? this.model)?.setView(mode);
      this.lab?.setView(mode);
    });
    time.onChange((mode) => {
      if (this.away) return;
      this.el('gbx-slow-tool').hidden = mode !== 'slow';
      this.drive.lock(mode === 'slow' ? this.slowRpm : null);
    });
    this.el('gbx-gears').addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-gear]');
      if (button) this.selectGear(button.dataset.gear!);
    });
    this.el<HTMLInputElement>('gbx-slow-rpm').addEventListener('input', (event) => {
      this.slowRpm = Number((event.target as HTMLInputElement).value);
      this.el('gbx-slow-value').textContent = String(this.slowRpm);
      if (time.mode === 'slow') this.drive.lock(this.slowRpm);
    });
    this.el<HTMLInputElement>('gbx-with-engine').addEventListener('change', (event) => {
      this.withEngine = (event.target as HTMLInputElement).checked;
      void this.showEngine();
    });
    this.el<HTMLInputElement>('gbx-glow').addEventListener('change', (event) => {
      this.glow = (event.target as HTMLInputElement).checked;
    });
    this.el<HTMLInputElement>('gbx-volume').addEventListener('input', (event) => {
      this.ctx.audio.level.setVolume(Number((event.target as HTMLInputElement).value));
    });
    this.el('gbx-mute').addEventListener('click', () => this.toggleMute());
    // The site's one level: a mute pressed on another page shows on the button here.
    this.ctx.audio.level.onChange(() => this.syncSound());
    this.syncSound();
    this.el('gbx-article').addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('[data-demo]');
      if (!button) return;
      if (phoneLayout()) {
        this.ctx.panels.setOpen('right', false);
        this.ctx.panels.relayout();
      }
      this.openTableDemo(button.dataset.demo === 'teeth' ? 'teeth' : DEMO_ID);
    });
  }

  private readonly engineAgain = (): void => {
    this.el<HTMLInputElement>('gbx-with-engine').checked = this.withEngine = true;
    void this.showEngine();
  };

  /** Builds the model again with the engine in front, or without it, fetching the engine's code the first time. */
  private async showEngine(): Promise<void> {
    if (this.withEngine && !this.engineView) {
      const code = loadEngineView();
      const box = this.el<HTMLInputElement>('gbx-with-engine');
      this.ctx.loading.part(code, this.engineAgain);
      const view = await code.catch(() => null);
      if (!view) {
        box.checked = this.withEngine = false;
        return;
      }
      this.engineView = view;
      if (this.away) return;
    }
    if (this.withEngine === (this.composite !== null)) return;
    this.buildModel(false);
  }

  private toggleSetup(): void {
    const { panels } = this.ctx;
    const open = !panels.isOpen('left');
    panels.setOpen('left', open);
    // A narrow desktop has room for one side panel beside the stage.
    if (open && window.innerWidth < BOTH_PANELS) panels.setOpen('right', false);
    panels.relayout();
  }

  private toggleMute(): void {
    const { level } = this.ctx.audio;
    level.setMuted(!level.muted);
  }

  /** The sound buttons as the site's level is, and what a mute does in the car. */
  private syncSound(): void {
    const { volume, muted } = this.ctx.audio.level;
    // In the car a mute stops the audio thread: the main-thread copy drives on, and the car comes back to it unmuted.
    const pause = muted && this.mode === 'drive';
    if (pause !== this.pausedForMute) {
      this.pausedForMute = pause;
      this.drive.pause(pause);
    }
    const button = this.el('gbx-mute');
    button.innerHTML = muted ? SVG_SOUND_OFF : SVG_SOUND_ON;
    button.setAttribute('aria-pressed', String(muted));
    const slider = this.el<HTMLInputElement>('gbx-volume');
    if (Number(slider.value) !== volume) slider.value = String(volume);
    this.designerDash?.muted(muted);
    this.designerDash?.volume(volume);
  }

  private async toggleIgnition(): Promise<void> {
    const drive = this.drive;
    const state = drive.snapshot().state;
    if (state === 'running' || state === 'cranking' || drive.startPending) {
      this.car?.stopping();
      drive.stop();
      this.ignition.show(false);
      return;
    }
    // In gear with the driver's own clutch up the starter would push the car: as in a real one, it is not allowed.
    const blocked = this.car?.on ? this.car.startBlocked() : null;
    if (blocked) {
      this.car!.say(blocked);
      return;
    }
    // The engine is the box's: starting it closes the lab, which plays a shift of its own.
    if (this.lab) this.ctx.demos.open(null);
    this.demoMode = false;
    this.ctx.time.refresh();
    this.ignition.show(true);
    await drive.startWhenReady();
  }

  private async pressThrottle(): Promise<void> {
    const state = this.drive.snapshot().state;
    if ((state === 'off' || state === 'stopping') && !this.drive.startPending) await this.toggleIgnition();
  }

  // ---- Demonstration 1 ----

  /** Shows step `at` of why the gears always turn (the card's Back, Again, Next); the first opens it. */
  private playDemo(at: number): void {
    if (!this.data.layout.demo) return;
    if (!this.demo) {
      this.stayOnTable();
      this.closeCarDemo();
      this.demo = { steps: alwaysTurningSteps(this.box, this.data.engine.spec.idleRpm), at: 0 };
    }
    this.demo.at = Math.max(0, Math.min(this.demo.steps.length - 1, at));
    this.showDemoStep();
  }

  // ---- Demonstration 4: the synchroniser's lab ----

  private labSlowdown: readonly number[] = [0.1];
  /** The settings panel was open when the lab came. */
  private leftBeforeLab = false;

  /** Plays step `at` of a lab (the card's Back, Again, Next): the first opens it, its chunk fetched the first time. */
  private playLab(id: string, at: number, extra: HTMLElement): void {
    this.labBody.into(extra);
    if (this.lab && this.labId === id) {
      this.lab.go(at, at === this.lab.step);
      return;
    }
    this.labStep = at;
    this.stayOnTable();
    this.openLab(id);
  }

  private openLab(id: string): void {
    // Another lab gives way first.
    if ((this.lab || this.labWanted) && this.labId !== id) this.closeLab(true);
    if (this.lab || this.labWanted || !this.data.layout.demo) return;
    this.labWanted = true;
    this.labId = id;
    LABS[id]!().then((module) => {
      if (!this.labWanted || this.labId !== id || this.away || this.mode !== 'table') {
        if (this.labId === id) this.labWanted = false;
        return;
      }
      const host = this.el('gbx-lab');
      const { time } = this.ctx;
      const lab = module.openPageLab(host, this.box, {
        stage: this.ctx.stage,
        time,
        view: () => this.ctx.view.mode,
        muted: () => this.ctx.audio.level.muted,
        volume: () => this.ctx.audio.level.volume,
        told: (step, words) => this.ctx.demos.follow(step, words),
      });
      if (!lab) {
        this.labWanted = false;
        host.innerHTML = '';
        return;
      }
      this.labWanted = false;
      this.closeDemo();
      // The lab plays its own shift: the live engine stops, the box leaves the stage to the close-up.
      this.pedal.reset();
      const drive = this.drive;
      drive.lock(null);
      drive.stop();
      this.ignition.show(false);
      this.demoMode = true;
      const staged = this.composite ?? this.model;
      if (staged) {
        this.ctx.stage.release(staged);
        staged.dispose();
      }
      this.model = null;
      this.composite = null;
      this.mark(null);
      this.ctx.slots.partCard.hidden = true;
      this.labSlowdown = module.LAB_SLOWDOWN;
      host.hidden = false;
      // The close-up needs the middle of the stage beside the card: the settings make room on a desktop, as the article
      // has for any card (demo-room.ts).
      const { panels } = this.ctx;
      this.leftBeforeLab = panels.isOpen('left');
      if (!phoneLayout()) panels.setOpen('left', false);
      this.lab = lab;
      time.refresh();
      this.lab.go(this.labStep, false);
      panels.relayout();
    }, (error: unknown) => {
      console.error(error);
      if (this.labId !== id || !this.labWanted) return;
      this.labWanted = false;
      this.ctx.demos.follow(this.labStep, failedStep());
    });
  }

  /** Closes the lab; `rebuild` puts the box back on the stage (not when the section leaves). */
  private closeLab(rebuild: boolean): void {
    this.labWanted = false;
    const lab = this.lab;
    if (!lab) return;
    this.lab = null;
    lab.dispose();
    const host = this.el('gbx-lab');
    host.hidden = true;
    host.innerHTML = '';
    if (!rebuild) {
      const model = lab.sceneModel;
      if (model) {
        this.ctx.stage.release(model);
        model.dispose();
      }
      return;
    }
    this.buildModel(false);
    const { time, panels } = this.ctx;
    if (this.leftBeforeLab && this.mode === 'table') panels.setOpen('left', true);
    time.restore();
    // Once the lab's slowdown has left the tool row, over which the box is framed: the row is lower without it.
    panels.relayout();
  }

  // ---- Demonstrations 2 and 3, in the car ----

  private makeCarDemo(id: CarDemoId): CarDemo {
    if (id === 'dmf') return this.car!.dmfDemo();
    if (id === 'shunt') return this.car!.shuntDemo();
    if (id === 'gear-sound') return this.car!.gearSoundDemo();
    // An address may ask for the SMG demonstration on a car whose box has no actuator: the shifting one instead.
    if (id === 'smg' && this.car!.carDrive?.gearbox.amt) return this.car!.smgDemo();
    return id === 'pull-away' ? pullAwayDemo() : shiftingDemo(this.car!.carDrive!);
  }

  /**
   * Plays step `at` of a demonstration in the car (the card's Back, Again, Next), its chart and result under the step's
   * words; one asked for before the car is on the crank starts when it is.
   */
  private playCarDemo(id: CarDemoId, at: number, extra: HTMLElement): void {
    const chart = document.createElement('div');
    chart.className = 'gbx-demo-chart';
    chart.hidden = true;
    extra.append(chart);
    this.carChart = chart;
    this.carResult = resultLine(extra);
    if (this.car?.on && this.mode === 'drive') this.startCarDemo(id, at);
    else {
      this.pendingCarDemo = id;
      this.pendingCarStep = at;
    }
  }

  /** Runs a step of a demonstration in the car from its start: a fresh script, so a step can be seen again. */
  private startCarDemo(id: CarDemoId, at: number): void {
    const car = this.car;
    if (!car?.on) return;
    this.closeDemo();
    const demo = this.makeCarDemo(id);
    at = Math.max(0, Math.min(demo.steps.length - 1, at));
    this.carDemo = { id, at, words: demo.steps.map((s) => ({ title: s.title, text: s.text, dash: usesCarDash(id) })), result: '' };
    // The card read a placeholder while the car came: now the demonstration's own steps.
    this.ctx.demos.follow(at);
    showResult(this.carResult, '');
    this.countThen(demo.before?.() ?? null, () => {
      const step = car.startDemo(demo, at, {
        gas: (value) => this.drive.setPedal(value),
        start: () => void this.pressThrottle(),
      });
      const chart = step.chart ?? null;
      const work = step.work?.() ?? null;
      if (work) this.countThen(work, () => this.showDemoChart(chart));
      else this.showDemoChart(chart);
    });
  }

  /** Counts the work between the frames and then goes on; the card says so meanwhile. A demonstration closed or changed drops it. */
  private countThen(work: Generator<void, unknown, void> | null, then: () => void): void {
    this.dropCarWork();
    if (!work) {
      then();
      return;
    }
    showResult(this.carResult, t('Рахуємо…'));
    const drop = this.ctx.idle.add(() => {
      if (!work.next().done) return false;
      this.dropCarWork();
      showResult(this.carResult, '');
      then();
      return true;
    });
    this.carWork = drop;
  }

  private dropCarWork(): void {
    this.carWork?.();
    this.carWork = null;
  }

  /** A step's chart (stage K18a), drawn once the card has painted: the model takes a moment to compute it. */
  private showDemoChart(chart: (() => TraceChart) | null): void {
    const el = this.carChart;
    if (!el) return;
    el.replaceChildren();
    el.hidden = !chart;
    if (!chart) return;
    const demo = this.carDemo;
    requestAnimationFrame(() =>
      setTimeout(() => {
        if (this.carDemo === demo) el.innerHTML = traceChartHtml(chart());
      }, 0),
    );
  }

  private closeCarDemo(): void {
    if (!this.carDemo) return;
    this.dropCarWork();
    this.carDemo = null;
    this.car?.stopDemo();
    this.drive.setPedal(0);
    this.carChart = null;
    this.carResult = null;
  }

  /** The step's numbers as they come, shown once it has done its part. */
  private showCarDemoResult(): void {
    const demo = this.carDemo;
    const car = this.car;
    // The numbers are counted with the chart: until then the card says that it counts.
    if (!demo || !car || this.carWork) return;
    const text = car.demoDone ? car.demoResult() : '';
    if (text === demo.result) return;
    demo.result = text;
    showResult(this.carResult, text);
  }

  private closeDemo(): void {
    if (!this.demo) return;
    this.demo = null;
    this.mark(null);
  }

  private showDemoStep(): void {
    const demo = this.demo;
    if (!demo) return;
    demo.at = Math.min(demo.at, demo.steps.length - 1);
    const step = demo.steps[demo.at]!;
    this.selectGear(step.gear);
    this.mark(step.focus ?? null);
  }

  /**
   * Lights up the gear a step is about: a glowing shell of the same teeth, a child of the gear, so it turns with it.
   * The camera stays where the visitor put it.
   */
  private mark(gear: string | null): void {
    this.marker?.removeFromParent();
    this.marker = null;
    this.markedGear = gear;
    const mesh = gear ? this.model?.gearMesh(gear) : undefined;
    if (!mesh) return;
    this.markerMaterial ??= new THREE.MeshBasicMaterial({ color: MARK, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
    const marker = new THREE.Mesh(mesh.geometry, this.markerMaterial);
    marker.scale.setScalar(1.035);
    marker.renderOrder = 50;
    marker.raycast = () => undefined;
    mesh.add(marker);
    this.marker = marker;
  }

  // ---- Frame ----

  frame(dt: number): void {
    this.pedal.frame(dt);
    const { stage, time } = this.ctx;
    const frozen = time.frozen;
    if (this.lab) {
      this.lab.update(frozen ? 0 : dt);
      if (frozen && frozen !== this.homedFor) {
        this.homedFor = frozen;
        stage.freeze({ quality: frozen.quality, orbit: frozen.orbit });
      } else if (!frozen) this.homedFor = null;
      return;
    }
    if (this.playback) this.stepPlayback(frozen ? 0 : dt);
    const snap = this.ctx.audio.snapshot;
    const spec = this.data.engine.spec;
    const running = snap !== null && (snap.state === 'running' || snap.state === 'cranking');
    const engineRpm = snap?.rpm ?? 0;
    const revs = tableRevs(time.mode, { show: this.demoMode, running, rpm: engineRpm, idleRpm: spec.idleRpm, redlineRpm: spec.redlineRpm, slowRpm: this.slowRpm });
    // The box turns by itself before the first start only for a visitor who has nothing against it.
    const still = this.demoMode && time.calm && time.mode !== 'slow';
    const carPose = this.car?.on ? this.car.frame(frozen ? 0 : dt, snap, this.ctx.panels.isOpen('left')) : null;
    if (!this.car?.on) this.table.step(frozen ? 0 : dt, still ? 0 : revs.seen);
    else if (snap?.vehicle) this.pressGear(snap.vehicle.selected);
    if (this.model) {
      if (this.rebuildDue && (this.sinceRebuild += dt) >= REBUILD_S) this.buildModel(true);
      const pose = carPose ?? this.table.frame();
      this.blur(pose.angles, time.mode === 'real' && !frozen ? dt : 0);
      if (this.composite && snap) this.updateEngine(snap, running, dt, frozen !== null);
      if (this.glow) this.model.update(pose);
      else {
        this.unlit.angles = pose.angles;
        this.unlit.sleeves = pose.sleeves;
        if (this.unlit.meshPower.length !== pose.meshPower.length) this.unlit.meshPower = pose.meshPower.map(() => 0);
        this.model.update(this.unlit);
      }
    } else if (this.rebuildDue) {
      this.buildModel(true);
    }
    if (!frozen) {
      this.homedFor = null;
    } else if (frozen !== this.homedFor) {
      this.homedFor = frozen;
      stage.freeze({ quality: frozen.quality, orbit: frozen.orbit });
    }

    this.showNote ??= new ShowNote(this.el('gbx-show-note'));
    this.showNote.set(this.demoMode && !this.car?.on);
    this.tacho.update(revs.tacho, running && snap!.fuelCut && engineRpm > spec.redlineRpm - 200);
    if (!this.car?.on) this.readouts(revs.figures);
    else this.showCarDemoResult();
    if (running !== this.ignition.on && !this.demoMode && !this.drive.startPending) this.ignition.show(running);
  }

  /** The engine in front of the box turns by the crank angle, as on its own page in real time. */
  private updateEngine(snap: NonNullable<SectionContext['audio']['snapshot']>, running: boolean, dt: number, held: boolean): void {
    const f = this.engineFrame;
    f.theta = snap.angle;
    f.rpm = snap.rpm;
    f.load = snap.load;
    f.fuelCut = snap.fuelCut;
    f.running = running;
    f.boost = snap.boost;
    f.dt = dt;
    f.held = held;
    f.valves = snap.valves;
    this.composite!.engine.update(f);
  }

  /** Each member's speed from its angle a frame ago, for the teeth's blur; none outside real time. */
  private blur(angles: ArrayLike<number>, dt: number): void {
    const model = this.model;
    if (!model?.setBlur) return;
    const n = angles.length;
    if (!(dt > 0)) {
      this.lastAngles = null;
      if (this.blurred) model.setBlur(null);
      this.blurred = false;
      return;
    }
    if (this.lastAngles?.length !== n) {
      this.lastAngles = Float64Array.from(angles);
      this.blurSpeeds = new Float64Array(n);
      return;
    }
    const speeds = this.blurSpeeds!;
    for (let i = 0; i < n; i++) {
      // Smoothed over a few frames, so one long frame does not flash the gears.
      const omega = (angles[i]! - this.lastAngles[i]!) / dt;
      speeds[i]! += (omega - speeds[i]!) * Math.min(1, dt * 12);
      this.lastAngles[i] = angles[i]!;
    }
    model.setBlur(speeds);
    this.blurred = true;
  }

  /** Shaft speeds and the gear's ratio under the dash's gear buttons. */
  private readouts(rpm: number): void {
    const engaged = this.table.engaged;
    const was = this.readoutsFor;
    const whole = Math.round(rpm);
    if (whole === was.rpm && engaged === was.engaged && this.table.selected === was.selected && this.box === was.box && was.show === this.demoMode) return;
    was.rpm = whole;
    was.engaged = engaged;
    was.selected = this.table.selected;
    was.box = this.box;
    was.show = this.demoMode;
    const state = this.box.states.find((s) => s.name === engaged);
    const layout = this.data.layout;
    const { output: own, diff: overall } = layout.shafts(this.box, state);
    const speed = (ratio: number | null): string =>
      ratio === null ? t('стоїть') : t('{rpm} об/хв', { rpm: num(Math.abs(rpm / ratio)) }) + (ratio < 0 && whole > 0 ? ` ${t('назад')}` : '');
    const input = t('{rpm} об/хв', { rpm: num(rpm) });
    const output = speed(own);
    const gear = own === null ? (this.table.selected === 'N' ? t('нейтраль') : '…') : t('число {ratio}', { ratio: num(Math.abs(own), 3) });
    // With no gear in, the layout's words say that the gears turn: not under an engine that has been stopped.
    const note = whole === 0 && !this.demoMode && own === null ? t('Двигун стоїть, тож вали теж') : layout.note(this.box, state);
    const s = this.shown;
    if (input !== s.input) this.el('gbx-input-rpm').textContent = s.input = input;
    if (output !== s.output) this.el('gbx-output-rpm').textContent = s.output = output;
    const diffRow = this.el('gbx-diff-row');
    diffRow.hidden = !layout.finalInside;
    const diff = layout.finalInside ? speed(overall) : '';
    if (diff !== s.diff) this.el('gbx-diff-rpm').textContent = s.diff = diff;
    if (gear !== s.gear) this.el('gbx-gear-text').textContent = s.gear = gear;
    if (note !== s.note) this.el('gbx-gear-note').textContent = s.note = note;
  }

  // ---- Helpers ----

  private el<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.root.querySelector<T>(`#${id}`)!;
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
