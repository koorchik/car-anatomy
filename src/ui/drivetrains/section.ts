// The drivetrains section (`#/drivetrains`, stage V5a): who pulls away first. The same car of the site stands in four
// lanes with front, rear, a fixed-split and the ideal all-wheel drive, and the race plays the launch each one's tyres
// and the engine's power allow (src/drive-layout/launch-bound.ts), worked out ahead. Every change of the panel works it
// out again and starts it over; the slow motion only plays it slower.
//
// The lane with the car's own axles carries the site's one 0–100 of this car, the gearbox section's run; the others say
// only how much sooner or later than it they are. The race is a 2D picture: the 3D stage stands empty under it.

import { layoutLabel, layoutOfCar, factorySplitOf } from '../../data/drive-layouts.ts';
import { LAUNCH_LANES, type LaunchLane } from '../../drive-layout/launch-bound.ts';
import type { LaunchNumber, LaunchSetup } from '../../drive-layout/launch-car.ts';
import { t } from '../../i18n/t.ts';
import { leftLabel } from '../../shell/panels.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import { formatRoute, parseRoute } from '../../shell/routes.ts';
import type { PanelSizes, Route, Section, SectionContext, TimeCapabilities, TitleState, Viewport } from '../../shell/section.ts';
import { SURFACE_IDS, type SurfaceId } from '../../vehicle/surface.ts';
import { ActionColumn } from '../widgets/action-column.ts';
import { dashHeight } from '../widgets/dash-size.ts';
import { AccelChart } from './accel-chart.ts';
import { articleHtml } from './article.ts';
import { compareModes } from './compare-modes.ts';
import { cgHeightNote, frontShareNote } from './figure-notes.ts';
import { DRIVETRAIN_KEY_CONTEXTS, drivetrainKeys } from './keys.ts';
import { dashHtml, raceHtml, resultsHtml, settingsHtml } from './markup.ts';
import { layoutChips } from './layout-cars.ts';
import { layoutHref, layoutOpen } from './pages.ts';
import { COMPARE_CARS, compareCarOf, raceOf, type LaneResult, type Race } from './race.ts';
import { RaceView, type LaneWords } from './race-view.ts';
import { SiteTimes } from './site-time.ts';
import { esc, laneName, limitWord, num, pct, signedGap, splitLabel, surfaceName, TIE_S, weightPct } from './words.ts';
import './drivetrains.css';

const BODY_CLASS = 'section-drivetrains';
const PANEL_CLOSED = 'panel-closed';
const PHONE = 860;
/** The cars stand on the line this long before they go, s. */
const LEAD_S = 0.8;
/** A lane that never gets over the strip does not hold the race up longer than this, s. */
const LONGEST_S = 60;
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
  private clock = -LEAD_S;
  private playing = false;
  /** The section is on the page: between its enter() and leave(). */
  private present = false;
  /** The page's 0–100 of the car shown; undefined until the worker has it. */
  private siteS: number | null | undefined;
  private readonly times = new SiteTimes();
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
    onSegment(this.el('dl-surface'), (value) => this.edit({ surface: value as SurfaceId }));
    for (const key of NUMBERS) this.el<HTMLInputElement>(`dl-${key}`).addEventListener('input', (event) => this.edit({ [key]: Number((event.target as HTMLInputElement).value) }));
    this.el('dl-factory').addEventListener('click', () => {
      this.change = {};
      this.writeSurface('dry');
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
    const asked = route.query.g as SurfaceId | undefined;
    const surface = asked !== undefined && SURFACE_IDS.includes(asked) ? asked : 'dry';
    const was = this.change.surface ?? 'dry';
    if (car !== this.carId) {
      this.carId = car;
      this.change = surface === 'dry' ? {} : { surface };
      this.siteS = undefined;
      this.recompute();
      void this.times.get(car).then(
        (seconds) => this.setSiteTime(car, seconds),
        () => this.setSiteTime(car, null),
      );
    } else if (surface !== was) {
      this.edit({ surface });
    } else if (arriving) this.start(!this.reducedMotion);
    this.showTitle();
  }

  leave(): void {
    this.present = false;
    this.playing = false;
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
    return { right: 380, left: 320, dash: this.dashPx(small), rightLabel: t('Про привід') };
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
      const end = Math.min(LONGEST_S, this.race.lastS) + 0.2;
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
    return this.clock >= Math.min(LONGEST_S, this.race.lastS);
  }

  private syncAction(): void {
    const pause = this.el('dl-pause');
    // On the line and not going is waiting for the button, not a pause.
    const paused = !this.playing && !this.finished && this.clock > -LEAD_S;
    pause.setAttribute('aria-pressed', String(paused));
    this.action.setStatus(paused ? t('Пауза') : !this.playing && this.finished ? this.winnerLine() : '');
  }

  private winnerLine(): string {
    const best = this.race.lanes.reduce((a, b) => ((b.trace.toDistanceS ?? Infinity) < (a.trace.toDistanceS ?? Infinity) ? b : a));
    return t('Перший на 100 м: {lane}', { lane: laneName(best.lane, this.race.setup.splitFront).toLowerCase() });
  }

  /** One of the panel's figures moved: the race is another one, from the line. */
  private edit(change: Partial<LaunchSetup>): void {
    this.change = { ...this.change, ...change };
    // The address first: the neighbours the title block draws keep the road from it.
    if (change.surface) this.writeSurface(change.surface);
    this.recompute();
  }

  private writeSurface(surface: SurfaceId): void {
    const { g: _g, ...query } = this.ctx.router.current.query;
    this.ctx.router.replace({ query: surface === 'dry' ? query : { ...query, g: surface } });
  }

  private recompute(): void {
    this.race = raceOf(this.carId, this.change);
    this.writeWords();
    this.writePanel();
    this.writeResults();
    this.showTitle();
    // With reduced motion nothing moves by itself: the cars wait on the line for the button.
    this.start(!this.reducedMotion);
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
    return setup.surface === factory.surface && keys.every((key) => setup[key] === factory[key]);
  }

  /** Whose figure the site's 0–100 is, when the lanes run on another road or with another car; empty when it is this one. */
  private siteCar(): string {
    // The split of the all-wheel lane is not a figure of a car with one driven axle.
    if (this.unchanged(NUMBERS.filter((key) => key !== 'splitFront' || this.race.own === 'split'))) return '';
    return this.race.setup.surface === 'dry' ? t('заводське авто') : t('на сухому');
  }

  /** The difference of a lane from the car's own drive, or in a word why there is none: short enough for a phone's lane. */
  private delta(lane: LaneResult): string {
    if (lane.trace.toSpeedS === null) return t('не дійде');
    if (lane.deltaS === null) return t('дійде');
    return t('{d} с', { d: signedGap(lane.deltaS) });
  }

  private deltaNote(lane: LaneResult): string {
    if (lane.trace.toSpeedS === null) return t('до 100 не дійде: опір більший за тягу');
    if (lane.deltaS === null) return t('до 100 дійде, а свій привід на цій дорозі ні');
    return t('0–100: {d} проти свого приводу на цій дорозі, модель без перемикань', { d: this.delta(lane) });
  }

  private writeWords(): void {
    const { race } = this;
    // The gearbox section shows a car with one driven axle its 0–100; an all-wheel drive's run is shown only here.
    const boxed = race.own !== 'split';
    const site = this.siteS === undefined ? t('рахую…') : this.siteS === null ? '—' : t('{s} с', { s: num(this.siteS, 1) });
    this.words = Object.fromEntries(
      race.lanes.map((lane): [LaunchLane, LaneWords] => {
        const name = laneName(lane.lane, race.setup.splitFront);
        if (lane.lane === race.own) {
          const when = this.siteCar();
          const run = boxed ? t('0–100 за {s}, як у розділі коробок', { s: site }) : t('0–100 за {s}, повний заїзд із коробкою', { s: site });
          return [lane.lane, { name, note: when ? t('{run} ({when})', { run, when }) : run, short: site, under: when || (boxed ? t('як у коробках') : t('з коробкою')) }];
        }
        return [lane.lane, { name, note: this.deltaNote(lane), short: this.delta(lane), under: t('модель') }];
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
    for (const lane of race.lanes) {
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
      put('time', own ? this.words[lane.lane].short : this.delta(lane));
      put('when', own ? this.siteCar() : '');
      this.ctx.slots.root.querySelector(`#dl-now tr[data-lane="${lane.lane}"] [data-cell="name"]`)!.textContent = name;
    }
    const lines = [race.own === 'split' ? t('Власний привід авто виділено, його час дає повний заїзд моделі з коробкою й перемиканнями.') : t('Власний привід авто виділено, його час той самий, що в розділі коробок.')];
    if (this.siteCar()) {
      const ownDelta = race.lanes[LAUNCH_LANES.indexOf(race.own)]!.deltaS;
      lines.push(t('Це час заводського авто на сухому, а різниці пораховано для вибраних умов.'));
      if (race.lanes[LAUNCH_LANES.indexOf(race.own)]!.trace.toSpeedS === null) lines.push(t('На цій дорозі власний привід до 100 не дійде: опір більший за тягу.'));
      if (ownDelta && Math.abs(ownDelta) >= TIE_S) lines.push(t('З таким поділом 0–100 власного приводу змінюється на {d} с.', { d: signedGap(ownDelta) }));
    }
    lines.push(t('Решта — модель: те саме авто з іншим приводом, межа зчеплення без перемикань. «Повний ідеальний» — межа замкненої формули для заблокованого міжосьового.'));
    this.el('dl-time-note').textContent = lines.join(' ');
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

  private showTitle(): void {
    const { record, setup } = this.race;
    const layout = layoutOfCar(this.carId)!.id;
    this.figuresShown = this.wantsFigures();
    this.ctx.title.set({
      title: t('Хто рушить першим'),
      sub: `${esc(record.name)} · ${esc(surfaceName(setup.surface).toLowerCase())}`,
      modes: compareModes('compare'),
      actions: [
        ...(this.figuresShown ? [{ key: 'dl-figures', label: leftLabel(), run: () => this.toggleFigures() }] : []),
        ...(layoutOpen(layout) ? [{ key: 'dl-layout', label: t('Його привід у 3D'), run: () => this.ctx.router.push(parseRoute(layoutHref(layout))) }] : []),
        ...layoutChips((href) => this.ctx.router.push(parseRoute(href))),
      ],
      walk: this.walk(),
    });
    document.title = t('{title}. Анатомія авто', { title: t('Хто рушить першим') });
  }

  /** ← → go through the cars raced here, on the same road; the catalogue's own items lead to the layouts' pages. */
  private walk(): NonNullable<TitleState['walk']> {
    const { g } = this.ctx.router.current.query;
    const at = COMPARE_CARS.indexOf(this.carId);
    const link = (step: number) => {
      const car = COMPARE_CARS[(at + step + COMPARE_CARS.length) % COMPARE_CARS.length]!;
      return { href: formatRoute({ section: 'drivetrains', page: 'compare', path: [], query: { c: car, ...(g ? { g } : {}) } }), title: layoutLabel(layoutOfCar(car)!.id) };
    };
    return { prev: link(-1), next: link(1) };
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

  private draw(): void {
    const { race } = this;
    this.view.draw(race, { t: this.clock, words: this.words, view: this.ctx.view.mode });
    this.chart.draw(race, this.view.moments);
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
    const small = window.innerWidth <= PHONE;
    const results = slots.results.parent;
    const toggle = slots.root.querySelector<HTMLElement>('#panel-toggle-closed');
    const body = document.body;
    this.borrowed = [
      this.borrow(() => slots.panelTitle.textContent ?? '', (v) => (slots.panelTitle.textContent = v), t('Про привід')),
      this.borrow(() => results.hidden, (v) => (results.hidden = v), false),
      this.borrow(() => results.getAttribute('aria-label') ?? '', (v) => results.setAttribute('aria-label', v), t('Показники')),
      // The body's classes are another section's modes but for the shell's own.
      this.borrow(() => body.className, (v) => (body.className = v), [BODY_CLASS, ...(body.classList.contains(PANEL_CLOSED) ? [PANEL_CLOSED] : [])].join(' ')),
      this.borrow(() => body.style.getPropertyValue('--dash-h'), (v) => (v ? body.style.setProperty('--dash-h', v) : body.style.removeProperty('--dash-h')), `${this.dashPx(small)}px`),
    ];
    if (toggle) this.borrowed.push(this.borrow(() => toggle.textContent ?? '', (v) => (toggle.textContent = v), t('Про привід')));
    slots.partCard.hidden = true;
    keys.use(DRIVETRAIN_KEY_CONTEXTS);
    panels.frame({ kind: 'catalogue', settings: true, left: true, first: 'settings' });
    panels.setOpen('right', !small);
    panels.setOpen('left', !small && window.innerWidth >= BOTH_PANELS);
    this.ctx.time.refresh();
    panels.relayout();
  }

  private dashPx(small: boolean): number {
    const height = dashHeight(168, small);
    document.body.style.setProperty('--dash-h', `${height}px`);
    return height;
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
