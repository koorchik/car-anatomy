// The page «Inside the cylinder» (#/cylinder[/<engine id>], #/cylinder/design/<code>): one cylinder of an engine cut open, the gas and the flame of
// a computed cycle in it, and the pressure on two charts with a dot that moves with the piston. The visitor sets the spark,
// the throttle, the boost, the compression, the fuel, the mixture, the speed and the valves (a diesel's injection in their
// place), or lets a demonstration do it (demos.ts). The cycles are worked out in the idle queue (run.ts, a diesel's in
// diesel-run.ts: kind.ts is what the page needs of either), for a slider at most ten times a second. A frame only reads the
// record (moment.ts).
//
// The model on stage, the shared regions and the keys are the host's (src/ui/engines/cylinder-host.ts).

import { buildEngine } from '../../engine/kinematics.ts';
import { DESIGNER_ACTIONS } from '../../i18n/designer-actions.ts';
import { plural, t } from '../../i18n/t.ts';
import { CylinderModel, type CylinderFrame } from '../../scene/cylinder/cylinder-model.ts';
import { momentAt, newMoment, signedAngle, wrapCycle } from '../../scene/cylinder/moment.ts';
import { GAS_HEAT } from '../../scene/palette.ts';
import type { RouteTarget } from '../../shell/router.ts';
import type { Route } from '../../shell/routes.ts';
import type { FreezeOptions } from '../../shell/freeze.ts';
import type { DemoEntry, IdleQueue, TimeCapabilities, TimeControl } from '../../shell/section.ts';
import type { SoundLevel } from '../../shell/sound-level.ts';
import type { WalkLink } from '../../shell/title-block.ts';
import type { CrankDegrees, CrankRpm } from '../../shared/units.ts';
import { ActionColumn, actionColumnHtml } from '../widgets/action-column.ts';
import { cylinderArticleHtml } from './article.ts';
import { CycleChart, NEAR, WHOLE, type ChartKind, type Closeup } from './charts.ts';
import { cylinderChoice, cylinderWalk, DEFAULTS, routeOf, type Refusal } from './choice.ts';
import { Control } from './control.ts';
import { KnockSound } from './knock-sound.ts';
import type { ControlKey, CylinderKind, KindId, PageControl, PageCycle, PageDemo, PageRun, PageSetup, PageStep, Stretch } from './kind.ts';
import { kindOf, KINDS } from './kinds.ts';
import type { CylinderRun } from './run.ts';
import { ValveDial } from './valve-dial.ts';
import { angleText, bar, celsius, fmt, strokeAt } from './words.ts';
import './cylinder.css';

export interface CylinderHost {
  readonly idle: IdleQueue;
  readonly time: TimeControl;
  /** The site's one volume and mute. */
  readonly level: SoundLevel;
  /**
   * Puts this cylinder on the stage; the page's one before, on the stage or waiting off it, is disposed. `same` engine with
   * another chamber: the camera stays where the visitor has it.
   */
  show(model: CylinderModel, before: CylinderModel | null, same: boolean): void;
  /** Says over the stage why the engine asked for is not the one shown, or null. */
  refused(why: string | null): void;
  heading(title: string, sub: string, walk: { prev: WalkLink; next: WalkLink }): void;
  /** Whether the camera looks at the chamber alone. Says how it was. */
  closeUp(on: boolean): boolean;
  /** Opens another address of the page: in the history a step of its own, or in place of this one. */
  go(to: RouteTarget, inPlace: boolean): void;
}

/** 'Readable': a cycle, two turns, in this many seconds. */
export const READABLE_CYCLE_S = 6;
/** The factors of the slow-down, all slower than 'readable': from 90° a second at 3000 rpm down to 18. */
export const CYLINDER_SLOWDOWN = [0.005, 0.002, 0.001] as const;
/** A slider reruns the cycle at most this often, and a pause this long ends one move of it, ms. */
const RERUN_MS = 100;
const MOVE_ENDS_MS = 800;
/** Where the page opens: on the way up, a second before the spark. */
const OPENING_ANGLE = 610;
/** Where it stands still for a visitor who asked for less motion: the flame half across. */
const STILL_ANGLE = 8;
/** The numbers beside the picture change this often, ms. */
const NUMBERS_MS = 100;
/** These stand under the dial of the valves in the panel. */
const LIFTS: readonly ControlKey[] = ['exhaustLift', 'intakeLift'];

const WHY: Record<Refusal, () => string> = {
  rotary: () => t('Роторний двигун поршня не має, тож тут циліндр BMW M3.'),
  unknown: () => t('Такого двигуна в каталозі немає, тож тут циліндр BMW M3.'),
  unread: () => t('Не вдалося прочитати посилання на двигун із конструктора, тож тут циліндр BMW M3.'),
};

export function cylinderTime(rpm: CrankRpm | null): TimeCapabilities {
  const count = Math.round((rpm ?? 3000) / 120);
  const cycles = plural(count, { one: t('{count} цикл за секунду не роздивитися.', { count }), few: t('{count} цикли за секунду не роздивитися.', { count }), many: t('{count} циклів за секунду не роздивитися.', { count }) });
  return {
    modes: ['readable', 'slowdown'],
    unavailable: { real: cycles, slow: t('Тут повільно й так: «Наочно» показує цикл за шість секунд, а «Уповільнення» ще повільніше.') },
    slowdown: CYLINDER_SLOWDOWN,
  };
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', html = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (html) node.innerHTML = html;
  return node;
};

/** A demonstration open: its step on show, and what the page goes back to when it closes. */
interface OpenDemo {
  demo: PageDemo;
  step: number;
  extra: HTMLElement;
  /** Where the step's figures go; empty again once the visitor changes something. */
  found: HTMLElement;
  /** 'Hear the knock' beside them, for a step that has it. */
  hear: HTMLButtonElement | null;
  setup: PageSetup;
  playing: boolean;
  /** How the camera was, once a step has moved it. */
  closeUp: boolean | null;
  /** A phone's chart, and the volume chart's close look, as the visitor had them. */
  chart: ChartKind;
  look: Closeup | null;
}

/** The controls of one kind of cylinder: the panel's and a phone's dash's. */
interface ControlSet {
  panel: readonly Control[];
  phone: readonly Control[];
  /** The valves of a petrol engine; a diesel's are the factory's. */
  dial: ValveDial | null;
}

export class CylinderPage {
  /** The right panel's tabs 'Setup' and 'About the cylinder', and the dash. */
  readonly settings = el('div', 'cyl-panel');
  readonly about = el('div', 'cyl-panel cyl-article');
  readonly dash = el('div', 'cyl-dash');
  /** The page's cylinder, made with its engine and again when its chamber changes. */
  model: CylinderModel | null = null;
  /** Crank angle on show, 0 to 720. */
  angle = OPENING_ANGLE;
  run: PageRun | null = null;
  private kind: CylinderKind = KINDS.petrol;
  private readonly host: CylinderHost;
  private readonly reducedMotion: boolean;
  private engineId = '';
  private name = '';
  /** What the page cannot be without, and the work going on. */
  private preparing: Generator<void, void, void> | null = null;
  private work: Generator<void, void, void> | null = null;
  private dropWork: (() => void) | null = null;
  /** The setup the work going on is for: the run takes it up only on the way. */
  private aim: PageSetup | null = null;
  private active = false;
  private playing: boolean;
  private demo: OpenDemo | null = null;
  /** The part of the cycle the open demonstration plays, until the visitor takes the crank. */
  private stretch: Stretch | null = null;
  private lastMove = 0;
  private lastRun = 0;
  private rerun: ReturnType<typeof setTimeout> | null = null;
  private wanted: { setup: PageSetup; key: ControlKey | null; value: number; fresh: boolean } | null = null;
  private lastKey: ControlKey | null = null;
  private numbersAt = 0;
  /** Of the line in words: a second row of it takes its room from the charts, px. */
  private resultHeight = 0;
  private small = false;
  private phoneChart: ChartKind = 'angle';
  /** The volume chart's bottom close by, as the visitor or a step has it. */
  private look: Closeup | null = null;
  private readonly frameOf: CylinderFrame = { moment: newMoment(), spark: 0 as CrankDegrees, knock: null };
  private readonly charts = { volume: new CycleChart('volume'), angle: new CycleChart('angle') } as const;
  /** The angle chart shows the fire close by. */
  private near = false;
  private readonly zoom = el('button', 'btn cyl-zoom');
  private readonly holders: Record<ChartKind, HTMLElement>;
  /** Made for the first engine of its kind. */
  private readonly sets = new Map<KindId, ControlSet>();
  private readonly panelControls = el('div', 'cyl-controls');
  private readonly phoneControls = el('section', 'cyl-col cyl-spark-col');
  /** The engine last shown of each kind: where the switch goes. */
  private readonly lastOf: Record<KindId, string> = { ...DEFAULTS };
  private readonly fuels = el('div', 'segmented cyl-fuels', `<button type="button" data-kind="petrol">${t('Бензин')}</button><button type="button" data-kind="diesel">${t('Дизель')}</button>`);
  private readonly aside = el('p', 'cyl-aside');
  /** A step of the other kind's demonstration, asked for before its engine was here. */
  private waiting: (() => void) | null = null;
  private readonly loopButton = el('button', 'btn cyl-near', t('Нижня петля зблизька'));
  private readonly action: ActionColumn;
  private readonly now: Record<'angle' | 'pressure' | 'force' | 'gas', HTMLElement>;
  private readonly result: HTMLElement;
  private readonly tabs: HTMLElement;
  private readonly hear: HTMLButtonElement;
  private readonly reset: HTMLButtonElement;
  private readonly sound = new KnockSound();

  constructor(host: CylinderHost, reducedMotion: boolean) {
    this.host = host;
    this.reducedMotion = reducedMotion;
    this.playing = !reducedMotion;
    if (reducedMotion) this.angle = STILL_ANGLE;
    this.fuels.setAttribute('role', 'group');
    this.fuels.setAttribute('aria-label', t('На чому працює двигун'));
    this.fuels.addEventListener('click', (event) => {
      const kind = (event.target as HTMLElement).closest<HTMLElement>('[data-kind]')?.dataset.kind as KindId | undefined;
      if (kind && kind !== this.kind.id) this.host.go(routeOf(this.lastOf[kind]), false);
    });

    // Setup: what the visitor changes, the knock to hear, the way back, and the colours of the gas.
    this.hear = this.soundButton();
    this.reset = el('button', 'btn', DESIGNER_ACTIONS.reset());
    this.reset.type = 'button';
    this.reset.addEventListener('click', () => this.run && this.ask(this.run.factory));
    const buttons = el('div', 'cyl-buttons');
    buttons.append(this.reset, this.hear);
    this.settings.append(
      this.fuels,
      this.aside,
      el('p', 'cyl-hint', t('Змінюй що завгодно: бліда лінія на графіках показує цикл до останньої зміни.')),
      this.panelControls,
      buttons,
      el('h3', '', t('Колір газу')),
      legend(),
    );
    this.about.innerHTML = cylinderArticleHtml();

    // The dash: play, the numbers now, the two charts with one line in words under them.
    const holder = el('div', '', actionColumnHtml({
      id: 'cyl-action',
      label: this.playLabel(),
      extra: `<dl class="cyl-now"><div><dt>${t('Колінвал')}</dt><dd data-now="angle"></dd></div><div><dt>${t('Тиск')}</dt><dd data-now="pressure"></dd></div><div><dt>${t('Сила на поршень')}</dt><dd data-now="force"></dd></div><div><dt>${t('Газ')}</dt><dd data-now="gas"></dd></div></dl>`,
    }));
    const column = holder.firstElementChild as HTMLElement;
    this.action = new ActionColumn(column, { primary: () => this.toggle() });
    this.action.setLabel(this.playLabel(), this.playing);
    const cell = (name: string): HTMLElement => column.querySelector<HTMLElement>(`[data-now="${name}"]`)!;
    this.now = { angle: cell('angle'), pressure: cell('pressure'), force: cell('force'), gas: cell('gas') };
    const plots = el('section', 'cyl-col cyl-plots');
    this.tabs = el('div', 'segmented cyl-tabs', `<button type="button" data-v="angle">${t('За кутом')}</button><button type="button" data-v="volume">${t('За об’ємом')}</button><button type="button" data-v="loop">${t('Петля')}</button>`);
    this.tabs.setAttribute('role', 'group');
    this.tabs.setAttribute('aria-label', t('Графік'));
    this.tabs.addEventListener('click', (event) => {
      const kind = (event.target as HTMLElement).closest<HTMLElement>('button')?.dataset.v;
      if (kind === 'angle' || kind === 'volume') this.showChart(kind);
      // The lower loop close by is the phone's third chart: there is no room for a button on the second.
      if (kind === 'volume' || kind === 'loop') this.lookAtLoop(kind === 'loop' ? 'loop' : null);
      if (kind === 'loop') this.showChart('volume');
    });
    const row = el('div', 'cyl-charts');
    this.holders = { volume: el('div', 'cyl-chart'), angle: el('div', 'cyl-chart cyl-chart-angle') };
    this.loopButton.type = 'button';
    this.loopButton.addEventListener('click', () => this.lookAtLoop(this.look ? null : 'loop'));
    this.holders.volume.append(this.charts.volume.element, this.loopButton);
    this.holders.angle.append(this.charts.angle.element);
    this.zoom.type = 'button';
    this.zoom.addEventListener('click', () => this.lookNear(!this.near));
    this.holders.angle.append(this.zoom);
    row.append(this.holders.volume, this.holders.angle);
    this.result = el('p', 'cyl-result');
    this.result.setAttribute('role', 'status');
    this.result.textContent = t('Рахую цикл…');
    plots.append(this.tabs, row, this.result);
    // The words under the charts take a line or two, with the cycle and the font: the charts get what is left.
    new ResizeObserver(() => this.resize(this.small)).observe(row);
    this.dash.append(column, plots, this.phoneControls);
    this.scrub(this.charts.angle);
    this.lookAtLoop(null);
  }

  get rpm(): CrankRpm | null {
    return this.run?.setup.rpm ?? null;
  }

  /** The controls of the kind on show, made the first time, with the other kind's put away. */
  private get controls(): ControlSet {
    const { kind } = this;
    let set = this.sets.get(kind.id);
    if (!set) {
      const prefix = kind.id === 'petrol' ? 'cyl' : 'cyl-d';
      const make = (suffix: string, specs: readonly PageControl[]): Control[] =>
        specs.map((spec) => new Control(spec, `${prefix}-${spec.key}${suffix}`, (value) => this.pick(spec, value), () => this.ask({ ...this.asked(), spark: 'best' } as PageSetup)));
      const onDial = kind.controls.some((spec) => spec.onDial);
      set = {
        panel: make('', kind.controls.filter((spec) => !spec.onDial)),
        phone: make('-dash', kind.controls),
        dial: onDial ? new ValveDial(prefix, (spec, value) => this.pick(spec, value)) : null,
      };
      this.sets.set(kind.id, set);
    }
    return set;
  }

  private showKind(): void {
    const { panel, phone, dial } = this.controls;
    const ofValves = (c: Control): boolean => LIFTS.includes(c.spec.key);
    this.panelControls.replaceChildren(
      ...panel.filter((c) => !ofValves(c)).map((c) => c.element),
      ...(dial ? [el('h3', '', t('Коли відкрито клапани')), dial.element, ...panel.filter(ofValves).map((c) => c.element)] : []),
    );
    this.phoneControls.replaceChildren(...phone.map((c) => c.element));
    this.phoneOffer(this.kind.phone);
    this.hear.hidden = this.kind.id === 'diesel';
    // What a diesel's fuel does takes a few degrees: a line in a chart of the whole cycle.
    this.lookNear(this.kind.id === 'diesel');
    for (const button of this.fuels.querySelectorAll<HTMLElement>('[data-kind]')) button.setAttribute('aria-pressed', String(button.dataset.kind === this.kind.id));
  }

  private lookNear(near: boolean): void {
    this.near = near;
    this.charts.angle.window(near ? NEAR : WHOLE);
    this.zoom.textContent = near ? t('Увесь цикл') : t('Ближче до ВМТ');
  }

  /** Each address of the page: another engine makes another cylinder, the same one goes on. */
  enter(route: Route): void {
    this.active = true;
    const { id, name, spec, design, refused } = cylinderChoice(route);
    this.host.refused(refused ? WHY[refused]() : null);
    if (id !== this.engineId) {
      this.engineId = id;
      this.name = name;
      this.forget();
      const kind = KINDS[kindOf(spec)];
      if (kind !== this.kind || !this.run) {
        // The other kind's demonstration has nothing to show here; the shell closes its card after the address.
        if (this.demo) {
          this.lookAtLoop(this.demo.look);
          this.showChart(this.demo.chart);
          this.demo = null;
        }
        this.kind = kind;
        this.stretch = null;
        this.reveal(false);
        this.sound.stop();
        this.showKind();
      }
      this.lastOf[kind.id] = id;
      const run = kind.run(buildEngine(spec), design);
      const aside = kind.aside(run);
      this.aside.textContent = aside ?? '';
      this.aside.hidden = aside === null;
      this.run = run;
      this.aim = null;
      this.work = this.preparing = run.prepare();
      const before = this.model;
      this.model = new CylinderModel(run.own, spec.blockMaterial, this.reducedMotion, kind.id === 'diesel', run.carburettor);
      this.showCycle();
      this.host.show(this.model, before, false);
      this.settled();
      const { waiting } = this;
      this.waiting = null;
      if (waiting) waiting();
      // A demonstration open on the engine before goes on with this one.
      else if (this.demo) {
        this.demo.setup = run.factory;
        this.playStep();
      }
    } else {
      // A move of the slider that leaving cut short is forgotten: the controls go back to the cycle on show.
      this.showCycle();
      this.settled();
    }
    this.resume();
  }

  /** The page's name with the engine and what it is set to. */
  private heading(): void {
    const { run } = this;
    if (!run) return;
    const { bore, stroke } = run.own;
    const size = t('{bore} × {stroke} мм, стиснення {ratio}', { bore: fmt(bore * 1e3, 1), stroke: fmt(stroke * 1e3, 1), ratio: fmt(run.setup.compression, 1) });
    // λ never ends a line without its number.
    this.host.heading(t('Усередині циліндра'), `${this.name}: ${size}; ${this.kind.point(run)}`.replaceAll('λ ', 'λ\u00a0'), cylinderWalk(this.engineId));
  }

  leave(): void {
    this.active = false;
    this.forget();
    this.waiting = null;
    this.sound.leave();
    this.host.time.clock(null);
  }

  /**
   * The cycles still to be worked out go on, in the pieces between the frames; off the page they wait for the way back,
   * or the cylinder they end in would come onto another section's stage.
   */
  private resume(): void {
    if (!this.active || !this.work || this.dropWork) return;
    this.dropWork = this.host.idle.add(() => {
      const run = this.run!;
      const { shown, sparks } = run;
      const done = this.work!.next().done === true;
      if (done) {
        this.work = null;
        this.dropWork = null;
        this.aim = null;
      }
      // The first cycle is on show at once, the best spark's when the search is over.
      if (shown !== run.shown || sparks !== run.sparks) this.showCycle();
      if (done) this.settled();
      return done;
    });
  }

  /** Other work, for the setup `aim`, in place of what still goes on; what the page cannot be without comes first. */
  private start(aim: PageSetup, work: Generator<void, void, void>, then: () => void = () => {}): void {
    const first = this.run!.factoryWork === null ? this.preparing : null;
    this.dropWork?.();
    this.dropWork = null;
    this.aim = aim;
    this.work = (function* () {
      if (first) yield* first;
      yield* work;
      then();
    })();
    this.resume();
  }

  /** A change is over: what is too slow or too loud to follow a slider. */
  private settled(): void {
    this.heading();
    this.host.time.refresh();
  }

  private forget(): void {
    this.dropWork?.();
    this.dropWork = null;
    if (this.rerun !== null) clearTimeout(this.rerun);
    this.rerun = null;
    this.wanted = null;
  }

  /** The setup with what the page has been set to and the run has not taken up yet: another change counts from it. */
  private asked(): PageSetup {
    return this.wanted?.setup ?? this.aim ?? this.run!.setup;
  }

  private pick(spec: PageControl, value: number): void {
    if (this.run) this.ask(spec.with(this.asked(), value, this.run), spec.key, value);
  }

  /** The visitor changed the setup: the cycle follows outside the frame, at most every RERUN_MS. */
  private ask(setup: PageSetup, key: ControlKey | null = null, value = 0): void {
    const { run, demo } = this;
    if (!run) return;
    const now = performance.now();
    // One pull of a slider is one change, however many cycles it takes; a button or another slider begins the next.
    const fresh = key === null || key !== this.lastKey || now - this.lastMove > MOVE_ENDS_MS || (this.wanted?.fresh ?? false);
    this.lastMove = now;
    this.lastKey = key;
    this.wanted = { setup, key, value, fresh };
    // The step's figures are of its own setup.
    if (demo) {
      demo.found.textContent = '';
      demo.hear?.remove();
      demo.hear = null;
    }
    this.showControls();
    this.rerun ??= setTimeout(() => {
      this.rerun = null;
      const { wanted } = this;
      this.wanted = null;
      if (!wanted || this.run !== run) return;
      this.lastRun = performance.now();
      this.start(wanted.setup, run.change(wanted.setup, wanted.fresh));
    }, Math.max(0, this.lastRun + RERUN_MS - now));
  }

  /** The page's demonstrations for the shell's menu and card. */
  demos(): DemoEntry[] {
    const kinds = [KINDS.petrol, KINDS.diesel];
    return kinds.flatMap((kind) => kind.demos.map((demo) => ({ kind, demo }))).map(({ kind, demo }) => ({
      id: demo.id,
      title: demo.title,
      // Every step reads its line on the chart, which stands in the dash.
      steps: demo.steps.map(({ title, text }) => ({ title, text, dash: true })),
      run: (step, extra) => {
        const { run } = this;
        if (!run) return;
        if (kind !== this.kind) {
          // The step is played once the engine of its kind is on the page, in place of this address: Back skips it.
          const entry = this.demos().find((d) => d.id === demo.id)!;
          this.waiting = () => entry.run(step, extra);
          this.host.go(routeOf(this.lastOf[kind.id], { demo: demo.id }), true);
          return;
        }
        const open = this.demo;
        this.demo = {
          demo, step, extra, found: el('p', 'cyl-found'), hear: null,
          setup: open?.setup ?? this.asked(),
          playing: open?.playing ?? this.playing,
          closeUp: open?.closeUp ?? null,
          chart: open?.chart ?? this.phoneChart,
          look: open ? open.look : this.look,
        };
        this.playStep();
      },
      close: () => this.closeDemo(),
    }));
  }

  /** Its card, on a phone a sheet over the stage, is open. */
  get inDemo(): boolean {
    return this.demo !== null;
  }

  /** Sets the page to the open step and plays its part of the cycle from the start. */
  private playStep(): void {
    const { demo: open } = this;
    const run = this.run!;
    if (!open) return;
    const step = open.demo.steps[open.step]!;
    this.sound.stop();
    this.forgetMove();
    open.found.textContent = t('Рахую цикл…');
    const row = el('div', 'cyl-extra');
    row.append(open.found);
    open.extra.replaceChildren(row);
    this.phoneOffer(open.demo.controls);
    // Both cycles are asked for once the run knows the factory's: some steps count from its best spark.
    const wanted = (): PageSetup => ({ ...run.factory, ...step.setup(run) });
    const work = function* (page: CylinderPage): Generator<void, void, void> {
      if (step.finds) yield* step.finds(run);
      const against = step.against?.(run) ?? null;
      page.aim = wanted();
      yield* run.compare(page.aim, against && { ...run.factory, ...against });
    };
    this.start(wanted(), work(this), () => {
      // A percent sign never starts a line.
      open.found.textContent = step.found(run, run.shown!, run.before).replaceAll(' %', '\u00a0%');
      if (step.heard && run.shown!.knock) row.append((open.hear = this.soundButton()));
      // A stretch that follows the cycle knows its ends only now; the crank goes on from where it is, or from the start.
      if (step.along && this.stretch) {
        this.stretch = step.along(run);
        const at = signedAngle(this.angle);
        if (at < this.stretch.from || at > this.stretch.to) this.angle = wrapCycle(this.stretch.from);
      }
      if (this.reducedMotion) this.angle = wrapCycle(this.still(step));
      this.numbersAt = 0;
    });
    if (step.closeUp !== undefined) {
      const was = this.host.closeUp(step.closeUp);
      open.closeUp ??= was;
    }
    this.stretch = step.along?.(run) ?? step.stretch!;
    this.lookAtLoop(step.look ?? null);
    // A phone has room for one chart: the one the step speaks of.
    this.showChart(step.look || step.byVolume ? 'volume' : open.chart);
    this.reveal(step.draws ?? false);
    if (this.near && (this.stretch.from < NEAR[0] || this.stretch.to > NEAR[1])) this.lookNear(false);
    else if (this.kind.id === 'diesel' && !step.draws) this.lookNear(true);
    this.angle = wrapCycle(this.stretch.from);
    this.setPlaying(!this.reducedMotion);
  }

  /** The angle that says the most of a step to a visitor who asked for less motion. */
  private still(step: PageStep): number {
    const run = this.run!;
    if (step.still) return step.still(run);
    const stretch = this.stretch!;
    if (!stretch.loop) return stretch.to;
    if (stretch.still !== undefined) return stretch.still;
    const { record, knock } = run.shown!;
    return knock ? knock.angle + 4 : record.sums.peakAngle;
  }

  private closeDemo(): void {
    const { demo } = this;
    if (!demo) return;
    this.demo = null;
    this.stretch = null;
    this.sound.stop();
    this.reveal(false);
    this.phoneOffer(this.kind.phone);
    this.lookAtLoop(demo.look);
    this.showChart(demo.chart);
    this.setPlaying(demo.playing);
    if (demo.closeUp !== null) this.host.closeUp(demo.closeUp);
    this.forgetMove();
    const run = this.run!;
    this.start(demo.setup, run.compare(demo.setup, null));
  }

  private forgetMove(): void {
    if (this.rerun !== null) clearTimeout(this.rerun);
    this.rerun = null;
    this.wanted = null;
    this.lastKey = null;
  }

  private reveal(byDot: boolean): void {
    this.charts.volume.reveal(byDot);
    this.charts.angle.reveal(byDot);
  }

  /** Of a phone's controls only these, the first on top. */
  private phoneOffer(keys: readonly ControlKey[]): void {
    for (const { element, spec } of this.controls.phone) {
      const at = keys.indexOf(spec.key);
      element.hidden = at < 0;
      element.style.order = String(at);
    }
  }

  /** The bottom of the volume chart close by, with the line under the charts speaking of it, or all of the chart. */
  private lookAtLoop(look: Closeup | null): void {
    this.look = look;
    this.loopButton.setAttribute('aria-pressed', String(look !== null));
    this.charts.volume.closeup(look);
    if (this.run) this.showResult(this.run.shown);
    this.showTabs();
  }

  private soundButton(): HTMLButtonElement {
    const button = el('button', 'btn cyl-hear', t('Почути стук'));
    button.type = 'button';
    button.addEventListener('click', () => {
      const shown = this.run?.shown;
      if (!shown?.knock) return;
      // Asked for by hand, so a mute from another page gives way, as at the other buttons that turn a sound on.
      const { level } = this.host;
      level.setMuted(false);
      this.sound.play(shown.knock, shown.setup.rpm, level.volume);
    });
    return button;
  }

  private showControls(): void {
    const run = this.run!;
    const { wanted } = this;
    for (const control of [...this.controls.panel, ...this.controls.phone]) {
      control.set(run, wanted && wanted.key === control.spec.key ? wanted.value : null);
    }
    this.controls.dial?.set(run as CylinderRun, wanted);
    this.reset.disabled = run.isFactory;
  }

  /** What stands still until the cycle changes: the curves, the chamber, the controls, the words. */
  private showCycle(): void {
    const run = this.run!;
    const { shown, before } = run;
    const model = this.model!;
    const cycle = shown ? { shown, before } : null;
    this.charts.volume.set(cycle);
    this.charts.angle.set(cycle);
    this.showControls();
    this.showResult(shown);
    // The roof comes down on the piston with more compression: another chamber is another model.
    if (shown && shown.record.cylinder.compression !== model.cylinder.compression) {
      this.model = new CylinderModel(shown.record.cylinder, run.engine.spec.blockMaterial, this.reducedMotion, this.kind.id === 'diesel', run.carburettor);
      this.model.setCycle(shown.record, run.hole);
      this.host.show(this.model, model, true);
    } else if (shown) model.setCycle(shown.record, run.hole);
    this.numbersAt = 0;
  }

  private showResult(shown: PageCycle | null): void {
    this.hear.disabled = !shown?.knock;
    this.result.replaceChildren(
      ...this.kind.result(this.run!, this.small, this.look !== null).map(({ text, bad }) => {
        const part = el('span', bad ? 'cyl-result-bad' : '');
        part.textContent = `${text} `;
        return part;
      }),
    );
    if (this.result.offsetHeight !== this.resultHeight) this.resize(this.small);
  }

  private playLabel(): string {
    return this.playing ? t('Пауза') : t('Крутити далі');
  }

  private setPlaying(playing: boolean): void {
    this.playing = playing;
    this.action.setLabel(this.playLabel(), playing);
  }

  toggle(): void {
    // Past the end of a step the crank goes on through the whole cycle.
    if (!this.playing && this.stretch && !this.stretch.loop && signedAngle(this.angle) >= this.stretch.to) this.freeCrank();
    this.setPlaying(!this.playing);
  }

  /** The crank is the visitor's again, whatever a step was playing. */
  private freeCrank(): void {
    this.stretch = null;
    this.reveal(false);
  }

  /** Stands at an angle, for a look at one moment. */
  private standAt(angle: number): void {
    if (this.playing) this.toggle();
    this.freeCrank();
    this.angle = wrapCycle(angle);
    this.numbersAt = 0;
  }

  /** The page's keys: play or pause, and a step of one degree. */
  key(event: KeyboardEvent): boolean {
    if (!this.active) return false;
    if (event.code === 'Space') {
      if (!event.repeat) this.toggle();
      return true;
    }
    const by = event.code === 'Comma' ? -1 : event.code === 'Period' ? 1 : 0;
    if (by === 0) return false;
    this.standAt(Math.round(this.angle) + by);
    return true;
  }

  /** A pointer on the angle chart moves the crank there; a finger only taps, so that the dash still scrolls under it. */
  private scrub(chart: CycleChart): void {
    const { element } = chart;
    const go = (event: PointerEvent): void => this.standAt(chart.angleAt(event.clientX - element.getBoundingClientRect().left));
    element.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'touch' || event.button !== 0) return;
      element.setPointerCapture(event.pointerId);
      go(event);
    });
    element.addEventListener('pointermove', (event) => {
      if (element.hasPointerCapture(event.pointerId) && event.pointerType !== 'touch') go(event);
    });
    element.addEventListener('click', (event) => {
      if ((event as PointerEvent).pointerType === 'touch') go(event as PointerEvent);
    });
  }

  private showChart(kind: ChartKind): void {
    this.phoneChart = kind;
    this.resize(this.small);
  }

  /** The dash has its place: the charts take theirs. On a phone there is room for one of them. */
  resize(small: boolean): void {
    if (this.small !== small) {
      this.small = small;
      if (this.run) this.showResult(this.run.shown);
    }
    this.resultHeight = this.result.offsetHeight;
    // On a phone it would hide the curve; there the chart looks where the cycle on show is.
    this.zoom.hidden = small;
    for (const kind of ['volume', 'angle'] as const) this.holders[kind].hidden = small && kind !== this.phoneChart;
    this.showTabs();
    for (const kind of ['volume', 'angle'] as const) {
      const holder = this.holders[kind];
      if (!holder.hidden) this.charts[kind].resize(holder.clientWidth, holder.clientHeight);
    }
  }

  /** Which of a phone's charts is on show. */
  private showTabs(): void {
    for (const button of this.tabs.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.v === (this.phoneChart === 'volume' && this.look ? 'loop' : this.phoneChart)));
  }

  /** The crank by so many degrees, within the stretch a step plays. */
  private turn(by: number): void {
    const { stretch } = this;
    if (!stretch) {
      this.angle = wrapCycle(this.angle + by);
      return;
    }
    // Counted from the stretch's start, so that one over the overlap passes the end of the cycle.
    const at = wrapCycle(this.angle - stretch.from) + by;
    if (at < stretch.to - stretch.from) this.angle = wrapCycle(stretch.from + at);
    else if (stretch.loop) this.angle = wrapCycle(stretch.from);
    else {
      this.angle = wrapCycle(stretch.to);
      this.setPlaying(false);
    }
  }

  frame(dt: number, frozen: FreezeOptions | null): void {
    const { run, model, host } = this;
    if (!run || !model) return;
    const { shown } = run;
    const rpm = shown?.setup.rpm ?? run.setup.rpm;
    if (frozen) this.angle = wrapCycle(frozen.theta);
    else if (this.playing) this.turn((host.time.mode === 'slowdown' ? rpm * 6 * host.time.factor : (720 / READABLE_CYCLE_S) * (this.stretch?.pace ?? 1)) * dt);
    host.time.clock(this.angle / (rpm * 6));
    if (!shown) {
      model.idle(this.angle as CrankDegrees);
      return;
    }
    const m = momentAt(shown.record, this.angle, this.frameOf.moment);
    this.frameOf.spark = shown.record.operating.spark;
    this.frameOf.knock = shown.knock;
    model.update(this.frameOf);
    if (!this.holders.volume.hidden) this.charts.volume.draw(m);
    if (!this.holders.angle.hidden) this.charts.angle.draw(m);
    this.controls.dial?.turn(m.angle);
    const now = performance.now();
    if (now - this.numbersAt < NUMBERS_MS) return;
    this.numbersAt = now;
    const put = (cell: HTMLElement, text: string): void => {
      if (cell.textContent !== text) cell.textContent = text;
    };
    put(this.now.angle, `${angleText(m.angle)}, ${strokeAt(m.angle).toLocaleLowerCase()}`);
    put(this.now.pressure, bar(m.pressure, 1));
    put(this.now.force, t('{n} кН', { n: fmt(m.force / 1e3, 1) }));
    const burning = (m.flameRadius > 0 && m.burnt < 0.99) || (m.fire > 0 && m.fire < 0.99);
    const words = m.fire > 0 ? t('{fresh}, у вогні {burnt}', { fresh: celsius(m.freshTemperature), burnt: celsius(m.burntTemperature) }) : t('{fresh}, за полум’ям {burnt}', { fresh: celsius(m.freshTemperature), burnt: celsius(m.burntTemperature) });
    put(this.now.gas, burning ? words : celsius(m.flameRadius > 0 || m.fire > 0 ? m.burntTemperature : m.freshTemperature));
  }
}

/** The ramp of the gas's colours with its temperatures, °C. */
function legend(): HTMLElement {
  const from = GAS_HEAT[0]![0];
  const to = GAS_HEAT[GAS_HEAT.length - 1]![0];
  const at = (kelvin: number): string => `${(((kelvin - from) / (to - from)) * 100).toFixed(1)}%`;
  const root = el('div', 'cyl-legend');
  const ramp = el('i');
  ramp.style.background = `linear-gradient(90deg, ${GAS_HEAT.map(([kelvin, color]) => `${color} ${at(kelvin)}`).join(', ')})`;
  const marks = el('div', 'cyl-legend-marks');
  for (const c of [50, 600, 1200, 1800, 2300]) {
    const mark = el('span');
    mark.textContent = c === 2300 ? celsius(c + 273.15) : fmt(c);
    mark.style.left = at(c + 273.15);
    marks.append(mark);
  }
  root.append(ramp, marks);
  return root;
}
