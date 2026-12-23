// The drivetrain designer's page (#/drivetrains/designer[/<code>], stage V9b): a donor of the section with any drive the
// visitor gives it, in 3D, with the parameters on the right, the figures and what the model says about them on the left,
// and a run of the whole car in the dash. The design, its figures, the 3D and the address keep in step at their own
// pace, as in the site's other designers:
//   - the figures and the findings at every change, at once (evaluateDriveline takes a few milliseconds);
//   - the 3D at most every REBUILD_MS, and built anew only when its key changes;
//   - what moves a figure the most in idle time, after a pause;
//   - the run when it is asked for;
//   - the address and the saved design after a pause.
//
// It is a page of the drivetrains section (host.ts): it borrows the shared places for as long as it is shown.

import { donorById } from '../../../car-designer/build.ts';
import { encodeDriveline } from '../../../drive-layout/designer/codec.ts';
import { DESIGN_KEYS, factoryDesign, isFactory, resolveDriveline } from '../../../drive-layout/designer/constraints.ts';
import type { DesignValue } from '../../../drive-layout/designer/controls.ts';
import type { DesignKey, DrivelineDesign } from '../../../drive-layout/designer/design.ts';
import { diagnoseDriveline, worstOf } from '../../../drive-layout/designer/diagnostics.ts';
import { DEFAULT_DONOR } from '../../../drive-layout/designer/donors.ts';
import { editDesign } from '../../../drive-layout/designer/edit.ts';
import { engineAxisOf, turnEngine, type EngineAxis } from '../../../drive-layout/designer/engine-axis.ts';
import { evaluateDriveline, type DrivelinePerformance } from '../../../drive-layout/designer/evaluate.ts';
import { DRIVELINE_PRESETS, presetById } from '../../../drive-layout/designer/presets.ts';
import { randomDesign } from '../../../drive-layout/designer/random.ts';
import { causesPass, type DriveCause, type DriveChange, type DriveMetric, type DriveMetricId } from '../../../drive-layout/designer/sensitivity.ts';
import { t } from '../../../i18n/t.ts';
import { BODY_PARTS } from '../../../scene/car/parts.ts';
import { DRIVELINE_PARTS } from '../../../scene/driveline/parts.ts';
import { registerParts } from '../../../scene/parts-registry.ts';
import type { FreezeOptions } from '../../../shell/freeze.ts';
import { PANEL_LEFT_W, PANEL_RIGHT_W } from '../../../shell/panels.ts';
import type { PanelSizes, Route, SectionContext, StatusCard, TimeCapabilities, Viewport } from '../../../shell/section.ts';
import { dashHeight } from '../../widgets/dash-size.ts';
import { IntoCar } from '../../widgets/into-car.ts';
import { DESIGNER_KEY_CONTEXTS, drivetrainKeys } from '../keys.ts';
import { SiteTimes } from '../site-time.ts';
import { ControlsPanel } from './controls.ts';
import { readChanges, shownMetrics, type SiteTime } from './figures.ts';
import { DesignerResults } from './results.ts';
import { designFromPath, driveDesignerRoute, pairHref, savedDesign } from './route.ts';
import { RunDeck } from './run.ts';
import { DesignStage } from './stage.ts';
import { designerTitle } from './title.ts';
import { ADDED, presetNote, turnNote } from './words.ts';
import './designer.css';

const PHONE = 860;
/** A desktop narrower than this has room for one side panel. */
const BOTH_PANELS = 1200;
const REBUILD_MS = 130;
const URL_MS = 300;
/** The causes start this long after the last change. */
const CAUSES_MS = 350;
const BODY_CLASS = 'section-drive-designer';
const PANEL_CLOSED = 'panel-closed';

export class DrivetrainDesignerPage {
  private ctx!: SectionContext;
  private panel!: ControlsPanel;
  private results!: DesignerResults;
  private deck!: RunDeck;
  stage!: DesignStage;
  private readonly labels = document.createElement('div');
  private readonly siteTimes = new SiteTimes();
  /** The site's 0–100 of the donors asked about so far. */
  private readonly sites = new Map<string, number | null>();
  private perf: DrivelinePerformance = evaluateDriveline(factoryDesign(DEFAULT_DONOR));
  /** The design the visitor kept to compare with; null: the donor as made. */
  private pinned: DrivelineDesign | null = null;
  /** The last turn of the engine: from which design to which. */
  private turned: { was: DrivelineDesign; now: DrivelineDesign } | null = null;
  /** The figures before the control being moved was first touched, to say what moving it did. */
  private before: { key: DesignKey; metrics: DriveMetric[] } | null = null;
  private compared: { design: DrivelineDesign; site: SiteTime; metrics: DriveMetric[] } | null = null;
  private note3d: StatusCard | null = null;
  private present = false;
  private readonly borrowed: Array<() => void> = [];
  private readonly found = new Map<string, HTMLElement>();
  private lastBuild = -Infinity;
  private rebuildTimer = 0;
  private urlTimer = 0;
  private causesTimer = 0;
  private dropCauses: (() => void) | null = null;
  private overlaysOn = true;
  private explode = 0;
  private figuresShown = false;
  /** 'Put in the car' and the way back to the car builder. */
  private readonly intoCar = new IntoCar({
    kind: 'driveline',
    card: () => this.ctx.status.card('dld-into-car'),
    code: () => encodeDriveline(this.design),
    unit: () => (donorById(this.design.donor) ? { driveline: this.design } : null),
    settle: () => {
      window.clearTimeout(this.urlTimer);
      this.ctx.router.replace(driveDesignerRoute(this.design));
    },
  });
  private homedFor: FreezeOptions | null = null;

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    const { slots } = ctx;
    registerParts(DRIVELINE_PARTS);
    registerParts(BODY_PARTS);
    this.labels.className = 'dld-shafts';
    this.labels.id = 'dld-shafts';
    this.labels.setAttribute('aria-hidden', 'true');
    slots.status.add(this.labels);
    this.panel = new ControlsPanel({
      edit: (key, value) => this.edit(key, value),
      turn: (axis) => this.turn(axis),
      preset: (id) => {
        const p = presetById(id);
        if (p) this.setDesign(p.design(), presetNote(p));
      },
      random: () => this.setDesign(randomDesign(), t('Випадковий привід: усе в межах конструктора, але про розумність ніхто не дбав.')),
      reset: () => this.setDesign(factoryDesign(this.design.donor), t('Привід знову такий, як його зробив виробник.')),
      link: () => driveDesignerRoute(this.design),
      pin: () => this.pin(),
      preview: (key, value) => this.preview(key, value),
    });
    slots.panel.add(this.panel.root);
    this.results = new DesignerResults({ ask: (metric) => this.ask(metric), show: (key) => this.showControl(key) });
    slots.results.add(this.results.root);
    this.deck = new RunDeck(this.runHost());
    const dash = document.createElement('template');
    dash.innerHTML = this.deck.dashHtml();
    for (const col of Array.from(dash.content.children)) slots.dash.add(col);
    this.stage = new DesignStage(this.labels, window.innerWidth <= PHONE);
    this.deck.mount();
    ctx.keys.bind(DESIGNER_KEY_CONTEXTS[0], drivetrainKeys({ toggle: () => this.deck.toggle() }, t('Проїхати або стати')));
    ctx.view.onChange((mode) => {
      if (this.present) this.stage.setView(mode);
    });
  }

  private runHost() {
    const page = this;
    return {
      get time() {
        return page.ctx.time;
      },
      get stage() {
        return page.stage;
      },
      el: <T extends HTMLElement>(id: string): T => page.el<T>(id),
    };
  }

  get design(): DrivelineDesign {
    return this.perf.design;
  }

  /** The model's figures and the run, for checks in the browser. */
  get shown() {
    return { perf: this.perf, site: this.site, run: this.deck.shown, pinned: this.pinned };
  }

  private get site(): SiteTime {
    return this.sites.has(this.design.donor) ? this.sites.get(this.design.donor)! : undefined;
  }

  enter(route: Route): void {
    const arriving = !this.present;
    if (arriving) this.takePlaces();
    const wanted = designFromPath(route.path);
    if (wanted) {
      // The page's own address coming back changes nothing.
      const same = encodeDriveline(wanted) === encodeDriveline(this.design);
      if (!same || arriving) this.setDesign(wanted, this.noteOf(route), arriving);
      else this.writeTitle();
    } else {
      const unread = route.path.length ? t('У цьому посиланні немає приводу, який можна прочитати.') : '';
      if (arriving) this.setDesign(savedDesign(route) ?? factoryDesign(DEFAULT_DONOR), unread, true);
      else {
        // The menu's own link, or a link nobody can read, over the design shown: it stays, and the address says so again.
        if (unread) this.panel.setNote(unread);
        this.writeTitle();
        this.scheduleUrl();
      }
    }
    // Whose part this is, the car's or the visitor's own, shows in the title.
    this.intoCar.enter(route);
    this.writeTitle();
    if (arriving) {
      this.ctx.time.refresh();
      this.ctx.time.open('real');
    }
  }

  private noteOf({ path }: Route): string {
    const preset = path[0] === 'from' ? presetById(path[1] ?? '') : undefined;
    return preset ? presetNote(preset) : '';
  }

  leave(): void {
    if (!this.present) return;
    this.present = false;
    for (const timer of [this.rebuildTimer, this.urlTimer, this.causesTimer]) window.clearTimeout(timer);
    this.dropCauses?.();
    this.dropCauses = null;
    this.intoCar.leave();
    this.deck.leave();
    this.note3d?.show(false);
    this.stage.hide(this.ctx.stage);
    this.ctx.keys.use([]);
    this.ctx.slots.partCard.hidden = true;
    for (const giveBack of this.borrowed.reverse()) giveBack();
    this.borrowed.length = 0;
  }

  // ---- The design ----

  /** Another design to start from: a preset, a link, the reset. */
  setDesign(design: DrivelineDesign, note: string, home = false): void {
    const another = design.donor !== this.design.donor;
    if (another) this.pinned = null;
    this.before = null;
    this.evaluate(resolveDriveline(design));
    this.panel.clearEffects();
    this.panel.setNote(note);
    this.write();
    this.build(home || another);
    this.scheduleUrl();
  }

  /** One change from the panel, with what follows from it (editDesign), and what it moved. */
  private edit(key: DesignKey, value: DesignValue): void {
    const was = this.design;
    if (key === 'donor') return this.setDesign(editDesign(was, { donor: value as string }), presetNote(presetById(value as string)!));
    if (this.before?.key !== key) this.before = { key, metrics: shownMetrics(this.perf, this.site) };
    const next = editDesign(was, { [key]: value });
    this.evaluate(next);
    this.panel.setNote('');
    this.write();
    this.panel.showEffects(key, readChanges(this.before.metrics, shownMetrics(this.perf, this.site)));
    this.panel.flash(DESIGN_KEYS.filter((k) => k !== key && was[k] !== next[k]));
    this.scheduleBuild();
    this.scheduleUrl();
  }

  /** The engine the other way. Straight back again it is the design the visitor turned, and not the nearest car once more. */
  private turn(axis: EngineAxis): void {
    const was = this.design;
    if (engineAxisOf(was) === axis) return;
    const back = this.turned && encodeDriveline(this.turned.now) === encodeDriveline(was) ? this.turned.was : null;
    const now = back ?? turnEngine(was, axis);
    this.turned = { was, now };
    this.setDesign(now, turnNote(was, now, back !== null));
  }

  private evaluate(design: DrivelineDesign): void {
    const { donor } = design;
    this.perf = evaluateDriveline(design, { siteTo100S: this.sites.get(donor) });
    if (this.sites.has(donor)) return;
    this.siteTimes.get(donor).then(
      (seconds) => this.gotSite(donor, seconds),
      (error: unknown) => {
        // Without the site's figure the page shows the model's own rather than nothing.
        console.error(error);
        this.gotSite(donor, null);
      },
    );
  }

  private gotSite(donor: string, seconds: number | null): void {
    if (this.sites.has(donor)) return;
    this.sites.set(donor, seconds);
    if (this.design.donor !== donor) return;
    this.perf = evaluateDriveline(this.design, { siteTo100S: seconds });
    this.before = null;
    if (this.present) this.write();
  }

  private preview(key: DesignKey, value: DesignValue): DriveChange[] {
    const o = { siteTo100S: this.site };
    return readChanges(shownMetrics(this.perf, this.site), shownMetrics(evaluateDriveline(editDesign(this.design, { [key]: value }), o), this.site));
  }

  /** The design shown is the one to compare with from now on, or no longer. */
  private pin(): void {
    this.pinned = this.pinned ? null : this.design;
    this.panel.setNote(this.pinned ? t('Зафіксовано: другий стовпчик цифр тепер показує цей привід.') : '');
    this.write();
  }

  /** The figures, the panel, the title and the run's dash. */
  private write(): void {
    const { perf, design, site, pinned } = this;
    const compared = pinned ?? (isFactory(design) ? null : factoryDesign(design.donor));
    const was = compared && this.comparedMetrics(compared);
    this.results.update({ perf, now: shownMetrics(perf, site), was, wasName: pinned ? t('Зафіксований') : t('Заводський'), waiting: site === undefined });
    const code = encodeDriveline(design);
    this.panel.sync(design, DRIVELINE_PRESETS.find((p) => p.design().donor === design.donor && encodeDriveline(p.design()) === code)?.id ?? null);
    this.panel.setPinned(pinned !== null);
    this.deck.setDesign(design);
    this.intoCar.edited();
    this.writeTitle();
    this.scheduleCauses();
  }

  /** The figures of the design to compare with, which stays the same while a slider moves: asked of the model once. */
  private comparedMetrics(design: DrivelineDesign): DriveMetric[] {
    const { site } = this;
    if (this.compared?.design !== design || this.compared.site !== site) this.compared = { design, site, metrics: shownMetrics(evaluateDriveline(design, { siteTo100S: site }), site) };
    return this.compared.metrics;
  }

  // ---- What moves a figure ----

  private ask(metric: DriveMetricId): void {
    this.results.asked = metric;
    this.scheduleCauses(0);
    this.results.root.querySelector('#dld-causes')!.scrollIntoView({ block: 'nearest' });
  }

  private scheduleCauses(wait = CAUSES_MS): void {
    window.clearTimeout(this.causesTimer);
    this.dropCauses?.();
    this.dropCauses = null;
    this.results.setCauses(this.perf, null);
    this.causesTimer = window.setTimeout(() => {
      if (!this.present) return;
      const { perf } = this;
      const pass: Generator<void, DriveCause[]> = causesPass(perf.design, this.results.asked, 5, { siteTo100S: this.site });
      this.dropCauses = this.ctx.idle.add(() => {
        const step = pass.next();
        if (step.done) {
          this.dropCauses = null;
          this.results.setCauses(perf, step.value);
        }
        return step.done === true;
      });
    }, wait);
  }

  /** From a cause to its control, on whichever panel hides it. */
  private showControl(key: DesignKey): void {
    const { panels } = this.ctx;
    // A narrow desktop has room for one panel too.
    if (!panels.isOpen('right') && window.innerWidth < BOTH_PANELS) panels.setOpen('left', false);
    panels.reveal('right');
    this.panel.show(key);
  }

  // ---- The 3D ----

  private scheduleBuild(): void {
    window.clearTimeout(this.rebuildTimer);
    this.rebuildTimer = window.setTimeout(() => this.build(false), Math.max(0, REBUILD_MS - (performance.now() - this.lastBuild)));
  }

  private build(home: boolean): void {
    if (!this.present) return;
    window.clearTimeout(this.rebuildTimer);
    const anew = this.stage.show(this.ctx.stage, this.perf, home);
    if (!anew) return;
    this.lastBuild = performance.now();
    this.ctx.slots.partCard.hidden = true;
    const { added, plainBody } = this.stage;
    const parts = added.map((part) => ADDED[part]()).join(', ');
    const text = [parts ? t('Домальовано, у цього авто їх немає: {parts}. Місця й розміри приблизні.', { parts }) : '', plainBody ? t('Кузов спрощений: розмірів цього авто в нас немає.') : ''].filter(Boolean).join(' ');
    if (text) this.note3d?.set({ text, tone: 'info' });
    this.note3d?.show(text !== '');
  }

  frame(dt: number): void {
    if (!this.present) return;
    const { stage, time } = this.ctx;
    const { frozen } = time;
    const written = this.deck.frame(frozen ? 0 : dt);
    this.stage.draw();
    if (!frozen) this.homedFor = null;
    else if (frozen !== this.homedFor) {
      this.homedFor = frozen;
      stage.freeze({ quality: frozen.quality, orbit: frozen.orbit });
    }
    const labels = this.labels.getBoundingClientRect();
    const canvas = stage.renderer.domElement.getBoundingClientRect();
    this.stage.label(stage.camera, { left: canvas.left - labels.left, top: canvas.top - labels.top, width: canvas.width, height: canvas.height }, written);
  }

  time(): TimeCapabilities {
    return this.deck?.time() ?? { modes: ['real'] };
  }

  // ---- The page round it ----

  private writeTitle(): void {
    if (!this.present) return;
    this.figuresShown = this.wantsFigures();
    const put = this.intoCar.actions();
    const pair = pairHref(this.design);
    this.ctx.title.set({
      ...this.intoCar.title(),
      ...designerTitle({
        perf: this.perf,
        site: this.site,
        worst: worstOf(diagnoseDriveline(this.perf)),
        actions: [
          ...put,
          ...(this.figuresShown ? [{ key: 'dld-figures', label: t('Показники'), run: () => this.toggleFigures() }] : []),
          ...(pair ? [{ key: 'dld-pair', label: t('Порівняти з іншим авто'), run: () => this.ctx.router.follow(pair) }] : []),
        ],
        homeless: !put.length,
      }),
    });
    document.title = t('Конструктор приводу. Анатомія авто');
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
      this.intoCar.write(driveDesignerRoute(this.design));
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

  /** Borrows the shell's shared places for as long as the page is shown. */
  private takePlaces(): void {
    this.present = true;
    const { slots, audio, keys, panels, stage, tools, status } = this.ctx;
    // Nothing here has an engine to hear.
    audio.suspend();
    const small = window.innerWidth <= PHONE;
    const results = slots.results.parent;
    const { body } = document;
    this.borrowed.push(
      this.borrow(() => slots.panelTitle.textContent ?? '', (v) => (slots.panelTitle.textContent = v), t('Параметри')),
      this.borrow(() => results.hidden, (v) => (results.hidden = v), false),
      this.borrow(() => results.getAttribute('aria-label') ?? '', (v) => results.setAttribute('aria-label', v), t('Показники')),
      // The body's classes are another page's modes but for the shell's own.
      this.borrow(() => body.className, (v) => (body.className = v), [BODY_CLASS, ...(body.classList.contains(PANEL_CLOSED) ? [PANEL_CLOSED] : [])].join(' ')),
      this.borrow(() => body.style.getPropertyValue('--dash-h'), (v) => (v ? body.style.setProperty('--dash-h', v) : body.style.removeProperty('--dash-h')), `${dashHeight(212, small)}px`),
      this.borrow(() => stage.fitScale, (v) => (stage.fitScale = v), stage.fitScale),
      this.borrow(() => stage.orbit, (v) => stage.setOrbit(v), false),
      // No floor shadow on a phone: the shadow pass would draw every big body a second time.
      this.borrow(() => stage.shadows, (v) => stage.setShadows(v), !small),
      this.borrow(() => document.title, (v) => (document.title = v), document.title),
    );
    const canvas = stage.renderer.domElement;
    this.borrowed.push(this.borrow(() => canvas.getAttribute('aria-label') ?? '', (v) => canvas.setAttribute('aria-label', v), t('Тривимірна модель твого приводу в прозорому кузові. Перетягуй, щоб обертати, коліщатком наближай.')));
    const hint = slots.root.querySelector<HTMLElement>('#hint');
    if (hint) this.borrowed.push(this.borrow(() => hint.hidden, (v) => (hint.hidden = v), true));
    const toggle = slots.root.querySelector<HTMLElement>('#panel-toggle-closed');
    if (toggle) this.borrowed.push(this.borrow(() => toggle.textContent ?? '', (v) => (toggle.textContent = v), t('Параметри')));
    this.explode = 0;
    tools.explode((x) => {
      this.explode = x;
      this.stage.setExplode(x);
    });
    this.stage.setExplode(this.explode);
    this.stage.setView(this.ctx.view.mode);
    const box = document.createElement('label');
    box.className = 'tool dld-forces';
    box.innerHTML = `<span class="tool-label">${t('Сили')}</span><input type="checkbox" id="dld-forces" />`;
    box.title = t('Сили й навантаження під час прогону');
    const check = box.querySelector('input')!;
    check.checked = this.overlaysOn;
    check.addEventListener('change', () => {
      this.overlaysOn = check.checked;
      this.stage.setOverlays(check.checked);
    });
    tools.add(box);
    this.borrowed.push(() => {
      box.remove();
      tools.explode(null);
    });
    this.note3d = status.card('dld-3d-note');
    keys.use(DESIGNER_KEY_CONTEXTS);
    panels.frame({ kind: 'designer', left: true });
    panels.setOpen('right', !small);
    panels.setOpen('left', !small && window.innerWidth >= BOTH_PANELS);
    panels.relayout();
  }

  private borrow<T>(get: () => T, set: (v: T) => void, value: T): () => void {
    const before = get();
    set(value);
    return () => set(before);
  }
}
