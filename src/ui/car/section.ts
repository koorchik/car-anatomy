// The car section (`#/car/<car>`): the whole car in 3D, standing on the floor and turning slowly, in the three views
// (stage C1a), with the overview around it (stage C1b; the whole-car plan, what the visitor sees): the article "About
// the car", the chips of the systems, a system tinted under the pointer, the focus with its card (`?focus=<system>`),
// and the way into the system's section with this car (`car=`). The page is on the shell's shared regions (stage U9a):
// it says its name, its modes and its chips through ctx.title, and the shell draws the cars' ItemNav, «All cars» and
// the keys ← → T [ ] from the section's catalogue (catalogue.ts), each mode a tab (modes.ts).
// The menu's item for cars leads here (stage C1c). The overview has no sound, so the engine is quiet; «On the lift»
// (`?m=lift`, stage C2, lift-mode.ts, loaded on first use) raises the car, gives the sound back and puts the car on the
// engine's crank. «The drive» (`?m=drive`, stage C6a, drive-mode.ts, loaded on first use) puts the car of a build on
// the straight: `#/car/<car>?m=drive` drives a ready car, `#/car/designer/<code>?m=drive` the build of a link.
// The lift, the drive and the lap are on the shared dash and status cards (stage U9b): their dash is the widgets'
// (car-dash.ts, the lap's action column), their words are cards over the stage, and the way back is the tab 'Overview'.
//
// Budget (the whole-car plan, performance budget). The models leave out their small inner parts until a system of
// theirs is in focus (scene/car/detail.ts), and on a phone the floor has no shadow, so the car stays within the draw
// calls the plan allows.
//
// Focus. A click on a system (or its chip) brings the camera to it in 0.8 s, the models it has no part in fade to a
// ghost (setGhost), and its card shows its figures. The address takes `?focus=` in place, without a history entry,
// so Back from the section it leads to comes back to the system in focus. In focus a click on a part of that system
// opens the part's own card from its section; a click on another system moves the focus there.
//
// What the section borrows from the shared page (the tab's title, the canvas's label, the stage's fit) it gives back
// exactly on leaving; what it put into the shared places the shell hides itself (section-dom.ts).

import { carById } from '../../data/cars.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';
import { t } from '../../i18n/t.ts';
import { CarAssembly, carFrame, carInputs } from '../../scene/car/assembly.ts';
import { BODY_PARTS, CAR_PARTS } from '../../scene/car/parts.ts';
import { registerParts } from '../../scene/parts-registry.ts';
import type { PartInfo } from '../../scene/parts-info.ts';
import type { Stage } from '../../scene/stage.ts';
import type { FreezeOptions } from '../../shell/freeze.ts';
import { tabLabel } from '../../shell/menu-model.ts';
import { lowLayout } from '../../shell/phone.ts';
import { pageHasCar, pageShown } from '../../shell/registry.ts';
import { formatRoute } from '../../shell/routes.ts';
import { fillPartCard, measurePartCard } from '../../shell/part-card.ts';
import type { PageMode, TitleState } from '../../shell/title-block.ts';
import type { PanelSizes, Route, Section, SectionContext, TimeCapabilities, Viewport } from '../../shell/section.ts';
import type { LiftMode } from './lift-mode.ts';
import type { DriveChoice, DriveMode } from './drive-mode.ts';
import type { DriveBuild } from '../../car-designer/drive.ts';
import type { CarRecord } from '../../vehicle/car.ts';
import type { DriveAssembly } from '../../car-designer/assembly-inputs.ts';
import { CAR_SYSTEMS, drillTarget, isCarSystem, returnFocus, type CarSystem, type PageShown, type SystemTarget } from '../../vehicle/car-systems.ts';
import { pageIndex, type PageIndex } from '../../vehicle/links.ts';
import { fillSiteFigures } from '../widgets/factory-model.ts';
import { carArticleHtml, escapeHtml } from './article.ts';
import { partCards, systemCards, type SystemCard } from './cards.ts';
import { withDesignedDrive } from './designed-cards.ts';
import { DriveArticle } from './drive-article.ts';
import { overviewFrameScale } from './frame.ts';
import { KeptCars } from './kept-cars.ts';
import { hasCarLap, LAP_HOME } from './lap-cars.ts';
import { LAP_KEY_CONTEXT, lapKeys } from './lap-keys.ts';
import type { CarLapMode } from './lap-mode.ts';
import { bringModelParts } from './model-parts.ts';
import { focusCardHtml, panelHtml, summaryLine } from './markup.ts';
import { CAR_MODES, carHasMode, carModeHref, carModeTabHref, focusQuery, type CarMode } from './modes.ts';
import { DEFAULT_CAR, hasDrive, hasLift, isDriveRoute, OVERVIEW_CARS, overviewCarId } from './overview-cars.ts';
import { OVERVIEW_KEY_CONTEXT, overviewKeys } from './overview-keys.ts';
import './car.css';

/** From the front left and a little above: the nose, the side and the engine under the bonnet. */
const HOME: readonly [number, number, number] = [0.82, 0.42, 0.92];
/**
 * How far back the camera stands for the whole car (Stage.fitScale, 1 frames its whole sphere). In a wide free area the
 * car's height meets the top and the bottom first, so the camera comes close (`wide`); in a narrow one (a phone, a small
 * laptop beside the open panel) its length meets the sides, at nearly the whole sphere (`narrow`). Between the two the
 * fit follows the area's shape (wholeFit): a car framed for the height alone reached past both sides at 1024 px.
 */
const FIT = { wide: 0.74, narrow: 0.95 } as const;
/** How far back the camera stands for a system in focus: a little room round it. */
const FOCUS_FIT = { wide: 1.15, phone: 1.25 } as const;
/** The class on <body> that the section's styles live under. */
const BODY_CLASS = 'section-car';
/** The shell's class for a closed right panel, which its layout keeps on <body> whatever the section. */
const PANEL_CLOSED = 'panel-closed';
/** Width of the panel with the article and, in focus, the system's card. */
const PANEL_W = 380;
/** Where the overview remembers the system the visitor went into a section from (car-systems.ts, returnFocus). */
const CAME_KEY = 'car-anatomy.car-came';

/** Pages the overview may lead to. */
const shown: PageShown = (section, page, car) => pageShown(section, page) && (car === undefined || pageHasCar(section, page, car));
const PAGES: PageIndex = pageIndex({
  engines: () => true,
  sump: () => true,
  gearboxes: (target) => pageShown('gearboxes', target.split('/')[0]!),
  drivetrains: (target) => pageShown('drivetrains', target),
  suspensions: (target) => pageShown('suspensions', target),
  brakes: (target) => pageShown('brakes', target),
}, { suspensions: (target, carId) => pageHasCar('suspensions', target, carId) });

declare global {
  interface Window {
    /** For checks in the browser console, like window.__engine. */
    __car?: { stage: Stage; section: CarSection };
  }
}

/** The address of a system's page, as a link on the overview writes it. */
export const drillHref = (target: SystemTarget): string => formatRoute({ section: target.section, page: target.page, path: target.path, query: target.query });

export class CarSection implements Section {
  readonly id = 'car' as const;
  readonly solidLabel = t('Ціле авто');
  private ctx!: SectionContext;
  /** The cars built and kept while the visitor is elsewhere, so coming back is instant (kept-cars.ts). */
  private readonly built = new KeptCars<{ model: CarAssembly; cards: Record<CarSystem, SystemCard>; hover: Partial<Record<CarSystem, PartInfo>> }>();
  private model: CarAssembly | null = null;
  private car: CarRecord | null = null;
  private cards: Record<CarSystem, SystemCard> | null = null;
  /** Where the final drive and the shafts of a build with a designed drive lead: that design; null for a car's own. */
  private designedDrive: SystemTarget | null = null;
  private hoverCards: Partial<Record<CarSystem, PartInfo>> = {};
  private readonly frameState = carFrame();
  private shown = false;
  private borrowed: Array<() => void> = [];
  private homedFor: FreezeOptions | null = null;
  /** The model last posed by frame(). */
  private posed: CarAssembly | null = null;
  private focused: CarSystem | null = null;
  /** The system a first touch tinted: a second touch on it puts it in focus. */
  private touched: CarSystem | null = null;
  private small = false;
  private focusCard!: HTMLElement;
  /** True while setFocus lays the page out, so laidOut leaves the camera to it. */
  private relaying = false;
  /** The car's lap (`?m=lap`, stage C3b), a chunk of its own loaded the first time; the model its camera was set for. */
  private lap: CarLapMode | null = null;
  private lapViewFor: CarAssembly | null = null;
  /** «On the lift» once its chunk has loaded, and a count against late loads. */
  private lift: LiftMode | null = null;
  private liftTicket = 0;
  /**
   * «The drive» once its chunk has loaded, and what the address asks it to drive: a ready car's id, or the code of a
   * link's build, which the drive's chunk decodes (the overview does not load the builder). Null: not the drive.
   */
  private drive: DriveMode | null = null;
  private driveWanted: { car: string } | { code: string } | null = null;
  /** The title of the build on the road, over the donor's modes; null with a ready car. */
  private build: ((modes: PageMode[]) => TitleState) | 'loading' | null = null;
  /** The drive's road the address asks for (`road=lap`: the test circuit, stage C6b). */
  private driveRoad: 'straight' | 'lap' = 'straight';
  /** The mode the address asks for and the car has: the ModeTabs' tab shown. */
  private mode: CarMode = 'overview';
  /** Whether the article stands open beside the drive. */
  private article!: DriveArticle;

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    // The car's own cards, for when a system in focus answers part by part.
    registerParts(BODY_PARTS);
    registerParts(CAR_PARTS);
    ctx.slots.panel.add(panelHtml());
    ctx.slots.status.add(focusCardHtml());
    this.focusCard = this.$('car-focus');
    this.article = new DriveArticle(ctx.panels);
    // The shell's own listeners, on the buttons themselves, have moved the panel already.
    ctx.slots.root.addEventListener('click', (event) => {
      if (this.shown && (event.target as Element).closest?.('#panel-close, #panel-toggle-closed')) this.article.pressed();
    });
    this.listen();
    ctx.view.onChange((mode) => {
      if (!this.shown) return;
      this.model?.setView(mode);
      // A view may hide or show what the models pose: pose them again on the next frame.
      this.posed = null;
    });
    ctx.keys.bind(
      OVERVIEW_KEY_CONTEXT,
      overviewKeys(() => {
        if (!this.focused) return false;
        this.setFocus(null);
        return true;
      }),
    );
    ctx.keys.bind(LAP_KEY_CONTEXT, lapKeys((event) => this.lap?.key(event) ?? false));
    bringModelParts();
    window.__car = { stage: ctx.stage, section: this };
  }

  /** The assembly on the stage now. */
  get assembly(): CarAssembly | null {
    return this.model;
  }

  /** The system in focus now. */
  get focus(): CarSystem | null {
    return this.focused;
  }

  private $<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.ctx.slots.root.querySelector<T>(`#${id}`)!;
  }

  private listen(): void {
    const { stage, slots } = this.ctx;
    const canvas = stage.renderer.domElement;
    // The system under a point: a part's own (the wheel of a corner is the wheels'), else its model's.
    const systemAt = (x: number, y: number): CarSystem | null => {
      const picked = stage.pick(x, y);
      if (!picked) return null;
      const system = this.model?.partSystems.get(picked.key) ?? picked.system;
      return isCarSystem(system) ? system : null;
    };
    // The pointer tints the whole system under it, in the overview; in focus the system in focus stays tinted.
    let lastHover = 0;
    let dragging = false;
    canvas.addEventListener('pointermove', (event) => {
      if (!this.shown || this.focused || event.pointerType !== 'mouse' || dragging) return;
      const now = performance.now();
      if (now - lastHover < 90) return;
      lastHover = now;
      this.tint(systemAt(event.clientX, event.clientY));
    });
    // A touch leaves the canvas as it lifts, right after its tint: only the mouse's leaving clears it.
    canvas.addEventListener('pointerleave', (event) => {
      if (this.shown && !this.focused && event.pointerType === 'mouse') this.tint(null);
    });
    let down: { x: number; y: number } | null = null;
    canvas.addEventListener('pointerdown', (event) => {
      down = { x: event.clientX, y: event.clientY };
      dragging = true;
    });
    window.addEventListener('pointerup', () => {
      dragging = false;
    });
    // The shell's own listener has already opened the part's card: the overview keeps it only for a part of the
    // system in focus.
    canvas.addEventListener('pointerup', (event) => {
      if (!this.shown || !down) return;
      const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y);
      down = null;
      // The lap has no focus: a click there only names the part (the shell's card), it does not leave the lap.
      if (moved > 5 || this.lap?.isActive) return;
      const system = systemAt(event.clientX, event.clientY);
      if (system && system === this.focused) return;
      slots.partCard.hidden = true;
      if (!system) {
        if (!this.focused) this.tint(null);
        this.touched = null;
        return;
      }
      // On a touch screen the first touch tints and names the system, the second puts it in focus.
      if (event.pointerType !== 'mouse' && !this.focused && this.touched !== system) {
        this.touched = system;
        this.tint(system);
        this.nameTouched(system, event.clientX, event.clientY);
        return;
      }
      this.touched = null;
      this.setFocus(system);
    });
    this.$('car-focus-back').addEventListener('click', () => this.setFocus(null));
    // Going into a section: the overview remembers which system it went from, for the way back.
    this.$('car-focus-open').addEventListener('click', () => {
      if (!this.car || !this.focused) return;
      try {
        sessionStorage.setItem(CAME_KEY, JSON.stringify({ car: this.car.id, system: this.focused }));
      } catch {
        // Storage can be blocked: the way back then names the page's own system.
      }
    });
  }

  /**
   * Names the system a first touch tinted, where the mouse would have its tip: a touch has no hover, so without it the
   * visitor would not know what the second touch opens.
   */
  private nameTouched(system: CarSystem, x: number, y: number): void {
    const card = this.ctx.slots.partCard;
    fillPartCard(card, { name: this.hoverCards[system]?.name ?? '', text: t('Торкнись ще раз, щоб наблизити систему й відкрити її картку.') });
    card.hidden = false;
    const rect = measurePartCard(card);
    card.style.left = `${Math.min(window.innerWidth - rect.width - 12, Math.max(12, x - rect.width / 2))}px`;
    card.style.top = `${Math.max(60, y - rect.height - 18)}px`;
  }

  /** The system the visitor last went into a section from, for this car. */
  private came(carId: string): CarSystem | null {
    try {
      const raw = JSON.parse(sessionStorage.getItem(CAME_KEY) ?? 'null') as { car?: string; system?: string } | null;
      return raw?.car === carId && isCarSystem(raw.system) ? raw.system : null;
    } catch {
      return null;
    }
  }

  /** Tints a system under the pointer or a first touch; null clears. */
  private tint(system: CarSystem | null): void {
    if (this.model && this.model.highlight !== system) this.model.highlightSystem(system);
  }

  /** The tint of the system in focus: tyres painted by their temperature say more than it, and it would cover them. */
  private focusTint(): CarSystem | null {
    return this.focused === 'wheels' && this.drive?.tyres.painted ? null : this.focused;
  }

  /** Tints a system of the car, as the pointer does; null clears. */
  select(system: CarSystem | null): void {
    this.tint(system);
  }

  enter(route: Route, from: Route | null): void {
    // The drive of a link's build keeps the link's own address; the build's donor comes on once the drive decodes it.
    const linked = isDriveRoute(route) ? (route.path[0] ?? '') : null;
    const carId = linked !== null ? (this.car?.id ?? DEFAULT_CAR) : overviewCarId(route.path);
    if (linked === null && (route.path[0] !== carId || route.page !== 'overview')) {
      // An address without a car, or with one the overview does not show yet, shows the first car under its own address.
      this.ctx.router.replace({ section: 'car', page: 'overview', path: [carId] });
    }
    // What the address asks of the car: the lap, the drive (a ready car, or a link's build), the lift. A car the drive
    // or the lift does not take (one without a driveline) stays on the overview.
    const lap = route.query.m === 'lap' && hasCarLap(carId);
    const drive = route.query.m === 'drive' ? (linked !== null ? { code: linked } : hasDrive(carId) ? { car: carId } : null) : null;
    const lift = route.query.m === 'lift' && hasLift(carId);
    this.mode = lap ? 'lap' : drive ? 'drive' : lift ? 'lift' : 'overview';
    const first = !this.shown;
    if (first) this.show();
    this.article.set(this.mode === 'drive', !this.small);
    // The drive of a link keeps the car it shows: the build's own (perhaps with another engine) once it is on the road.
    const lifted = this.lift?.on ?? false;
    const placed = linked !== null && this.model ? false : this.showCar(carId);
    const asked = route.query.focus;
    const model = this.model!;
    if (isCarSystem(asked) && model.has(asked)) {
      const system = returnFocus(this.car!, asked, this.came(carId), shown, from);
      // A focus asked by the address the page opens with is there at once; a change while the car is shown is a move.
      this.setFocus(system, first || placed ? 0 : undefined);
    } else if (this.focused || route.query.focus !== undefined) {
      this.setFocus(null, first || placed ? 0 : undefined);
    }
    // The lap lets go first: leaving it silences the overview (audio.suspend), which must come before the lift takes
    // the sound back on the way from the lap to the lift.
    if (!lap) this.closeLap();
    // So does the drive, before the lift takes the engine's load and sound, and the lift before the drive does.
    if (!drive) this.setDrive(null);
    this.setLift(lift);
    // Another car left the lift while it was put in place (showCar): the page still stands as for the lift's dash.
    if (lifted && placed && !lift) this.afterLift();
    this.driveRoad = route.query.road === 'lap' ? 'lap' : 'straight';
    if (drive) this.setDrive(drive);
    if (drive && this.drive?.on) {
      this.drive.setRoad(this.driveRoad);
      this.drive.tyres.follow(route.query);
    }
    if (lap) this.openLap(route);
    this.publishTitle();
  }

  /** On the straight with a build's drive, or off it; the drive's code loads the first time, the build evaluates in portions. */
  private setDrive(wanted: { car: string } | { code: string } | null): void {
    if (JSON.stringify(wanted) === JSON.stringify(this.driveWanted) && (!wanted || this.drive?.on)) return;
    this.driveWanted = wanted;
    const ticket = ++this.liftTicket;
    this.build = wanted && 'code' in wanted ? 'loading' : null;
    this.$('car-build').hidden = true;
    if (this.drive?.on) {
      this.drive.leave();
      this.ctx.audio.suspend();
      Object.assign(this.frameState, carFrame());
      this.posed = null;
    }
    if (!wanted) {
      this.afterLift();
      return;
    }
    void (async () => {
      // The drive runs the car builder's models: their text comes with them.
      const code = withDictionaries(
        ['car', 'drive-modes', 'engines', 'gearbox-parts', 'suspension', 'presets', 'designer', 'systems', 'lubrication', 'gearbox-designer', 'suspension-designer', 'car-designer', 'drivetrains', 'engine-records', 'gearbox-records'],
        () => import('./drive-mode.ts'),
      );
      this.ctx.loading.part(code);
      const m = await code.catch(() => null);
      if (ticket !== this.liftTicket || !this.shown) return;
      if (!m) {
        // The shell has said so; its button opens the address again, which asks for the drive anew.
        this.driveWanted = null;
        return;
      }
      // A link that is no build, or a build the drive cannot take yet (driveProblem: another donor, a chassis
      // without a model, a box its driver cannot shift): the first car's drive instead, under its own address
      // (replace opens nothing by itself), with a line that says so.
      const fallBack = (): DriveChoice => {
        // The road stays the one asked for: the drive enters on it (driveRoad).
        this.ctx.router.replace({ section: 'car', page: 'overview', path: [DEFAULT_CAR], query: { m: 'drive', ...(this.driveRoad === 'lap' ? { road: 'lap' } : {}) } });
        this.driveWanted = { car: DEFAULT_CAR };
        return m.carChoice(DEFAULT_CAR);
      };
      let choice = 'car' in wanted ? m.carChoice(wanted.car) : m.linkChoice(wanted.code, OVERVIEW_CARS);
      let fell = !choice;
      choice ??= fallBack();
      const drive = (this.drive ??= new m.DriveMode(this.ctx));
      drive.onTyres = () => {
        if (this.focused) this.tint(this.focusTint());
      };
      // The tyres the address asks for; what it says nothing of stays as the visitor has it.
      drive.tyres.read(this.ctx.router.current.query);
      let built: DriveBuild;
      try {
        built = await m.prepareDrive(m.choiceBuild(choice), drive.tyres.state);
      } catch (error) {
        if (choice.kind === 'car') throw error;
        console.warn(error);
        if (ticket !== this.liftTicket || !this.shown) return;
        choice = fallBack();
        fell = true;
        drive.tyres.read(this.ctx.router.current.query);
        built = await m.prepareDrive(m.choiceBuild(choice), drive.tyres.state);
      }
      if (ticket !== this.liftTicket || !this.shown) return;
      const { perf } = built;
      const title = m.isReadyCar(choice) ? null : (modes: PageMode[]) => m.buildTitle(perf, modes, (target) => this.ctx.router.push(target));
      this.build = title;
      // The build's donor, and a build with another engine than its donor's drives that engine in the 3D too.
      // A ready car is the overview's own model; a build is drawn as the car builder draws it (driveAssembly).
      this.showCar(built.perf.donor.id, choice.kind === 'car' ? undefined : m.driveAssembly(built.perf));
      this.focusFromAddress();
      drive.enter(this.model!, built, choice, fell, this.driveRoad);
      this.publishTitle();
      this.afterLift();
      if (title) void m.showBuildArticle(this.$('car-build'), perf, () => this.build === title);
    })();
  }

  /**
   * The system the address names, in focus on the car now shown. A build's own car comes on the stage only once its link
   * is read, without the focus enter() gave the car before it: Back from a system's section would come to the whole car.
   */
  private focusFromAddress(): void {
    const asked = this.ctx.router.current.query.focus;
    const system = isCarSystem(asked) && this.model!.has(asked) ? asked : null;
    if (system !== this.focused || asked !== (system ?? undefined)) this.setFocus(system, 0);
  }

  /** Into the car's lap, or another car or place in it: the mode's chunk first, then the camera behind the car. */
  private openLap(route: Route): void {
    if (this.focused) this.setFocus(null, 0);
    const go = (mode: CarLapMode): void => {
      if (!this.shown || !this.model || !this.car || this.ctx.router.current.query.m !== 'lap') return;
      if (this.lapViewFor !== this.model) {
        const stage = this.ctx.stage;
        stage.release(this.model);
        stage.setModel(this.model, { home: LAP_HOME, frameScale: overviewFrameScale(this.model.group) });
        stage.setOrbit(false);
        this.lapViewFor = this.model;
      }
      mode.enter(this.car, this.model, route.query);
      this.ctx.keys.use([LAP_KEY_CONTEXT, this.id]);
      // The lap's speeds stand inactive with their reason (time()).
      this.ctx.time.refresh();
      this.ctx.panels.relayout();
    };
    if (this.lap) return go(this.lap);
    const code = withDictionaries(['lubrication', 'presets', 'systems', 'engine-records', 'gearbox-records'], () => import('./lap-mode.ts'));
    this.ctx.loading.part(code);
    code.then(
      (m) => {
        // The mode puts its cards into the shared page as it is made: not under another section or page.
        if (this.shown) go((this.lap ??= new m.CarLapMode(this.ctx)));
      },
      // The shell has said so; its button opens the address again.
      () => undefined,
    );
  }

  /** Back to the overview from the lap: the car level and turning slowly from the overview's side again. */
  private closeLap(): void {
    if (!this.lap?.isActive) return;
    this.lap.leave();
    const stage = this.ctx.stage;
    // Another car opened from the lap already stands as the overview frames it; the slow turn is the page's, not the car's.
    if (this.model && this.lapViewFor === this.model) {
      stage.release(this.model);
      stage.setModel(this.model, { home: HOME, frameScale: overviewFrameScale(this.model.group) });
    }
    if (this.lapViewFor) stage.setOrbit(true);
    this.lapViewFor = null;
    this.posed = null;
    this.ctx.keys.use([this.id]);
    this.ctx.time.refresh();
    this.ctx.panels.relayout();
  }

  /** On the lift or back on the floor, as the address asks; the lift's code loads the first time. */
  private setLift(on: boolean): void {
    const ticket = ++this.liftTicket;
    if (!on) {
      if (this.lift?.on) {
        this.lift.leave();
        // The overview is silent again; its car stands still, posed afresh.
        this.ctx.audio.suspend();
        Object.assign(this.frameState, carFrame());
        this.posed = null;
        this.afterLift();
      }
      return;
    }
    const enter = (make: () => LiftMode): void => {
      // The mode puts its card and keys into the shared page as it is made: not once the visitor has gone elsewhere.
      if (ticket !== this.liftTicket || !this.shown || !this.model) return;
      this.lift ??= make();
      this.lift.enter(this.model);
      this.afterLift();
    };
    if (this.lift) return enter(() => this.lift!);
    // The car's drive takes the engine's torque map from the designer's code, whose presets carry their own English.
    const code = withDictionaries(['presets', 'engine-records', 'gearbox-records'], () => import('./lift-mode.ts'));
    this.ctx.loading.part(code);
    code.then(
      (m) => enter(() => new m.LiftMode(this.ctx)),
      // The shell has said so; its button opens the address again.
      () => undefined,
    );
  }

  /** The lift came or went: the page's dash and the time it offers. */
  private afterLift(): void {
    this.ctx.time.refresh();
    this.ctx.panels.relayout();
  }

  /**
   * What the page is, for the shell's TitleBlock: the car's name, the line under it, the car's modes as tabs (a mode
   * the car does not have stays in its place, inactive, with the reason) and the chips of its systems, which put a
   * system in focus. A build on the road has its own title (build-title.ts). The lap has no focus, so no
   * chips. The shell adds the cars' ItemNav, with the designer's link.
   */
  private publishTitle(): void {
    const car = this.car;
    const model = this.model;
    if (!this.shown || !car || !model) return;
    // The car still on the stage is another one than the link's.
    if (this.build === 'loading') return this.ctx.title.set({ title: t('Моя збірка') });
    const has = (mode: CarMode): boolean => (mode === 'lap' ? hasCarLap(car.id) : carHasMode(car.id, mode));
    const route = this.ctx.router.current;
    const modes = CAR_MODES.map((mode) => ({
      key: mode,
      label: tabLabel(`car/${mode}`) ?? mode,
      // The drive of a build stays on the build, the other modes are its donor's.
      href: mode === 'drive' && isDriveRoute(route) ? carModeTabHref(route, mode) : carModeHref(car.id, mode),
      current: mode === this.mode,
      disabled: mode === this.mode || has(mode) ? undefined : modeMissing(mode),
    }));
    const chips = t('Системи авто');
    // Over the road and the lift the car needs the stage: its systems wait behind one button.
    const fold = this.mode === 'overview' ? undefined : t('Системи');
    const actions =
      this.mode === 'lap'
        ? []
        : CAR_SYSTEMS.filter((s) => model.has(s)).map((s) => ({
            key: `system:${s}`,
            label: this.cards![s].name,
            chips,
            fold,
            pressed: s === this.focused,
            run: () => this.setFocus(s === this.focused ? null : s),
          }));
    const own = this.build?.(modes);
    this.ctx.title.set(own ? { ...own, actions: [...own.actions!, ...actions] } : { title: car.name, sub: escapeHtml(summaryLine(model.car)), modes, actions });
  }

  private show(): void {
    this.shown = true;
    const { stage, slots, audio, keys } = this.ctx;
    audio.suspend();
    const canvas = stage.renderer.domElement;
    const results = slots.results.parent;
    this.borrowed = [
      this.borrow(() => document.title, (v) => (document.title = v), t('Авто цілком. Анатомія авто')),
      this.borrow(() => canvas.getAttribute('aria-label'), (v) => (v === null ? canvas.removeAttribute('aria-label') : canvas.setAttribute('aria-label', v)), t('Тривимірна модель авто. Перетягуй, щоб обертати, коліщатком наближай, клацни частину, щоб побачити її систему.')),
      this.borrow(() => results.hidden, (v) => (results.hidden = v), true),
      this.borrow(() => stage.fitScale, (v) => (stage.fitScale = v), this.wholeFit()),
      // The car turns slowly on show, as an engine does.
      this.borrow(() => stage.orbit, (v) => stage.setOrbit(v), true),
      // No floor shadow on a phone: the shadow pass would draw every big body a second time.
      this.borrow(() => stage.shadows, (v) => stage.setShadows(v), !this.small),
    ];
    const scaleBar = slots.root.querySelector('.scale-bar');
    if (scaleBar) {
      const before = scaleBar.getAttribute('title');
      scaleBar.setAttribute('title', t('Довжина цього відрізка в натурі'));
      this.borrowed.push(() => (before === null ? scaleBar.removeAttribute('title') : scaleBar.setAttribute('title', before)));
    }
    // The body's classes are another section's modes (the engine designer's, the dyno's) but for the shell's own.
    const body = document.body;
    const own = [BODY_CLASS, ...(body.classList.contains(PANEL_CLOSED) ? [PANEL_CLOSED] : [])].join(' ');
    this.borrowed.push(this.borrow(() => body.className, (v) => (body.className = v), own));
    this.ctx.panels.relayout();
    slots.partCard.hidden = true;
    keys.use([this.id]);
  }

  /** Puts a car on the stage, built the first time it is shown. True when it arrived now. */
  private showCar(carId: string, swap?: DriveAssembly): boolean {
    const car = carById(carId)!;
    const key = swap ? `${carId}|${swap.key}` : carId;
    this.designedDrive = swap?.driveline?.target ?? null;
    const built = this.built.take(key, !!swap, () => {
      const model = new CarAssembly(swap ? swap.inputs() : carInputs(carId));
      // A build's cards go by the axles its 3D drives, whichever its donor does.
      const own = systemCards({ ...car, drive: model.car.drive }, model);
      const cards = swap?.driveline ? withDesignedDrive(own, model, swap.driveline.name) : own;
      return { model, cards, hover: partCards(cards) };
    });
    if (built.model === this.model) return false;
    const { model, cards, hover } = built;
    // Another car comes down off the lift first; enter() puts it up again if the address still asks.
    if (this.lift?.on) {
      this.lift.leave();
      this.ctx.audio.suspend();
      Object.assign(this.frameState, carFrame());
    }
    if (this.drive?.on) {
      this.drive.leave();
      this.ctx.audio.suspend();
      Object.assign(this.frameState, carFrame());
    }
    if (this.model) this.ctx.stage.release(this.model);
    this.model = model;
    this.car = car;
    this.cards = cards;
    this.hoverCards = hover;
    this.focused = null;
    this.touched = null;
    model.setPhone(this.small);
    model.focusSystem(null);
    model.highlightSystem(null);
    model.setCards(hover, null);
    this.drawPage(car);
    // Every car of the overview is framed for one sphere, so cars opened one after another show true size (frame.ts).
    this.ctx.stage.fitScale = this.wholeFit();
    this.ctx.stage.setModel(model, { home: HOME, frameScale: overviewFrameScale(model.group) });
    this.built.trim(this.small);
    model.setView(this.ctx.view.mode);
    this.posed = null;
    this.ctx.slots.partCard.hidden = true;
    this.drawFocus();
    return true;
  }

  /** The car's article; its name, line and chips go to the TitleBlock (publishTitle). */
  private drawPage(car: CarRecord): void {
    const article = this.$('car-article');
    article.innerHTML = carArticleHtml(car, PAGES);
    fillSiteFigures(article, car);
  }

  /**
   * Puts a system in focus, or none: the camera, the ghosts, the cards of the parts, the card on the right, the chips
   * and the address. `durationS` 0 jumps (an address opened with a focus); left out, the camera moves as the stage does.
   */
  setFocus(system: CarSystem | null, durationS?: number): void {
    const model = this.model;
    if (!model) return;
    const changed = system !== this.focused;
    this.focused = system;
    this.touched = null;
    model.focusSystem(system);
    model.highlightSystem(this.focusTint());
    model.setCards(this.hoverCards, system);
    this.ctx.slots.partCard.hidden = true;
    this.drawFocus();
    // The rest of the query stays: a system in focus on the road or on the lift does not leave the mode.
    const { query } = this.ctx.router.current;
    if ((system ?? undefined) !== query.focus) this.ctx.router.replace({ query: focusQuery(query, system) });
    // On a wide screen the card lives in the right panel, which a focus opens if the visitor had closed it. The page is
    // laid out before the camera moves: a relayout frames the stage again (Stage.resize), which would stop the move.
    if (system && changed && !this.small && this.drive?.on) this.ctx.panels.tab('about');
    if (system && !this.small && !this.ctx.panels.isOpen('right')) {
      this.ctx.panels.setOpen('right', true);
      this.article.card(true);
    } else if (!system) {
      this.article.card(false);
    }
    this.relaying = true;
    this.ctx.panels.relayout();
    this.relaying = false;
    // A new card starts at its top: on a phone the sheet scrolls on its own, and on a wide screen the panel may have
    // been scrolled down the article, past the card above it.
    if (system && changed) {
      this.focusCard.scrollTop = 0;
      if (!this.small) revealTop(this.focusCard);
    }
    const stage = this.ctx.stage;
    const options = durationS === undefined ? {} : { durationS };
    if (changed || durationS === 0) {
      if (system) {
        stage.fitScale = this.small ? FOCUS_FIT.phone : FOCUS_FIT.wide;
        stage.focus(model.systemBox(system), options);
      } else {
        stage.fitScale = this.wholeFit();
        stage.focusWhole(options);
      }
    }
  }

  /** A relayout (a resized window, a panel opened) framed the whole car again: a system in focus is framed back. */
  laidOut(): void {
    if (this.lap?.isActive) this.lap.resize();
    if (!this.shown || this.relaying || !this.focused || !this.model) return;
    this.ctx.stage.focus(this.model.systemBox(this.focused), { durationS: 0 });
  }

  /** The card of the system in focus and the chips' state. */
  private drawFocus(): void {
    const system = this.focused;
    this.publishTitle();
    const card = this.focusCard;
    card.hidden = !system;
    document.body.classList.toggle('car-focused', !!system);
    if (!system || !this.cards || !this.car) return;
    const c = this.cards[system];
    this.$('car-focus-name').textContent = c.name;
    const kind = this.$('car-focus-kind');
    kind.textContent = c.kind ?? '';
    kind.hidden = !c.kind;
    this.$('car-focus-text').textContent = c.text;
    this.$('car-focus-rows').innerHTML = c.rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    const note = this.$('car-focus-note');
    note.textContent = c.note ?? '';
    note.hidden = !c.note;
    const designed = system === 'final-drive' || system === 'halfshafts' ? this.designedDrive : null;
    const target = designed ?? drillTarget(this.car, system, shown);
    const open = this.$<HTMLAnchorElement>('car-focus-open');
    open.hidden = !target;
    // Over the drive and the lift the orange action is the dash's (one a screen).
    open.classList.toggle('primary', this.mode === 'overview');
    if (target) open.href = drillHref(target);
    const where = this.$('car-focus-where');
    where.textContent = target ? whereText(target) : '';
    where.hidden = !target;
  }

  /** Sets a shared value for as long as the section is shown, and gives back what restores it. */
  private borrow<T>(get: () => T, set: (value: T) => void, value: T): () => void {
    const before = get();
    set(value);
    return () => set(before);
  }

  leave(_to: Route): void {
    if (!this.shown) return;
    this.article.set(false, !this.small);
    this.lap?.leave();
    this.lapViewFor = null;
    this.shown = false;
    const { stage, slots } = this.ctx;
    // Leaving on the lift: the car comes down, and coming back to `?m=lift` puts it up again.
    this.liftTicket++;
    this.driveWanted = null;
    this.build = null;
    this.$('car-build').hidden = true;
    if (this.lift?.on) {
      this.lift.leave();
      Object.assign(this.frameState, carFrame());
    }
    if (this.drive?.on) {
      this.drive.leave();
      Object.assign(this.frameState, carFrame());
    }
    if (this.model) {
      // Coming back shows the car whole, or in the focus its address asks for.
      this.model.focusSystem(null);
      this.model.highlightSystem(null);
      stage.release(this.model);
    }
    this.model = null;
    this.focused = null;
    this.posed = null;
    slots.partCard.hidden = true;
    document.body.classList.remove('car-focused');
    for (const giveBack of this.borrowed.reverse()) giveBack();
    this.borrowed = [];
  }

  frame(_dt: number): void {
    const model = this.model;
    if (!model) return;
    if (this.lap?.isActive) {
      this.lap.frame(_dt);
      this.posed = null;
      return;
    }
    const frozen = this.ctx.time.frozen;
    if (this.lift?.on) {
      // On the lift everything turns: the car is posed every frame.
      this.lift.frame(frozen ? 0 : _dt, this.frameState, this.ctx.time.mode === 'readable');
      model.update(this.frameState);
      this.posed = model;
    }
    if (this.drive?.on) {
      // On the road the car drives: posed every frame, in real time only.
      this.drive.frame(frozen ? 0 : _dt, this.frameState);
      model.update(this.frameState);
      this.posed = model;
    }
    const theta = frozen ? frozen.theta : 0;
    // The car stands still: its models are posed again only when the pose changes, since the chassis alone costs about
    // a millisecond a pose.
    if (!this.lift?.on && !this.drive?.on && (model !== this.posed || theta !== this.frameState.engine.theta)) {
      this.frameState.engine.theta = theta;
      model.update(this.frameState);
      this.posed = model;
    }
    if (!frozen) {
      this.homedFor = null;
    } else if (frozen !== this.homedFor) {
      this.homedFor = frozen;
      this.ctx.stage.freeze({ quality: frozen.quality, orbit: frozen.orbit });
    }
  }

  /**
   * The whole car's fit for the free area now (FIT): the sides come sooner than the top and the bottom by about
   * freeH / freeW, and the car's length needs `narrow` of them, its height `wide` of the top and bottom.
   */
  private wholeFit(): number {
    const panel = !this.small && this.ctx.panels.isOpen('right') ? PANEL_W : 0;
    const freeW = Math.max(120, window.innerWidth - panel);
    // The shell's insets: the top bar and title, and a little over the view buttons.
    const freeH = Math.max(120, window.innerHeight - (this.small ? 90 : 60) - 30);
    return Math.min(FIT.narrow, Math.max(FIT.wide, (FIT.narrow * freeH) / freeW));
  }

  layout(viewport: Viewport): PanelSizes {
    this.small = viewport.small;
    this.model?.setPhone(viewport.small);
    if (this.shown) this.ctx.stage.setShadows(!viewport.small);
    // A long car seen from three quarters reaches past a phone's narrow sides at the engines' fit.
    if (this.shown) this.ctx.stage.fitScale = this.focused ? (viewport.small ? FOCUS_FIT.phone : FOCUS_FIT.wide) : this.wholeFit();
    // The card of the system in focus: at the top of the right panel on a wide screen, at the bottom of the stage on a
    // phone, where the model is framed above it.
    const home = viewport.small ? this.ctx.slots.root : this.$('car-panel');
    if (this.focusCard.parentElement !== home) {
      if (viewport.small) home.append(this.focusCard);
      else home.prepend(this.focusCard);
    }
    // With a little of the stage kept free over it, as over a dash. Held sideways there is no height for a sheet: the
    // card stands at the left, and the model is framed beside it.
    const beside = !!this.focused && lowLayout(viewport.width, viewport.height);
    const sheet = viewport.small && this.focused && !beside ? Math.min(viewport.height * 0.42, 320) + 30 : 0;
    if (this.lap?.isActive) return { right: PANEL_W, left: 0, dash: this.lap.layout(viewport), rightLabel: t('Про коло') };
    const dash = this.lift?.on ? this.lift.dashHeight(viewport.small) : this.drive?.on ? this.drive.dashHeight(viewport.small) : 0;
    const cover = beside ? { left: this.focusCard.getBoundingClientRect().right } : sheet ? { bottom: sheet } : undefined;
    return { right: PANEL_W, left: 0, dash, ...(cover ? { cover } : {}), rightLabel: t('Про авто') };
  }

  time(): TimeCapabilities {
    // The lap keeps its own clock, ×1 and ×¼ in its dash, as the oil page's does: every speed stands inactive and says so.
    if (this.lap?.isActive) {
      const lap = t('Коло йде за власним годинником сторінки: швидкість задають ×1 і ×¼ у нижній панелі.');
      return { modes: ['real'], unavailable: { slow: lap, readable: lap, real: lap, slowdown: lap } };
    }
    // On the lift «Readable» slows every turning part by one factor (the plan, time); the revs are the gas's and the
    // wheels', and the crank turns with the sound.
    if (this.lift?.on) {
      return {
        modes: ['real', 'readable'],
        unavailable: {
          slow: t('На підйомнику оберти задають газ і колеса, тож тримати двигун на малих обертах тут не можна. Повільний рух дає «Наочно».'),
          slowdown: t('Двигун і колеса крутяться разом зі звуком, тому реальну фізику тут не сповільнити. Повільний рух дає «Наочно».'),
        },
      };
    }
    // On the road the car, the road and the sound go in real time together.
    if (this.drive?.on) {
      const road = t('Авто, дорога й звук ідуть разом у реальному часі, тож сповільнити тут не можна нічого.');
      return { modes: ['real'], unavailable: { slow: road, readable: road, slowdown: road } };
    }
    // The overview's car stands still: the time group shows inactive, saying so, as in the designers.
    return { modes: [] };
  }
}

/**
 * Scrolls the nearest scrolling ancestor back so the element's top shows. Not scrollIntoView: that would also scroll
 * the page's clipped containers while the panel slides in.
 */
function revealTop(el: HTMLElement): void {
  for (let box = el.parentElement; box; box = box.parentElement) {
    const overflow = getComputedStyle(box).overflowY;
    if (overflow !== 'auto' && overflow !== 'scroll') continue;
    const above = box.getBoundingClientRect().top - el.getBoundingClientRect().top;
    if (above > 0) box.scrollTop -= above;
    return;
  }
}

/** Why a mode of the ModeTabs cannot be chosen for this car, in its hint. */
function modeMissing(mode: CarMode): string {
  if (mode === 'lap') return t('Цього авто ще немає на сторінці «Олива на треку», тож і кола немає');
  if (mode === 'drive') return t('Їзду з цим приводом ще не змодельовано');
  return t('Цей привід на підйомнику ще не змодельовано');
}

/** Where the button of the card leads, in words. */
function whereText(target: SystemTarget): string {
  if (target.section === 'engines') {
    if (target.page === 'sump') return t('Сторінка «Олива на треку» з двигуном цього авто.');
    return target.query.l ? t('Сторінка двигуна цього авто з увімкненим шаром системи.') : t('Сторінка двигуна цього авто.');
  }
  if (target.section === 'drivetrains' && target.page === 'designer') return t('Конструктор приводу з приводом цієї збірки.');
  if (target.section === 'drivetrains') return t('Сторінка приводу цього авто: від коробки до коліс.');
  if (target.section === 'brakes') return t('Сторінка гальм цього авто.');
  if (target.section === 'tyres') return t('Сторінка шини цього авто: її пляма контакту під склом.');
  if (target.section === 'gearboxes') return t('Сторінка коробки цього авто.');
  // A suspension page that does not list this car yet shows the layout on its typical axle.
  if (target.path.length < 2) return t('Сторінка цього типу підвіски: самого авто на ній ще немає.');
  if (target.query.s === 'steering') return t('Сцена «Кермо» на сторінці підвіски цього авто.');
  // One page with both axles of the car (the Cayman's struts) opens on the one the card is about.
  if (target.query.axle) return target.query.axle === 'front' ? t('Сторінка підвіски цього авто, передня вісь.') : t('Сторінка підвіски цього авто, задня вісь.');
  return t('Сторінка підвіски цього авто.');
}
