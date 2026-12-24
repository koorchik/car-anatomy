// The drivetrains section (`#/drivetrains`, stage V5a): who pulls away first. The same car of the site stands in four
// lanes with front, rear, a fixed-split and the ideal all-wheel drive, and the race plays the launch each one's tyres
// and the engine's power allow (src/drive-layout/launch-bound.ts), worked out ahead. Every change of the panel works it
// out again and starts it over; the slow motion only plays it slower.
//
// That launch is there at once and stands on the line. Meanwhile the worker drives the same four cars on the whole
// chassis, the gears and the slip with them (K2, stage V5c); once all are here the race runs on them, and the figures and
// the chart with it. The bound stays in the chart as a thin line, and it is what races when a full run cannot be had.
//
// The lane with the car's own axles carries the site's one 0–100 of this car, the gearbox section's run; the others say
// only how much sooner or later than it they are. The race is a 2D picture: the 3D stage stands empty under it.

import { LAYOUT_CARS, layoutLabel, layoutOfCar, factorySplitOf } from '../../data/drive-layouts.ts';
import { LAUNCH_LANES, type LaunchLane } from '../../drive-layout/launch-bound.ts';
import type { LaunchNumber, LaunchSetup } from '../../drive-layout/launch-car.ts';
import type { RaceRuns } from '../../drive-layout/launch-replay.ts';
import { t } from '../../i18n/t.ts';
import { leftLabel } from '../../shell/panels.ts';
import { phoneLayout } from '../../shell/phone.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import { formatRoute, parseRoute } from '../../shell/routes.ts';
import type { PanelSizes, Route, Section, SectionContext, TimeCapabilities, TitleState, Viewport } from '../../shell/section.ts';
import { shoeOf, type Shoe } from '../../tyres/shoes.ts';
import { ROAD_SURFACE_IDS, type RoadSurfaceId } from '../../vehicle/surface.ts';
import { ActionColumn } from '../widgets/action-column.ts';
import { dashHeight } from '../widgets/dash-size.ts';
import { shoeName, shoeNote, tyresHref } from '../widgets/shoe.ts';
import { AccelChart } from './accel-chart.ts';
import { articleHtml } from './article.ts';
import { compareModes } from './compare-modes.ts';
import { cgHeightNote, frontShareNote } from './figure-notes.ts';
import { fourOrWinter, type FourOrWinter, type WinterRoad } from './four-or-winter.ts';
import { fourOrWinterText } from './four-or-winter-text.ts';
import { boundRuns, boundStandsIn, k2RaceRequests, k2RaceRuns } from './k2-race.ts';
import { k2Runs } from './k2-runner.ts';
import { DRIVETRAIN_KEY_CONTEXTS, drivetrainKeys } from './keys.ts';
import { dashHtml, raceHtml, resultsHtml, settingsHtml } from './markup.ts';
import { layoutChips } from './layout-cars.ts';
import { makerTimeText } from './maker-time.ts';
import { layoutHref, layoutOpen } from './pages.ts';
import { COMPARE_CARS, compareCarOf, raceOf, type Race } from './race.ts';
import { RaceView, type LaneWords } from './race-view.ts';
import { layoutShort } from './short-names.ts';
import { siteTimes } from './site-time.ts';
import { brokenOff, deltaText, esc, laneName, limitWord, num, ownShortText, pct, signedGap, splitLabel, surfaceName, TIE_S, weightPct } from './words.ts';
import './lanes.css';
import './drivetrains.css';

const BODY_CLASS = 'section-drivetrains';
const PANEL_CLOSED = 'panel-closed';
/** The cars stand on the line this long before they go, s. */
const LEAD_S = 0.8;
/** A lane that never gets over the strip does not hold the race up longer than this, s. */
const LONGEST_S = 60;
/** The full runs wait this long after a figure of the panel moved, s: a slider being dragged asks for one race, not for thirty. */
const SETTLE_MS = 350;
/** The two crossovers of an all-wheel drive this near each other read as one, km/h. */
const CLOSE_KMH = 10;
/** The least window for both side panels beside the lanes, px, as on the gearbox pages. */
const BOTH_PANELS = 1200;
const NUMBERS: readonly LaunchNumber[] = ['cgHeightM', 'frontShare', 'splitFront', 'massKg'];

export class DrivetrainsSection implements Section {
  readonly id = 'drivetrains' as const;
  readonly solidLabel = t('Ціле авто');
  private ctx!: SectionContext;
  private carId = '';
  /** What the visitor moved off the car's own figures. */
  private change: Partial<LaunchSetup> = {};
  private race!: Race;
  /** The launches played: the bound's at once, the whole car's when they are here. */
  private runs!: RaceRuns;
  /** The whole car's runs still to come, of how many; null when they are here, 'failed' when they will not be. */
  private coming: { done: number; of: number } | 'failed' | null = null;
  /** Counts the races asked for: the answers to an earlier one come too late. */
  private asked = 0;
  private askTimer: ReturnType<typeof setTimeout> | undefined;
  private clock = -LEAD_S;
  private playing = false;
  /** The section is on the page: between its enter() and leave(). */
  private present = false;
  /** The page's 0–100 of the car shown; undefined until the worker has it. */
  private siteS: number | null | undefined;
  private view!: RaceView;
  private chart!: AccelChart;
  private action!: ActionColumn;
  private words!: Record<LaunchLane, LaneWords>;
  private borrowed: Array<() => void> = [];
  private dirty = true;
  /** The title carries the button for the left panel. */
  private figuresShown = false;
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    const { slots } = ctx;
    slots.status.add(raceHtml());
    slots.panel.add(settingsHtml());
    slots.results.add(resultsHtml());
    slots.dash.add(dashHtml());
    this.el('dl-about').innerHTML = articleHtml();
    this.view = new RaceView(this.el<HTMLCanvasElement>('dl-canvas'));
    this.chart = new AccelChart(this.el<HTMLCanvasElement>('dl-chart'));
    this.action = new ActionColumn(this.el('dl-action'), { primary: () => this.start() });
    this.el('dl-pause').addEventListener('click', () => this.pause());
    this.el<HTMLSelectElement>('dl-car').addEventListener('change', (event) => {
      const here = ctx.router.current;
      ctx.router.push({ ...here, query: { ...here.query, c: (event.target as HTMLSelectElement).value } });
    });
    onSegment(this.el('dl-surface'), (value) => this.edit({ surface: value as RoadSurfaceId }));
    this.el<HTMLSelectElement>('dl-tyre').addEventListener('change', (event) => this.edit({ tyre: shoeOf((event.target as HTMLSelectElement).value) }));
    // Either car of the summer and winter table is raced on its own tyres, all four drives of it.
    for (const side of ['four', 'two'] as const) {
      this.el(`dl-shod-${side}`).addEventListener('click', () => {
        const { surface, [side]: car } = this.shod;
        this.edit({ surface, tyre: car.tyre });
      });
    }
    for (const key of NUMBERS) this.el<HTMLInputElement>(`dl-${key}`).addEventListener('input', (event) => this.edit({ [key]: Number((event.target as HTMLInputElement).value) }));
    this.el('dl-factory').addEventListener('click', () => {
      this.change = {};
      this.writeRoad();
      this.recompute();
    });
    ctx.keys.bind('drivetrains', drivetrainKeys({ toggle: () => this.pause() }));
    ctx.view.onChange(() => (this.dirty = true));
    ctx.time.onChange(() => (this.dirty = true));
    // The race takes the room the title, the tool row and the panels leave: it follows that room, not only the shell's
    // own relayouts.
    new ResizeObserver(() => {
      this.view.resize();
      this.dirty = true;
    }).observe(this.el('dl-canvas'));
    new ResizeObserver(() => {
      this.chart.resize();
      this.dirty = true;
    }).observe(this.el('dl-chart'));
  }

  enter(route: Route, _from: Route | null): void {
    // Coming from another section or the home page the shell gives that address as `from`: what the page takes of the
    // shell's shared places is taken again after every leave(), not on the first enter alone.
    const arriving = !this.present;
    if (arriving) this.takePlaces();
    const car = compareCarOf(route.query);
    const asked = route.query.g as RoadSurfaceId | undefined;
    const surface = asked !== undefined && ROAD_SURFACE_IDS.includes(asked) ? asked : 'dry';
    const tyre = shoeOf(route.query.t);
    if (car !== this.carId) {
      this.carId = car;
      this.change = { ...(surface === 'dry' ? {} : { surface }), ...(tyre === 'weather' ? {} : { tyre }) };
      this.siteS = undefined;
      this.recompute();
      void siteTimes.get(car).then(
        (seconds) => this.setSiteTime(car, seconds),
        () => this.setSiteTime(car, null),
      );
    } else if (surface !== (this.change.surface ?? 'dry') || tyre !== this.tyre) {
      this.edit({ surface, tyre });
    } else if (arriving) {
      // The runs the page left without, or that failed, are asked for again: those worked out by then are kept.
      if (!this.runs.full) {
        this.askFull(0);
        this.writeModel();
      }
      this.start(!this.reducedMotion && !this.waiting);
    }
    this.showTitle();
  }

  leave(): void {
    this.present = false;
    this.playing = false;
    // Another page's race drops the lanes still queued for this one: that is no failure of theirs, and a race asked for
    // late must not drop that page's.
    this.asked++;
    clearTimeout(this.askTimer);
    this.ctx.time.clock(null);
    this.ctx.keys.use([]);
    for (const giveBack of this.borrowed.reverse()) giveBack();
    this.borrowed = [];
  }

  layout({ width, small }: Viewport): PanelSizes {
    // Both panels at once leave a narrow desktop's lanes no room, whichever way it came to that: the window made
    // narrower, or the right panel opened again beside the left one. The left one gives way.
    const { panels } = this.ctx;
    if (!small && width < BOTH_PANELS && panels.isOpen('left') && panels.isOpen('right')) panels.setOpen('left', false);
    return { right: 380, left: 320, dash: dashHeight(168, small), rightLabel: t('Про привід') };
  }

  laidOut(): void {
    this.view.resize();
    this.chart.resize();
    this.dirty = true;
    // The first layout comes before the first race.
    if (this.carId && this.figuresShown !== this.wantsFigures()) this.showTitle();
  }

  time(): TimeCapabilities {
    return {
      modes: ['real', 'slowdown'],
      slowdown: [0.5, 0.25, 0.1],
      unavailable: {
        slow: t('Тут їде все авто, а не один двигун: сповільнює його «Уповільнення»'),
        readable: t('Тут немає валів, які треба сповільнювати окремо: для розгону є «Уповільнення»'),
      },
    };
  }

  frame(dt: number): void {
    if (this.playing) {
      this.clock += dt * this.ctx.time.factor;
      const end = Math.min(LONGEST_S, this.runs.lastS) + 0.2;
      if (this.clock >= end) {
        this.clock = end;
        this.playing = false;
        this.syncAction();
      }
      this.dirty = true;
    }
    if (!this.dirty) return;
    this.dirty = false;
    this.draw();
  }

  // ---- The race

  /** From the line again. */
  private start(play = true): void {
    this.clock = -LEAD_S;
    this.playing = play;
    this.dirty = true;
    this.syncAction();
  }

  private pause(): void {
    if (!this.playing && this.finished) this.start();
    else this.playing = !this.playing;
    this.syncAction();
  }

  private get finished(): boolean {
    return this.clock >= Math.min(LONGEST_S, this.runs.lastS);
  }

  private syncAction(): void {
    const pause = this.el('dl-pause');
    // On the line and not going is waiting for the button, not a pause.
    const paused = !this.playing && !this.finished && this.clock > -LEAD_S;
    pause.setAttribute('aria-pressed', String(paused));
    this.action.setStatus(paused ? t('Пауза') : !this.playing && this.finished ? this.winnerLine() : '');
  }

  private winnerLine(): string {
    const best = this.runs.runs.reduce((a, b) => ((b.to100MS ?? Infinity) < (a.to100MS ?? Infinity) ? b : a));
    return t('Перший на 100 м: {lane}', { lane: laneName(best.lane, this.race.setup.splitFront).toLowerCase() });
  }

  /** One of the panel's figures moved: the race is another one, from the line. */
  private edit(change: Partial<LaunchSetup>): void {
    this.change = { ...this.change, ...change };
    // The address first: the neighbours the title block draws keep the road from it.
    if (change.surface || change.tyre) this.writeRoad();
    this.recompute();
  }

  private get tyre(): Shoe {
    return this.change.tyre ?? 'weather';
  }

  /** The road and the tyres into the address: a plain one is dry and shod for the weather. */
  private writeRoad(): void {
    const { g: _g, t: _t, ...query } = this.ctx.router.current.query;
    const { surface = 'dry' } = this.change;
    this.ctx.router.replace({ query: { ...query, ...(surface === 'dry' ? {} : { g: surface }), ...(this.tyre === 'weather' ? {} : { t: this.tyre }) } });
  }

  /** The two cars of the summer and winter table, on the road shown when it is ice and on snow otherwise. */
  private get shod(): FourOrWinter {
    const road: WinterRoad = this.race.setup.surface === 'ice' ? 'ice' : 'snow';
    return fourOrWinter(this.carId, road);
  }

  private recompute(): void {
    const sameCar = this.race?.record.id === this.carId;
    this.race = raceOf(this.carId, this.change);
    this.runs = boundRuns(this.race);
    this.askFull(sameCar ? SETTLE_MS : 0);
    this.writeWords();
    this.writePanel();
    this.writeResults();
    this.writeModel();
    this.showTitle();
    // The cars wait on the line for their full runs: a race broken off half way to start over would say nothing.
    this.start(false);
  }

  /** The whole car's runs are on their way. */
  private get waiting(): boolean {
    return this.coming !== null && this.coming !== 'failed';
  }

  /** The full runs will say something else than the bound does: until they are here the page says that it is working. */
  private get pending(): boolean {
    return this.waiting && !boundStandsIn(this.race);
  }

  /** Asks for the whole car's runs of this race, and starts the race on them when the last one is here. */
  private askFull(delayMs: number): void {
    const { race } = this;
    const asked = ++this.asked;
    const requests = k2RaceRequests(race);
    this.coming = { done: 0, of: requests.length };
    clearTimeout(this.askTimer);
    const arrive = (full: RaceRuns | null): void => {
      if (asked !== this.asked) return;
      const { playing } = this;
      this.coming = full ? null : 'failed';
      if (full) {
        this.runs = full;
        this.writeWords();
        this.writeResults();
      }
      this.writeModel();
      // On snow and ice the bound's figures stood back for the full run's: without it they are all there is.
      if (!full && !boundStandsIn(race)) {
        this.writeWords();
        this.writeResults();
      }
      // With reduced motion nothing moves by itself: the cars wait on the line for the button.
      if (full || !playing) this.start(this.present && (playing || !this.reducedMotion));
    };
    this.askTimer = setTimeout(() => {
      k2Runs
        .race(requests, (done) => {
          // One lane failed the race: the others still coming in do not make it wait again.
          if (asked !== this.asked || this.coming === 'failed') return;
          this.coming = { done, of: requests.length };
          this.writeModel();
        })
        .then(
          (records) => arrive(k2RaceRuns(race, records)),
          () => arrive(null),
        );
    }, delayMs);
  }

  /** The line under the lanes: which model drives them, and why without a sound. */
  private writeModel(): void {
    const { coming, runs } = this;
    const { standInChassis } = LAYOUT_CARS[this.carId]!;
    const words =
      coming === 'failed'
        ? t('Повна модель не порахувалася: їде спрощена, без коробки й перемикань.')
        : coming
          ? this.pending
            ? t('Рахую заїзд повної моделі: {n} з {of}. Спрощена не знає, як шини ковзають на слизькому, тож різниць поки немає.', { n: coming.done, of: coming.of })
            : t('Рахую заїзд повної моделі: {n} з {of}. Поки що цифри спрощеної, без перемикань.', { n: coming.done, of: coming.of })
          : `${t('Їде повна модель: коробка, зчеплення, підвіска, ковзання шин. Без звуку: сповільнений запис мав би чужий тон.')}${standInChassis ? ` ${t('Своєї підвіски цього авто на сайті ще немає, тут типова.')}` : ''}${brokenOff(runs).map((s) => ` ${s}`).join('')}`;
    const el = this.el('dl-model');
    if (el.textContent !== words) el.textContent = words;
    el.classList.toggle('is-coming', this.waiting);
    this.el('dl-race').setAttribute('aria-busy', String(this.waiting));
    this.el('dl-chart-title').textContent = runs.full ? t('Прискорення в заїзді, тонкі лінії й риски — межа') : t('Прискорення на межі шин і потужності');
    this.el('dl-chart').setAttribute(
      'aria-label',
      runs.full
        ? t('Прискорення чотирьох приводів у заїзді залежно від швидкості, з провалами на перемиканнях. Тонкі лінії — межа шин і потужності за замкненою формулою, риски — швидкості, на яких її дає вже потужність.')
        : t('Прискорення чотирьох приводів залежно від швидкості: рівна ділянка тримається на шинах, спадна на потужності'),
    );
  }

  private setSiteTime(car: string, seconds: number | null): void {
    if (car !== this.carId) return;
    this.siteS = seconds;
    this.writeWords();
    this.writeResults();
    this.dirty = true;
  }

  // ---- What the page says

  private get asMade(): boolean {
    return this.unchanged(NUMBERS);
  }

  private unchanged(keys: readonly LaunchNumber[]): boolean {
    const { setup, factory } = this.race;
    return setup.surface === factory.surface && setup.tyre === factory.tyre && keys.every((key) => setup[key] === factory[key]);
  }

  /** Whose figure the site's 0–100 is, when the lanes run on another road or with another car; empty when it is this one. */
  private siteCar(): string {
    // The split of the all-wheel lane is not a figure of a car with one driven axle.
    if (this.unchanged(NUMBERS.filter((key) => key !== 'splitFront' || this.race.own === 'split'))) return '';
    return this.race.setup.surface === 'dry' ? t('модель, як із заводу') : t('на сухому');
  }

  private deltaNote(i: number): string {
    if (this.pending) return t('рахую…');
    const { full, runs, deltaS } = this.runs;
    if (runs[i]!.overturned) return t('перекинулось назад');
    if (runs[i]!.spun) return t('розвернуло на розгоні');
    if (runs[i]!.to100KmhS === null) return full ? t('до 100 за час заїзду не дійшло') : t('до 100 не дійде: опір більший за тягу');
    if (deltaS[i] === null) return full ? t('до 100 дійшло, а свій привід за час заїзду ні') : t('до 100 дійде, а свій привід на цій дорозі ні');
    const d = this.delta(i);
    return full ? t('0–100: {d} проти свого приводу, модель: те саме авто з іншим приводом', { d }) : t('0–100: {d} проти свого приводу на цій дорозі, модель без перемикань', { d });
  }

  /** The difference of a lane from the car's own drive, or in a word why there is none: short enough for a phone's lane. */
  private delta(i: number): string {
    return this.pending ? t('рахую…') : deltaText(this.runs, i);
  }

  private writeWords(): void {
    const { race } = this;
    // The gearbox section shows a car with one driven axle its 0–100; an all-wheel drive's run is shown only here.
    const boxed = race.own !== 'split';
    const site = this.siteS === undefined ? t('рахую…') : this.siteS === null ? '—' : t('{s} с', { s: num(this.siteS, 1) });
    this.words = Object.fromEntries(
      race.lanes.map((lane, i): [LaunchLane, LaneWords] => {
        const name = laneName(lane.lane, race.setup.splitFront);
        if (lane.lane === race.own) {
          const when = this.siteCar();
          const run = boxed ? t('0–100 за {s}, як у розділі коробок', { s: site }) : t('0–100 за {s}, повний заїзд із коробкою', { s: site });
          return [lane.lane, { name, note: when ? t('{run} ({when})', { run, when }) : run, short: site, under: when || (boxed ? t('модель коробок') : t('модель')) }];
        }
        return [lane.lane, { name, note: this.deltaNote(i), short: this.delta(i), under: t('модель') }];
      }),
    ) as Record<LaunchLane, LaneWords>;
    this.el('dl-canvas').setAttribute(
      'aria-label',
      t('Чотири доріжки згори: те саме авто з різним приводом рушає з місця. {lanes}', { lanes: race.lanes.map((l) => `${this.words[l.lane].name}: ${t('{g} g', { g: num(l.limitG, 2) })}`).join('; ') }),
    );
  }

  private writePanel(): void {
    const { race } = this;
    const { setup, factory, record } = race;
    const layout = layoutOfCar(this.carId)!;
    this.el<HTMLSelectElement>('dl-car').value = this.carId;
    this.el('dl-car-note').textContent = t('{layout}. {hp} к.с., у кожній доріжці ті самі.', { layout: layoutLabel(layout.id), hp: num(layout.powerHp) });
    setSegment(this.el('dl-surface'), setup.surface);
    this.el<HTMLSelectElement>('dl-tyre').value = this.tyre;
    this.el('dl-tyre-note').textContent = shoeNote(this.tyre, setup.surface);
    const about = tyresHref(this.tyre, setup.surface, this.carId);
    const link = this.el<HTMLAnchorElement>('dl-tyre-link');
    link.hidden = about === null;
    if (about) link.href = about;
    const put = (key: LaunchNumber, text: string, note: string): void => {
      const input = this.el<HTMLInputElement>(`dl-${key}`);
      // A slider being dragged keeps the visitor's own value.
      if (document.activeElement !== input || Number(input.value) !== setup[key]) input.value = String(setup[key]);
      input.setAttribute('aria-valuetext', text);
      this.el(`dl-${key}-value`).textContent = text;
      this.el(`dl-${key}-note`).textContent = note;
    };
    put(
      'cgHeightM',
      t('{h} м', { h: num(setup.cgHeightM, 2) }),
      cgHeightNote(record, setup.cgHeightM, factory.cgHeightM),
    );
    put(
      'frontShare',
      t('{n} %', { n: weightPct(setup.frontShare) }),
      frontShareNote(record, setup.frontShare, factory.frontShare),
    );
    const split = factorySplitOf(this.carId);
    put(
      'splitFront',
      splitLabel(setup.splitFront),
      `${t('Риска: найкращий поділ для цих умов, {split}.', { split: splitLabel(race.idealShare) })} ${split === null ? t('Повного приводу в цього авто немає: цей поділ лише для порівняння.') : t('Заводський міжосьовий ділить {split}.', { split: splitLabel(split) })}`,
    );
    this.el('dl-split-mark').style.setProperty('--at', String(race.idealShare));
    put('massKg', t('{n} кг', { n: num(setup.massKg) }), setup.massKg !== factory.massKg ? t('у цього авто {n} кг', { n: num(factory.massKg) }) : '');
    this.el<HTMLButtonElement>('dl-factory').disabled = this.asMade;
  }

  private writeResults(): void {
    const { race } = this;
    this.writeShod();
    race.lanes.forEach((lane, i) => {
      const row = this.ctx.slots.root.querySelector<HTMLElement>(`#dl-results tr[data-lane="${lane.lane}"]`)!;
      const own = lane.lane === race.own;
      const name = this.words[lane.lane].name;
      row.classList.toggle('own', own);
      const put = (cell: string, text: string): void => {
        row.querySelector(`[data-cell="${cell}"]`)!.textContent = text;
      };
      put('name', name);
      put('by', t('впирається: {what}', { what: limitWord(lane.by) }));
      put('limit', t('{g} g', { g: num(lane.limitG, 2) }));
      put('time', own ? this.words[lane.lane].short : this.delta(i));
      put('when', own ? this.siteCar() : '');
      this.ctx.slots.root.querySelector(`#dl-now tr[data-lane="${lane.lane}"] [data-cell="name"]`)!.textContent = name;
    });
    const lines = [race.own === 'split' ? t('Власний привід авто виділено, його час дає повний заїзд моделі з коробкою й перемиканнями.') : t('Власний привід авто виділено, його час той самий, що в розділі коробок.')];
    if (this.siteCar()) {
      const at = LAUNCH_LANES.indexOf(race.own);
      const ownDelta = this.runs.deltaS[at];
      lines.push(t('Це час моделі з заводськими налаштуваннями на сухому, а різниці пораховано для вибраних умов.'));
      if (race.lanes[at]!.trace.toSpeedS === null) lines.push(t('На цій дорозі власний привід до 100 не дійде: опір більший за тягу.'));
      else lines.push(ownShortText(this.runs, at));
      if (!this.pending && ownDelta && Math.abs(ownDelta) >= TIE_S) lines.push(t('З таким поділом 0–100 власного приводу змінюється на {d} с.', { d: signedGap(ownDelta) }));
    }
    lines.splice(1, 0, makerTimeText(race.record, this.siteS));
    if (!this.pending) {
      lines.push(
        this.runs.full
          ? t('Решта — модель: те саме авто з іншим приводом, без ваги зайвої осі й валів. «Повний ідеальний» — повний із заблокованим міжосьовим: на прямій поділ сам іде за навантаженням. Стовпчик «Межа» дає замкнена формула.')
          : t('Решта — модель: те саме авто з іншим приводом, межа зчеплення без перемикань. «Повний ідеальний» — межа замкненої формули для заблокованого міжосьового.'),
      );
    }
    this.el('dl-time-note').textContent = lines.filter(Boolean).join(' ');
    this.el('dl-ideal').textContent = splitLabel(race.idealShare);
    const split = race.lanes[LAUNCH_LANES.indexOf('split')]!;
    const ideal = race.lanes[LAUNCH_LANES.indexOf('ideal')]!;
    const lost = 1 - split.limitG / ideal.limitG;
    this.el('dl-ideal-note').textContent =
      lost < 0.01
        ? t('{split} майже збігається з ним: втрати зчеплення немає.', { split: splitLabel(race.setup.splitFront) })
        : t('Повний {split} втрачає {n} % зчеплення: одна вісь уже на межі, а друга ще має запас.', { split: splitLabel(race.setup.splitFront), n: pct(lost) });
    // Past the car's own top speed the crossover never comes: the tyres stay the limit at any speed.
    const top = race.record.published.vmaxKmh;
    const speed = (kmh: number): string => (kmh > top ? t('не буває') : t('{v} км/год', { v: num(kmh) }));
    this.el('dl-v-awd').textContent = speed(race.vAwdKmh);
    this.el('dl-v-own').textContent = speed(race.vOwnKmh);
    this.el('dl-v-note').textContent =
      race.vOwnKmh > top
        ? t('На такій дорозі потужності вистачає, щоб зривати шини до найвищої швидкості авто, тож перевага повного не зникає.')
        : race.own !== 'split'
          ? t('Далі повний і свій привід обмежує потужність, і вони прискорюються однаково. Доріжка, чиї шини тримають ще менше, наздоганяє їхнє прискорення пізніше.')
          : race.vOwnKmh - race.vAwdKmh < CLOSE_KMH
            ? t('Це авто вже повнопривідне, тож обидві швидкості близькі.')
            : t('Це авто вже повнопривідне, але його поділ тут далекий від найкращого, тож ідеальний веде довше.');
  }

  /** Four driven wheels on summer tyres against two on winter ones. */
  private writeShod(): void {
    const { shod } = this;
    this.el('dl-shod-road').textContent = shod.surface === 'snow' ? t('На снігу') : t('На льоду');
    for (const side of ['four', 'two'] as const) {
      const car = shod[side];
      this.el(`dl-shod-${side}`).textContent = t('{drive}: {tyres}', { drive: laneName(car.lane, 1), tyres: shoeName(car.tyre).toLowerCase() });
      this.el(`dl-shod-${side}-chip`).setAttribute('data-lane', car.lane);
      this.el(`dl-shod-${side}-pull`).textContent = t('{g} g', { g: num(car.pullG, 2) });
      this.el(`dl-shod-${side}-bend`).textContent = t('{g} g', { g: num(car.bendG, 2) });
    }
    this.el('dl-shod-note').innerHTML = fourOrWinterText(shod, this.carId);
  }

  private showTitle(): void {
    const { record, setup } = this.race;
    const layout = layoutOfCar(this.carId)!.id;
    this.figuresShown = this.wantsFigures();
    const title = t('Передній, задній чи повний: хто рушить першим');
    this.ctx.title.set({
      title,
      sub: `${esc(record.name)} · ${esc(surfaceName(setup.surface).toLowerCase())}${this.tyre === 'weather' ? '' : ` · ${esc(t('шини: {name}', { name: shoeName(this.tyre).toLowerCase() }))}`}`,
      modes: compareModes('compare'),
      actions: [
        ...(this.figuresShown ? [{ key: 'dl-figures', label: leftLabel(), run: () => this.toggleFigures() }] : []),
        ...(layoutOpen(layout) ? [{ key: 'dl-layout', label: t('Його привід у 3D'), run: () => this.ctx.router.push(parseRoute(layoutHref(layout))) }] : []),
        ...layoutChips((href) => this.ctx.router.push(parseRoute(href))),
      ],
      walk: this.walk(),
    });
    document.title = t('{title}. Анатомія авто', { title });
  }

  /** ← → go through the cars raced here, on the same road and tyres; the catalogue's own items lead to the layouts' pages. */
  private walk(): NonNullable<TitleState['walk']> {
    const { g, t: tyre } = this.ctx.router.current.query;
    const at = COMPARE_CARS.indexOf(this.carId);
    const link = (step: number) => {
      const car = COMPARE_CARS[(at + step + COMPARE_CARS.length) % COMPARE_CARS.length]!;
      return { href: formatRoute({ section: 'drivetrains', page: 'compare', path: [], query: { c: car, ...(g ? { g } : {}), ...(tyre ? { t: tyre } : {}) } }), title: layoutLabel(layoutOfCar(car)!.id), short: layoutShort(layoutOfCar(car)!.id) };
    };
    return { prev: link(-1), next: link(1) };
  }

  /** A narrow desktop has room for one side panel: the left one waits behind a button of the title. A phone has it in the top bar. */
  private wantsFigures(): boolean {
    return !phoneLayout() && (window.innerWidth < BOTH_PANELS || !this.ctx.panels.isOpen('left'));
  }

  private toggleFigures(): void {
    const { panels } = this.ctx;
    const open = !panels.isOpen('left');
    panels.setOpen('left', open);
    if (open && window.innerWidth < BOTH_PANELS) panels.setOpen('right', false);
    panels.relayout();
  }

  private draw(): void {
    const { race } = this;
    this.view.draw(race, { t: this.clock, words: this.words, view: this.ctx.view.mode, runs: this.runs });
    this.chart.draw(race, this.view.moments, this.runs, this.clock);
    const lead = Math.max(...this.view.moments.map((m) => m.x));
    race.lanes.forEach((lane, i) => {
      const m = this.view.moments[i]!;
      const row = this.ctx.slots.root.querySelector<HTMLElement>(`#dl-now tr[data-lane="${lane.lane}"]`)!;
      const put = (cell: string, text: string): void => {
        const el = row.querySelector(`[data-cell="${cell}"]`)!;
        if (el.textContent !== text) el.textContent = text;
      };
      put('v', num(3.6 * m.v));
      put('gap', lead - m.x < 0.05 ? '' : t('−{m} м', { m: num(lead - m.x, 1) }));
    });
    const scale = t('стрілка завдовжки з базу: {n} кН', { n: num(this.view.arrowScaleN(race) / 1000, 1) });
    const scaleEl = this.el('dl-scale');
    if (scaleEl.textContent !== scale) scaleEl.textContent = scale;
    this.ctx.time.clock(Math.max(0, this.clock));
  }

  // ---- The shell's shared places

  private takePlaces(): void {
    this.present = true;
    const { slots, audio, keys, panels } = this.ctx;
    audio.suspend();
    const small = phoneLayout();
    const results = slots.results.parent;
    const body = document.body;
    this.borrowed = [
      this.borrow(() => results.hidden, (v) => (results.hidden = v), false),
      // The body's classes are another section's modes but for the shell's own.
      this.borrow(() => body.className, (v) => (body.className = v), [BODY_CLASS, ...(body.classList.contains(PANEL_CLOSED) ? [PANEL_CLOSED] : [])].join(' ')),
    ];
    slots.partCard.hidden = true;
    keys.use(DRIVETRAIN_KEY_CONTEXTS);
    panels.frame({ kind: 'catalogue', settings: true, left: true, first: 'settings' });
    panels.setOpen('right', !small);
    panels.setOpen('left', !small && window.innerWidth >= BOTH_PANELS);
    this.ctx.time.refresh();
    panels.relayout();
  }

  /** Puts `value` in a shared place and gives back what was there on leaving. */
  private borrow<T>(get: () => T, set: (v: T) => void, value: T): () => void {
    const before = get();
    set(value);
    return () => set(before);
  }

  private el<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.ctx.slots.root.querySelector<T>(`#${id}`)!;
  }
}
