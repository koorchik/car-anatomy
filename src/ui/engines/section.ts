// The engines section: the catalogue, the designer and the oil on track, with the dyno, the systems layers, the force
// arrows and the valve gear's labels on top. A thin dispatcher over those pages: what they share (the engine on stage,
// its sound, the dash and the frame) lives here. This module and what it imports make the catalogue's chunk; the
// designer, the oil page and the features load on first use (chunks.ts, features.ts).

import type { Drive } from '../../audio/drive.ts';
import type { Engine } from '../../engine/kinematics.ts';
import { liveScratch, liveTiming, type ValveState } from '../../engine/valve-control.ts';
import { plural, t } from '../../i18n/t.ts';
import type { EngineModel, ViewMode } from '../../scene/model-types.ts';
import { PARTS } from '../../scene/parts-info.ts';
import { registerParts } from '../../scene/parts-registry.ts';
import { PistonEngineModel } from '../../scene/piston-engine.ts';
import { RotaryEngineModel } from '../../scene/rotary-engine.ts';
import { CrankRpm } from '../../shared/units.ts';
import type { FreezeOptions } from '../../shell/freeze.ts';
import { PANEL_LEFT_W, PANEL_RIGHT_W } from '../../shell/panels.ts';
import { phoneLayout } from '../../shell/phone.ts';
import type { PanelSizes, Route, Section, SectionContext, StatusCard, TimeCapabilities, Viewport } from '../../shell/section.ts';
import { beforeStartWords, readableDegreesPerSecond } from '../../shell/time.ts';
import { IDLE_LOAD, shownAdvance, type SystemsFrame } from '../../systems/sim.ts';
import { dashHeight } from '../widgets/dash-size.ts';
import { CataloguePage } from './catalogue-page.ts';
import { DESIGNER, TORQUE } from './chunks.ts';
import { CylinderMode } from './cylinder-host.ts';
import { EngineDash } from './dash.ts';
import type { DesignerHost } from './designer-host.ts';
import { $ } from './dom.ts';
import { EngineFeatures } from './features.ts';
import { ENGINE_KEY_CONTEXTS, engineKeys } from './keys.ts';
import { afterDashHtml, badgeHtml, dashHtml, panelHtml, resultsHtml, SLOW_RPM_DEFAULT, slowToolHtml, systemsReadoutHtml, toolsHtml } from './markup.ts';
import { enginesPage, type EnginesPage } from './routes.ts';
import { EngineSettings, type SettingsState } from './settings.ts';
import { SumpMode } from './sump-host.ts';
import { engineModes } from './title.ts';
import './engines.css';

/** Load the chambers are lit for while the page turns its engine gently before the first start. */
const DEMO_LOAD = 0.35;
/** No cylinder resting, shared so that the frame does not make a new list each time. */
const NONE_RESTING: number[] = [];

/** The classes on <body> with which the engine pages and features style the shared skeleton. */
const BODY_CLASSES = ['sump-mode', 'cylinder-mode', 'designer-mode', 'dyno-mode', 'forces-on'];

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Which page of the section the panels and the TitleBlock are laid out for now. */
type ShownPage = EnginesPage;

export class EnginesSection implements Section {
  readonly id = 'engines' as const;
  readonly solidLabel = t('Двигун');
  ctx!: SectionContext;
  engine!: Engine;
  drive!: Drive;
  model: EngineModel | null = null;
  dash!: EngineDash;
  features!: EngineFeatures;
  catalogue!: CataloguePage;
  /** The right panel's tab 'Setup' on a catalogue page. */
  settings!: EngineSettings;
  /** The section's live cards over the stage: the designer's breakdown and wear, the systems' readout. */
  cards!: { wreck: StatusCard; strain: StatusCard; systems: StatusCard };
  /** Null until the designer's code has loaded. */
  designer: DesignerHost | null = null;
  sump!: SumpMode;
  cylinder!: CylinderMode;
  explode = 0;
  slowRpm = SLOW_RPM_DEFAULT;
  visualTheta = 0;
  /** Before the first start the mechanism turns gently so the page isn't dead on arrival. */
  demoMode = true;
  onDesigner = false;
  /** The page the engine on the stage was framed for. */
  private framedOn: ShownPage | null = null;
  reducedMotion = false;
  private shake = 0.45;
  /** The freeze the camera has gone home for (see TimeControl.frozen). */
  private homedFor: FreezeOptions | null = null;
  /** Between leave() and the next enter(): another section is shown. */
  away = false;
  /** The body classes of BODY_CLASSES that were on when the section left, put back when it returns. */
  private leftBodyClasses: string[] = [];
  /** The document's title as this section left it. */
  private leftTitle = '';
  /** The page's name and the line under it, for the shell's TitleBlock (publishTitle). */
  private heading: { title: string; sub: string } | null = null;
  /** The page the panels' frame was last set for. */
  private framed: ShownPage | null = null;
  /**
   * Set on the first enter: the shell's panels follow the section it shows, which is still the one before while this
   * one mounts, so the frame waits for it.
   */
  private entered = false;
  /** What the tab 'Setup' follows, reused every frame. */
  private readonly settingsState: SettingsState = { layer: (id) => this.features.systems.isOn(id), forces: false, shake: false };
  /** Reused every frame: the systems step allocates nothing. */
  private readonly systemsFrame: SystemsFrame = { theta: 0, advance: 0, rpm: 0, load: 0, throttle: 0, boost: 0, running: false, cranking: false, fuelCut: true, live: false, dt: 0, timeScale: 1 };
  /** Valve events and firing cylinders for the systems layers, written in place each frame. */
  private readonly systemsTiming = liveScratch();
  private readonly systemsActive: boolean[] = [];
  private firingTextShown = '';
  private spectrumTextShown = '';
  /** What the dash's lines were last built from (dashTexts). */
  private textFires = Number.NaN;
  private textOff = false;
  private textFailed = false;

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    // The engines' parts, with the dyno's and the valve gear's; the layers and the oil page add theirs as they load.
    registerParts(PARTS);
    const { slots } = ctx;
    slots.backdrop.add(badgeHtml());
    // The page's name, neighbours, variants and modes are the shell's TitleBlock (publishTitle).
    // The shell's tool row: the slow mode's revs go beside the speeds; 'Take apart' is its slider, the layers and the
    // vibrations go after it.
    ctx.tools.addSpeed(slowToolHtml());
    ctx.tools.add(toolsHtml());
    // The status cards stand in the shell's column over the stage, in this order.
    this.cards = { wreck: ctx.status.card('wreck'), strain: ctx.status.card('strain'), systems: ctx.status.card('systems') };
    this.cards.systems.set({ title: t('Системи') });
    this.cards.systems.el.insertAdjacentHTML('beforeend', systemsReadoutHtml());
    slots.panel.add(panelHtml());
    slots.results.add(resultsHtml());
    slots.dash.add(dashHtml());
    slots.afterDash.add(afterDashHtml());
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.catalogue = new CataloguePage(this);
    this.settings = new EngineSettings($('engine-settings'), {
      layer: (id) => this.features.systems.toggle(id),
      forces: (on) => this.features.setForces(on),
      shake: (on) => {
        const box = $<HTMLInputElement>('shake');
        box.checked = on;
        box.dispatchEvent(new Event('change'));
      },
    });
    this.engine = this.catalogue.resolveEngine();
    this.drive = ctx.audio.drive(this.engine);
    this.dash = new EngineDash(this);
    this.features = new EngineFeatures(this);
    this.sump = new SumpMode(this);
    this.cylinder = new CylinderMode(this);
    this.listen();
    this.bindKeys();
    this.catalogue.load(this.engine, false);
  }

  enter(route: Route, from: Route | null): void {
    this.entered = true;
    if (this.away) this.resume();
    if (from === null || this.page() !== 'catalogue' || this.onDesigner || this.sump.on || this.cylinder.on) this.applyRoute();
    else this.catalogue.enter();
    this.features.fromRoute(route);
    this.publishTitle();
  }

  /** The page shown now, which may still be the one before while the next one's code loads. */
  private shownPage(): ShownPage {
    return this.sump.on ? 'sump' : this.cylinder.on ? 'cylinder' : this.onDesigner ? 'designer' : 'catalogue';
  }

  /**
   * A catalogue page has the shared frame: 'About the engine' and 'Setup' in the right panel (panels.ts). The designer
   * and the tool pages stand on frames of their own (DesignerHost.regions, SumpMode.regions, CylinderMode.regions),
   * already set when this runs; none shows the catalogue's article or setup.
   */
  private syncPanel(): void {
    const page = this.shownPage();
    if (!this.entered || page === this.framed) return;
    this.framed = page;
    const { panels } = this.ctx;
    if (page === 'catalogue') {
      // Both tabs' bodies first: the frame then hides the one not chosen.
      $('article').hidden = false;
      this.settings.root.hidden = false;
      panels.frame({ kind: 'catalogue', settings: true });
    } else {
      $('article').hidden = true;
      this.settings.root.hidden = true;
    }
  }

  /** The page's name and the line under it: the catalogue's engine, the design. */
  setHeading(title: string, sub: string): void {
    this.heading = { title, sub };
    this.publishTitle();
  }

  /**
   * What the page says of itself in the shell's TitleBlock: its name and line, and on a catalogue page the modes
   * 'Overview / On the dyno'. The designer names itself (DesignerHost.syncHeading: the design, its modes), and so does
   * the oil page (SumpMode.syncHeading: the engine and car, with the page's own list). The panels'
   * frame follows the page first: the TitleBlock redrawn under a stale frame would name the panel after the catalogue
   * on the designer (the shell names a framed panel on every redraw).
   */
  publishTitle(): void {
    if (this.away) return;
    this.syncPanel();
    const page = this.shownPage();
    if (page === 'designer') {
      this.designer?.syncHeading();
      return;
    }
    if (page === 'sump') {
      this.sump.syncHeading();
      return;
    }
    if (page === 'cylinder') {
      this.cylinder.syncHeading();
      return;
    }
    if (!this.heading) return;
    const { title, sub } = this.heading;
    const route = this.ctx.router.current;
    const dyno = this.features.dynoShown;
    const state: Parameters<SectionContext['title']['set']>[0] = { title, sub: esc(sub) };
    if (page === 'catalogue' && enginesPage(route) === 'catalogue') state.modes = engineModes(route, dyno);
    this.ctx.title.set(state);
  }

  /** The page the address opens now. Read afresh, because leaving a page may rewrite the address in place. */
  private page(): EnginesPage {
    return enginesPage(this.ctx.router.current);
  }

  leave(_to: Route): void {
    this.away = true;
    // The pages' timers stop, and the next section gets the one Drive with the engine off, the throttle closed and the
    // crank free: a latched pedal or slow motion left on it would rev or hold the engine there.
    this.features.dropDyno();
    if (this.onDesigner) this.designer?.page.leave();
    if (this.sump.on) this.sump.page?.leave();
    if (this.cylinder.on) this.cylinder.leave();
    // The tool pages hold the camera still; the next section finds the slow turn as the engines did.
    if (this.sump.on || this.cylinder.on) this.ctx.stage.setOrbit(true);
    this.dash.pedal.reset();
    this.drive.lock(null);
    this.drive.stop();
    this.ctx.keys.use([]);
    // The engine and what hangs on it (the layers, the oil page's scene) wait off the stage for coming back.
    if (this.model) this.ctx.stage.release(this.model);
    this.leftTitle = document.title;
    // Its pages style the shared skeleton through these (sump-mode hides the dash and the view tools): none stays on
    // under another section. The shell hides the section's own markup (section-dom.ts).
    const body = document.body.classList;
    this.leftBodyClasses = BODY_CLASSES.filter((c) => body.contains(c));
    for (const c of this.leftBodyClasses) body.remove(c);
  }

  /** Back from another section, which may have changed the shared view and time while this one was away. */
  private resume(): void {
    this.away = false;
    const { view, time } = this.ctx;
    for (const c of this.leftBodyClasses) document.body.classList.add(c);
    this.leftBodyClasses = [];
    document.title = this.leftTitle;
    // The other section may have had the Drive play its own engine (the gearbox page runs its car's).
    this.drive.setEngine(this.engine);
    // The model waited off the stage (leave), with the layers still on it.
    if (this.cylinder.on) this.cylinder.back();
    else if (this.model) {
      this.placeModel(this.model, false);
      if (this.sump.on) this.sump.lookAtOil();
    }
    if (this.sump.on || this.cylinder.on) this.ctx.stage.setOrbit(false);
    // The shell laid the page out while this section's content was still hidden: the charts measured nothing.
    this.ctx.panels.relayout();
    this.useKeys();
    this.applyView(view.mode);
    this.syncSlowTool();
    // The oil page's lap holds the crank itself.
    if (!this.sump.on && !this.cylinder.on) this.drive.lock((time.mode === 'slow' ? this.slowRpm : null) as CrankRpm | null);
    this.features.catchUp();
  }

  /**
   * The slow mode's revs beside the speeds: shown in slow motion, but not on the oil page, whose lap keeps its own
   * clock and leaves the slow mode inactive while it waits for the next page, nor beside the cylinder.
   */
  syncSlowTool(): void {
    $('slow-tool').hidden = this.ctx.time.mode !== 'slow' || this.sump.on || this.cylinder.on;
  }

  /** The keys of the page shown: a tool page's own over the engines'. */
  useKeys(): void {
    const page = this.shownPage();
    this.ctx.keys.use(page === 'sump' || page === 'cylinder' ? ENGINE_KEY_CONTEXTS[page] : ENGINE_KEY_CONTEXTS.catalogue);
  }

  private applyView(mode: ViewMode): void {
    this.features.systems.setView(mode);
    // The engine waits off the stage while the cylinder is shown, and gets its view when it comes back.
    if (this.cylinder.on) {
      this.cylinder.page?.model?.setView(mode);
      return;
    }
    this.model?.setView(mode);
    this.features.dyno?.setView(mode);
  }

  layout(viewport: Viewport): PanelSizes {
    // The cylinder stands beside the page's name, not under it: it is tall and narrow.
    if (this.cylinder.on) return { ...(viewport.small ? {} : { cover: this.cylinder.cover(viewport.width, viewport.height) }), right: PANEL_RIGHT_W, left: 0, dash: dashHeight(300, viewport.small), rightLabel: t('Про циліндр') };
    // The designer stands on the shell's frame (designer-host.ts), whose sizes these are: the same before the section's
    // words arrive and the frame takes over, so the page does not jump.
    // So does the oil page, a tool page of the section with 'About oil' and 'Setup'. Its engine stands large, to show
    // the oil: on a desktop it is framed under the TitleBlock, so that the page's name and its car stay readable.
    const title = this.sump.on && !viewport.small ? this.ctx.slots.title.parent.getBoundingClientRect() : null;
    return {
      ...(title && title.height > 0 ? { cover: { top: Math.round(title.bottom) } } : {}),
      // A designed engine may be a small one, and the title's lines lie over the top of it.
      ...(this.onDesigner ? { clearOfWords: true } : {}),
      right: this.onDesigner || this.sump.on ? PANEL_RIGHT_W : 400,
      left: this.onDesigner ? PANEL_LEFT_W : 0,
      dash: !this.sump.on && this.features.dyno?.isActive ? this.features.dyno.dashHeight(viewport.small) : dashHeight(212, viewport.small),
      rightLabel: this.onDesigner ? t('Параметри') : this.sump.on ? t('Про оливу') : t('Про двигун'),
    };
  }

  laidOut(): void {
    this.features.systems.place();
    const fb = $('firing-body');
    this.dash.firing.resize(fb.clientWidth, fb.clientHeight);
    const sb = $('spectrum-body');
    this.dash.spectrum.resize(sb.clientWidth, sb.clientHeight);
    if (this.sump.on) this.sump.page?.resize();
    if (this.cylinder.on) this.cylinder.laidOut(phoneLayout());
  }

  time(): TimeCapabilities {
    if (this.cylinder.on) return this.cylinder.time();
    const modes = ['slow', 'readable', 'real'] as const;
    // The oil page's lap keeps its own clock, ×1 and ×¼ in its dash: every speed stands inactive and says so.
    if (this.sump.on) {
      const lap = t('Коло йде за власним годинником сторінки: швидкість задають ×1 і ×¼ у нижній панелі.');
      return { modes, unavailable: { slow: lap, readable: lap, real: lap, slowdown: lap } };
    }
    // Slow motion locks the crank at walking pace, where no absorber can work.
    // The crank turns with the sound, so true physics cannot be slowed down here (time.ts shows the mode inactive).
    const slowdown = t('Двигун крутиться разом зі звуком, тому реальну фізику тут не сповільнити. Повільний рух дають «Повільно» і «Наочно».');
    const words = this.demoMode ? { words: beforeStartWords() } : {};
    if (this.features.dyno?.isActive) return { modes, unavailable: { slow: t('Стенд не працює на {rpm} об/хв', { rpm: this.slowRpm }), slowdown }, ...words };
    return { modes, unavailable: { slowdown }, ...words };
  }

  /** Everything drawn from the engine's geometry. Shared by the catalogue, the designer and the oil page. */
  showEngine(next: Engine, keepCamera: boolean): void {
    this.engine = next;
    const spec = next.spec;
    const { view, slots } = this.ctx;
    const features = this.features;
    const { balance, systems, dyno, valves } = features;
    const newModel: EngineModel = next.isRotary ? new RotaryEngineModel(next) : new PistonEngineModel(next);
    this.placeModel(newModel, keepCamera);
    this.model = newModel;
    newModel.setView(view.mode);
    newModel.setExplode(this.explode);
    balance?.setEngine(next, newModel, this.onDesigner);
    systems.attach(next, newModel);
    dyno?.attachModel(newModel);
    this.dash.configure(spec.redlineRpm);
    this.designer?.applyZones();
    this.dash.firing.setEngine(next);
    this.dash.firing.setInactive([]);
    // Only an engine with variable valve gear has labels to show; they take this engine when they arrive.
    if (valves) valves.setEngine(spec);
    else if (spec.vvt) features.catchUp();
    $('badge').textContent = spec.badge;
    $('badge').style.setProperty('--badge-fit', String(spec.badge.length > 2 ? 0.46 : 0.62));
    slots.partCard.hidden = true;
  }

  /** Puts the engine's model on the stage, framed as its page frames it. */
  placeModel(model: EngineModel, keepCamera: boolean): void {
    const next = this.engine;
    const page = this.shownPage();
    // A rotary explains itself from the front, a piston engine from a three-quarter view.
    // The same scale for a whole page, or for a design as its sliders move, so that size can be seen.
    const onSump = this.sump.on;
    this.ctx.stage.setModel(model, {
      home: next.isRotary ? [0.34, 0.22, 1] : onSump ? [0.95, 0.1, 0.7] : undefined,
      keepCamera,
      // A design and a page of the catalogue are framed each in its own way, so neither takes the other's scale.
      keepScale: page === this.framedOn,
      frameScale: this.onDesigner || onSump ? 1 : this.catalogue.pageFrameScale(next),
      wholeWidth: true,
    });
    this.framedOn = page;
  }

  setPanel(open: boolean): void {
    this.ctx.panels.setOpen('right', open);
    this.ctx.panels.relayout();
  }

  async toggleIgnition(): Promise<void> {
    const state = this.drive.snapshot().state;
    const ignition = this.dash.ignition;
    if (state === 'running' || state === 'cranking' || this.drive.startPending) {
      this.features.dyno?.abort('stopped');
      this.drive.stop();
      ignition.show(false);
      return;
    }
    this.demoMode = false;
    this.ctx.time.refresh();
    this.cards.wreck.show(false);
    if (this.onDesigner && this.designer?.page.isBroken) this.designer.page.repair();
    ignition.show(true);
    if (!(await this.drive.startWhenReady())) return;
    if (this.drive.audioFailed) {
      $('spectrum-text').textContent = t('звук недоступний у цьому браузері');
    }
  }

  /** Touching the pedal on a silent engine also starts it, which is what people try first. */
  async pressThrottle(): Promise<void> {
    const state = this.drive.snapshot().state;
    if ((state === 'off' || state === 'stopping') && !this.drive.startPending) await this.toggleIgnition();
  }

  /** Off the designer's page, for a tool page opened from it. */
  leaveDesigner(): void {
    if (!this.onDesigner) return;
    this.designer?.page.leave();
    this.designer?.regions(false);
    this.onDesigner = false;
    document.body.classList.remove('designer-mode');
    $('designer-host').hidden = true;
    $('results-panel').hidden = true;
    $('health').hidden = true;
  }

  /** The designer, made the first time its code is here. */
  private designerHost(): DesignerHost | null {
    if (!this.designer && DESIGNER.value) this.designer = new DESIGNER.value.DesignerHost(this);
    return this.designer;
  }

  /** Every lazy chunk of the section loaded and made, as the pages had them before they were lazy (the snapshots). */
  async loadAll(): Promise<void> {
    await Promise.all([this.features.loadAll(), DESIGNER.load(), TORQUE.load()]);
    this.designerHost();
  }

  /** Switches the panels and the engine between the catalogue, the designer and the tool pages. */
  private applyRoute(): void {
    const { stage, panels, router } = this.ctx;
    // The page shown stays until the designer's code is here.
    if (this.page() === 'designer' && !this.designerHost()) {
      const code = DESIGNER.load();
      this.ctx.loading.page(code);
      code.then(
        () => {
          if (this.away || this.page() !== 'designer') return;
          this.applyRoute();
          this.publishTitle();
        },
        // The shell has said so, and asks for it again (ctx.loading).
        () => undefined,
      );
      return;
    }
    const designer = this.designer;
    // The tool page left gives its place back before another takes it, or the catalogue its engine.
    const tools = { sump: this.sump, cylinder: this.cylinder };
    const wanted = this.page();
    let left = false;
    for (const key of ['sump', 'cylinder'] as const) {
      if (!tools[key].on || key === wanted) continue;
      tools[key].set(false);
      left = true;
    }
    if (wanted === 'sump' || wanted === 'cylinder') {
      if (!tools[wanted].on) tools[wanted].set(true);
      tools[wanted].enter();
      return;
    }
    if (left && wanted !== 'designer') this.catalogue.load(this.catalogue.resolveEngine(), true);
    const wantsDesigner = this.page() === 'designer';
    const small = phoneLayout();
    if (wantsDesigner !== this.onDesigner) {
      const on = wantsDesigner;
      this.onDesigner = on;
      document.body.classList.toggle('designer-mode', on);
      stage.fitScale = on ? 0.82 : 0.68;
      $('designer-host').hidden = !on;
      $('results-panel').hidden = !on;
      $('health').hidden = !on;
      this.cards.strain.show(false);
      this.cards.wreck.show(false);
      if (on) {
        panels.setOpen('right', !small);
        panels.setOpen('left', !small);
        designer?.regions(true);
        // The designer's frame shows again the catalogue's bodies its tabs hid: they go now, not at the next title.
        this.syncPanel();
      } else {
        designer?.page.leave();
        designer?.regions(false);
        panels.setOpen('right', !small);
        this.catalogue.load(this.catalogue.resolveEngine(), true);
      }
      panels.relayout();
    }
    if (this.onDesigner && designer) designer.enter(router.current);
  }

  /** The tools under the stage and the pages' own clicks. */
  private listen(): void {
    const { view, time } = this.ctx;
    // The view and the time are the shell's and outlive this section: another section's choices are not this one's.
    view.onChange((mode) => {
      if (!this.away) this.applyView(mode);
    });
    time.onChange((mode) => {
      if (this.away) return;
      this.syncSlowTool();
      if (!this.cylinder.on) this.drive.lock((mode === 'slow' ? this.slowRpm : null) as CrankRpm | null);
    });
    $<HTMLInputElement>('slow-rpm').addEventListener('input', (event) => {
      this.slowRpm = Number((event.target as HTMLInputElement).value);
      $('slow-value').textContent = String(this.slowRpm);
      if (time.mode === 'slow') this.drive.lock(CrankRpm(this.slowRpm));
    });
    this.ctx.tools.explode(this.onExplode);
    $<HTMLInputElement>('shake').addEventListener('change', (event) => {
      this.shake = (event.target as HTMLInputElement).checked ? 2.6 : 0.45;
    });
    // The article can switch the force arrows on; a phone then needs the sheet out of the way.
    $('article').addEventListener('click', (event) => {
      if (!(event.target as HTMLElement).closest('[data-show-forces]')) return;
      this.features.showForces();
      if (phoneLayout()) this.setPanel(false);
    });
  }

  /** The shell's 'Take apart' slider moved: the model, the layers and the dyno follow. */
  readonly onExplode = (x: number): void => {
    this.explode = x;
    this.model?.setExplode(this.explode);
    this.features.systems.setExplode(this.explode);
    this.features.dyno?.setExplode(this.explode);
  };

  private bindKeys(): void {
    const { keys } = this.ctx;
    const pedal = this.dash.pedal;
    const { engines, sump, cylinder } = engineKeys({
      gas: (on) => {
        pedal.holdKey(on);
        if (!on) return;
        void this.pressThrottle();
      },
      ignition: () => void this.toggleIgnition(),
      mute: () => this.dash.toggleMute(),
      layer: (id) => this.features.systems.toggle(id),
      closeHelp: () => this.features.dyno?.closeHelp() ?? false,
      lap: (event) => this.sump.page?.key(event) ?? false,
      cycle: (event) => this.cylinder.page?.key(event) ?? false,
    });
    keys.bind('engines', engines);
    keys.bind('engines/sump', sump);
    keys.bind('engines/cylinder', cylinder);
    this.useKeys();
  }

  frame(dt: number): void {
    this.dash.pedal.frame(dt);
    if (this.settings.shown) {
      const state = this.settingsState;
      state.forces = this.features.forcesOn;
      state.shake = this.shake > 1;
      this.settings.sync(state);
    }
    const { stage, time } = this.ctx;
    const frozen = time.frozen;
    if (this.cylinder.on) {
      this.cylinder.frame(dt, frozen);
      return;
    }
    const drive = this.drive;
    const snap = this.ctx.audio.snapshot!;
    const spec = this.engine.spec;
    const running = snap.state === 'running';
    const sump = this.sump;
    const { balance, systems, dyno, valves } = this.features;
    const lap = sump.on && sump.page?.isActive ? sump.page.frame(dt) : null;
    if (lap) {
      // The oil layer's own flat surface gives way to the page's sloshing oil.
      const layer = systems.sceneLayers?.layer('oil') ?? null;
      if (layer && layer !== sump.flattenedLayer) {
        layer.setOilSurface(-1000, 0, 0);
        sump.flattenedLayer = layer;
      }
    }

    let theta: number;
    let shownSpeed: number;
    let shownRunning = running;
    let shownLoad = snap.load;
    let shownCut = snap.fuelCut;
    if (lap) {
      shownSpeed = this.reducedMotion ? 0 : this.readable(lap.rpm);
      this.visualTheta = (this.visualTheta + shownSpeed * dt) % this.engine.cycle;
      theta = this.visualTheta;
      shownRunning = true;
      shownLoad = lap.throttle;
      shownCut = lap.throttle < 0.02;
    } else if (this.demoMode) {
      // Before the first start the mechanism turns gently so the page isn't dead on arrival.
      shownSpeed = this.reducedMotion ? 0 : 30 * 6;
      this.visualTheta = (this.visualTheta + shownSpeed * dt) % this.engine.cycle;
      theta = this.visualTheta;
      shownRunning = true;
      shownLoad = DEMO_LOAD;
      shownCut = false;
    } else if (time.mode === 'readable') {
      shownSpeed = snap.state === 'off' ? 0 : this.readable(snap.rpm);
      this.visualTheta = (this.visualTheta + shownSpeed * dt) % this.engine.cycle;
      theta = this.visualTheta;
    } else {
      shownSpeed = snap.rpm * 6;
      theta = snap.angle;
      this.visualTheta = theta;
    }
    if (frozen) {
      const cycle = this.engine.cycle;
      theta = ((frozen.theta % cycle) + cycle) % cycle;
      this.visualTheta = theta;
    }

    const demo = this.demoMode;
    this.model?.update({
      theta,
      rpm: lap ? lap.rpm : demo ? spec.idleRpm : snap.rpm,
      load: shownLoad,
      fuelCut: shownCut,
      running: shownRunning,
      boost: snap.boost,
      dt,
      held: frozen !== null,
      shake: demo ? 0 : this.shake,
      valves: demo ? undefined : snap.valves,
    });
    // The card's figure is for the speed "now": the one the tachometer shows, 0 before the first start.
    balance?.frame(theta, snap.rpm);
    // The systems are worked out at idle in the demo and in slow motion: at 40 rpm oil would barely flow at all.
    const slowed = !lap && (demo || time.mode === 'slow');
    const systemsRpm = lap ? lap.rpm : slowed && shownRunning ? spec.idleRpm : snap.rpm;
    const sf = this.systemsFrame;
    // How far the shown angle really moved: in real mode Drive keeps nudging it toward the audio thread's angle.
    sf.advance = frozen ? 0 : shownAdvance(sf.theta, theta, shownSpeed * dt, this.engine.cycle);
    sf.theta = theta;
    sf.rpm = systemsRpm;
    // The readout says it shows idle, so the systems get idle's load, not the one that lights the model's chambers.
    sf.load = demo && !lap ? IDLE_LOAD : shownLoad;
    sf.throttle = snap.throttle;
    sf.boost = snap.boost;
    sf.running = shownRunning;
    sf.cranking = snap.state === 'cranking';
    sf.fuelCut = shownCut;
    sf.live = !slowed && !lap;
    sf.demo = demo;
    sf.dt = dt;
    sf.hold = frozen?.time;
    sf.timeScale = Math.min(1, shownSpeed / Math.max(systemsRpm * 6, 1));
    this.systemsValves(sf, demo ? undefined : snap.valves);
    systems.frame(sf);
    dyno?.frame(snap, theta, dt);
    if (!frozen) {
      this.homedFor = null;
    } else if (frozen !== this.homedFor) {
      // The camera is framed on the model as it now stands, at the frozen angle: framed on the pose freeze() was called
      // in, it would depend on where the crank happened to stop.
      this.homedFor = frozen;
      stage.freeze({ quality: frozen.quality, orbit: frozen.orbit });
      if (sump.on) sump.lookAtOil();
    }

    const { tacho, firing, spectrum, ignition } = this.dash;
    tacho.update(snap.rpm, running && snap.fuelCut && snap.rpm > spec.redlineRpm - 200);
    if (this.onDesigner) this.designer?.frame(snap.rpm, running, snap.load, dt, snap.valves);
    valves?.withhold(sump.on && !running);
    valves?.update(snap.valves, running && !demo);
    firing.setInactive(running ? (snap.valves?.off ?? NONE_RESTING) : NONE_RESTING);
    firing.draw(theta);

    // Resting cylinders don't fire: the firing tone drops with them.
    const firesPerSecond = (((snap.rpm / 60) * 720 * spec.cylinders) / 720 / 2) * (running ? (snap.valves?.active ?? 1) : 1);
    const rotaryFires = (snap.rpm / 60) * spec.cylinders;
    const firingHz = this.engine.isRotary ? rotaryFires : firesPerSecond;
    spectrum.draw(drive.audioReady ? drive.analyser : null, drive.sampleRate, snap.state === 'off' ? 0 : firingHz);
    this.dashTexts(Math.round(firingHz), snap.state === 'off', drive.audioFailed);

    const shouldBeOn = snap.state === 'running' || snap.state === 'cranking';
    if (shouldBeOn !== ignition.on && !demo && !drive.startPending) ignition.show(shouldBeOn);
  }

  /** The lines over the firing diagram and the spectrum. Built only when what they say changes: not every frame. */
  private dashTexts(fires: number, off: boolean, failed: boolean): void {
    if (fires === this.textFires && off === this.textOff && failed === this.textFailed) return;
    this.textFires = fires;
    this.textOff = off;
    this.textFailed = failed;
    const firingText = off ? '' : plural(fires, { one: t('{count} спалах за секунду', { count: fires }), few: t('{count} спалахи за секунду', { count: fires }), many: t('{count} спалахів за секунду', { count: fires }) });
    if (firingText !== this.firingTextShown) {
      $('firing-text').textContent = firingText;
      this.firingTextShown = firingText;
    }
    const spectrumText = off || failed ? (failed ? t('звук недоступний') : '') : t('основний тон {hz} Гц', { hz: fires });
    if (spectrumText !== this.spectrumTextShown) {
      $('spectrum-text').textContent = spectrumText;
      this.spectrumTextShown = spectrumText;
    }
  }

  /** How fast the crank turns on screen in the readable mode. */
  private readable(rpm: number): number {
    const spec = this.engine.spec;
    return readableDegreesPerSecond(rpm, spec.idleRpm, spec.redlineRpm);
  }

  /** Where the valve gear has moved the events and which cylinders rest, so the fuel and air layers follow it. */
  private systemsValves(sf: SystemsFrame, valves: ValveState | undefined): void {
    const engine = this.engine;
    const vvt = engine.spec.vvt;
    if (!valves || !vvt) {
      sf.timing = undefined;
      sf.active = undefined;
      return;
    }
    sf.timing = liveTiming(engine.timing, vvt, valves, this.systemsTiming).timing;
    const cylinders = engine.cylinders;
    this.systemsActive.length = cylinders.length;
    // Resting cylinders get neither fuel nor a spark, whether their valves stay shut or only the fuel is cut.
    for (let i = 0; i < cylinders.length; i++) this.systemsActive[i] = !valves.off.includes(cylinders[i]!.n);
    sf.active = this.systemsActive;
  }
}
