// The gearbox designer's page (`#/gearboxes/designer`, gearbox plan stage 10): keeps the design, the model's figures,
// the 3D box, the sound and the address in step as the controls move, each at its own pace, as the engine designer
// does (src/ui/designer/designer-page.ts): the figures on every input, the box a few times a second and only when its
// geometry changed (geometryKey), the engine after a pause, the address after a longer one. "Drive" runs the whole
// core (drive-run.ts) and plays the run back through the sound; a pinned variant stays beside the figures and under
// the traction chart.
//
// This module is the page's own chunk: the gearbox section loads it the first time the designer is opened, and the
// panel "Set up" of a gearbox page loads it to carry its box over (designFromTable, from-table.ts).

import { decodeGearboxDesign, encodeGearboxDesign } from '../../gearbox-designer/codec.ts';
import { resolveGearboxDesign } from '../../gearbox-designer/constraints.ts';
import { DEFAULT_GEARBOX_DESIGN, type GearboxDesign } from '../../gearbox-designer/design.ts';
import { diagnoseGearbox, type GearboxDiagnostic } from '../../gearbox-designer/diagnostics.ts';
import { designRun, fullRun, type DesignRun } from '../../gearbox-designer/drive-run.ts';
import { editGearboxDesign } from '../../gearbox-designer/edit.ts';
import { evaluateGearbox, type GearboxPerformance } from '../../gearbox-designer/evaluate.ts';
import { DESIGN_ENGINE, engineSource } from '../../gearbox-designer/engine-source.ts';
import { hasDesignCopy } from '../../gearbox-designer/copyable.ts';
import { designFromTable, designTableRecord, recordById } from '../../gearbox-designer/from-table.ts';
import { catalogueGearboxPresets, designFromRecord, oddGearboxPresets, publishedRatioPresets, type GearboxPreset } from '../../gearbox-designer/presets.ts';
import { randomGearboxDesign } from '../../gearbox-designer/random.ts';
import { assessGearbox, type GearboxReliability } from '../../gearbox-designer/reliability.ts';
import { compareGearboxMetrics, gearboxMetrics, gearboxSnapshot, type GearboxMetric } from '../../gearbox-designer/sensitivity.ts';
import { geometryKey } from '../../gearbox-designer/to-spec.ts';
import { t } from '../../i18n/t.ts';
import { router, type RouteTarget } from '../../shell/router.ts';
import type { Route } from '../../shell/routes.ts';
import type { StatusCard } from '../../shell/section.ts';
import type { TitleState } from '../../shell/title-block.ts';
import { DESIGNER_WORDS, designerActionsRow } from '../widgets/designer-actions.ts';
import { IntoCar } from '../widgets/into-car.ts';
import { gearboxDesignerTitle, gearboxDesignFigures, gearboxDesignSummary, gearboxDesignTitle } from './title.ts';
import { GearboxControlsPanel, type GearboxPatch } from './controls-panel.ts';
import { GearboxResultsPanel, type Pinned } from './results-panel.ts';
import { designTableLayout } from './table-layout.ts';
import './gearbox-designer.css';

const REBUILD_INTERVAL_MS = 130;
const SOUND_DELAY_MS = 240;
const URL_DELAY_MS = 300;

export { designFromTable, designTableLayout, designTableRecord, engineSource };
export { GearboxDesignerDash } from './dash.ts';

/** The designer's address for a design: #/gearboxes/designer/<code>; the router keeps the visitor's context. */
export const gearboxDesignerRoute = (d: GearboxDesign): RouteTarget => ({ section: 'gearboxes', page: 'designer', path: [encodeGearboxDesign(d)], query: {} });

export interface GearboxDesignerHost {
  /** The box's geometry changed: rebuild the 3D from this design. */
  showBox(d: GearboxDesign): void;
  /** The engine or the car may have changed: hand them to the sound. */
  soundEngine(d: GearboxDesign): void;
  /** The page's name, the line under it and its actions, for the shell's TitleBlock. */
  heading(state: TitleState): void;
  /** A figure points at one of its causes: the panel of parameters comes out, if it is closed. */
  showParams(): void;
  /** "Drive" was pressed: start the engine now, while the click still lets the sound start. */
  startEngine(): void;
  /** Plays the run back through the 3D box and the sound; `at` hears the time of every frame, and null at the end. */
  play(run: DesignRun, at: (time: number | null) => void): void;
  /** The design the run was made for changed: stop playing it back. */
  stopPlay(): void;
  /** The status card that asks about changes the car has not got (into-car.ts). */
  carCard(): StatusCard;
}

export class GearboxDesignerPage {
  readonly controlsHost = document.createElement('div');
  readonly results: GearboxResultsPanel;
  private readonly controls: GearboxControlsPanel;
  private readonly host: GearboxDesignerHost;
  private readonly nameInput = document.createElement('input');
  private readonly presetSelect = document.createElement('select');
  private readonly factoryNote = document.createElement('p');
  /** A preset's note on what in it is published, shown while the design is still that preset's. */
  private readonly presetNote = document.createElement('p');
  private presetNoted: GearboxDesign | null = null;
  private presets: { real: GearboxPreset[]; odd: GearboxPreset[] } | null = null;
  private design: GearboxDesign = resolveGearboxDesign(DEFAULT_GEARBOX_DESIGN);
  private perf: GearboxPerformance = evaluateGearbox(this.design);
  private rel: GearboxReliability = assessGearbox(this.perf);
  private diags: GearboxDiagnostic[] = diagnoseGearbox(this.design, this.perf, this.rel);
  /** The figures before the control being moved was touched, to show what moving it did. */
  private before: { id: string; metrics: GearboxMetric[] } | null = null;
  private pinned: (Pinned & { design: GearboxDesign }) | null = null;
  private lastGeometry = '';
  private lastSound = '';
  private lastRebuild = 0;
  private rebuildTimer = 0;
  private soundTimer = 0;
  private urlTimer = 0;
  private drawRequested = false;
  private active = false;
  private running = false;
  /** The design the shown run of "Drive" belongs to; its figures say nothing of another design. */
  private runFor: GearboxDesign | null = null;
  /** 'Put in the car' and the way back to the car builder. */
  private readonly intoCar = new IntoCar({
    kind: 'gearbox',
    card: () => this.host.carCard(),
    code: () => encodeGearboxDesign(this.design),
    unit: () => ({ gearbox: this.design }),
    settle: () => {
      window.clearTimeout(this.urlTimer);
      router.replace(gearboxDesignerRoute(this.design));
    },
  });

  constructor(host: GearboxDesignerHost) {
    this.host = host;
    this.controls = new GearboxControlsPanel(
      (patch, id) => this.apply(patch, id),
      () => this.commit(),
    );
    this.results = new GearboxResultsPanel({
      drive: () => void this.drive(),
      pin: () => this.pin(true),
      unpin: () => this.pin(false),
      focus: (id) => {
        this.host.showParams();
        this.controls.focus(id);
      },
    });
    this.buildHeader();
    this.controlsHost.className = 'gbd-params';
    this.controlsHost.append(this.controls.root);
  }

  get current(): GearboxDesign {
    return this.design;
  }

  /** Shown: entered and not left since. */
  get isActive(): boolean {
    return this.active;
  }

  get performance(): GearboxPerformance {
    return this.perf;
  }

  get title(): string {
    return gearboxDesignTitle(this.design);
  }

  get summary(): string {
    return gearboxDesignSummary(this.design);
  }

  /** What the TitleBlock shows (title.ts). */
  titleState(): TitleState {
    return { ...gearboxDesignerTitle(this.design, this.intoCar.actions(), gearboxDesignFigures(this.perf, this.rel)), ...this.intoCar.title() };
  }

  /** The presets build their designs (teeth and all): only when they are first needed. */
  private ensurePresets(): { real: GearboxPreset[]; odd: GearboxPreset[] } {
    return (this.presets ??= { real: [...catalogueGearboxPresets(), ...publishedRatioPresets()], odd: oddGearboxPresets() });
  }

  /** 'Random': a random box on the body of one of the real ones. */
  private random(): void {
    const bodies = this.ensurePresets().real.map((p) => p.design);
    this.setDesign(randomGearboxDesign(bodies));
    this.presetNote.textContent = t('Випадкова коробка: усе в межах конструктора, але про розумність ніхто не дбав.');
    this.presetNoted = this.design;
  }

  private buildHeader(): void {
    const header = document.createElement('div');
    header.className = 'designer-header';
    const nameLabel = document.createElement('label');
    nameLabel.className = 'param-label';
    nameLabel.htmlFor = 'gbd-name';
    nameLabel.textContent = t('Назва');
    this.nameInput.id = 'gbd-name';
    this.nameInput.className = 'param-text';
    this.nameInput.maxLength = 80;
    this.nameInput.placeholder = t('Своя коробка');
    this.nameInput.addEventListener('input', () => this.apply({ name: this.nameInput.value }, 'name'));

    const presetLabel = document.createElement('label');
    presetLabel.className = 'param-label';
    presetLabel.htmlFor = 'gbd-preset';
    presetLabel.textContent = DESIGNER_WORDS.startFrom();
    this.presetSelect.id = 'gbd-preset';
    this.presetSelect.className = 'param-select';
    // The list is filled when it is first opened.
    let filled = false;
    const fill = (): void => {
      if (filled) return;
      filled = true;
      const presets = this.ensurePresets();
      const group = (label: string, kind: string, list: GearboxPreset[]): HTMLOptGroupElement => {
        const node = document.createElement('optgroup');
        node.label = label;
        for (const p of list) {
          const option = document.createElement('option');
          option.value = `${kind}:${p.id}`;
          option.textContent = p.name;
          node.append(option);
        }
        return node;
      };
      this.presetSelect.append(group(t('Справжні коробки'), 'real', presets.real), group(t('Дивні коробки'), 'odd', presets.odd));
    };
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = t('Обери заготовку');
    this.presetSelect.append(placeholder);
    this.presetSelect.addEventListener('pointerdown', fill);
    this.presetSelect.addEventListener('focus', fill);
    this.presetSelect.addEventListener('keydown', fill);
    this.presetSelect.addEventListener('change', () => {
      const [kind, id] = this.presetSelect.value.split(':');
      const list = kind === 'real' ? this.presets?.real : this.presets?.odd;
      const preset = list?.find((p) => p.id === id);
      if (preset) {
        this.setDesign(preset.design);
        this.presetNote.textContent = preset.note ?? '';
        this.presetNoted = preset.note ? this.design : null;
      }
      this.presetSelect.value = '';
    });

    const actions = designerActionsRow({
      random: { label: t('Випадкова'), run: () => this.random() },
      reset: () => this.setDesign(resolveGearboxDesign(DEFAULT_GEARBOX_DESIGN)),
      link: () => gearboxDesignerRoute(this.design),
    });

    this.factoryNote.className = 'factory-note';
    this.presetNote.className = 'factory-note';
    this.presetNote.hidden = true;
    header.append(nameLabel, this.nameInput, presetLabel, this.presetSelect, actions, this.factoryNote, this.presetNote);
    this.controlsHost.append(header);
  }

  /**
   * What the address or local storage holds: #/gearboxes/designer/from/<page>[/<variant>] (a catalogue copy),
   * #/gearboxes/designer/engine/<engine designer's code> (the last design with that engine in its car) or
   * #/gearboxes/designer/<code>.
   */
  static designFromRoute(route: Route): GearboxDesign | null {
    const [first, ...rest] = route.path;
    if (first === 'from') {
      const record = recordById(rest.join('/'));
      return record && hasDesignCopy(record) ? designFromRecord(record) : null;
    }
    if (first === 'engine') {
      const engine = `${DESIGN_ENGINE}${rest[0] ?? ''}`;
      if (!engineSource(engine)) return null;
      return editGearboxDesign(GearboxDesignerPage.stored(route) ?? resolveGearboxDesign(DEFAULT_GEARBOX_DESIGN), { engine });
    }
    if (first) return decodeGearboxDesign(first);
    return GearboxDesignerPage.stored(route);
  }

  private static stored(route: Route): GearboxDesign | null {
    const saved = IntoCar.savedCode('gearbox', route);
    return saved ? decodeGearboxDesign(saved) : null;
  }

  /** Opens a design; without one, the starting design: the one on the page may be the car's. */
  enter(design: GearboxDesign | null): void {
    this.active = true;
    this.lastGeometry = '';
    this.lastSound = '';
    this.open(design ?? resolveGearboxDesign(DEFAULT_GEARBOX_DESIGN));
  }

  /** Another address's design, on the page already or as it opens. */
  open(design: GearboxDesign): void {
    this.setDesign(design);
    this.intoCar.enter(router.current);
  }

  leave(): void {
    this.active = false;
    this.intoCar.leave();
    window.clearTimeout(this.rebuildTimer);
    window.clearTimeout(this.soundTimer);
    window.clearTimeout(this.urlTimer);
  }

  setDesign(design: GearboxDesign): void {
    this.dropRun();
    this.before = null;
    this.controls.clearEffects();
    this.design = resolveGearboxDesign(design);
    this.intoCar.edited();
    this.recompute();
    this.nameInput.value = this.design.name;
    this.requestDraw();
    this.rebuildNow();
    this.pushSound();
    this.scheduleUrl();
  }

  private apply(patch: GearboxPatch, id: string): void {
    if (this.before?.id !== id) this.before = { id, metrics: this.metrics() };
    this.design = editGearboxDesign(this.design, patch);
    this.intoCar.edited();
    // A new name keeps the run; anything else makes it another box's.
    if (id === 'name') {
      if (this.runFor) this.runFor = this.design;
    } else this.dropRun();
    this.recompute();
    if (id !== 'name') this.controls.showEffects(id, compareGearboxMetrics(this.before.metrics, this.metrics()).slice(0, 6));
    this.requestDraw();
    this.scheduleRebuild();
    this.scheduleSound();
    this.scheduleUrl();
  }

  /** The model's own figures: a factory copy's with its record set aside. */
  private metrics(): GearboxMetric[] {
    return this.design.factory ? gearboxSnapshot(this.design) : gearboxMetrics(this.perf, this.rel);
  }

  /** A slider let go: the sound catches up at once. */
  private commit(): void {
    window.clearTimeout(this.soundTimer);
    this.pushSound();
  }

  private recompute(): void {
    this.perf = evaluateGearbox(this.design);
    this.rel = assessGearbox(this.perf);
    this.diags = diagnoseGearbox(this.design, this.perf, this.rel);
  }

  private requestDraw(): void {
    if (this.drawRequested) return;
    this.drawRequested = true;
    requestAnimationFrame(() => {
      this.drawRequested = false;
      this.factoryNote.hidden = !this.design.factory;
      // A dual-clutch copy keeps the published ratios, but not every tooth (dctDesignFromRecord).
      this.factoryNote.textContent =
        this.design.type === 'dct'
          ? t('Коробка з каталогу без змін, з її опублікованими числами. Обидва вторинні вали конструктор ставить на одній міжосьовій, тож частину зубців підібрав сам. Перша інженерна зміна вмикає розрахунок за моделлю.')
          : this.design.factory && !recordById(this.design.factory.gearbox)?.unverified.includes('teeth')
            ? t('Коробка з каталогу без змін: числа передач і зубці опубліковані, а модулі й ширини — наша реконструкція. Перша інженерна зміна вмикає розрахунок за моделлю.')
            : t('Коробка з каталогу без змін: числа передач опубліковані, а зубці, модулі й ширини — реконструкція під ці числа. Перша інженерна зміна вмикає розрахунок за моделлю.');
      this.presetNote.hidden = this.presetNoted !== this.design;
      if (document.activeElement !== this.nameInput) this.nameInput.value = this.design.name;
      this.controls.sync(this.design, this.perf);
      this.results.update(this.design, this.perf, this.rel, this.diags);
      if (this.active) this.host.heading(this.titleState());
    });
  }

  private scheduleRebuild(): void {
    window.clearTimeout(this.rebuildTimer);
    const wait = Math.max(0, REBUILD_INTERVAL_MS - (performance.now() - this.lastRebuild));
    this.rebuildTimer = window.setTimeout(() => this.rebuildNow(), wait);
  }

  private rebuildNow(): void {
    if (!this.active) return;
    this.lastRebuild = performance.now();
    const key = geometryKey(this.design);
    if (key === this.lastGeometry) return;
    this.lastGeometry = key;
    this.host.showBox(this.design);
  }

  private scheduleSound(): void {
    window.clearTimeout(this.soundTimer);
    this.soundTimer = window.setTimeout(() => this.pushSound(), SOUND_DELAY_MS);
  }

  private pushSound(): void {
    if (!this.active) return;
    const key = this.design.engine;
    if (key === this.lastSound) return;
    this.lastSound = key;
    this.host.soundEngine(this.design);
  }

  private scheduleUrl(): void {
    window.clearTimeout(this.urlTimer);
    this.urlTimer = window.setTimeout(() => {
      if (!this.active) return;
      this.intoCar.write(gearboxDesignerRoute(this.design));
    }, URL_DELAY_MS);
  }

  private pin(on: boolean): void {
    this.pinned = on ? { name: this.title, perf: this.perf, design: this.design } : null;
    this.results.setPinned(this.pinned);
    this.requestDraw();
  }

  /** The run shown belongs to a design no longer on the page: its chart, its figures and its playback go. */
  private dropRun(): void {
    if (!this.runFor) return;
    this.runFor = null;
    this.results.setRun(null, false);
    this.host.stopPlay();
  }

  /** "Drive": the whole core's run, computed after the button has shown it is busy, then played back. */
  private async drive(): Promise<void> {
    if (this.running || !fullRun(this.design)) return;
    this.running = true;
    this.host.startEngine();
    this.results.setRun(null, true);
    // Two frames, so the busy button is on screen before the run takes the main thread for a moment.
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const design = this.design;
    let run: DesignRun | null = null;
    try {
      run = designRun(design);
    } finally {
      this.running = false;
      // A run that failed, or one made for a design changed meanwhile, is not shown; the button comes back.
      if (!run || this.design !== design) this.results.setRun(null, false);
    }
    if (this.design !== design) return;
    this.runFor = design;
    this.results.setRun({ run, panel100: this.perf.zeroTo100S }, false);
    if (this.active) this.host.play(run, (time) => this.results.playhead(time));
  }
}
