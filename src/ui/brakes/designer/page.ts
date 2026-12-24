// The brake designer's page (#/brakes/designer[/<code>], stage B8c): a car of the site with any brakes the visitor gives
// it, in 3D, with the parameters on the right, the figures and what the model says about them on the left, and one of
// three scenes: both brakes in their true size through heat, a foot on the pedal with the axles that lock, and a stop of
// the whole car. The design, its figures, the 3D and the address keep in step at their own pace, as in the site's other
// designers:
//   - the design and its panel at every change, at once;
//   - the figures and the findings right after it, in slices of the frames' idle time (evaluateSteps): some tens of
//     milliseconds a design, and a slider that moves on gets the newest one next;
//   - the 3D at most every REBUILD_MS, and built anew only when what it draws has changed (modelKey);
//   - laps of the track, which add their own findings, and what moves a figure the most, after a pause;
//   - the runs when they are asked for;
//   - the address and the saved design after a pause.
//
// The tyres and the road are the page's and not the design's (route.ts). It is a page of the brakes section (host.ts): it
// borrows the shared places for as long as it is shown.

import { encodeBrakes } from '../../../brake-designer/codec.ts';
import { resolveBrakes } from '../../../brake-designer/constraints.ts';
import type { BrakeControl } from '../../../brake-designer/controls.ts';
import { DEFAULT_DONOR, factoryBrakes } from '../../../brake-designer/defaults.ts';
import { DESIGN_KEYS, sameDesign, type AxleEnd, type BrakeDesign, type DesignKey } from '../../../brake-designer/design.ts';
import { diagnoseBrakes, type BrakeDiagnosis } from '../../../brake-designer/diagnostics.ts';
import { donorOf, type BrakeDonor } from '../../../brake-designer/donor.ts';
import { editBrakes } from '../../../brake-designer/edit.ts';
import { evaluateBrakes, evaluateSteps, trackOf, type BrakePerformance, type TrackPerformance } from '../../../brake-designer/evaluate.ts';
import { brakePresets, type BrakePreset } from '../../../brake-designer/presets.ts';
import { randomBrakes } from '../../../brake-designer/random.ts';
import { causesPass, controlSteps, type ControlEffects, type MetricId } from '../../../brake-designer/sensitivity.ts';
import { canLap, type DesignRunKind, type DesignRunRequest } from '../../../data/brake-design-runs.ts';
import { t } from '../../../i18n/t.ts';
import { BRAKE_PARTS } from '../../../scene/brakes/parts.ts';
import { BODY_PARTS } from '../../../scene/car/body-parts.ts';
import { registerParts } from '../../../scene/parts-registry.ts';
import { compareMetrics, type Metric } from '../../../shared/sensitivity-core.ts';
import type { FreezeOptions } from '../../../shell/freeze.ts';
import { PANEL_LEFT_W, PANEL_RIGHT_W } from '../../../shell/panels.ts';
import type { PanelSizes, Route, SectionContext, TimeCapabilities, Viewport } from '../../../shell/section.ts';
import type { SurfaceId } from '../../../vehicle/surface.ts';
import type { TyreId } from '../../../vehicle/vehicle.ts';
import { dashHeight } from '../../widgets/dash-size.ts';
import { BRAKE_DESIGNER_KEY_CONTEXTS, brakeKeys } from '../keys.ts';
import { num } from '../words.ts';
import { BalanceDeck } from './balance-deck.ts';
import { ControlsPanel, type DesignValue } from './controls.ts';
import type { Deck, DeckHost, Shown } from './deck.ts';
import { effectsHtml, metricsOf } from './figures.ts';
import { HeatDeck } from './heat-deck.ts';
import { DesignerResults } from './results.ts';
import { brakeDesignerRoute, designFromPath, ownTyre, presetFromPath, savedDesign, saveDesign, stateFromQuery, type DesignerSceneId, type PageState } from './route.ts';
import { BrakeRunner } from './runner.ts';
import { DesignStage } from './stage.ts';
import { StopDeck, stopProblem } from './stop-deck.ts';
import { designerTitle } from './title.ts';
import { brakeLine, madeNote, METRIC_WORDS, presetNote } from './words.ts';
import '../brakes.css';
import './designer.css';

const PHONE = 860;
/** A desktop narrower than this has room for one side panel. */
const BOTH_PANELS = 1200;
const REBUILD_MS = 130;
const URL_MS = 300;
/** The causes and the laps of the track start this long after the last change. */
const CAUSES_MS = 500;
const TRACK_MS = 1200;
const BODY_CLASS = 'section-brake-designer';
const PANEL_CLOSED = 'panel-closed';
const SCENE_ATTR = 'data-bkd-scene';

/** What the panel says of a starting design; how the brakes of a car as made are known stands under the car. */
const startNote = (p: BrakePreset): string => (p.kind === 'idea' ? presetNote(p) : '');

export class BrakeDesignerPage {
  private ctx!: SectionContext;
  private panel!: ControlsPanel;
  private results!: DesignerResults;
  private stage!: DesignStage;
  private readonly heat = new HeatDeck();
  private readonly decks: Readonly<Record<DesignerSceneId, Deck>> = { heat: this.heat, balance: new BalanceDeck(), stop: new StopDeck() };
  private readonly runner = new BrakeRunner();
  private readonly labels = document.createElement('div');
  private design: BrakeDesign = factoryBrakes(DEFAULT_DONOR);
  private state: PageState = { scene: 'heat', tyre: ownTyre(DEFAULT_DONOR), surface: 'dry' };
  /** The figures shown and the design they are of, which the newest may be a moment ahead of. */
  private perf!: BrakePerformance;
  private of: BrakeDesign = this.design;
  private metrics: Metric[] = [];
  private track: { of: BrakeDesign; tyre: TyreId; figures: TrackPerformance } | null = null;
  /** The design the visitor kept to compare with; null: the donor as made. */
  private pinned: BrakeDesign | null = null;
  private compared: { design: BrakeDesign; donor: BrakeDonor; metrics: Metric[] } | null = null;
  /** The figures before the control being moved was first touched, to say what moving it did. */
  private before: { key: DesignKey; metrics: Metric[] } | null = null;
  private present = false;
  private readonly borrowed: Array<() => void> = [];
  private readonly found = new Map<string, HTMLElement>();
  private readonly texts = new Map<string, string>();
  private tools: Array<{ el: HTMLElement; kind: 'pair' | 'car' }> = [];
  private lastBuild = -Infinity;
  private rebuildTimer = 0;
  private urlTimer = 0;
  private causesTimer = 0;
  private trackTimer = 0;
  /** The laps the findings wait for. */
  private trackAsked: { of: BrakeDesign; tyre: TyreId; request: DesignRunRequest & { run: 'laps' } } | null = null;
  private dropFigures: (() => void) | null = null;
  private dropCauses: (() => void) | null = null;
  private readonly previews = new Set<() => void>();
  private figuresShown = false;
  private homedFor: FreezeOptions | null = null;

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    const { slots } = ctx;
    registerParts(BRAKE_PARTS);
    registerParts(BODY_PARTS);
    this.labels.className = 'bkd-tags';
    this.labels.id = 'bkd-tags';
    this.labels.setAttribute('aria-hidden', 'true');
    slots.status.add(this.labels);
    this.panel = new ControlsPanel({
      edit: (key, value) => this.edit(key, value),
      preset: (id) => {
        const p = brakePresets().find((x) => x.id === id);
        if (p) this.setDesign(p.design, startNote(p));
      },
      donor: (car) => this.setDesign(editBrakes(this.design, { car }), sameDesign(this.design, factoryBrakes(this.design.car)) ? '' : t('Ваші гальма переставлено на інше авто. Розміри підігнано до його ободів.')),
      tyre: (tyre) => this.setRoad({ tyre }),
      surface: (surface) => this.setRoad({ surface }),
      random: () => this.setDesign(randomBrakes(), t('Випадкові гальма: усе в межах конструктора, але про розумність ніхто не дбав.')),
      reset: () => this.setDesign(factoryBrakes(this.design.car), t('Гальма знову такі, з якими авто приїхало сюди.')),
      link: () => brakeDesignerRoute(this.design, this.state),
      pin: () => this.pin(),
      preview: (control, done) => this.preview(control, done),
    });
    slots.panel.add(this.panel.root);
    this.results = new DesignerResults({ ask: (metric) => this.ask(metric), show: (key) => this.showControl(key) });
    slots.results.add(this.results.root);
    for (const deck of Object.values(this.decks)) {
      const dash = document.createElement('template');
      dash.innerHTML = deck.html();
      for (const col of Array.from(dash.content.children)) {
        col.setAttribute(SCENE_ATTR, deck.id);
        slots.dash.add(col);
      }
    }
    this.stage = new DesignStage(this.labels, window.innerWidth <= PHONE);
    const host = this.deckHost();
    for (const deck of Object.values(this.decks)) deck.mount(host);
    ctx.keys.bind(
      BRAKE_DESIGNER_KEY_CONTEXTS[0],
      brakeKeys({
        press: (on) => {
          if (!this.present) return;
          if (this.deck.press) this.deck.press(on);
          else if (on) this.deck.toggle();
        },
      }, t('Гальмувати або запустити прогін')),
    );
    ctx.view.onChange((mode) => {
      if (this.present) this.stage.setView(mode);
    });
  }

  private deckHost(): DeckHost {
    const page = this;
    return {
      get time() {
        return page.ctx.time;
      },
      get stage() {
        return page.stage;
      },
      get phone() {
        return window.innerWidth <= PHONE;
      },
      runner: this.runner,
      shown: () => page.shownDesign(),
      request: (d, run) => page.request(d, run),
      card: (id) => page.ctx.status.card(id),
      el: <T extends HTMLElement>(id: string): T => page.el<T>(id),
      put: (id, text) => page.put(id, text),
    };
  }

  private shownDesign(): Shown {
    const { design, state } = this;
    const compared = this.comparedDesign();
    return { design, donor: this.donor, tyre: state.tyre, surface: state.surface, compared: compared && { design: compared, name: this.pinned ? t('зафіксовані') : t('заводські') } };
  }

  private request<K extends DesignRunKind>(d: BrakeDesign, run: K): DesignRunRequest & { run: K } {
    const { tyre, surface } = this.state;
    return { code: encodeBrakes(d), run, ...(tyre === ownTyre(d.car) ? {} : { tyre }), ...(surface === 'dry' || run === 'laps' ? {} : { surface }) };
  }

  private get donor(): BrakeDonor {
    return donorOf(this.design.car, this.state.tyre, this.state.surface);
  }

  private get deck(): Deck {
    return this.decks[this.state.scene];
  }

  /** The page's figures and its scenes, for checks in the browser. */
  get shown() {
    return { design: this.design, state: this.state, perf: this.perf, track: this.track, findings: this.findings(), pinned: this.pinned, deck: this.deck, rebuilds: this.stage.rebuilds };
  }

  enter(route: Route): void {
    const arriving = !this.present;
    if (arriving) this.takePlaces();
    const { path, query } = route;
    const wanted = designFromPath(path);
    const design = wanted ?? (arriving ? (savedDesign() ?? this.design) : this.design);
    // An address without a design in it is one of the page's own scenes, or the menu's link: the design and its road stay.
    const state = stateFromQuery(query, design.car, wanted || design.car !== this.design.car ? undefined : this.state);
    if (state.scene === 'stop' && stopProblem(design.car)) state.scene = 'heat';
    const another = state.scene !== this.state.scene;
    const unread = path.length > 0 && !wanted ? t('У цьому посиланні немає гальм, які можна прочитати.') : '';
    const same = sameDesign(design, this.design) && state.tyre === this.state.tyre && state.surface === this.state.surface;
    const preset = presetFromPath(path);
    if (arriving || !same) {
      if (another) this.deck.leave();
      this.state = state;
      this.setDesign(design, preset ? startNote(preset) : unread, state, arriving || another);
    } else if (another) {
      this.deck.leave();
      this.state = state;
      this.build(true);
      this.write();
      this.scheduleUrl();
    } else {
      this.writeTitle();
      if (!wanted) this.scheduleUrl();
    }
    // The design shown stays under a link nobody can read, and the page says so.
    if (unread) this.panel.setNote(unread);
    if (arriving || another) {
      this.showDeck();
      this.ctx.time.refresh();
      this.ctx.time.open(this.deck.opens);
    }
  }

  leave(): void {
    if (!this.present) return;
    this.present = false;
    for (const timer of [this.rebuildTimer, this.urlTimer, this.causesTimer, this.trackTimer]) window.clearTimeout(timer);
    this.panel.rest();
    this.dropFigures?.();
    this.dropCauses?.();
    this.dropFigures = this.dropCauses = null;
    for (const drop of this.previews) drop();
    this.previews.clear();
    this.dropTrack();
    // The address had no time to follow the last change, and coming back starts from what is saved.
    saveDesign(this.design);
    this.deck.leave();
    this.stage.hide(this.ctx.stage);
    this.ctx.keys.use([]);
    this.ctx.slots.partCard.hidden = true;
    for (const giveBack of this.borrowed.reverse()) giveBack();
    this.borrowed.length = 0;
  }

  // ---- The design ----

  /** Another design to start from: a preset, a link, another donor, the reset. Another car comes on its own tyres. */
  private setDesign(design: BrakeDesign, note: string, state?: PageState, home = false): void {
    const another = design.car !== this.design.car;
    if (another) {
      this.pinned = null;
      if (!state) this.state = { ...this.state, tyre: ownTyre(design.car) };
    }
    this.design = resolveBrakes(design);
    this.before = null;
    this.evaluate();
    this.panel.clearEffects();
    this.panel.setNote(note);
    if (this.state.scene === 'stop' && stopProblem(design.car)) {
      this.deck.leave();
      this.state = { ...this.state, scene: 'heat' };
      this.showDeck();
      this.ctx.time.refresh();
      home = true;
    }
    this.syncPanel();
    this.deck.design();
    this.write();
    this.build(home || another);
    this.scheduleUrl();
  }

  /** The tyres or the road, which are not the design's. */
  private setRoad(change: { tyre?: TyreId; surface?: SurfaceId }): void {
    this.state = { ...this.state, ...change };
    this.before = null;
    this.evaluate();
    this.panel.clearEffects();
    this.syncPanel();
    this.deck.design();
    this.write();
    this.scheduleUrl();
  }

  /** One change from the panel, with what follows from it (editBrakes), and what it moved. */
  private edit(key: DesignKey, value: DesignValue): void {
    const was = this.design;
    if (this.before?.key !== key) this.before = { key, metrics: this.metrics };
    const next = editBrakes(was, { [key]: value });
    this.design = next;
    this.panel.setNote('');
    this.syncPanel();
    this.panel.flash(DESIGN_KEYS.filter((k) => k !== key && was[k] !== next[k]));
    this.deck.design();
    this.scheduleFigures();
    this.scheduleBuild();
    this.scheduleUrl();
  }

  /** The figures at once, for a design that comes whole. */
  private evaluate(): void {
    this.dropFigures?.();
    this.dropFigures = null;
    this.take(this.design, evaluateBrakes(this.design, this.donor));
  }

  /** The figures in the frames' idle time; one pass at a time, and the newest design after it. */
  private scheduleFigures(): void {
    if (this.dropFigures) return;
    const { design } = this;
    const pass: Generator<void, BrakePerformance> = evaluateSteps(design, this.donor);
    this.stopCauses();
    this.dropFigures = this.ctx.idle.add(() => {
      const step = pass.next();
      if (!step.done) return false;
      this.dropFigures = null;
      this.take(design, step.value);
      this.write();
      const { before } = this;
      if (before) {
        const effects = compareMetrics(before.metrics, this.metrics);
        this.panel.showEffects(before.key, effects.length ? effectsHtml(effects, before.metrics, this.metrics) : null);
      }
      if (design !== this.design) this.scheduleFigures();
      return true;
    });
  }

  private take(design: BrakeDesign, perf: BrakePerformance): void {
    this.of = design;
    this.perf = perf;
    this.metrics = metricsOf(perf);
  }

  private findings(): BrakeDiagnosis[] {
    const { track, of } = this;
    return diagnoseBrakes(of, this.perf, track && track.of === of && track.tyre === this.state.tyre ? track.figures : null);
  }

  /** The figures on the page may still be a design behind the one the tries start from. */
  private *previewSteps(control: BrakeControl): Generator<void, ControlEffects[]> {
    const { design, donor } = this;
    const before = this.of === design ? this.metrics : metricsOf(yield* evaluateSteps(design, donor));
    return yield* controlSteps(design, donor, control, before, METRIC_WORDS, true);
  }

  private preview(control: BrakeControl, done: (tries: readonly ControlEffects[]) => void): () => void {
    const pass = this.previewSteps(control);
    const drop = this.ctx.idle.add(() => {
      const step = pass.next();
      if (step.done) {
        this.previews.delete(drop);
        done(step.value);
      }
      return step.done === true;
    });
    this.previews.add(drop);
    return () => {
      drop();
      this.previews.delete(drop);
    };
  }

  /** The design shown is the one to compare with from now on, or no longer. */
  private pin(): void {
    this.pinned = this.pinned ? null : this.design;
    this.panel.setPinned(this.pinned !== null);
    this.panel.setNote(this.pinned ? t('Зафіксовано: другий стовпчик цифр і пунктир на графіках тепер показують ці гальма.') : '');
    this.deck.design();
    this.write();
  }

  private comparedDesign(): BrakeDesign | null {
    if (this.pinned) return this.pinned;
    const made = factoryBrakes(this.design.car);
    return sameDesign(this.design, made) ? null : made;
  }

  /** The figures of the design to compare with, which stays the same while a slider moves: asked of the model once. */
  private comparedMetrics(design: BrakeDesign): Metric[] {
    const { donor } = this;
    if (!this.compared || this.compared.donor !== donor || !sameDesign(this.compared.design, design)) this.compared = { design, donor, metrics: metricsOf(evaluateBrakes(design, donor)) };
    return this.compared.metrics;
  }

  private syncPanel(): void {
    const { design, state } = this;
    this.panel.sync(design, brakePresets().find((p) => p.car === design.car && sameDesign(p.design, design))?.id ?? null);
    this.panel.setCar(design.car, state.tyre, state.surface, madeNote(design.car));
    this.panel.setPinned(this.pinned !== null);
  }

  /** The figures, the findings and the title. */
  private write(): void {
    if (!this.present) return;
    this.writeResults();
    this.writeTitle();
    this.scheduleCauses();
    this.scheduleTrack();
  }

  private writeResults(): void {
    const compared = this.comparedDesign();
    this.results.update({ findings: this.findings(), now: this.metrics, was: compared && this.comparedMetrics(compared), wasName: this.pinned ? t('Зафіксовані') : t('Заводські'), fromKmh: this.perf.fromMs * 3.6 });
  }

  // ---- What moves a figure, and the laps ----

  private ask(metric: MetricId): void {
    this.results.asked = metric;
    this.scheduleCauses(0);
    this.results.root.querySelector('#bkd-causes')!.scrollIntoView({ block: 'nearest' });
  }

  private stopCauses(): void {
    window.clearTimeout(this.causesTimer);
    this.dropCauses?.();
    this.dropCauses = null;
  }

  private scheduleCauses(wait = CAUSES_MS): void {
    this.stopCauses();
    this.results.setCauses(this.of, null);
    this.causesTimer = window.setTimeout(() => {
      if (!this.present) return;
      const { of } = this;
      const pass = causesPass(of, this.donor, this.results.asked, METRIC_WORDS);
      this.dropCauses = this.ctx.idle.add(() => {
        const step = pass.next();
        if (step.done) {
          this.dropCauses = null;
          this.results.setCauses(of, step.value);
        }
        return step.done === true;
      });
    }, wait);
  }

  /** Laps of the track in the worker, for the findings alone. */
  private scheduleTrack(): void {
    window.clearTimeout(this.trackTimer);
    const { of } = this;
    const { tyre } = this.state;
    if (this.trackAsked?.of === of && this.trackAsked.tyre === tyre) return;
    this.dropTrack();
    if (!canLap(of.car) || (this.track?.of === of && this.track.tyre === tyre)) return;
    this.trackTimer = window.setTimeout(() => {
      const asked = { of, tyre, request: this.request(of, 'laps') };
      this.trackAsked = asked;
      this.runner.get(asked.request).then(
        ({ result }) => {
          if (this.trackAsked !== asked) return;
          this.trackAsked = null;
          this.track = { of, tyre, figures: trackOf(result) };
          this.writeResults();
          this.writeTitle();
        },
        // Without the laps the findings are only fewer.
        (error: unknown) => {
          if (this.trackAsked === asked) this.trackAsked = null;
          console.error(error);
        },
      );
    }, TRACK_MS);
  }

  private dropTrack(): void {
    if (this.trackAsked) this.runner.drop(this.trackAsked.request);
    this.trackAsked = null;
  }

  /** From a cause to its control, on whichever panel hides it. */
  private showControl(key: DesignKey): void {
    const { panels } = this.ctx;
    if (!panels.isOpen('right')) {
      panels.setOpen('right', true);
      if (window.innerWidth < BOTH_PANELS) panels.setOpen('left', false);
      panels.relayout();
    }
    this.panel.show(key);
  }

  // ---- The 3D and the scene ----

  private scheduleBuild(): void {
    window.clearTimeout(this.rebuildTimer);
    this.rebuildTimer = window.setTimeout(() => this.build(false), Math.max(0, REBUILD_MS - (performance.now() - this.lastBuild)));
  }

  private build(home: boolean): void {
    if (!this.present) return;
    window.clearTimeout(this.rebuildTimer);
    const anew = this.stage.show(this.ctx.stage, this.design, this.deck.kind, home);
    if (anew) {
      this.lastBuild = performance.now();
      this.ctx.slots.partCard.hidden = true;
    }
    if (home) this.deck.enter();
    else if (anew) this.deck.built();
  }

  /** The columns of the scene shown in the dash, and its switches under the stage. */
  private showDeck(): void {
    const { scene } = this.state;
    for (const el of this.ctx.slots.root.querySelectorAll<HTMLElement>(`[${SCENE_ATTR}]`)) el.hidden = el.getAttribute(SCENE_ATTR) !== scene;
    for (const { el, kind } of this.tools) el.hidden = kind !== this.deck.kind;
    this.ctx.stage.renderer.domElement.setAttribute('aria-label', this.deck.kind === 'pair' ? t('Тривимірні переднє й заднє гальма в справжньому розмірі. Перетягуйте, щоб обертати, коліщатком наближайте.') : t('Тривимірна модель авто з вашими гальмами. Перетягуйте, щоб обертати, коліщатком наближайте.'));
  }

  frame(dt: number): void {
    if (!this.present) return;
    const { stage, time } = this.ctx;
    const { frozen } = time;
    this.stage.frame();
    this.deck.frame(frozen ? 0 : dt);
    if (!frozen) this.homedFor = null;
    else if (frozen !== this.homedFor) {
      this.homedFor = frozen;
      stage.freeze({ quality: frozen.quality, orbit: frozen.orbit });
    }
    if (this.deck.kind !== 'pair') return this.stage.label(stage.camera, { left: 0, top: 0, width: 1, height: 1 }, null);
    this.writeCaptions();
    const labels = this.labels.getBoundingClientRect();
    const canvas = stage.renderer.domElement.getBoundingClientRect();
    this.stage.label(stage.camera, { left: canvas.left - labels.left, top: canvas.top - labels.top, width: canvas.width, height: canvas.height }, this.captions);
  }

  private readonly captions: [string, string] = ['', ''];
  private captionsOf: { design: BrakeDesign; small: boolean; front: number; rear: number } | null = null;

  /** What stands under the two brakes, written anew only when it says something else. */
  private writeCaptions(): void {
    const { design } = this;
    const { hot } = this.heat;
    const small = window.innerWidth <= PHONE;
    // −1 for brakes no run has heated.
    const front = hot ? Math.round(hot[0]) : -1;
    const rear = hot ? Math.round(hot[1]) : -1;
    const was = this.captionsOf;
    if (was && was.design === design && was.small === small && was.front === front && was.rear === rear) return;
    this.captionsOf = { design, small, front, rear };
    const text = (name: string, end: AxleEnd, celsius: number): string => {
      const brake = small ? name : `${name}: ${brakeLine(design, end)}`;
      return celsius < 0 ? brake : `${brake} · ${t('{n} °C', { n: num(celsius) })}`;
    };
    this.captions[0] = text(t('Спереду'), 'F', front);
    this.captions[1] = text(t('Ззаду'), 'R', rear);
  }

  time(): TimeCapabilities {
    return this.deck.time();
  }

  // ---- The page round it ----

  private writeTitle(): void {
    if (!this.present) return;
    this.figuresShown = this.wantsFigures();
    const { router } = this.ctx;
    this.ctx.title.set(
      designerTitle({
        design: this.of,
        perf: this.perf,
        worst: this.findings()[0]?.severity ?? null,
        scene: this.state.scene,
        // Without the design: a scene of the page keeps the one it shows, however late the address follows an edit.
        sceneHref: (scene) => router.href({ ...brakeDesignerRoute(this.design, { ...this.state, scene }), path: [] }),
        noStop: stopProblem(this.design.car) ?? undefined,
        actions: this.figuresShown ? [{ key: 'bkd-figures', label: t('Показники'), run: () => this.toggleFigures() }] : [],
      }),
    );
    document.title = t('Свої гальма. Анатомія авто');
  }

  /** A narrow desktop has room for one side panel: the left one waits behind a button of the title. A phone has it in the top bar. */
  private wantsFigures(): boolean {
    return window.innerWidth > PHONE && (window.innerWidth < BOTH_PANELS || !this.ctx.panels.isOpen('left'));
  }

  private toggleFigures(): void {
    const { panels } = this.ctx;
    const open = !panels.isOpen('left');
    panels.setOpen('left', open);
    if (open && window.innerWidth < BOTH_PANELS) panels.setOpen('right', false);
    panels.relayout();
  }

  private scheduleUrl(): void {
    window.clearTimeout(this.urlTimer);
    this.urlTimer = window.setTimeout(() => {
      if (!this.present) return;
      this.ctx.router.replace(brakeDesignerRoute(this.design, this.state));
      saveDesign(this.design);
    }, URL_MS);
  }

  layout({ width, small }: Viewport): PanelSizes {
    const { panels } = this.ctx;
    if (!small && width < BOTH_PANELS && panels.isOpen('left') && panels.isOpen('right')) panels.setOpen('left', false);
    return { right: PANEL_RIGHT_W, left: PANEL_LEFT_W, dash: this.dashPx(small), rightLabel: t('Параметри') };
  }

  laidOut(): void {
    if (this.present && this.figuresShown !== this.wantsFigures()) this.writeTitle();
  }

  private dashPx(small: boolean): number {
    const height = dashHeight(212, small);
    if (this.present) document.body.style.setProperty('--dash-h', `${height}px`);
    return height;
  }

  private el<T extends HTMLElement>(id: string): T {
    let el = this.found.get(id);
    if (!el) this.found.set(id, (el = this.ctx.slots.root.querySelector<HTMLElement>(`#${id}`)!));
    return el as T;
  }

  /** Only a change touches the page. */
  private put(id: string, text: string): void {
    if (this.texts.get(id) === text) return;
    this.texts.set(id, text);
    this.el(id).textContent = text;
  }

  /** Borrows the shell's shared places for as long as the page is shown. */
  private takePlaces(): void {
    this.present = true;
    const { slots, audio, keys, panels, stage, tools } = this.ctx;
    // Nothing here has an engine to hear.
    audio.suspend();
    const small = window.innerWidth <= PHONE;
    const results = slots.results.parent;
    const canvas = stage.renderer.domElement;
    const { body } = document;
    this.borrowed.push(
      this.borrow(() => slots.panelTitle.textContent ?? '', (v) => (slots.panelTitle.textContent = v), t('Параметри')),
      this.borrow(() => results.hidden, (v) => (results.hidden = v), false),
      this.borrow(() => results.getAttribute('aria-label') ?? '', (v) => results.setAttribute('aria-label', v), t('Показники')),
      // The body's classes are another page's modes but for the shell's own.
      this.borrow(() => body.className, (v) => (body.className = v), [BODY_CLASS, ...(body.classList.contains(PANEL_CLOSED) ? [PANEL_CLOSED] : [])].join(' ')),
      this.borrow(() => body.style.getPropertyValue('--dash-h'), (v) => (v ? body.style.setProperty('--dash-h', v) : body.style.removeProperty('--dash-h')), `${this.dashPx(small)}px`),
      this.borrow(() => stage.fitScale, (v) => (stage.fitScale = v), stage.fitScale),
      this.borrow(() => stage.orbit, (v) => stage.setOrbit(v), false),
      // No floor shadow on a phone: the shadow pass would draw every big body a second time.
      this.borrow(() => stage.shadows, (v) => stage.setShadows(v), !small),
      this.borrow(() => document.title, (v) => (document.title = v), document.title),
      this.borrow(() => canvas.getAttribute('aria-label') ?? '', (v) => canvas.setAttribute('aria-label', v), canvas.getAttribute('aria-label') ?? ''),
    );
    const hint = slots.root.querySelector<HTMLElement>('#hint');
    if (hint) this.borrowed.push(this.borrow(() => hint.hidden, (v) => (hint.hidden = v), true));
    const toggle = slots.root.querySelector<HTMLElement>('#panel-toggle-closed');
    if (toggle) this.borrowed.push(this.borrow(() => toggle.textContent ?? '', (v) => (toggle.textContent = v), t('Параметри')));
    tools.explode((x) => this.stage.setExplode(x));
    this.stage.setExplode(0);
    this.stage.setView(this.ctx.view.mode);
    this.tools = [
      this.tool('bkd-cut', 'pair', t('Розріз'), t('Відрізати чверть гальма, щоб було видно, що всередині'), true, (on) => this.stage.setCut(on)),
      this.tool('bkd-scale', 'pair', t('Тепло кольором'), t('Умовні кольори за температурою замість справжнього світіння'), false, (on) => this.stage.setFalseColour(on)),
      this.tool('bkd-forces', 'car', t('Сили'), t('Сили, кола тертя й навантаження'), true, (on) => this.stage.setOverlays(on)),
    ];
    this.borrowed.push(() => {
      for (const { el } of this.tools) el.remove();
      this.tools = [];
      tools.explode(null);
    });
    keys.use(BRAKE_DESIGNER_KEY_CONTEXTS);
    panels.frame({ kind: 'designer', left: true });
    panels.setOpen('right', !small);
    panels.setOpen('left', !small && window.innerWidth >= BOTH_PANELS);
    panels.relayout();
  }

  private readonly switched = new Map<string, boolean>();

  /** A switch under the stage, which keeps what the visitor chose until the page is loaded anew. */
  private tool(id: string, kind: 'pair' | 'car', name: string, title: string, on: boolean, set: (on: boolean) => void): { el: HTMLElement; kind: 'pair' | 'car' } {
    const el = document.createElement('label');
    el.className = 'tool bkd-switch';
    el.title = title;
    el.innerHTML = `<span class="tool-label">${name}</span><input type="checkbox" />`;
    const check = el.querySelector('input')!;
    check.id = id;
    check.checked = this.switched.get(id) ?? on;
    set(check.checked);
    check.addEventListener('change', () => {
      this.switched.set(id, check.checked);
      set(check.checked);
    });
    this.ctx.tools.add(el);
    return { el, kind };
  }

  private borrow<T>(get: () => T, set: (v: T) => void, value: T): () => void {
    const before = get();
    set(value);
    return () => set(before);
  }
}
