// Keeps the design, the model's numbers, the 3D engine and the sound in step as controls move.
// Each runs at its own pace: numbers on every input, geometry a few times a second, sound after a pause.

import { synthConfig } from '../../audio/synth-config.ts';
import { decodeDesign, encodeDesign } from '../../designer/codec.ts';
import { adjustedKeys, resolveDesign } from '../../designer/constraints.ts';
import { DEFAULT_DESIGN, displacementL, isRotary, type Design, type DesignPatch } from '../../designer/design.ts';
import type { FuelId } from '../../designer/fuels.ts';
import { trimSteps } from '../../designer/loudness.ts';
import { evaluate, type Performance } from '../../designer/physics.ts';
import { CATALOGUE_CHOICES, designFromSpec, editDesign, ODD_PRESETS, randomDesign } from '../../designer/presets.ts';
import { designToSpec } from '../../designer/to-spec.ts';
import { engineById } from '../../data/engines.ts';
import { buildEngine, type Engine } from '../../engine/kinematics.ts';
import { liveTiming, type ValveState } from '../../engine/valve-control.ts';
import { assessReliability, restartOutlook, speedFailure, wearNow, type LimitItem, type Reliability } from '../../designer/reliability.ts';
import { compareMetrics, snapshot, type Metric } from '../../designer/sensitivity.ts';
import { DESIGNER_ACTIONS } from '../../i18n/designer-actions.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { CrankRpm } from '../../shared/units.ts';
import { DesignAddress } from '../widgets/design-address.ts';
import { router, type RouteTarget } from '../../shell/router.ts';
import type { Route } from '../../shell/routes.ts';
import type { StatusCard } from '../../shell/section.ts';
import { keptFeatures } from '../engines/routes.ts';
import { IntoCar } from '../widgets/into-car.ts';
import { probesFor } from './probes.ts';
import { DesignerControls } from './controls.ts';
import { DesignerResults } from './results.ts';

const REBUILD_INTERVAL_MS = 130;
const SOUND_DELAY_MS = 240;
const TRIM_DELAY_MS = 700;

/** The designer's address for a design: #/designer/<code>, with no keys of its own; the router keeps the context. */
export const designerRoute = (design: Design): RouteTarget<'engines'> => ({ section: 'engines', page: 'designer', path: [encodeDesign(design)], query: {} });

/** The address the designer writes after a change: its design, with the dyno and the layers the page shows kept. */
export const designerAddress = (design: Design, current: Route): RouteTarget<'engines'> => ({ ...designerRoute(design), query: keptFeatures(current) });

export interface DesignerHost {
  /** Rebuild the 3D model and everything drawn from the engine's geometry. */
  showEngine(engine: Engine): void;
  /** A new engine with the same geometry: what is drawn over the model may still change, like the force arrows. */
  sameShape(engine: Engine): void;
  /** Hand the engine to the sound thread. */
  soundEngine(engine: Engine, perf: Performance): void;
  setTrim(trim: number): void;
  /** Stop the engine, it just broke. */
  wreck(): void;
  /** Name and summary shown above the model. */
  heading(): void;
  /** A figure points at one of its causes: the panel of parameters comes out, if it is closed. */
  showParams(): void;
  /** Rev limit and zones for the tachometer. */
  zones(safe: number, failure: number, cut: number): void;
  /** Condition of the engine: share left, what's suffering now, how badly (0 to 1). */
  health(share: number, suffering: string | null, distress: number): void;
  /** The model should show this part as broken, or nothing when null. */
  showFailure(part: string | null): void;
  /** The status card that asks about changes the car has not got (into-car.ts). */
  carCard(): StatusCard;
}

const CHARGER_WORDS: Record<Design['charger'], string> = {
  none: t('атмосферний'),
  turbo: t('турбо'),
  twinturbo: t('дві турбіни'),
  quadturbo: t('чотири турбіни'),
  roots: t('нагнітач Roots'),
  centrifugal: t('відцентровий нагнітач'),
};

// Written out rather than lower-cased from the fuel's name, which would spoil "E85" and "RON" in English.
const FUEL_WORDS: Record<FuelId, string> = {
  ai92: t('бензин а-92'),
  ai95: t('бензин а-95'),
  ai98: t('бензин а-98'),
  race: t('гоночний бензин'),
  e85: t('етанол e85'),
  methanol: t('метанол'),
  diesel: t('дизель'),
};

const summaryOf = (d: Design): string => {
  const litres = displacementL(d).toLocaleString(numberLocale, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  const parts = [isRotary(d) ? t('{litres} л, {count} секц.', { litres, count: d.cylinders }) : t('{litres} л', { litres }), FUEL_WORDS[d.fuel], CHARGER_WORDS[d.charger]];
  return parts.join(', ');
};

/** The parts of the valve gear that are drawn: not the schedule, which only moves them. */
const drawnValves = (v: Engine['spec']['vvt']): unknown =>
  v && [v.phaser, v.switching && [v.switching.cams, v.switching.kind, v.switching.low, v.switching.lowShare], v.lift?.kind, v.deactivation && [v.deactivation.kind, v.deactivation.sets]];

/** Everything about the spec that changes what the 3D model looks like. */
const geometryKey = (engine: Engine): string => {
  const s = engine.spec;
  return JSON.stringify([s.layout, s.bore, s.stroke, s.rodRatio, s.compression, s.firingOrder, s.firingIntervals, s.valvetrain, s.valvesPerCyl, s.aspiration, s.valves, s.timing, s.blockMaterial, s.exhaust.groups, s.coverColor, s.tuning?.flywheelKg, s.tuning?.balanceShafts, s.tuning?.counterweightMm, drawnValves(s.vvt)]);
};

export class DesignerPage {
  readonly results = new DesignerResults();
  readonly controlsHost = document.createElement('div');
  private readonly controls: DesignerControls;
  private readonly host: DesignerHost;
  private readonly nameInput = document.createElement('input');
  private readonly presetSelect = document.createElement('select');
  private readonly copyButton = document.createElement('button');
  private readonly factoryNote = document.createElement('p');
  private design: Design = resolveDesign({ ...DEFAULT_DESIGN, throws: [] });
  private perf: Performance = evaluate(this.design);
  private reliability: Reliability = assessReliability(this.design, this.perf);
  private condition = 1;
  /** State before the control being moved was touched, to show what moving it did. */
  private before: { key: string; metrics: Metric[] } | null = null;
  private engine: Engine = buildEngine(designToSpec(this.design, this.perf));
  private lastGeometry = '';
  private lastSound = '';
  private lastRebuild = 0;
  private rebuildTimer = 0;
  private soundTimer = 0;
  private trimTimer = 0;
  /** The loudness the engine plays at: the factory's, then the last one measured. */
  private trim: number | undefined;
  /** The address with the design's code, and the design kept for the next visit. */
  private readonly address = new DesignAddress(router, {
    target: () => designerAddress(this.design, router.current),
    keep: () => this.intoCar.keep(),
  });
  private drawRequested = false;
  private active = false;
  private broken = false;
  /** 'Put in the car' and the way back to the car builder. */
  readonly intoCar = new IntoCar({
    kind: 'engine',
    card: () => this.host.carCard(),
    code: () => encodeDesign(this.design),
    unit: () => ({ engine: this.design }),
    settle: () => this.address.commit(),
  });

  constructor(host: DesignerHost) {
    this.host = host;
    this.controls = new DesignerControls(
      (patch) => this.apply(patch),
      () => this.commit(),
    );
    this.results.connect(probesFor, (key) => {
      this.host.showParams();
      this.controls.focusParam(key);
    });
    this.buildHeader();
    this.controlsHost.append(this.controls.root);
  }

  get current(): Design {
    return this.design;
  }

  get performance(): Performance {
    return this.perf;
  }

  get strength(): Reliability {
    return this.reliability;
  }

  get title(): string {
    return this.design.name;
  }

  get summary(): string {
    return summaryOf(this.design);
  }

  private buildHeader(): void {
    const header = document.createElement('div');
    header.className = 'designer-header';

    const nameLabel = document.createElement('label');
    nameLabel.className = 'param-label';
    nameLabel.htmlFor = 'design-name';
    nameLabel.textContent = t('Назва');
    this.nameInput.id = 'design-name';
    this.nameInput.className = 'param-text';
    this.nameInput.maxLength = 80;
    this.nameInput.addEventListener('input', () => this.apply({ name: this.nameInput.value || t('Мій двигун') }));

    const presetLabel = document.createElement('label');
    presetLabel.className = 'param-label';
    presetLabel.htmlFor = 'design-preset';
    presetLabel.textContent = DESIGNER_ACTIONS.startFrom();
    this.presetSelect.id = 'design-preset';
    this.presetSelect.className = 'param-select';
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = t('Обери заготовку');
    const odd = document.createElement('optgroup');
    odd.label = t('Дивні двигуни');
    for (const preset of ODD_PRESETS) {
      const option = document.createElement('option');
      option.value = `odd:${preset.id}`;
      option.textContent = preset.name;
      odd.append(option);
    }
    const real = document.createElement('optgroup');
    real.label = t('Справжні двигуни');
    for (const item of CATALOGUE_CHOICES) {
      const option = document.createElement('option');
      option.value = `real:${item.id}`;
      option.textContent = item.name;
      real.append(option);
    }
    this.presetSelect.append(placeholder, odd, real);
    this.presetSelect.addEventListener('change', () => {
      this.loadPreset(this.presetSelect.value);
      this.presetSelect.value = '';
    });

    const actions = document.createElement('div');
    actions.className = 'designer-actions';
    const random = document.createElement('button');
    random.type = 'button';
    random.className = 'btn';
    random.textContent = DESIGNER_ACTIONS.random();
    random.addEventListener('click', () => this.setDesign(randomDesign()));
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'btn';
    reset.textContent = DESIGNER_ACTIONS.reset();
    reset.addEventListener('click', () => this.setDesign(resolveDesign({ ...DEFAULT_DESIGN, throws: [] })));
    this.copyButton.type = 'button';
    this.copyButton.className = 'btn';
    this.copyButton.textContent = DESIGNER_ACTIONS.copyLink();
    this.copyButton.addEventListener('click', () => void this.copyLink());
    // The gearbox designer takes this engine as its car's (stage K10): #/gearboxes/designer/engine/<code>.
    const gearbox = document.createElement('button');
    gearbox.type = 'button';
    gearbox.className = 'btn';
    gearbox.textContent = t('Підібрати коробку');
    gearbox.addEventListener('click', () => {
      this.address.commit();
      router.push({ section: 'gearboxes', page: 'designer', path: ['engine', encodeDesign(this.design)], query: {} });
    });
    actions.append(random, reset, this.copyButton, gearbox);

    this.factoryNote.className = 'factory-note';
    this.factoryNote.textContent = t('Двигун із каталогу без змін: той самий механізм, звук і поведінка, що на його сторінці. Перша зміна вмикає розрахунок за моделлю.');

    header.append(nameLabel, this.nameInput, presetLabel, this.presetSelect, actions, this.factoryNote);
    this.controlsHost.append(header);
  }

  private loadPreset(value: string): void {
    const [kind, id] = value.split(':');
    if (kind === 'odd') {
      const preset = ODD_PRESETS.find((p) => p.id === id);
      if (preset) this.setDesign(preset.design());
    } else if (kind === 'real' && id) {
      const spec = engineById(id);
      if (spec) this.setDesign(designFromSpec(spec));
    }
  }

  private async copyLink(): Promise<void> {
    const target = designerRoute(this.design);
    try {
      await navigator.clipboard.writeText(router.shareUrl(target));
      this.copyButton.textContent = DESIGNER_ACTIONS.linkCopied();
    } catch {
      // Without clipboard access the address bar holds the link, as it would be shared: without the visitor's context.
      router.replaceShared(target);
      this.copyButton.textContent = DESIGNER_ACTIONS.copyFromBar();
    }
    window.setTimeout(() => {
      this.copyButton.textContent = DESIGNER_ACTIONS.copyLink();
    }, 2200);
  }

  /** Reads what the designer's address or local storage holds: #/designer/from/<engine> or #/designer/<code>. */
  static designFromRoute(route: Route): Design | null {
    const [first, ...rest] = route.path;
    if (first === 'from') {
      const spec = engineById(rest.join('/'));
      return spec ? designFromSpec(spec) : null;
    }
    if (first) return decodeDesign(first);
    const saved = IntoCar.savedCode('engine', route);
    return saved ? decodeDesign(saved) : null;
  }

  /** Opens a design; without one, the starting design: the one on the page may be the car's. */
  enter(design: Design | null): void {
    this.active = true;
    this.lastGeometry = '';
    this.lastSound = '';
    this.setDesign(design ?? resolveDesign({ ...DEFAULT_DESIGN, throws: [] }));
    this.intoCar.enter(router.current);
  }

  leave(): void {
    this.active = false;
    this.intoCar.leave();
    window.clearTimeout(this.rebuildTimer);
    window.clearTimeout(this.soundTimer);
    window.clearTimeout(this.trimTimer);
    this.address.leave();
    // The rattle of a worn engine belongs to this design: the next page's engine is on the same synth.
    this.host.health(this.condition, null, 0);
  }

  setDesign(design: Design): void {
    this.repair();
    this.before = null;
    this.controls.clearEffects();
    this.design = resolveDesign(design);
    this.intoCar.edited();
    this.recompute();
    this.nameInput.value = this.design.name;
    this.requestDraw();
    this.rebuildNow();
    this.pushSound();
    // Another design altogether: its loudness has nothing to do with the last one's, so it is measured at once.
    this.scheduleTrim(0);
    this.address.schedule();
  }

  private apply(patch: DesignPatch): void {
    const wanted = { ...this.design, ...patch } as Design;
    const key = Object.keys(patch)[0] ?? '';
    // A run of changes to one control counts from where that control started.
    if (this.before?.key !== key) this.before = { key, metrics: snapshot(this.design) };
    const resolved = editDesign(this.design, patch);
    const moved = adjustedKeys(wanted, resolved).filter((k) => !(k in patch));
    this.design = resolved;
    // The first engineering change renames a catalogue engine (changedName).
    if (key !== 'name') this.nameInput.value = resolved.name;
    this.repair();
    this.intoCar.edited();
    this.recompute();
    if (key !== 'name') this.controls.showEffects(key, compareMetrics(this.before.metrics, snapshot(this.design)).slice(0, 6));
    if (moved.length) this.controls.flash(moved);
    this.requestDraw();
    this.scheduleRebuild();
    this.scheduleSound();
    this.scheduleTrim();
    this.address.schedule();
  }

  /** Called when a slider is let go: the sound can catch up right away. */
  private commit(): void {
    window.clearTimeout(this.soundTimer);
    this.pushSound();
  }

  private recompute(): void {
    this.perf = evaluate(this.design);
    this.reliability = assessReliability(this.design, this.perf);
    const spec = designToSpec(this.design, this.perf);
    // The model's own spec has no loudness. Until the new one is measured the engine keeps the last one: a change of
    // the design moves the level by little, while the synth's default would make every edit a jump of the volume.
    if (this.design.factory) this.trim = this.design.factory.trim;
    else spec.tuning = { ...spec.tuning, trim: this.trim };
    this.engine = buildEngine(spec);
  }

  private requestDraw(): void {
    if (this.drawRequested) return;
    this.drawRequested = true;
    requestAnimationFrame(() => {
      this.drawRequested = false;
      this.factoryNote.hidden = !this.design.factory;
      this.controls.sync(this.design, this.perf, this.reliability);
      this.results.update(this.design, this.perf, this.reliability);
      if (this.active) {
        this.host.heading();
        this.host.zones(this.reliability.safeRpm, this.reliability.failureRpm, this.design.rpmLimit);
      }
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
    // The systems layers draw the spec's hardware too, so a new fuel system or cooling rebuilds the model.
    const hw = this.engine.spec.systems;
    const key = geometryKey(this.engine) + JSON.stringify(hw ? [hw.fuelSystem, hw.cooling, hw.oilCooler, hw.pistonJets, hw.sparkPlugs, hw.ignition, hw.glowPlugs, hw.oilPump, hw.oilFilter] : null);
    if (key === this.lastGeometry) {
      this.host.sameShape(this.engine);
      return;
    }
    this.lastGeometry = key;
    this.host.showEngine(this.engine);
  }

  private scheduleSound(): void {
    window.clearTimeout(this.soundTimer);
    this.soundTimer = window.setTimeout(() => this.pushSound(), SOUND_DELAY_MS);
  }

  private pushSound(): void {
    if (!this.active) return;
    const config = { ...synthConfig(this.engine, 1) };
    const key = JSON.stringify(config);
    if (key === this.lastSound) return;
    this.lastSound = key;
    this.host.soundEngine(this.engine, this.perf);
  }

  private scheduleTrim(delay = TRIM_DELAY_MS): void {
    window.clearTimeout(this.trimTimer);
    // Factory figures already carry the catalogue's measured level.
    if (this.design.factory) return;
    this.trimTimer = window.setTimeout(() => {
      const steps = trimSteps(this.engine.spec);
      const step = (): void => {
        if (!this.active) return;
        const { done, value } = steps.next();
        if (done) this.host.setTrim((this.trim = value));
        else this.trimTimer = window.setTimeout(step);
      };
      step();
    }, delay);
  }

  /** A rebuilt or repaired engine is as good as new. */
  repair(): void {
    this.broken = false;
    this.condition = 1;
    this.failedItem = null;
    this.host.showFailure(null);
    this.host.health(1, null, 0);
  }

  private failedItem: LimitItem | null = null;

  /** Called every frame while the page is shown. */
  frame(rpm: number, running: boolean, throttle: number, dt: number, valves?: ValveState): void {
    this.results.setMarker(rpm);
    const spec = this.engine.spec;
    this.controls.liveValves(running && valves && spec.timing ? liveTiming(spec.timing, spec.vvt, valves) : null, spec.valves?.lift ?? 10);
    if (!running || this.broken) {
      if (!this.broken) this.host.health(this.condition, null, 0);
      return;
    }
    const wear = wearNow(this.reliability, rpm as CrankRpm, throttle);
    this.condition = Math.max(0, this.condition - wear.rate * dt);
    const overSpeed = rpm > this.reliability.failureRpm;
    if (overSpeed || this.condition <= 0) {
      this.broken = true;
      this.condition = 0;
      this.failedItem = overSpeed ? speedFailure(this.reliability) : (wear.worst ?? this.reliability.worst);
      this.host.health(0, null, 0);
      this.host.showFailure(this.failedItem.part);
      this.host.wreck();
      return;
    }
    this.host.health(this.condition, wear.worst?.name ?? null, Math.min(1, wear.rate * 12));
  }

  /** Between enter() and leave(): the page is shown and its timers run. */
  get isActive(): boolean {
    return this.active;
  }

  get isBroken(): boolean {
    return this.broken;
  }

  /** Short sentence for the banner shown when the engine has just destroyed itself. */
  get wreckMessage(): string {
    const item = this.failedItem ?? this.reliability.worst;
    const values = { failure: item.failure, fix: item.fix };
    const perf = evaluate({ ...this.design, factory: null });
    switch (restartOutlook(this.reliability, perf.idleRpm, this.design.rpmLimit)) {
      case 'idle':
        return t('{failure} {fix} З такою конфігурацією двигун не витримує навіть холостого ходу, тож запуск зламає його знову.', values);
      case 'throttle':
        return t('{failure} {fix} Запуск полагодить двигун, але з такою конфігурацією він зламається знову, щойно дати повний газ.', values);
      case 'revs':
        return t('{failure} {fix} Запуск полагодить двигун, але відсічка стоїть вище, ніж він витримує, тож на повному газу він зламається знову.', values);
      case 'fine':
        return t('{failure} {fix} Запуск полагодить двигун.', values);
    }
  }
}
