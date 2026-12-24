// The car builder's page (#/car/designer[/<code>], stage C5; whole-car plan, the car builder): the build in 3D, the
// parameters on the right, the results on the left, a headline under the title. Since stage U9c it stands on the shared
// regions: the shell's TitleBlock (title.ts gives its name, line and 'Drive'), the panels' frame ('Performance' 320 px,
// 'Parameters' 380 px), the shared 'Take apart' among the tools, the time group inactive (the car stands still) and the
// note about the 3D as a status card. It keeps the build, the models' figures, the 3D and the address in step, each at
// its own pace, as the section designers do:
//   - the figures as soon as the models give them: evaluateSteps runs in slices of SLICE_MS on timers, so a build of
//     four section models never holds the page, however slowly it draws (a newer change drops the older slices);
//   - the 3D at most every REBUILD_INTERVAL_MS, and only when what it draws changed (assemblyKey);
//   - the address once a change is over (design-address.ts), before its figures are in if they take a while; the store
//     (memory and local storage) with the figures, so a jump right after a change takes the build as the visitor left it;
//   - oil and wear on the lap after OIL_DELAY_MS of quiet, and "what this changes" after HINTS_DELAY_MS, both in
//     slices too.
//
// "Change … in the designer" opens the unit's designer with ret=car (src/car-designer/routes.ts); "Put in the car"
// there writes the unit into the store and comes back to #/car/designer, which opens the kept build; a card over the
// stage then says what came, what it changed and what of it the car did not take, and brings the build before it back
// (put-note.ts). That build stays first in the list of presets for as long as it is kept.
//
// The page is shown by the car section (src/ui/car/host.ts) as one of its pages: it gets the section's context and
// borrows the shared page (title, panels' names, stage) for as long as it is shown, giving each back.

import { assemblyGap, assemblyInputs, assemblyKey, drawsBuildBrakes, drawsBuildDrive } from '../../car-designer/assembly-inputs.ts';
import { DEFAULT_DONOR, DONORS, factoryBuild, isFactory, type CarBuild } from '../../car-designer/build.ts';
import { diagnoseBuild, type CarDiagnostic } from '../../car-designer/diagnostics.ts';
import { evaluateSteps, oilAndWearSteps, type CarPerformance, type OilAndWear } from '../../car-designer/evaluate.ts';
import { carMetrics, type CarMetric } from '../../car-designer/metrics.ts';
import { factoryPresets, oddPresets } from '../../car-designer/presets.ts';
import { buildFromRoute, carDesignerRoute, driveProblem, drivelineJump, brakesJump, engineJump, gearboxJump, suspensionJump, type BuildSource } from '../../car-designer/routes.ts';
import { runPass, sensitivityPass, type ControlEffects } from '../../car-designer/sensitivity.ts';
import { comparedWith, planPut } from '../../car-designer/put.ts';
import { keepBuild, keepPrevious, previousBuild, takePut } from '../../car-designer/store.ts';
import { t } from '../../i18n/t.ts';
import { CarAssembly, carFrame } from '../../scene/car/assembly.ts';
import { BODY_PARTS, CAR_PARTS } from '../../scene/car/parts.ts';
import { registerParts } from '../../scene/parts-registry.ts';
import type { Stage } from '../../scene/stage.ts';
import { DesignAddress } from '../widgets/design-address.ts';
import type { FreezeOptions } from '../../shell/freeze.ts';
import { PANEL_LEFT_W, PANEL_RIGHT_W } from '../../shell/panels.ts';
import { narrowStage, phoneLayout } from '../../shell/phone.ts';
import type { PanelSizes, Route, SectionContext, StatusCard, TimeCapabilities, Viewport } from '../../shell/section.ts';
import { isDriveRoute } from '../car/overview-cars.ts';
import { changesOf } from './figure-text.ts';
import { BuildPanel, type BuildUnit } from './panel.ts';
import { oneChange } from '../tyres/chain-strip.ts';
import { tyreChain } from './tyre-chain.ts';
import { movedBrakesText } from './moved-brakes.ts';
import { putCard, type PutIn } from './put-note.ts';
import { BuildResults, type PinnedBuild } from './results.ts';
import { carDesignerTitle } from './title.ts';
import '../car/car.css';
import './car-designer.css';

export const REBUILD_INTERVAL_MS = 130;
const OIL_DELAY_MS = 500;
const HINTS_DELAY_MS = 1200;
/** Work one slice gives the models, ms, and the pause after it: the figures of a change get most of the thread, the
 *  quiet work (oil, "what this changes") a third of it. */
const SLICE_MS = { now: 12, now_gap: 4, later: 8, later_gap: 16 } as const;
/** From the front left and a little above: the nose, the side and the engine under the bonnet (as the overview). */
const HOME: readonly [number, number, number] = [0.82, 0.42, 0.92];
const FIT = { wide: 0.8, phone: 0.95 } as const;
const BODY_CLASS = 'section-car car-designer';

/** Why "Drive" cannot take the build (driveProblem). */
const DRIVE_PROBLEM = {
  donor: () => t('Поїхати можна лише на авто, яке є в огляді: для цього донора ще немає 3D-моделі.'),
  chassis: () => t('Поїхати не можна: для шасі цього донора ще немає моделі підвіски.'),
  gearbox: () => t('Поїхати не можна: водій прямої ще не вміє перемикати таку коробку.'),
} as const;

const PANEL_CLOSED = 'panel-closed';

/** Every donor is framed for the longest of them, so cars opened one after another show true size. */
const LONGEST_M = Math.max(...DONORS.map((c) => c.dimensions!.lengthM));

/** A job of the page: a generator of the models run a slice a frame, and what to do with its result. */
interface Job<T> {
  steps: Generator<void, T, void>;
  done: (value: T) => void;
}

const SOURCE_NOTES: Partial<Record<BuildSource, () => string>> = {
  'broken-link': () => t('Посилання не прочиталося: відкрито найближчу збірку, яку вдалося зібрати.'),
  kept: () => t('Твоя остання збірка.'),
};

export class CarDesignerPage {
  private ctx!: SectionContext;
  private panel!: BuildPanel;
  private results!: BuildResults;
  /** The build the panel shows: the last asked for, resolved once its figures are in. */
  private build: CarBuild | null = null;
  /** The figures of `build`, once the models have given them. */
  private perf: CarPerformance | null = null;
  private diagnoses: CarDiagnostic[] = [];
  private oil: OilAndWear | null = null;
  private pinned: PinnedBuild | null = null;
  /** The figures before the control being moved was first touched, to say what moving it did. */
  private before: { id: string; metrics: CarMetric[]; build: CarBuild } | null = null;
  private job: Job<unknown> | null = null;
  /** The quiet work after a change: oil and wear, then "what this changes". */
  private later: Job<unknown> | null = null;
  private laterTimer = 0;
  private pumpTimer = 0;
  private hintsTimer = 0;
  private model: CarAssembly | null = null;
  private builtKey = '';
  private lastRebuild = -Infinity;
  private rebuildTimer = 0;
  /** The build a control has asked for whose figures are not in yet, null once they are: the address and the store take it. */
  private asked: CarBuild | null = null;
  /** The address with the build's code; from mount on. */
  private address!: DesignAddress;
  private shown = false;
  private small = false;
  private borrowed: Array<() => void> = [];
  private homedFor: FreezeOptions | null = null;
  private readonly frameState = carFrame();
  /** The status card that says what the 3D cannot show of the build. */
  private note3d: StatusCard | null = null;
  /** What came with "Put in the car", for its card, until the visitor changes the build. */
  private put: PutIn | null = null;
  private putNote: StatusCard | null = null;
  /** How far 'Take apart' has the assembly apart, for an assembly built after the slider moved. */
  private explode = 0;
  /** Counts the 3D rebuilds and the evaluations, for checks in the browser. */
  rebuilds = 0;
  evaluations = 0;

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    this.address = new DesignAddress(ctx.router, {
      target: () => carDesignerRoute((this.asked ?? this.build)!),
      keep: () => {
        if (this.asked) keepBuild(this.asked);
      },
      // The same page's address with m=drive is the drive of a link's build, which the overview shows.
      allowed: () => !isDriveRoute(ctx.router.current),
    });
    registerParts(BODY_PARTS);
    registerParts(CAR_PARTS);
    const presets = { factory: factoryPresets(), odd: oddPresets() };
    this.panel = new BuildPanel(
      {
        edit: (id, next) => this.edit(id, next),
        preset: (id) => {
          const p = [...presets.factory, ...presets.odd].find((x) => x.id === id);
          if (p) this.open(p.build, t('Заготовка «{name}».', { name: p.name }));
        },
        // The donor shown as made: what every change of the build started from.
        reset: () => {
          const base = factoryBuild(this.build?.donor ?? DEFAULT_DONOR);
          this.open(base, t('Скинуто: {car} як із заводу.', { car: DONORS.find((c) => c.id === base.donor)?.name ?? base.donor }));
        },
        previous: () => this.openPrevious(),
        link: () => carDesignerRoute(this.build ?? factoryBuild(DEFAULT_DONOR)),
      },
      presets,
    );
    this.results = new BuildResults({ pin: () => this.pin() });
    const { slots } = ctx;
    slots.panel.add(this.panel.root);
    slots.results.add(this.results.root);
    ctx.view.onChange((mode) => {
      if (this.shown) this.model?.setView(mode);
    });
    window.__carDesigner = this;
  }

  /** The build shown now (the last asked for). */
  get current(): CarBuild | null {
    return this.build;
  }

  /** Its figures, once in. */
  get performance(): CarPerformance | null {
    return this.perf;
  }

  /** The stage, for checks in the browser (draw calls). */
  get stage(): Stage {
    return this.ctx.stage;
  }

  /** The assembly on the stage now. */
  get assembly(): CarAssembly | null {
    return this.model;
  }

  /** Whether the models are still working on the build shown. */
  get busy(): boolean {
    return this.job !== null;
  }

  enter(route: Route): void {
    const first = !this.shown;
    if (first) this.present();
    // The TitleBlock at once: the name, and the figures of the build shown until a new build's come.
    this.writeTitle();
    const { raw, source } = buildFromRoute(route);
    // The page's own address coming back (its code rewritten after a change) keeps what it shows.
    // A broken link that falls back on the build already shown still says so, and every address that names this build
    // some other way (a broken link, from/<car>, none) gets its code.
    const put = takePut();
    const kind = source === 'kept' ? put : null;
    // A part just put in is said even when the build had it already.
    if (!kind && this.build && JSON.stringify(raw) === JSON.stringify(this.build)) {
      if (first) this.refresh();
      if (source === 'broken-link') this.panel.setNote(SOURCE_NOTES['broken-link']!());
      this.address.schedule();
      this.pump();
      return;
    }
    if (put && source === 'kept') {
      const plan = planPut(put.kind, raw, previousBuild(), put.changed);
      if (plan.outcome === 'gearbox-refused') keepPrevious(null);
      this.open(plan.raw, '', { outcome: plan.outcome, unit: put.unit });
    } else this.open(raw, SOURCE_NOTES[source]?.() ?? '');
  }

  /** Borrows the shared page for as long as the builder is shown. */
  private present(): void {
    this.shown = true;
    const { stage, slots, audio, keys, panels, tools, status } = this.ctx;
    audio.suspend();
    // The shared frame of the panels: 'Performance' on the left, 'Parameters' on the right, the same names on a phone.
    panels.frame({ kind: 'designer', left: true });
    tools.explode((x) => {
      this.explode = x;
      this.model?.setExplode(x);
    });
    this.putNote = status.card('cd-put');
    this.note3d = status.card('cd-3d-note');
    const canvas = stage.renderer.domElement;
    const results = slots.results.parent;
    const root = slots.root;
    const attribute = (el: Element | null, name: string, value: string): void => {
      if (el) this.borrowed.push(this.borrow(() => el.getAttribute(name), (v) => (v === null ? el.removeAttribute(name) : el.setAttribute(name, v)), value));
    };
    this.borrowed.push(
      this.borrow(() => document.title, (v) => (document.title = v), t('Зібрати авто. Анатомія авто')),
      this.borrow(() => results.hidden, (v) => (results.hidden = v), false),
      this.borrow(() => stage.fitScale, (v) => (stage.fitScale = v), narrowStage() ? FIT.phone : FIT.wide),
      this.borrow(() => stage.orbit, (v) => stage.setOrbit(v), false),
      this.borrow(() => stage.shadows, (v) => stage.setShadows(v), !this.small),
    );
    attribute(canvas, 'aria-label', t('Тривимірна модель твоєї збірки. Перетягуй, щоб обертати, коліщатком наближай.'));
    attribute(root.querySelector('.scale-bar'), 'title', t('Довжина цього відрізка в натурі'));
    const body = document.body;
    const own = [BODY_CLASS, ...(body.classList.contains(PANEL_CLOSED) ? [PANEL_CLOSED] : [])].join(' ');
    this.borrowed.push(this.borrow(() => body.className, (v) => (body.className = v), own));
    // The shared first-visit hint stands above the tools row by --tools-h (laidOut measures this page's two rows). It
    // goes on leave rather than going back to what it was: another section's observer of the shared row may have
    // written that while this section was shown, and the overview has none of its own.
    const rootStyle = document.documentElement.style;
    rootStyle.removeProperty('--tools-h');
    this.borrowed.push(() => rootStyle.removeProperty('--tools-h'));
    slots.partCard.hidden = true;
    keys.use(['car/designer']);
    this.ctx.time.refresh();
    this.builtKey = '';
    // The results are half of the page, and outside a phone the shell has no button that brings the left panel back:
    // a page that closed it (the gearbox designer below 1280 px does) must not take them away here. On a phone the
    // panels are sheets over the car, and a sheet left open by the page before (a unit's designer) would hide the car
    // the visitor came back to see.
    if (!phoneLayout()) panels.setOpen('left', true);
    else for (const side of ['left', 'right'] as const) panels.setOpen(side, false);
    panels.relayout();
  }

  private borrow<T>(get: () => T, set: (value: T) => void, value: T): () => void {
    const before = get();
    set(value);
    return () => set(before);
  }

  leave(): void {
    if (!this.shown) return;
    this.shown = false;
    window.clearTimeout(this.rebuildTimer);
    this.address.leave();
    window.clearTimeout(this.laterTimer);
    window.clearTimeout(this.hintsTimer);
    window.clearTimeout(this.pumpTimer);
    this.later = null;
    const { slots, tools } = this.ctx;
    // The page's tools leave the row with it: the overview's modes have tools of their own.
    tools.explode(null);
    this.explode = 0;
    this.note3d?.show(false);
    this.dropPut();
    // The builder keeps no assembly for coming back (it rebuilds from the build), so the one shown is disposed: the
    // stage's release only takes it off.
    this.dropModel();
    this.builtKey = '';
    slots.partCard.hidden = true;
    for (const giveBack of this.borrowed.reverse()) giveBack();
    this.borrowed = [];
  }

  /** A build to start from: a link, the kept one, a preset. What resolveBuild had to change shows among the diagnoses. */
  open(raw: unknown, note: string, put: PutIn | null = null): void {
    this.dropPut();
    // Before the models start: a build worked out before arrives at once.
    this.put = put;
    this.panel.setPrevious(!!previousBuild());
    this.before = null;
    this.asked = null;
    this.panel.clearEffects();
    this.panel.setNote(note);
    this.evaluate(raw, null);
  }

  /** The build before the last "Put in the car"; the one shown takes its place, so the same choice brings it back. */
  private openPrevious(): void {
    const before = previousBuild();
    if (!before) return;
    if (this.build) keepPrevious(this.build);
    this.open(before, t('Повернуто попередню збірку.'));
  }

  private dropPut(): void {
    this.put = null;
    this.putNote?.show(false);
  }

  /** One change from the panel (the control's set, through editBuild), and what it moved once the figures are in. */
  private edit(controlId: string, next: CarBuild): void {
    if (this.perf && this.before?.id !== controlId) this.before = { id: controlId, metrics: carMetrics(this.perf), build: this.perf.build };
    const was = this.asked ?? this.build;
    this.panel.setNote(was ? movedBrakesText(was, next) : '');
    this.dropPut();
    this.evaluate(next, controlId);
    // The models may take a while: the change is in the address and the store before their figures are in.
    if (this.job) {
      this.asked = next;
      this.address.schedule();
    }
  }

  /** Starts the models on a build; the figures arrive a slice at a time. */
  private evaluate(raw: unknown, controlId: string | null): void {
    window.clearTimeout(this.laterTimer);
    window.clearTimeout(this.hintsTimer);
    this.later = null;
    this.panel.setHints(null);
    this.results.setPending(true);
    const steps = evaluateSteps(raw);
    this.job = {
      steps,
      done: (value) => this.arrive(value as CarPerformance, controlId),
    } as Job<unknown>;
    // The first slice now, so a quick build is on screen before the next frame.
    this.pump();
  }

  /** Runs the page's current job for one slice, and asks for the next while there is work. */
  private pump(): void {
    window.clearTimeout(this.pumpTimer);
    this.pumpTimer = 0;
    const job = this.job ?? this.later;
    if (!job || !this.shown) return;
    const now = job === this.job;
    this.pumpTimer = window.setTimeout(() => this.pump(), now ? SLICE_MS.now_gap : SLICE_MS.later_gap);
    const budget = now ? SLICE_MS.now : SLICE_MS.later;
    let value: unknown;
    try {
      value = runPass(job.steps, budget);
    } catch (error) {
      // A model that throws on a build leaves the last figures standing; the console says why.
      console.error(error);
      if (job === this.job) {
        this.job = null;
        this.asked = null;
      } else {
        this.later = null;
        // No example will come: «?» says what the control is and promises no more.
        this.panel.setHints([]);
      }
      this.results.setPending(false);
      return;
    }
    if (value === null) return;
    if (job === this.job) this.job = null;
    else if (job === this.later) this.later = null;
    job.done(value);
  }

  /** The figures of the build are in: numbers, panel, keep it, then the 3D and the address. */
  private arrive(p: CarPerformance, controlId: string | null): void {
    this.evaluations++;
    this.asked = null;
    this.build = p.build;
    this.perf = p;
    this.diagnoses = diagnoseBuild(p);
    this.oil = null;
    keepBuild(p.build);
    this.results.setPending(false);
    this.writeNumbers();
    this.panel.sync(p.build, this.jumps(p));
    if (controlId && this.before) this.panel.showEffects(controlId, changesOf(this.before.metrics, carMetrics(p)).slice(0, 6));
    this.showTyreChain(p);
    this.scheduleRebuild();
    this.address.schedule();
    if (this.put) this.startPut(p, this.put);
    else this.laterTimer = window.setTimeout(() => this.startOil(p), OIL_DELAY_MS);
  }

  /** The chain of effects of the last change of the tyres; where something else changed last, of all that was done to the factory's. */
  private showTyreChain(p: CarPerformance): void {
    const last = this.before && tyreChain(p, this.before.build);
    const chain = last ?? tyreChain(p);
    this.panel.setTyreChain(chain, last ? t('Що дала остання зміна шин') : chain && !oneChange(chain) ? t('Проти заводських шин, усі зміни разом') : t('Проти заводських шин'));
  }

  /** The card of the part that came: at once, its figures as soon as the build before it has its own; oil after that. */
  private startPut(p: CarPerformance, put: PutIn): void {
    const before = previousBuild();
    const build = comparedWith(before, p.donor.id);
    const back = before ? () => this.openPrevious() : null;
    const write = (was: CarPerformance | null): void => {
      if (p !== this.perf || this.put !== put) return;
      this.putNote?.set(putCard(put, p, { build, was }, { back, close: () => this.dropPut() }));
    };
    write(null);
    this.putNote?.show(true);
    this.later = {
      steps: evaluateSteps(build),
      done: (value) => {
        write(value as CarPerformance);
        this.laterTimer = window.setTimeout(() => this.startOil(p), OIL_DELAY_MS);
      },
    } as Job<unknown>;
    this.pump();
  }

  private startOil(p: CarPerformance): void {
    if (p !== this.perf || !this.shown) return;
    this.later = {
      steps: oilAndWearSteps(p),
      done: (value) => {
        if (p !== this.perf) return;
        this.oil = value as OilAndWear;
        // A build pinned before its oil was in gets it now.
        if (this.pinned?.p === p) this.pinned.oil = this.oil;
        this.results.setOil(this.oil);
        this.hintsTimer = window.setTimeout(() => this.startHints(p), HINTS_DELAY_MS - OIL_DELAY_MS);
      },
    } as Job<unknown>;
    this.pump();
  }

  private startHints(p: CarPerformance): void {
    if (p !== this.perf || !this.shown) return;
    this.later = {
      steps: sensitivityPass(p.build),
      done: (value) => {
        if (p === this.perf) this.panel.setHints(value as ControlEffects[]);
      },
    } as Job<unknown>;
    this.pump();
  }

  /** Everything again for the build shown, when the page comes back to it. */
  private refresh(): void {
    const p = this.perf;
    if (!p) return;
    this.writeNumbers();
    this.panel.sync(p.build, this.jumps(p));
    this.results.setOil(this.oil);
    this.rebuildNow();
    // What the page had not come to when it was left.
    if (!this.oil) this.laterTimer = window.setTimeout(() => this.startOil(p), OIL_DELAY_MS);
    else if (!this.panel.hinted) this.hintsTimer = window.setTimeout(() => this.startHints(p), HINTS_DELAY_MS);
  }

  /** Where the jumps into the unit designers lead from this build. */
  private jumps(p: CarPerformance): Partial<Record<BuildUnit, string | null>> {
    const router = this.ctx.router;
    const suspension = suspensionJump(p);
    const driveline = drivelineJump(p);
    return { engine: router.href(engineJump(p)), gearbox: router.href(gearboxJump(p)), driveline: driveline ? router.href(driveline) : null, suspension: suspension ? router.href(suspension) : null, brakes: router.href(brakesJump(p)) };
  }

  /** The title's line, the headline and the results. */
  private writeNumbers(): void {
    const p = this.perf!;
    this.results.update(p, this.diagnoses, this.pinned, isFactory(p.build));
    const problem = driveProblem(p);
    this.results.setDrive(problem ? DRIVE_PROBLEM[problem]() : '');
    this.writeTitle();
    this.write3dNote();
  }

  /** The shell's TitleBlock: the name, the line with the figures, 'Drive' when the build can go. */
  private writeTitle(): void {
    if (!this.shown) return;
    this.ctx.title.set(
      carDesignerTitle({
        perf: this.perf,
        diagnoses: this.diagnoses,
        drive: (target) => {
          // The address this page has yet to write goes in first, so Back from the drive brings the build as left.
          this.address.commit();
          this.ctx.router.push(target);
        },
      }),
    );
  }

  /** 'Save for comparison': the build shown stays pale beside the next ones; again, and the comparison goes. */
  private pin(): void {
    if (this.pinned || !this.perf) {
      this.pinned = null;
    } else {
      this.pinned = { p: this.perf, oil: this.oil };
    }
    this.results.setPinned(!!this.pinned);
    if (this.perf) this.writeNumbers();
  }

  private scheduleRebuild(): void {
    window.clearTimeout(this.rebuildTimer);
    const wait = Math.max(0, REBUILD_INTERVAL_MS - (performance.now() - this.lastRebuild));
    this.rebuildTimer = window.setTimeout(() => this.rebuildNow(), wait);
  }

  /** A new assembly when what it draws changed; nothing otherwise. */
  private rebuildNow(): void {
    const p = this.perf;
    if (!this.shown || !p) return;
    const key = assemblyKey(p);
    if (key === this.builtKey && this.model) return;
    this.lastRebuild = performance.now();
    const { stage, view } = this.ctx;
    let model: CarAssembly | null = null;
    try {
      const inputs = assemblyInputs(p);
      if (inputs) model = new CarAssembly(inputs);
    } catch (error) {
      console.error(error);
    }
    this.builtKey = key;
    if (!model) {
      this.dropModel();
      this.write3dNote();
      return;
    }
    const first = !this.model;
    // setModel disposes the assembly it replaces; releasing it first would leave its geometry on the GPU.
    this.model = model;
    this.rebuilds++;
    stage.fitScale = narrowStage() ? FIT.phone : FIT.wide;
    stage.setModel(model, { home: HOME, frameScale: LONGEST_M / p.car.dimensions!.lengthM, keepCamera: !first, keepScale: !first });
    model.setView(view.mode);
    if (this.explode) model.setExplode(this.explode);
    model.update(this.frameState);
    this.write3dNote();
  }

  /** Takes the assembly off the stage and frees its geometry and materials. */
  private dropModel(): void {
    if (!this.model) return;
    this.ctx.stage.release(this.model);
    this.model.dispose();
    this.model = null;
  }

  /** Says what the 3D cannot show of this build. */
  private write3dNote(): void {
    const p = this.perf;
    const note = this.note3d;
    if (!note || !p || !this.shown) return;
    const gap = assemblyGap(p);
    let text = '';
    if (gap === 'donor') text = t('У 3D цього авто поки немає: його шасі ще не описано. Цифри рахуються.');
    else if (gap === 'rotary') text = t('Роторний двигун в авто 3D поки не малює. Цифри рахуються.');
    else if (this.builtKey === assemblyKey(p) && !this.model) text = t('Цю збірку 3D не змогло скласти. Цифри рахуються.');
    else {
      const kept: string[] = [];
      if (p.build.suspension) kept.push(t('Підвіску з конструктора чи з іншого авто 3D поки показує підвіскою донора.'));
      if (!drawsBuildDrive(p)) kept.push(t('Цифри рахуються за вибраним приводом, а 3D поки показує привід донора.'));
      if (!drawsBuildBrakes(p)) kept.push(t('Барабани в авто 3D ще не малює: на їхньому місці типові диски.'));
      text = kept.join(' ');
    }
    if (text) note.set({ text, tone: 'info' });
    note.show(!!text);
  }

  frame(): void {
    const frozen = this.ctx.time.frozen;
    if (!frozen) this.homedFor = null;
    else if (frozen !== this.homedFor) {
      this.homedFor = frozen;
      this.ctx.stage.freeze({ quality: frozen.quality, orbit: frozen.orbit });
    }
  }

  layout(viewport: Viewport): PanelSizes {
    this.small = viewport.small;
    if (this.shown) {
      this.ctx.stage.setShadows(!viewport.small);
      this.ctx.stage.fitScale = narrowStage(viewport.width, viewport.height) ? FIT.phone : FIT.wide;
    }
    // The shared frame's sizes (panels.ts), which the shell applies once the section's words have come.
    return { right: PANEL_RIGHT_W, left: PANEL_LEFT_W, dash: 0, rightLabel: t('Параметри') };
  }

  laidOut(): void {
    // The charts are SVG with a viewBox: they follow their boxes by themselves. The tools row may have changed height.
    this.measureTools();
  }

  /**
   * How high the tools row reaches above the stage's bottom, as --tools-h, so the hint goes above it. A phone's row is
   * one line of menus, under which the shell places the hint and the scale bar itself.
   */
  private measureTools(): void {
    if (!this.shown) return;
    if (this.small) {
      document.documentElement.style.removeProperty('--tools-h');
      return;
    }
    const { root, tools } = this.ctx.slots;
    const row = tools.parent;
    if (row.offsetParent === null) return;
    const above = root.getBoundingClientRect().bottom - row.getBoundingClientRect().top;
    if (above > 0) document.documentElement.style.setProperty('--tools-h', `${Math.round(above)}px`);
  }

  time(): TimeCapabilities {
    // The car stands still ('Drive', stage C6a, moves it): the time group shows inactive, saying so.
    return { modes: [] };
  }
}

declare global {
  interface Window {
    /** For checks in the browser console, like window.__car. */
    __carDesigner?: CarDesignerPage;
  }
}
