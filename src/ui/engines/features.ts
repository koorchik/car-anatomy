// What the engine pages lay over and around the model: the force arrows and their card, the systems layers, the dyno
// and the valve gear's labels. They share the right of the stage, so they are made and placed together.
//
// The systems' switches and card come with the section: they set the height of the row of tools that the rest of the
// page is laid out by, and bring back the layers a visitor left on. The force arrows, the dyno and the valve gear's
// labels load the first time they are used (chunks.ts). Their switches are on the page from the start, built the way
// the features build them, and each feature is brought up to date with the page when its code arrives.

import type { Engine } from '../../engine/kinematics.ts';
import type { EngineModel } from '../../scene/model-types.ts';
import { phoneLayout } from '../../shell/phone.ts';
import { sectionQuery, type Route } from '../../shell/routes.ts';
import type { BalancePanel } from '../balance-panel.ts';
import type { DynoPanel, EngineSource } from '../dyno/dyno-panel.ts';
import { dynoColumn, dynoToggle } from '../dyno/toggle.ts';
import { forcesToggle } from '../forces-toggle.ts';
import { SystemsView } from '../systems-view.ts';
import type { ValveReadout } from '../valve-readout.ts';
import { DYNO, FORCES, VALVES } from './chunks.ts';
import { $ } from './dom.ts';
import { featureQuery, isToolPage, LAYER_IDS, routeForces, routeLayers } from './routes.ts';
import type { EnginesSection } from './section.ts';
import { OVERVIEW_MODE } from './title.ts';

/** Room the switches and the status cards need under the force card, which shares the top right of the stage with them. */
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
      if (this.balance) return;
      if (this.forcesSwitch.checked) this.showForces();
      this.toRoute();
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
      loading: (code, retry) => section.ctx.loading.part(code, retry),
      // The readout is a status card (section.ts); the tool pages have their own words instead.
      showReadout: (on) => section.cards.systems.show(on && !section.sump?.on && !section.cylinder?.on),
      // Out of the card, which the oil page hides while the oil's warnings still have to be heard.
      placeLive: (live) => slots.status.add(live),
      placed: () => section.ctx.panels.relayout(),
    });
    this.dynoButton = dynoToggle();
    // Once the dyno's code is here it listens to its button itself.
    this.dynoButton.addEventListener('click', () => {
      if (!this.dyno) this.toggleDyno();
    });
    // The dyno's own button stands in the tab 'Setup'; the TitleBlock's modes and the designer's action work it too.
    $('settings-dyno').append(this.dynoButton);
    this.dynoPlace = dynoColumn();
    slots.dash.add(this.dynoPlace);
  }

  /**
   * What an address of the catalogue or the designer asks of the features: the dyno (`m=dyno`), the layers and
   * the inertia forces (`l=oil,coolant,forces`). An address that does not mention them changes nothing, so they stay on
   * from one engine to the next as they always did; then the address is rewritten in place to say what is on.
   */
  fromRoute(route: Route): void {
    if (isToolPage(route)) return;
    const layers = routeLayers(route);
    const { m } = sectionQuery('engines', route.query);
    // 'Overview' among the modes asks for the dyno off; the address is rewritten without it below.
    if (m === OVERVIEW_MODE) {
      this.dynoAsked = null;
      this.dyno?.setActive(false);
    }
    this.applying = true;
    try {
      if (layers) for (const id of LAYER_IDS) if (layers.includes(id) !== this.systems.isOn(id)) this.systems.toggle(id, false);
      const forces = routeForces(route);
      if (forces !== null) this.setForces(forces);
    } finally {
      this.applying = false;
    }
    if (m === 'dyno' && !this.dyno?.isActive) {
      this.askDyno(route);
      return;
    }
    this.toRoute();
  }

  private readonly dynoAgain = (): void => {
    if (!this.dynoShown) this.toggleDyno();
  };

  private readonly forcesAgain = (): void => this.showForces();

  /**
   * The dyno's code, then the dyno on: for an address with m=dyno and for a press of its button alike. Until the code is
   * here the dyno counts as on (dynoShown); a press, a later address, another section or a tool page take it back.
   */
  private askDyno(route: Route): void {
    this.dynoAsked = route;
    this.toRoute();
    const code = DYNO.load();
    if (!DYNO.value) this.section.ctx.loading.part(code, this.dynoAgain);
    code.then(
      async () => {
        if (this.dynoAsked !== route) return;
        const dyno = await this.loadDyno();
        if (this.dynoAsked !== route) return;
        this.dynoAsked = null;
        dyno.setActive(true);
        this.toRoute();
      },
      () => {
        if (this.dynoAsked !== route) return;
        this.dynoAsked = null;
        this.toRoute();
      },
    );
  }

  /**
   * Off the dyno, and no more on the way there: a page whose address without m=dyno means 'off' (the designer's
   * 'Overview' tab), a tool page, another section. A dyno still loading would otherwise switch on after the visitor left.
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
    if (this.applying || s.away || route.section !== 'engines' || isToolPage(route)) return;
    router.amend('engines', featureQuery(this.dynoShown, this.systems.shown, this.forcesOn));
    // The modes' addresses carry the layers and say which mode is on.
    s.publishTitle();
  }

  /** The dyno is on, or on its way: the address keeps m=dyno meanwhile. */
  get dynoShown(): boolean {
    return (this.dyno?.isActive ?? false) || this.dynoAsked !== null;
  }

  /**
   * Puts the engine on the dyno or takes it off, loading the dyno if need be: the designer's action and the dyno's
   * button before its code is here. While an address's m=dyno is still loading it, the dyno shows as on, so a press
   * takes that back rather than asking for the dyno a second time.
   */
  toggleDyno(): void {
    if (this.dyno) this.dyno.setActive(!this.dyno.isActive);
    else if (this.dynoAsked) {
      this.dynoAsked = null;
      this.toRoute();
    } else this.askDyno(this.section.ctx.router.current);
  }

  /** The force arrows, once their code is here: the switch is on meanwhile, and off again if it does not come. */
  showForces(): void {
    if (this.balance) {
      this.balance.show(true);
      return;
    }
    this.forcesSwitch.checked = true;
    const code = FORCES.load();
    if (!FORCES.value) this.section.ctx.loading.part(code, this.forcesAgain);
    code.then(
      () => this.catchUp(),
      () => {
        if (this.balance) return;
        this.forcesSwitch.checked = false;
        this.toRoute();
      },
    );
  }

  /**
   * Builds what is wanted and not here yet: the arrows of a switch left on, the labels of an engine with variable valve
   * gear. Only while the section is shown, since both put themselves into the shared page: code that comes after the
   * visitor has left waits, and the section asks again as it comes back; so do the arrows on the tool pages, which have none.
   */
  catchUp(): void {
    const s = this.section;
    if (s.away) return;
    if (!this.balance && this.forcesSwitch.checked && !s.sump.on && !s.cylinder.on) {
      if (!FORCES.value) this.showForces();
      else void this.loadForces().then((balance) => balance.show(this.forcesSwitch.checked));
    }
    if (!this.valves && s.engine.spec.vvt)
      VALVES.load().then(
        () => {
          if (!s.away) void this.loadValves();
        },
        // Nobody asked for the labels: the next engine that has them does.
        (error: unknown) => console.error(error),
      );
  }

  /** Whether the force arrows' switch is on. */
  get forcesOn(): boolean {
    return this.forcesSwitch.checked;
  }

  /** Works the force arrows' switch, as a click on it would: the tab 'Setup' has its twin. */
  setForces(on: boolean): void {
    if (this.forcesSwitch.checked === on) return;
    this.forcesSwitch.checked = on;
    this.forcesSwitch.dispatchEvent(new Event('change'));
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
    balance.changed = () => this.toRoute();
    // The valve gear's labels stay after the card, as they were when both were made at the start.
    if (this.valves) app.append(this.valves.element);
    if (s.model) {
      balance.setEngine(s.engine, s.model, s.onDesigner);
      if (this.reshaped?.model === s.model) balance.updateEngine(this.reshaped.engine);
    }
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
        if (time.mode === 'slow') time.open('readable');
      },
      // Slow motion locks the crank at walking pace, where no absorber can work (EnginesSection.time).
      // Off the dyno it is back, if the visitor had chosen it.
      changed: (on) => {
        if (on) time.refresh();
        else time.restore();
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
   * The full force card, the systems switches, the status cards and the valve gear's labels all live on the right of
   * the stage. The force card keeps its full form only while the others still fit under it (engines.css puts the status
   * cards under it).
   */
  private shareStage(): void {
    const balance = this.balance;
    if (!balance) return;
    const { slots } = this.section.ctx;
    const app = slots.root;
    const valves = this.valves?.element ?? null;
    const cards = document.getElementById('status-cards');
    balance.shareStage(
      () => {
        // Not offsetParent: it is null for the fixed switches at the top right, which then never made room.
        const shown = (e: HTMLElement | null): e is HTMLElement => !!e && !e.hidden && e.getClientRects().length > 0;
        const tool = $('systems-tool');
        const limit = valves && shown(valves) ? valves.getBoundingClientRect().top : Infinity;
        const aside = shown(tool) && tool.classList.contains('aside');
        const withCards = shown(cards) && !phoneLayout();
        if (!aside && !withCards) return limit;
        const bottom = Math.min(limit, app.getBoundingClientRect().bottom - parseFloat(getComputedStyle(app).getPropertyValue('--dash-h')) - 116);
        // Until a status card shows, only the switches go under the force card (18 px below it, as engines.css puts them).
        return bottom - (withCards ? SYSTEMS_ASIDE_ROOM : tool.offsetHeight + 18);
      },
      // The dash grows on the dyno and the row of view options with the speed mode: both move the bottom right.
      [$('systems-tool'), ...(cards ? [cards] : []), ...(valves ? [valves] : []), slots.dash.parent, slots.tools.parent],
    );
  }
}
