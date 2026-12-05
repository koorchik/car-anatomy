// What the engine pages lay over and around the model: the force arrows and their card, the systems layers, the dyno
// and the valve gear's labels. They share the right of the stage, so they are made and placed together.
//
// The systems' switches and card come with the section: they set the height of the row of tools that the rest of the
// page is laid out by, and bring back the layers a visitor left on. The force arrows, the dyno and the valve gear's
// labels load the first time they are used (chunks.ts). Their switches are on the page from the start, built the way
// the features build them, and each feature is brought up to date with the page when its code arrives.

import type { Engine } from '../../engine/kinematics.ts';
import type { EngineModel } from '../../scene/model-types.ts';
import type { Route } from '../../shell/routes.ts';
import type { BalancePanel } from '../balance-panel.ts';
import type { DynoPanel, EngineSource } from '../dyno/dyno-panel.ts';
import { dynoColumn, dynoToggle } from '../dyno/toggle.ts';
import { forcesToggle } from '../forces-toggle.ts';
import { SystemsView } from '../systems-view.ts';
import type { ValveReadout } from '../valve-readout.ts';
import { DYNO, FORCES, VALVES } from './chunks.ts';
import { $ } from './dom.ts';
import { enginesPage, featureQuery, LAYER_IDS, routeLayers } from './routes.ts';
import type { EnginesSection } from './section.ts';

/** Room the switches and a card of a few lines need under the force card, when the systems sit at the top right. */
const SYSTEMS_ASIDE_ROOM = 200;

export class EngineFeatures {
  readonly systems: SystemsView;
  /** Each of these is null until its code has loaded. */
  balance: BalancePanel | null = null;
  dyno: DynoPanel | null = null;
  valves: ValveReadout | null = null;
  private readonly section: EnginesSection;
  private readonly forcesSwitch: HTMLInputElement;
  private readonly dynoButton: HTMLButtonElement;
  private readonly dynoPlace: HTMLElement;
  /** The engine on the page and where it came from, for a dyno that loads later. */
  private dynoFor: { engine: Engine; source: EngineSource } | null = null;
  /** The designer's latest engine of the model's shape (sameShape), for force arrows that load later. */
  private reshaped: { model: EngineModel; engine: Engine } | null = null;
  /** The route that asked for the dyno while its code is on the way: the address keeps m=dyno meanwhile. */
  private dynoAsked: Route | null = null;
  /** True while a route's layers are being switched: the address is written once, after them. */
  private applying = false;

  constructor(section: EnginesSection) {
    this.section = section;
    const { slots, view } = section.ctx;
    this.forcesSwitch = forcesToggle(slots.tools.parent);
    // Once the arrows' code is here it listens to the switch itself.
    this.forcesSwitch.addEventListener('change', () => {
      if (!this.balance) void this.loadForces().then((balance) => balance.show(this.forcesSwitch.checked));
    });
    this.systems = new SystemsView($('systems-tool'), $('systems-readout'), {
      wantXray: () => view.set('xray'),
      wantAssembled: () => {
        section.explode = 0;
        $<HTMLInputElement>('explode').value = '0';
        section.model?.setExplode(0);
        this.systems.setExplode(0);
      },
      markers: (markers) => section.dash.firing.setMarkers(markers),
      switched: () => this.toRoute(),
    });
    this.dynoButton = dynoToggle();
    this.dynoButton.addEventListener('click', () => {
      if (!this.dyno) void this.loadDyno().then((dyno) => dyno.setActive(true));
    });
    $('to-designer').before(this.dynoButton);
    this.dynoPlace = dynoColumn();
    slots.dash.add(this.dynoPlace);
  }

  /**
   * What an address of the catalogue or the designer asks of the features: the dyno (`m=dyno`) and the layers
   * (`l=oil,coolant`). An address that does not mention them changes nothing, so the dyno and the layers stay on from
   * one engine to the next as they always did; then the address is rewritten in place to say what is on.
   */
  fromRoute(route: Route): void {
    if (enginesPage(route) === 'sump') return;
    const layers = routeLayers(route);
    this.applying = true;
    try {
      if (layers) for (const id of LAYER_IDS) if (layers.includes(id) !== this.systems.isOn(id)) this.systems.toggle(id, false);
    } finally {
      this.applying = false;
    }
    if (route.query.m === 'dyno' && !this.dyno?.isActive) {
      this.dynoAsked = route;
      void this.loadDyno().then((dyno) => {
        const asked = this.dynoAsked === route;
        this.dynoAsked = null;
        // A later address, another section or the oil page came first: theirs is the say.
        if (asked && !this.section.away && enginesPage(this.section.ctx.router.current) !== 'sump') dyno.setActive(true);
        this.toRoute();
      });
    }
    this.toRoute();
  }

  /**
   * Off the dyno, and no more on the way there: a page whose address without m=dyno means 'off' (the designer's
   * 'Overview' tab). A dyno still loading for an earlier address would otherwise switch on after the visitor left it.
   */
  dropDyno(): void {
    this.dynoAsked = null;
    this.dyno?.setActive(false);
  }

  /** Writes what is on into the address, in place: no new history entry, the visitor's context kept. */
  private toRoute(): void {
    const s = this.section;
    const { router } = s.ctx;
    const route = router.current;
    if (this.applying || s.away || route.section !== 'engines' || enginesPage(route) === 'sump') return;
    router.replace({ query: { ...route.query, ...featureQuery((this.dyno?.isActive ?? false) || this.dynoAsked !== null, this.systems.shown) } });
  }

  /** The engine the dyno measures changed. Kept for a dyno that is not here yet. */
  setDynoEngine(engine: Engine, source: EngineSource): void {
    this.dynoFor = { engine, source };
    this.dyno?.setEngine(engine, source);
  }

  /**
   * The designer changed the engine without changing what the model looks like: its masses or its rev limit, say.
   * Arrows that load later take this engine and not the one the model was built for.
   */
  sameShape(engine: Engine): void {
    const model = this.section.model;
    this.reshaped = model ? { model, engine } : null;
    this.balance?.updateEngine(engine);
  }

  /** The force arrows, loaded if need be. */
  async loadForces(): Promise<BalancePanel> {
    const { BalancePanel } = await FORCES.load();
    if (this.balance) return this.balance;
    const s = this.section;
    const { slots } = s.ctx;
    const app = slots.root;
    const balance = new BalancePanel(slots.tools.parent, app, this.forcesSwitch, s.ctx.view);
    this.balance = balance;
    // The valve gear's labels stay after the card, as they were when both were made at the start.
    if (this.valves) app.append(this.valves.element);
    if (s.model) {
      balance.setEngine(s.engine, s.model, s.onDesigner);
      if (this.reshaped?.model === s.model) balance.updateEngine(this.reshaped.engine);
    }
    // The force card turns compact, grows or hides on its own schedule, and the list of engines makes room for it.
    const card = app.querySelector<HTMLElement>('.forces-card');
    if (card) new ResizeObserver(() => s.catalogue.fitVariants()).observe(card);
    this.shareStage();
    return balance;
  }

  /** The dyno, loaded if need be. */
  async loadDyno(): Promise<DynoPanel> {
    const { DynoPanel } = await DYNO.load();
    if (this.dyno) return this.dyno;
    const s = this.section;
    const { stage, panels, time, view, runs } = s.ctx;
    const dyno = new DynoPanel({
      drive: s.drive,
      runs,
      extras: stage.extras,
      setFloor(y) {
        stage.setGround({ y });
      },
      layout() {
        panels.relayout();
        stage.fit(false, true);
      },
      leaveSlowMotion() {
        if (time.mode === 'slow') time.set('readable');
      },
      // Slow motion locks the crank at walking pace, where no absorber can work (EnginesSection.time).
      changed: () => {
        time.refresh();
        this.toRoute();
      },
      toggle: this.dynoButton,
      column: this.dynoPlace,
    });
    this.dyno = dyno;
    if (s.model) dyno.attachModel(s.model);
    dyno.setView(view.mode);
    dyno.setExplode(s.explode);
    if (this.dynoFor) dyno.setEngine(this.dynoFor.engine, this.dynoFor.source);
    return dyno;
  }

  /** The valve gear's labels, loaded if need be. Only an engine with variable valve gear asks for them. */
  async loadValves(): Promise<ValveReadout> {
    const { ValveReadout } = await VALVES.load();
    if (this.valves) return this.valves;
    const valves = new ValveReadout();
    this.valves = valves;
    this.section.ctx.slots.root.append(valves.element);
    // The labels wrap into more rows beside the compact force card: the systems card above them stops higher.
    new ResizeObserver(() => document.documentElement.style.setProperty('--valve-state-h', `${valves.element.offsetHeight}px`)).observe(valves.element);
    valves.setEngine(this.section.engine.spec);
    if (this.balance) this.shareStage();
    return valves;
  }

  /** Every feature's code at once, as the snapshots of the pages need it, in the order the pages once made them. */
  async loadAll(): Promise<void> {
    await Promise.all([FORCES.load(), DYNO.load(), VALVES.load()]);
    await this.loadForces();
    await this.loadDyno();
    await this.loadValves();
  }

  /**
   * The full force card, the systems switches and card and the valve gear's labels all live on the right of the stage.
   * The force card keeps its full form only while the others still fit under it.
   */
  private shareStage(): void {
    const balance = this.balance;
    if (!balance) return;
    const { slots } = this.section.ctx;
    const app = slots.root;
    const valves = this.valves?.element ?? null;
    balance.shareStage(
      () => {
        // Not offsetParent: it is null for the fixed switches and card at the top right, which then never made room.
        const shown = (e: HTMLElement): boolean => !e.hidden && e.getClientRects().length > 0;
        const tool = $('systems-tool');
        const readout = $('systems-readout');
        let limit = valves && shown(valves) ? valves.getBoundingClientRect().top : Infinity;
        if (shown(tool) && tool.classList.contains('aside')) {
          limit = Math.min(limit, app.getBoundingClientRect().bottom - parseFloat(getComputedStyle(app).getPropertyValue('--dash-h')) - 116);
          // Until a system is on, only the switches go under the force card (18 px below it, as engines.css puts them).
          return limit - (shown(readout) ? SYSTEMS_ASIDE_ROOM : tool.offsetHeight + 18);
        }
        if (shown(readout)) limit = Math.min(limit, readout.getBoundingClientRect().top);
        return limit;
      },
      // The dash grows on the dyno and the row of view options with the speed mode: both move the bottom right.
      [$('systems-tool'), $('systems-readout'), ...(valves ? [valves] : []), slots.dash.parent, slots.tools.parent],
    );
  }
}
