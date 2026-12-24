// The page of the stopping distance (#/brakes/stop, stage B6a): four cars side by side, seen from above, whose drivers
// see an obstacle at the same moment. Each goes on at full speed while its driver reacts and then brakes as hard as it
// can: a stop of the free car with its anti-lock (src/brakes/runs/stop.ts), worked out ahead in a worker (runs.ts) and
// played back. What is compared, and how the address carries it, is comparison.ts; what is read off the runs, results.ts.
//
// The reaction is not part of a run, so the cars set off at once and the runs come while they still roll: the first lane
// brakes as soon as its run is there. The page is flat: the 3D stage stands empty under it, as under the drivetrains' race.

import type { StopRecord } from '../../../brakes/runs/stop-record.ts';
import { t } from '../../../i18n/t.ts';
import { leftLabel } from '../../../shell/panels.ts';
import { onSegment, setSegment } from '../../../shell/segmented.ts';
import type { PanelSizes, Route, SectionContext, TimeCapabilities, TitleState, Viewport } from '../../../shell/section.ts';
import { SURFACE_IDS, type SurfaceId } from '../../../vehicle/surface.ts';
import type { TyreId } from '../../../vehicle/vehicle.ts';
import { ActionColumn } from '../../widgets/action-column.ts';
import { dashHeight } from '../../widgets/dash-size.ts';
import { STOP_KEY_CONTEXTS, stopKeys } from './keys.ts';
import { esc, num, surfaceName } from '../words.ts';
import { stopArticleHtml } from './article.ts';
import {
  allAlike, clampComparison, comparisonFromQuery, comparisonQuery, DEFAULT_COMPARISON, editLane, editShared, hasAbs, lanesOf, laneTyres, measuredFor, optionsOf, ownTyre, PRESETS, presetOf, presetWalk, REACTION_MARKS, requestOf, roughBrakingM, stopHref, withPreset,
  type Comparison, type Lane, type LaneChoice, type Preset,
} from './comparison.ts';
import { CurveChart } from './curve-chart.ts';
import { chip, dashHtml, resultsHtml, roadHtml, settingsHtml, type OwnChoice } from './markup.ts';
import { publishedHtml, publishedShort } from './published.ts';
import { laneResult, shownS, standings, stoppedOnly, totalM, type LaneResult } from './results.ts';
import { StopRuns, type WantedStop } from './runs.ts';
import { saysOf, tooFast } from './says.ts';
import { StopView, type StopLaneWords } from './stop-view.ts';
import { carName, laneMark, laneNote, laneTag, optionName, presetTitle, secondsText, tyreName } from './words.ts';
import '../brakes.css';
import './stop.css';

/** The section's own class with its tool row and controls, and this page's over it. */
const BODY_CLASSES = 'section-brakes brakes-stop';
const PANEL_CLOSED = 'panel-closed';
const PHONE = 860;
/** The least window for both side panels beside the lanes, px, as on the drivetrains' race. */
const BOTH_PANELS = 1200;
/** The page asks for new runs, and writes its address, this long after the last change: a slider moves through many. */
const ASK_AFTER_MS = 120;
const RECORD_AFTER_MS = 300;
/** How long the clock goes on after the last car has stopped, s. */
const AFTER_S = 0.4;

const once = (work: () => void, ms: number): { soon(): void; drop(): void } => {
  let timer = 0;
  const drop = (): void => window.clearTimeout(timer);
  return { soon: () => (drop(), (timer = window.setTimeout(work, ms))), drop };
};

export class StopPage {
  private ctx!: SectionContext;
  private c: Comparison = DEFAULT_COMPARISON;
  private lanes: Lane[] = [];
  private results: LaneResult[] = [];
  private colds: Array<StopRecord | null> = [];
  private readonly runs = new StopRuns(() => this.arrived());
  private view!: StopView;
  private chart!: CurveChart;
  private action!: ActionColumn;
  private clock = 0;
  private playing = false;
  /** The cars are asked for where they stop, and not every run is there yet. */
  private toEnd = false;
  /** The page is on screen: between its enter() and leave(). */
  private present = false;
  private dirty = true;
  /** The dash's chart is drawn anew only when its runs or its size change. */
  private chartDirty = true;
  /** The title carries the button for the left panel. */
  private figuresShown = false;
  private borrowed: Array<() => void> = [];
  private readonly found = new Map<string, HTMLElement>();
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly asking = once(() => this.ask(), ASK_AFTER_MS);
  private readonly recording = once(() => this.record(), RECORD_AFTER_MS);

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    const { slots } = ctx;
    slots.status.add(roadHtml());
    slots.panel.add(settingsHtml());
    slots.results.add(resultsHtml());
    slots.dash.add(dashHtml());
    this.el('brs-about').innerHTML = stopArticleHtml();
    this.view = new StopView(this.el<HTMLCanvasElement>('brs-canvas'));
    this.chart = new CurveChart(this.el<HTMLCanvasElement>('brs-chart'));
    this.action = new ActionColumn(this.el('brs-action'), { primary: () => this.start() });
    this.el('brs-pause').addEventListener('click', () => this.toggle());
    this.el('brs-end').addEventListener('click', () => this.finish());
    this.wirePanel();
    ctx.keys.bind(STOP_KEY_CONTEXTS[0], stopKeys({ toggle: () => this.present && this.toggle() }));
    ctx.view.onChange(() => (this.dirty = true));
    // The road takes the room the title, the tool row and the panels leave: it follows that room.
    new ResizeObserver(() => this.resized()).observe(this.el('brs-canvas'));
    new ResizeObserver(() => this.resized()).observe(this.el('brs-chart'));
  }

  enter(route: Route, _from: Route | null): void {
    const arriving = !this.present;
    if (arriving) this.takePlaces();
    const asked = comparisonFromQuery(route.query);
    if (arriving || JSON.stringify(asked) !== JSON.stringify(this.c)) {
      this.asking.drop();
      this.recording.drop();
      this.show(asked);
      this.ask();
    } else this.showTitle();
  }

  leave(): void {
    this.present = false;
    this.playing = false;
    this.asking.drop();
    this.recording.drop();
    this.runs.want([]);
    this.ctx.time.clock(null);
    this.ctx.keys.use([]);
    for (const giveBack of this.borrowed.reverse()) giveBack();
    this.borrowed = [];
  }

  layout({ width, small }: Viewport): PanelSizes {
    const { panels } = this.ctx;
    if (!small && width < BOTH_PANELS && panels.isOpen('left') && panels.isOpen('right')) panels.setOpen('left', false);
    return { right: 380, left: 320, dash: this.dashPx(small), rightLabel: t('Про зупинку') };
  }

  laidOut(): void {
    this.resized();
    if (this.present && this.figuresShown !== this.wantsFigures()) this.showTitle();
  }

  time(): TimeCapabilities {
    return {
      modes: ['real', 'slowdown'],
      slowdown: [0.5, 0.25, 0.1],
      unavailable: {
        slow: t('Тут їде все авто, а не один двигун: сповільнює його «Уповільнення»'),
        readable: t('Тут немає валів, які треба сповільнювати окремо: для гальмування є «Уповільнення»'),
      },
    };
  }

  frame(dt: number): void {
    if (this.playing) this.advance(dt * this.ctx.time.factor);
    if (this.dirty) {
      this.dirty = false;
      this.draw();
    }
    if (this.chartDirty) {
      this.chartDirty = false;
      this.chart.draw(this.results, this.c.speedKmh);
    }
  }

  // ---- The clock

  private advance(seconds: number): void {
    const { reactionS } = this.c;
    const next = this.clock + seconds;
    // Every foot is on its pedal and no run is there yet: the clock waits for the first.
    this.clock = next > reactionS && !this.results.some((r) => r.stop || r.tipped) && !this.settled ? reactionS : next;
    if (this.settled && this.clock >= this.endS) {
      this.clock = this.endS;
      this.playing = false;
      this.syncAction();
    }
    this.dirty = true;
  }

  private get settled(): boolean {
    return this.results.every((r) => r.stop || r.failed);
  }

  private get endS(): number {
    return Math.max(...this.results.map(shownS)) + AFTER_S;
  }

  private get finished(): boolean {
    return this.settled && this.clock >= this.endS;
  }

  /** From the moment the obstacle comes into sight. */
  private start(): void {
    this.toEnd = false;
    this.clock = 0;
    this.playing = true;
    this.dirty = true;
    this.syncAction();
  }

  private toggle(): void {
    if (!this.playing && this.finished) {
      this.start();
      return;
    }
    this.toEnd = false;
    this.playing = !this.playing;
    this.syncAction();
  }

  /** The cars where they stopped. */
  private finish(): void {
    this.playing = false;
    this.toEnd = !this.settled;
    this.clock = this.settled ? this.endS : this.c.reactionS;
    this.dirty = true;
    this.syncAction();
  }

  private syncAction(): void {
    const paused = !this.playing && !this.toEnd && !this.finished && this.clock > 0;
    this.el('brs-pause').setAttribute('aria-pressed', String(paused));
    this.action.setStatus(paused ? t('Пауза') : this.toEnd ? t('рахую…') : this.finished ? this.firstLine() : '');
  }

  private firstLine(): string {
    const first = this.results[standings(this.results)[0]!]!;
    const metres = totalM(first);
    return metres === null ? '' : t('Найкоротший шлях: {car}, {m} м', { car: carName(first.lane.car), m: num(metres) });
  }

  // ---- The comparison and its runs

  /** Shows another comparison from its start, with the runs that are already there. */
  private show(c: Comparison): void {
    this.c = c;
    this.lanes = lanesOf(c);
    this.collect();
    this.writePanel();
    this.writeResults();
    this.showTitle();
    // With reduced motion nothing moves by itself: the cars stand where they stopped.
    if (this.reducedMotion) this.finish();
    else this.start();
  }

  /** The visitor changed something: the picture at once, the runs and the address when the hand rests. */
  private edit(c: Comparison): void {
    this.show(c);
    this.asking.soon();
    this.recording.soon();
  }

  private wanted(lane: Lane, hot = lane.hot): WantedStop {
    return { request: requestOf(lane, this.c.speedKmh), hot };
  }

  /** The lanes from the first, then the same stops on cold brakes, which say what the heat changed. */
  private ask(): void {
    this.runs.want([...this.lanes.map((lane) => this.wanted(lane)), ...this.lanes.filter((lane) => lane.hot).map((lane) => this.wanted(lane, false))]);
    // One asked for before may be there already.
    this.arrived();
  }

  private collect(): void {
    const { speedKmh, reactionS } = this.c;
    this.results = this.lanes.map((lane) => {
      const stop = this.wanted(lane);
      return laneResult(lane, speedKmh, reactionS, this.runs.get(stop), this.runs.failed(stop));
    });
    this.colds = this.lanes.map((lane) => (lane.hot ? stoppedOnly(this.runs.get(this.wanted(lane, false))) : null));
    const { words, measured } = this.words();
    this.view.set({ results: this.results, words, roughM: this.lanes.map((lane) => roughBrakingM(lane, speedKmh)), measuredM: measured });
    this.dirty = this.chartDirty = true;
  }

  /** A run has come. */
  private arrived(): void {
    if (!this.present) return;
    this.collect();
    this.writeResults();
    if (this.toEnd && this.settled) this.finish();
    this.syncAction();
  }

  private record(): void {
    const { router } = this.ctx;
    router.replace({ query: { ...router.current.query, ...comparisonQuery(this.c) } });
    // ItemNav's links are of the comparison shown.
    this.showTitle();
  }

  // ---- What the page says

  private words(): { words: StopLaneWords[]; measured: Array<number | null> } {
    const { lanes, c } = this;
    return {
      words: lanes.map((lane, i) => ({ name: carName(lane.car), note: [laneNote(lane), publishedShort(lane, c.speedKmh)].filter(Boolean).join(' · '), mark: laneMark(lanes, i) })),
      measured: lanes.map((lane) => measuredFor(lane, c.speedKmh)[0]?.metres ?? null),
    };
  }

  private writeResults(): void {
    const { results, lanes, c } = this;
    const cell = (m: number | null, failed: boolean): string => (m === null ? (failed ? '—' : '…') : num(m, 1));
    // One car in several lanes says once what was measured of it.
    const written = new Set<string>();
    this.el('brs-rows').innerHTML = standings(results)
      .map((i) => {
        const r = results[i]!;
        const line = publishedHtml(r.lane, c.speedKmh);
        const published = written.has(r.lane.car + line) ? '' : line;
        written.add(r.lane.car + line);
        return `<tr data-lane="${i}"><th scope="row">${chip(i)}<span>${esc(carName(r.lane.car))}<small>${esc(laneMark(lanes, i))}</small></span></th><td>${num(r.reactionM, 1)}</td><td>${cell(r.stop?.result.brakingM ?? null, r.failed)}</td><td><b>${cell(totalM(r), r.failed)}</b></td></tr>
        <tr class="brs-published"><td colspan="4">${published}</td></tr>`;
      })
      .join('');
    const says = saysOf(results, this.colds, c.speedKmh);
    this.el('brs-says').innerHTML = (says.length ? says : [this.settled ? t('не вийшло порахувати') : t('Рахую зупинки…')]).map((line) => `<li>${line}</li>`).join('');
    lanes.forEach((_, i) => (this.nowCell(i, 'name').textContent = laneTag(lanes, i)));
    this.el('brs-canvas').setAttribute(
      'aria-label',
      t('Чотири смуги згори: авто їдуть зі швидкістю {v} км/год, водії бачать перешкоду, реагують і гальмують. {lanes}', {
        v: num(c.speedKmh),
        lanes: results.map((r) => `${carName(r.lane.car)}, ${laneNote(r.lane)}: ${r.stop ? t('{m} м', { m: num(totalM(r)!) }) : r.tipped ? t('перекидається вперед') : r.failed ? t('не вийшло порахувати') : t('рахую…')}`).join('; '),
      }),
    );
    this.el('brs-chart').setAttribute('aria-label', t('Шлях до зупинки залежно від швидкості: реакція додає пряму, гальмування росте як квадрат швидкості'));
  }

  private nowCell(lane: number, cell: string): HTMLElement {
    const key = `now ${lane} ${cell}`;
    let el = this.found.get(key);
    if (!el) this.found.set(key, (el = this.el('brs-now').querySelector<HTMLElement>(`tr[data-lane="${lane}"] [data-cell="${cell}"]`)!));
    return el;
  }

  private showTitle(): void {
    const { c } = this;
    this.figuresShown = this.wantsFigures();
    const link = (preset: Preset) => ({ href: stopHref(withPreset(c, preset)), title: presetTitle(preset.id) });
    const { prev, next } = presetWalk(c);
    const walk: TitleState['walk'] = { prev: link(prev), next: link(next) };
    const surfaces = new Set(this.lanes.map((lane) => lane.surface));
    this.ctx.title.set({
      title: t('Гальмівний шлях'),
      sub: [presetTitle(presetOf(c)?.id ?? null), t('{v} км/год', { v: num(c.speedKmh) }), ...(surfaces.size === 1 ? [surfaceName(this.lanes[0]!.surface).toLowerCase()] : [])].map(esc).join(' · '),
      actions: this.figuresShown ? [{ key: 'brs-figures', label: leftLabel(), run: () => this.toggleFigures() }] : [],
      walk,
    });
    document.title = t('{title}. Анатомія авто', { title: t('Гальмівний шлях') });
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
    this.view.draw(this.clock, this.ctx.view.mode);
    this.view.moments.forEach((m, i) => {
      const put = (cell: string, text: string): void => {
        const el = this.nowCell(i, cell);
        if (el.textContent !== text) el.textContent = text;
      };
      // Over its nose, or never worked out: no speed is true of it there.
      const lost = m.phase === 'tipped' || (m.phase === 'waiting' && this.results[i]!.failed);
      put('v', lost ? '—' : num(3.6 * m.v));
      put('x', t('{m} м', { m: num(m.x, 1) }));
    });
    const scale = this.view.enlarged >= 1.5 ? t('авто намальовано в {n} раза більшими за масштаб дороги', { n: num(this.view.enlarged, 1) }) : '';
    const scaleEl = this.el('brs-scale');
    if (scaleEl.textContent !== scale) scaleEl.textContent = scale;
    this.ctx.time.clock(this.clock);
  }

  private resized(): void {
    this.view.resize();
    this.chart.resize();
    this.dirty = this.chartDirty = true;
  }

  // ---- The panel

  private wirePanel(): void {
    const value = (event: Event): string => (event.target as HTMLInputElement | HTMLSelectElement).value;
    this.el('brs-preset').addEventListener('change', (event) => {
      const preset = PRESETS.find((p) => p.id === value(event));
      if (preset) this.edit(withPreset(this.c, preset));
      else this.writePanel();
    });
    this.el('brs-speed').addEventListener('input', (event) => this.edit(clampComparison({ ...this.c, speedKmh: Number(value(event)) })));
    const react = (s: number): void => this.edit(clampComparison({ ...this.c, reactionS: s }));
    this.el('brs-reaction').addEventListener('input', (event) => react(Number(value(event))));
    onSegment(this.el('brs-marks'), (s) => react(Number(s)));
    onSegment(this.el('brs-surface'), (surface) => this.edit(editShared(this.c, { surface: surface as SurfaceId })));
    this.el('brs-tyre').addEventListener('change', (event) => this.edit(editShared(this.c, { tyre: (value(event) || null) as TyreId | null })));
    onSegment(this.el('brs-abs'), (on) => this.edit(editShared(this.c, { abs: on === 'on' })));
    onSegment(this.el('brs-hot'), (hot) => this.edit(editShared(this.c, { hot: hot === 'hot' })));
    this.el('brs-reset').addEventListener('click', () => this.edit(DEFAULT_COMPARISON));
    this.c.lanes.forEach((_, i) => {
      this.el(`brs-lane-${i}-car`).addEventListener('change', (event) => this.edit(editLane(this.c, i, { car: value(event) })));
      const own = (choice: OwnChoice, read: (v: string) => LaneChoice[OwnChoice]): void =>
        this.el(`brs-lane-${i}-${choice}`).addEventListener('change', (event) => this.edit(editLane(this.c, i, { [choice]: value(event) === '' ? undefined : read(value(event)) })));
      own('tyre', (v) => v as TyreId);
      own('surface', (v) => v as SurfaceId);
      own('abs', (v) => v === 'on');
      own('hot', (v) => v === 'on');
      own('option', (v) => v);
    });
  }

  private writePanel(): void {
    const { c, lanes } = this;
    const put = (id: string, v: string | number, text: string): void => {
      const input = this.el<HTMLInputElement>(id);
      // A slider being dragged keeps the visitor's own value.
      if (document.activeElement !== input || Number(input.value) !== v) input.value = String(v);
      input.setAttribute('aria-valuetext', text);
      this.el(`${id}-value`).textContent = text;
    };
    this.el<HTMLSelectElement>('brs-preset').value = presetOf(c)?.id ?? '';
    this.el('brs-alike').textContent = allAlike(lanes) ? t('Тепер усі чотири смуги однакові. Виберіть інше порівняння або змініть якусь смугу нижче.') : '';
    put('brs-speed', c.speedKmh, t('{v} км/год', { v: num(c.speedKmh) }));
    const slow = tooFast(lanes.map((l) => l.car), c.speedKmh);
    this.el('brs-speed-note').textContent = slow.length ? t('Швидше, ніж їде {cars}: для нього це лише розрахунок.', { cars: slow.map(carName).join(', ') }) : '';
    put('brs-reaction', c.reactionS, secondsText(c.reactionS));
    setSegment(this.el('brs-marks'), String(REACTION_MARKS.find((m) => m.s === c.reactionS)?.s ?? ''));
    // A choice for all four is shown where all four have it: a lane with its own leaves the group without one.
    const same = <T,>(of: (lane: Lane) => T): T | null => (lanes.every((l) => of(l) === of(lanes[0]!)) ? of(lanes[0]!) : null);
    setSegment(this.el('brs-surface'), same((l) => l.surface) ?? '');
    this.el<HTMLSelectElement>('brs-tyre').value = c.tyre ?? '';
    const fitted = lanes.filter((l) => hasAbs(l.car));
    const abs = fitted.length && fitted.every((l) => l.abs === fitted[0]!.abs) ? fitted[0]!.abs : null;
    setSegment(this.el('brs-abs'), abs === null ? '' : abs ? 'on' : 'off');
    const bare = [...new Set(lanes.filter((l) => !hasAbs(l.car)).map((l) => carName(l.car)))];
    this.el('brs-abs-note').textContent = bare.length ? t('{cars} ABS не має: його колеса блокуються завжди, коли вистачає гальм.', { cars: bare.join(', ') }) : '';
    const hot = same((l) => l.hot);
    setSegment(this.el('brs-hot'), hot === null ? '' : hot ? 'hot' : 'cold');
    this.el('brs-hot-note').textContent = lanes.some((l) => l.hot) ? t('Десять зупинок поспіль на сухому, між ними розгін: диски не встигають охолонути.') : '';
    lanes.forEach((_, i) => this.writeLane(i));
  }

  private writeLane(i: number): void {
    const { c } = this;
    const lane = this.lanes[i]!;
    const choice = c.lanes[i]!;
    const id = `brs-lane-${i}`;
    this.el(`${id}-name`).textContent = carName(lane.car);
    this.el(`${id}-mark`).textContent = laneNote(lane);
    this.el<HTMLSelectElement>(`${id}-car`).value = lane.car;
    const fill = (own: OwnChoice, shared: string | null, options: ReadonlyArray<readonly [string, string]>, now: string | undefined): void => {
      const select = this.el<HTMLSelectElement>(`${id}-${own}`);
      const html = [...(shared === null ? [] : [['', t('як у всіх: {value}', { value: shared })] as const]), ...options].map(([v, text]) => `<option value="${v}">${esc(text)}</option>`).join('');
      if (select.innerHTML !== html) select.innerHTML = html;
      select.value = now ?? '';
    };
    const onOff = (on: string, off: string): ReadonlyArray<readonly [string, string]> => [['on', on], ['off', off]];
    const flag = (v: boolean | undefined): string | undefined => (v === undefined ? undefined : v ? 'on' : 'off');
    fill('tyre', c.tyre ? tyreName(c.tyre) : t('свої, {value}', { value: tyreName(ownTyre(lane.car)).toLowerCase() }), [...new Set([...laneTyres(lane.car), lane.tyre])].map((x) => [x, tyreName(x)]), choice.tyre);
    fill('surface', surfaceName(c.surface).toLowerCase(), SURFACE_IDS.map((s) => [s, surfaceName(s)]), choice.surface);
    this.el(`${id}-abs-row`).hidden = !hasAbs(lane.car);
    fill('abs', (c.abs ? t('Працює') : t('Вимкнено')).toLowerCase(), onOff(t('Працює'), t('Вимкнено')), flag(choice.abs));
    fill('hot', (c.hot ? t('Після 10 зупинок') : t('Холодні')).toLowerCase(), onOff(t('Після 10 зупинок'), t('Холодні')), flag(choice.hot));
    const options = optionsOf(lane.car);
    this.el(`${id}-option-row`).hidden = !options.length;
    fill('option', null, [['', t('як у цього авто на сайті')], ...options.map((o) => [o, optionName(o)] as const)], choice.option);
  }

  // ---- The shell's shared places

  private takePlaces(): void {
    this.present = true;
    const { slots, audio, keys, panels, time } = this.ctx;
    audio.suspend();
    const small = window.innerWidth <= PHONE;
    const results = slots.results.parent;
    const toggle = slots.root.querySelector<HTMLElement>('#panel-toggle-closed');
    const { body } = document;
    this.borrowed = [
      this.borrow(() => slots.panelTitle.textContent ?? '', (v) => (slots.panelTitle.textContent = v), t('Про зупинку')),
      this.borrow(() => results.hidden, (v) => (results.hidden = v), false),
      this.borrow(() => results.getAttribute('aria-label') ?? '', (v) => results.setAttribute('aria-label', v), leftLabel()),
      // The body's classes are another section's modes but for the shell's own.
      this.borrow(() => body.className, (v) => (body.className = v), [BODY_CLASSES, ...(body.classList.contains(PANEL_CLOSED) ? [PANEL_CLOSED] : [])].join(' ')),
      this.borrow(() => body.style.getPropertyValue('--dash-h'), (v) => (v ? body.style.setProperty('--dash-h', v) : body.style.removeProperty('--dash-h')), `${dashHeight(168, small)}px`),
    ];
    if (toggle) this.borrowed.push(this.borrow(() => toggle.textContent ?? '', (v) => (toggle.textContent = v), t('Про зупинку')));
    slots.partCard.hidden = true;
    keys.use(STOP_KEY_CONTEXTS);
    panels.frame({ kind: 'catalogue', settings: true, left: true, first: 'settings', about: t('Про зупинку') });
    panels.setOpen('right', !small);
    panels.setOpen('left', !small && window.innerWidth >= BOTH_PANELS);
    time.refresh();
    panels.relayout();
  }

  private dashPx(small: boolean): number {
    const height = dashHeight(168, small);
    if (this.present) document.body.style.setProperty('--dash-h', `${height}px`);
    return height;
  }

  /** Puts `value` in a shared place and gives back what was there on leaving. */
  private borrow<T>(get: () => T, set: (v: T) => void, value: T): () => void {
    const before = get();
    set(value);
    return () => set(before);
  }

  private el<T extends HTMLElement = HTMLElement>(id: string): T {
    let el = this.found.get(id);
    if (!el) this.found.set(id, (el = this.ctx.slots.root.querySelector<HTMLElement>(`#${id}`)!));
    return el as T;
  }
}
