// The car builder's page (#/car/designer[/<code>], stage C5; whole-car plan, the car builder): the build in 3D, the
// parameters on the right, the results on the left, a headline under the title. It keeps the build, the models'
// figures, the 3D and the address in step, each at its own pace, as the section designers do:
//   - the figures as soon as the models give them: evaluateSteps runs in slices of SLICE_MS on timers, so a build of
//     four section models never holds the page, however slowly it draws (a newer change drops the older slices);
//   - the 3D at most every REBUILD_INTERVAL_MS, and only when what it draws changed (assemblyKey);
//   - the address after URL_DELAY_MS; the store (memory and local storage) at once, so a jump right after a change
//     takes the build as the visitor left it;
//   - oil and wear on the lap after OIL_DELAY_MS of quiet, and "what this changes" after HINTS_DELAY_MS, both in
//     slices too.
//
// "Change … in the designer" opens the unit's designer with ret=car (src/car-designer/routes.ts); "Put in the car"
// there writes the unit into the store and comes back to #/car/designer, which opens the kept build.
//
// The page is shown by the car section (src/ui/car/host.ts) as one of its pages: it gets the section's context and
// borrows the shared page (title, panels' names, stage) for as long as it is shown, giving each back.

import { assemblyGap, assemblyInputs, assemblyKey } from '../../car-designer/assembly-inputs.ts';
import { DONORS, isFactory, type CarBuild } from '../../car-designer/build.ts';
import { diagnoseBuild, type CarDiagnostic } from '../../car-designer/diagnostics.ts';
import { evaluateSteps, oilAndWearSteps, type CarPerformance, type OilAndWear } from '../../car-designer/evaluate.ts';
import { carMetrics } from '../../car-designer/metrics.ts';
import { factoryPresets, oddPresets } from '../../car-designer/presets.ts';
import { buildFromRoute, carDesignerRoute, driveProblem, driveRoute, engineJump, gearboxJump, suspensionJump, type BuildSource } from '../../car-designer/routes.ts';
import { runPass, sensitivityPass, type ControlEffects } from '../../car-designer/sensitivity.ts';
import { keepBuild, takePut, type CarUnitKind } from '../../car-designer/store.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { CarAssembly, carFrame } from '../../scene/car/assembly.ts';
import { BODY_PARTS, CAR_PARTS } from '../../scene/car/parts.ts';
import { registerParts } from '../../scene/parts-registry.ts';
import type { Stage } from '../../scene/stage.ts';
import { compareMetrics, type Metric } from '../../shared/sensitivity-core.ts';
import type { FreezeOptions } from '../../shell/freeze.ts';
import type { PanelSizes, Route, SectionContext, TimeCapabilities, Viewport } from '../../shell/section.ts';
import { BuildPanel, type BuildUnit } from './panel.ts';
import { BuildResults, type PinnedBuild } from './results.ts';
import '../car/car.css';
import './car-designer.css';

export const REBUILD_INTERVAL_MS = 130;
const URL_DELAY_MS = 300;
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

/** The shell's phone width (src/shell/app.ts): at or below it the panels are sheets with their own buttons. */
const PHONE_WIDTH = 860;
const PANEL_CLOSED = 'panel-closed';

const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
const fmt = (v: number, digits: number): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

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

/** The note after "Put in the car" in a unit's designer brought the visitor back. */
const PUT_NOTES: Record<CarUnitKind, () => string> = {
  engine: () => t('В авто стоїть двигун із конструктора.'),
  gearbox: () => t('В авто стоїть коробка з конструктора.'),
  suspension: () => t('В авто стоїть підвіска з конструктора.'),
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
  private before: { id: string; metrics: Metric[] } | null = null;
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
  private urlTimer = 0;
  private shown = false;
  private small = false;
  private borrowed: Array<() => void> = [];
  private homedFor: FreezeOptions | null = null;
  private readonly frameState = carFrame();
  /** Counts the 3D rebuilds and the evaluations, for checks in the browser. */
  rebuilds = 0;
  evaluations = 0;

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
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
        copy: (button) => void this.copyLink(button),
      },
      presets,
    );
    this.results = new BuildResults({ pin: () => this.pin() });
    const { slots } = ctx;
    slots.title.add(`<div class="cd-title">
      <h1 id="cd-title">${t('Зібрати авто')}</h1>
      <p id="cd-sub"></p>
      <div class="cd-headline" id="cd-headline" aria-live="polite"></div>
      <p class="cd-3d-note" id="cd-3d-note" hidden></p>
    </div>`);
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
    const { raw, source } = buildFromRoute(route);
    // The page's own address coming back (its code rewritten after a change) keeps what it shows.
    // A broken link that falls back on the build already shown still says so, and every address that names this build
    // some other way (a broken link, from/<car>, none) gets its code.
    if (this.build && JSON.stringify(raw) === JSON.stringify(this.build)) {
      if (first) this.refresh();
      if (source === 'broken-link') this.panel.setNote(SOURCE_NOTES['broken-link']!());
      this.scheduleUrl();
      this.pump();
      return;
    }
    const put = takePut();
    this.open(raw, put && source === 'kept' ? PUT_NOTES[put]() : (SOURCE_NOTES[source]?.() ?? ''));
  }

  /** Borrows the shared page for as long as the builder is shown. */
  private present(): void {
    this.shown = true;
    const { stage, slots, audio, keys, panels } = this.ctx;
    audio.suspend();
    const canvas = stage.renderer.domElement;
    const results = slots.results.parent;
    const root = slots.root;
    const text = (selector: string, value: string): void => {
      const el = root.querySelector<HTMLElement>(selector);
      if (el) this.borrowed.push(this.borrow(() => el.textContent ?? '', (v) => (el.textContent = v), value));
    };
    const attribute = (el: Element | null, name: string, value: string): void => {
      if (el) this.borrowed.push(this.borrow(() => el.getAttribute(name), (v) => (v === null ? el.removeAttribute(name) : el.setAttribute(name, v)), value));
    };
    this.borrowed.push(
      this.borrow(() => document.title, (v) => (document.title = v), t('Зібрати авто. Анатомія авто')),
      this.borrow(() => slots.panelTitle.textContent ?? '', (v) => (slots.panelTitle.textContent = v), t('Параметри')),
      this.borrow(() => results.hidden, (v) => (results.hidden = v), false),
      this.borrow(() => stage.fitScale, (v) => (stage.fitScale = v), this.small ? FIT.phone : FIT.wide),
      this.borrow(() => stage.orbit, (v) => stage.setOrbit(v), false),
      this.borrow(() => stage.shadows, (v) => stage.setShadows(v), !this.small),
    );
    attribute(canvas, 'aria-label', t('Тривимірна модель твоєї збірки. Перетягуй, щоб обертати, коліщатком наближай.'));
    attribute(root.querySelector('#panel'), 'aria-label', t('Параметри'));
    attribute(results, 'aria-label', t('Результати'));
    attribute(root.querySelector('.scale-bar'), 'title', t('Довжина цього відрізка в натурі'));
    text('#panel-toggle-closed', t('Параметри'));
    text('#results-open', t('Результати'));
    text('.results-head h2', t('Результати'));
    const body = document.body;
    const own = [BODY_CLASS, ...(body.classList.contains(PANEL_CLOSED) ? [PANEL_CLOSED] : [])].join(' ');
    this.borrowed.push(this.borrow(() => body.className, (v) => (body.className = v), own));
    slots.partCard.hidden = true;
    keys.use(['car/designer']);
    this.ctx.time.refresh();
    this.builtKey = '';
    // The results are half of the page, and outside a phone the shell has no button that brings the left panel back:
    // a page that closed it (the gearbox designer below 1280 px does) must not take them away here. On a phone the
    // panels are sheets over the car, and a sheet left open by the page before (a unit's designer) would hide the car
    // the visitor came back to see.
    if (window.innerWidth > PHONE_WIDTH) panels.setOpen('left', true);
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
    window.clearTimeout(this.urlTimer);
    window.clearTimeout(this.laterTimer);
    window.clearTimeout(this.hintsTimer);
    window.clearTimeout(this.pumpTimer);
    this.later = null;
    const { slots } = this.ctx;
    // The builder keeps no assembly for coming back (it rebuilds from the build), so the one shown is disposed: the
    // stage's release only takes it off.
    this.dropModel();
    this.builtKey = '';
    slots.partCard.hidden = true;
    for (const giveBack of this.borrowed.reverse()) giveBack();
    this.borrowed = [];
  }

  /** A build to start from: a link, the kept one, a preset. What resolveBuild had to change shows among the diagnoses. */
  open(raw: unknown, note: string): void {
    this.before = null;
    this.panel.clearEffects();
    this.panel.setNote(note);
    this.evaluate(raw, null);
  }

  /** One change from the panel (the control's set, through editBuild), and what it moved once the figures are in. */
  private edit(controlId: string, next: CarBuild): void {
    if (this.perf && this.before?.id !== controlId) this.before = { id: controlId, metrics: carMetrics(this.perf) };
    this.panel.setNote('');
    this.evaluate(next, controlId);
  }

  /** Starts the models on a build; the figures arrive a slice at a time. */
  private evaluate(raw: unknown, controlId: string | null): void {
    window.clearTimeout(this.laterTimer);
    window.clearTimeout(this.hintsTimer);
    this.later = null;
    this.panel.setHints([]);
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
      if (job === this.job) this.job = null;
      else this.later = null;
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
    this.build = p.build;
    this.perf = p;
    this.diagnoses = diagnoseBuild(p);
    this.oil = null;
    keepBuild(p.build);
    this.results.setPending(false);
    this.writeNumbers();
    this.panel.sync(p.build, this.jumps(p));
    if (controlId && this.before) this.panel.showEffects(controlId, compareMetrics(this.before.metrics, carMetrics(p)).slice(0, 6));
    this.scheduleRebuild();
    this.scheduleUrl();
    this.laterTimer = window.setTimeout(() => this.startOil(p), OIL_DELAY_MS);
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
    if (!this.oil) this.laterTimer = window.setTimeout(() => this.startOil(p), OIL_DELAY_MS);
  }

  /** Where the jumps into the unit designers lead from this build. */
  private jumps(p: CarPerformance): Partial<Record<BuildUnit, string | null>> {
    const router = this.ctx.router;
    const suspension = suspensionJump(p);
    return { engine: router.href(engineJump(p)), gearbox: router.href(gearboxJump(p)), suspension: suspension ? router.href(suspension) : null };
  }

  /** The title's line, the headline and the results. */
  private writeNumbers(): void {
    const p = this.perf!;
    const root = this.ctx.slots.root;
    const sub = root.querySelector<HTMLElement>('#cd-sub');
    if (sub) sub.textContent = summaryOf(p);
    const fatal = this.diagnoses.filter((d) => d.severity === 'fatal').length;
    const warnings = this.diagnoses.filter((d) => d.severity === 'warning').length;
    const head = root.querySelector<HTMLElement>('#cd-headline');
    if (head) {
      const item = (label: string, value: string, cls = ''): string => `<span class="cd-hl${cls}"><small>${escapeHtml(label)}</small> ${escapeHtml(value)}</span>`;
      head.innerHTML = [
        item(t('0–100'), p.zeroTo100S === null ? '—' : t('{value} с', { value: fmt(p.zeroTo100S, 1) })),
        item(t('Макс.'), t('{value} км/год', { value: fmt(p.vmaxKmh, 0) })),
        item(t('Коло'), lapText(p.lapTimeS)),
        item(t('Маса'), t('{value} кг', { value: fmt(p.massKg, 0) })),
        fatal ? item(t('Небезпечно'), String(fatal), ' cd-hl-fatal') : warnings ? item(t('Увага'), String(warnings), ' cd-hl-warn') : item(t('Діагнози'), t('чисто'), ' cd-hl-ok'),
      ].join('');
    }
    this.results.update(p, this.diagnoses, this.pinned, isFactory(p.build));
    const problem = driveProblem(p);
    this.results.setDrive(problem ? null : this.ctx.router.href(driveRoute(p.build)), problem ? DRIVE_PROBLEM[problem]() : '');
    this.write3dNote();
  }

  /** "Pin as A": the build shown stays pale beside the next ones; again, and A goes. */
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
    stage.fitScale = this.small ? FIT.phone : FIT.wide;
    stage.setModel(model, { home: HOME, frameScale: LONGEST_M / p.car.dimensions!.lengthM, keepCamera: !first, keepScale: !first });
    model.setView(view.mode);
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
    const note = this.ctx.slots.root.querySelector<HTMLElement>('#cd-3d-note');
    if (!note || !p) return;
    const gap = assemblyGap(p);
    let text = '';
    if (gap === 'donor') text = t('У 3D цього авто поки немає: його шасі ще не описано. Цифри рахуються.');
    else if (gap === 'rotary') text = t('Роторний двигун в авто 3D поки не малює. Цифри рахуються.');
    else if (this.builtKey === assemblyKey(p) && !this.model) text = t('Цю збірку 3D не змогло скласти. Цифри рахуються.');
    else if (p.build.suspension) text = t('Підвіску з конструктора чи з іншого авто 3D поки показує підвіскою донора.');
    note.textContent = text;
    note.hidden = !text;
    // A phone shows only the note that explains an empty stage (car-designer.css).
    note.classList.toggle('cd-3d-gap', !this.model);
  }

  private scheduleUrl(): void {
    window.clearTimeout(this.urlTimer);
    this.urlTimer = window.setTimeout(() => {
      if (!this.shown || !this.build) return;
      // A jump into a unit's designer may be under way (its hashchange not handled yet): its address must stay.
      const now = this.ctx.router.current;
      if (now.section !== 'car' || now.page !== 'designer') return;
      this.ctx.router.replace(carDesignerRoute(this.build));
    }, URL_DELAY_MS);
  }

  private async copyLink(button: HTMLButtonElement): Promise<void> {
    if (!this.build) return;
    const target = carDesignerRoute(this.build);
    const label = t('Копіювати посилання');
    try {
      await navigator.clipboard.writeText(this.ctx.router.shareUrl(target));
      button.textContent = t('Посилання скопійовано');
    } catch {
      this.ctx.router.replace({ ...target, query: { car: null, ret: null } });
      button.textContent = t('Скопіюй з адресного рядка');
    }
    window.setTimeout(() => (button.textContent = label), 2200);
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
      this.ctx.stage.fitScale = viewport.small ? FIT.phone : FIT.wide;
    }
    const narrow = viewport.width < 1280;
    return { right: narrow ? 330 : 370, left: narrow ? 320 : 360, dash: 0, rightLabel: t('Параметри') };
  }

  laidOut(): void {
    // The charts are SVG with a viewBox: they follow their boxes by themselves.
  }

  time(): TimeCapabilities {
    // The car stands still: true time is all there is ("Drive", stage C6a, brings the rest).
    return { modes: ['real'] };
  }
}

/** A lap time as m:ss.ss. */
function lapText(s: number): string {
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${m}:${rest < 10 ? '0' : ''}${fmt(rest, 2)}`;
}

/** The line under the title: the donor, the engine, the gearbox. */
function summaryOf(p: CarPerformance): string {
  const box = { donor: t('власна коробка'), catalogue: t('коробка з іншого авто'), design: t('коробка з конструктора'), ideal: t('ідеальна коробка') }[p.gearboxKind];
  return `${p.donor.name} · ${p.engine.name || t('двигун із конструктора')} · ${box}`;
}

declare global {
  interface Window {
    /** For checks in the browser console, like window.__car. */
    __carDesigner?: CarDesignerPage;
  }
}
