// The comparison of tyres (`#/tyres`, stage T2a): the same car of the site in five lanes on five types of tyre, all
// entering one bend at one speed. The panel's temperature, road, speed, car and types are its whole state (state.ts);
// every change works the five lanes out again (compare.ts) and shows at once where the cars end up, so the line «now»
// of the chart can be dragged with the cars moving under the hand. The button and Space only play the drive again.

import './tyres.css';
import { mpsToKmh, Seconds, type Celsius, type KmPerH } from '../../shared/units.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';
import { t } from '../../i18n/t.ts';
import { TYRE_NAMES } from '../../data/tyre-names.ts';
import { carBodyById } from '../../data/car-bodies.ts';
import { leftLabel } from '../../shell/panels.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import type { PanelSizes, Route, Section, SectionContext, TimeCapabilities, Viewport } from '../../shell/section.ts';
import { drivingMassKg } from '../../vehicle/mass.ts';
import type { RoadSurfaceId } from '../../vehicle/surface.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { ActionColumn } from '../widgets/action-column.ts';
import { dashHeight, type DashHeight } from '../widgets/dash-size.ts';
import { BEND, compare, fitAhead, type Comparison } from './compare.ts';
import { BendView, outlineOf } from './compare-view.ts';
import { pointCardHtml, testsHtml } from './evidence.ts';
import { curveOf, isMeasured, type ChartPoint, type FrictionCurve } from './friction-chart.ts';
import { FrictionView } from './friction-view.ts';
import { TYRE_KEY_CONTEXTS, tyreKeys } from './keys.ts';
import { bendHtml, dashHtml, resultsHtml, settingsHtml } from './markup.ts';
import { stopHref } from './pages.ts';
import { clampNote, holdsTo, reason, verdict } from './says.ts';
import { DEFAULT_STATE, queryOf, speedOf, stateOf, TELLING_KMH, withType, type CompareState } from './state.ts';
import { degrees, esc, num, speedText, surfaceName } from './words.ts';

const BODY_CLASS = 'section-tyres';
const PANEL_CLOSED = 'panel-closed';
const PHONE = 860;
/** The least window for both side panels beside the bend, px, as on the drivetrains' pages. */
const BOTH_PANELS = 1200;
/** From this height of the window down the chart gives some of its own to the bend, px. */
const LOW_PX = 820;
/** The cars stand where they came to a moment before the clock stops, s. */
const AFTER_S = Seconds(0.4);
/** The address follows a slider only once it rests: a browser takes a hundred addresses in half a minute. */
const ADDRESS_MS = 300;

export class CompareTyres implements Omit<Section, 'id' | 'solidLabel'> {
  private ctx!: SectionContext;
  private state!: CompareState;
  private comparison!: Comparison;
  private curves!: readonly FrictionCurve[];
  private chosen: ChartPoint | null = null;
  private clock = Seconds(0);
  private playing = false;
  private present = false;
  private bend!: BendView;
  private chart!: FrictionView;
  private bendDirty = true;
  private chartDirty = true;
  private addressTimer: ReturnType<typeof setTimeout> | undefined;
  private dropFitting: () => void = () => undefined;
  private figuresShown = false;
  private borrowed: Array<() => void> = [];
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    const { slots } = ctx;
    slots.status.add(bendHtml());
    slots.panel.add(settingsHtml());
    slots.results.add(resultsHtml());
    slots.dash.add(dashHtml());
    withDictionaries(['tyres-article'], () => import('./article.ts')).then(
      (m) => (this.el('ty-article').innerHTML = m.articleHtml()),
      (error: unknown) => console.error(error),
    );
    this.bend = new BendView(this.el<HTMLCanvasElement>('ty-canvas'));
    this.chart = new FrictionView(this.el<HTMLCanvasElement>('ty-chart'), {
      temperature: (temperature) => this.edit({ temperature }),
      point: (point) => this.choose(point === this.chosen ? null : point),
    });
    new ActionColumn(this.el('ty-action'), { primary: () => this.go() });
    this.el<HTMLInputElement>('ty-temperature').addEventListener('input', (e) => this.edit({ temperature: Number((e.target as HTMLInputElement).value) as Celsius }));
    this.el<HTMLInputElement>('ty-speed').addEventListener('input', (e) => this.edit({ speed: Number((e.target as HTMLInputElement).value) as KmPerH }));
    // Each road has a speed of its own that tells the tyres apart: 80 km/h says something on asphalt and nothing on ice.
    onSegment(this.el('ty-surface'), (surface) => this.edit({ surface: surface as RoadSurfaceId, speed: null }));
    this.el('ty-car').addEventListener('change', (e) => this.edit({ car: (e.target as HTMLSelectElement).value }));
    for (const select of this.typeSelects()) {
      select.addEventListener('change', () => this.edit({ types: withType(this.state.types, Number(select.dataset.lane), select.value as TyreId) }));
    }
    this.el('ty-reset').addEventListener('click', () => this.edit(DEFAULT_STATE));
    this.el('ty-point-close').addEventListener('click', () => this.choose(null));
    this.el('ty-stop-link').addEventListener('click', () => this.writeAddress());
    ctx.keys.bind('tyres', tyreKeys({ go: () => this.go() }));
    ctx.view.onChange(() => (this.bendDirty = true));
    // The picture takes the room the title, the tool row and the panels leave: it follows that room itself.
    this.follow('ty-canvas', () => {
      this.bend.resize();
      this.bendDirty = true;
    });
    this.follow('ty-chart', () => {
      this.chart.resize();
      this.chartDirty = true;
    });
  }

  private follow(id: string, changed: () => void): void {
    new ResizeObserver(changed).observe(this.el(id));
  }

  private typeSelects(): HTMLSelectElement[] {
    return Array.from(this.el('ty-settings').querySelectorAll<HTMLSelectElement>('select[data-lane]'));
  }

  enter(route: Route, _from: Route | null): void {
    const arriving = !this.present;
    if (arriving) this.takePlaces();
    clearTimeout(this.addressTimer);
    this.set(stateOf(route.query));
    if (arriving) {
      this.dropFitting = this.ctx.idle.add(fitAhead(this.state.types));
      this.go(!this.reducedMotion);
      if (this.reducedMotion) this.clock = this.last;
    }
  }

  leave(): void {
    // A slider let go of a moment ago still belongs in the address the visitor comes back to; the shell has already
    // written the next one, so it is dropped.
    clearTimeout(this.addressTimer);
    this.dropFitting();
    this.present = false;
    this.playing = false;
    this.choose(null);
    this.ctx.time.clock(null);
    this.ctx.keys.use([]);
    for (const giveBack of this.borrowed.reverse()) giveBack();
    this.borrowed = [];
  }

  layout({ width, height, small }: Viewport): PanelSizes {
    // Both panels at once leave a narrow desktop's bend no room: the left one gives way.
    const { panels } = this.ctx;
    if (!small && width < BOTH_PANELS && panels.isOpen('left') && panels.isOpen('right')) panels.setOpen('left', false);
    return { right: 380, left: 320, dash: this.dashPx(height <= LOW_PX ? 168 : 212, small), rightLabel: t('Про шини') };
  }

  laidOut(): void {
    this.bend.resize();
    this.chart.resize();
    this.bendDirty = this.chartDirty = true;
    // The first layout comes before the first address.
    if (this.state && this.figuresShown !== this.wantsFigures()) this.showTitle();
  }

  time(): TimeCapabilities {
    return {
      modes: ['real', 'slowdown'],
      slowdown: [0.5, 0.25, 0.1],
      unavailable: {
        slow: t('Тут їдуть п’ять авто, а не один двигун: сповільнює їх «Уповільнення»'),
        readable: t('Тут немає валів, які треба сповільнювати окремо: для повороту є «Уповільнення»'),
      },
    };
  }

  frame(dt: number): void {
    if (this.playing) {
      this.clock = (this.clock + dt * this.ctx.time.factor) as Seconds;
      if (this.clock >= this.last) {
        this.clock = this.last;
        this.playing = false;
      }
      this.bendDirty = true;
    }
    if (this.bendDirty) {
      this.bendDirty = false;
      this.drawBend();
    }
    if (this.chartDirty) {
      this.chartDirty = false;
      this.chart.draw(this.curves, this.comparison.road, this.state.types.map((id) => TYRE_NAMES[id]), this.chosen);
    }
  }

  // ---- The drive

  private get last(): Seconds {
    return (this.comparison.ends + AFTER_S) as Seconds;
  }

  /** Into the bend from the start. */
  private go(play = true): void {
    this.clock = Seconds(0);
    this.playing = play;
    this.bendDirty = true;
  }

  // ---- The state

  /** Something of the panel or the chart moved. */
  private edit(change: Partial<CompareState>): void {
    this.set({ ...this.state, ...change });
    clearTimeout(this.addressTimer);
    // The neighbours in the title keep the road from the address, so it goes first where the change is no drag.
    if ('temperature' in change || (change.speed ?? null) !== null) this.addressTimer = setTimeout(() => this.writeAddress(), ADDRESS_MS);
    else this.writeAddress();
  }

  private writeAddress(): void {
    clearTimeout(this.addressTimer);
    if (!this.present) return;
    const query = { ...this.ctx.router.current.query, ...queryOf(this.state) };
    this.ctx.router.replace({ query: Object.fromEntries(Object.entries(query).filter((entry): entry is [string, string] => entry[1] !== undefined)) });
    this.showTitle();
  }

  private set(state: CompareState): void {
    const was = this.state as CompareState | undefined;
    this.state = state;
    const over = this.comparison === undefined || this.clock >= this.last;
    this.comparison = compare(state);
    // Cars that stood at the end of the drive stand at the end of the new one: a dragged line moves them at once.
    if (over) this.clock = this.last;
    if (was?.types !== state.types || was.surface !== state.surface) {
      this.curves = state.types.map((id) => curveOf(id, state.surface));
      this.chosen = null;
      this.writePoint();
      this.el('ty-tests').innerHTML = testsHtml(this.curves);
    }
    this.writePanel();
    this.writeResults();
    this.writeSays();
    this.showTitle();
    this.bendDirty = this.chartDirty = true;
  }

  private choose(point: ChartPoint | null): void {
    this.chosen = point;
    this.writePoint();
    this.chartDirty = true;
  }

  private writePoint(): void {
    this.el('ty-point').hidden = this.chosen === null;
    if (this.chosen) this.el('ty-point-body').innerHTML = pointCardHtml(this.chosen);
  }

  // ---- What the page says

  private put(id: string, text: string): void {
    const el = this.el(id);
    if (el.textContent !== text) el.textContent = text;
  }

  private writePanel(): void {
    const { state, comparison } = this;
    const number = (id: string, value: number, text: string, note: string): void => {
      const input = this.el<HTMLInputElement>(id);
      if (Number(input.value) !== value) input.value = String(value);
      input.setAttribute('aria-valuetext', text);
      this.put(`${id}-value`, text);
      this.put(`${id}-note`, note);
    };
    number('ty-temperature', state.temperature, degrees(state.temperature), clampNote(comparison));
    const telling = TELLING_KMH[state.surface];
    const speed = speedOf(state);
    number('ty-speed', speed, speedText(comparison.speed), speed === telling ? t('На цій швидкості різниця між шинами найпомітніша.') : t('Найпомітніша різниця тут на {v} км/год.', { v: num(telling) }));
    setSegment(this.el('ty-surface'), state.surface);
    this.el<HTMLSelectElement>('ty-car').value = state.car;
    this.put('ty-car-note', t('{n} кг із водієм, на кожній доріжці те саме авто.', { n: num(drivingMassKg(carBodyById(state.car)!)) }));
    for (const select of this.typeSelects()) select.value = state.types[Number(select.dataset.lane)]!;
    const stop = stopHref(state);
    this.el('ty-stop').hidden = stop === null;
    if (stop) this.el<HTMLAnchorElement>('ty-stop-link').href = stop;
  }

  private writeResults(): void {
    const { comparison } = this;
    this.put('ty-asked', t('Поворот радіусом {r} м на {speed} просить {g} g.', { r: BEND.radius, speed: speedText(comparison.speed), g: num(comparison.asked / 9.81, 2) }));
    comparison.lanes.forEach((lane, i) => {
      const put = (table: string, cells: Record<string, string>): void => {
        const row = this.el(table).querySelector<HTMLElement>(`tr[data-lane="${i}"]`)!;
        row.classList.toggle('lost', lane.outcome === 'leaves');
        for (const [cell, text] of Object.entries({ name: TYRE_NAMES[lane.type], ...cells })) row.querySelector(`[data-cell="${cell}"]`)!.textContent = text;
      };
      const kn = (force: number): string => t('{n} кН', { n: num(force / 1000, 1) });
      put('ty-grip', { friction: `${isMeasured(this.curves[i]!, comparison.road) ? '' : '≈'}${num(lane.friction, 2)}`, speed: num(Math.floor(mpsToKmh(lane.limitSpeed))) });
      put('ty-wheel', { asked: kn(lane.wheels[0].asked), holds: kn(lane.wheels[0].holds) });
    });
    this.put('ty-wheel-note', t('Важче авто просить у шин більше, але й притискає їх міцніше, тож межа швидкості в усіх авто майже однакова.'));
  }

  private writeSays(): void {
    const { comparison, state } = this;
    const says = verdict(comparison);
    this.put('ty-verdict', says);
    this.put('ty-reason', reason(comparison));
    this.el('ty-canvas').setAttribute('aria-label', t('П’ять доріжок одного повороту згори: {car}, {road}, {at}, {speed}. {says}', {
      car: carBodyById(state.car)!.name, road: surfaceName(state.surface).toLowerCase(), at: degrees(comparison.road), speed: speedText(comparison.speed), says,
    }));
    this.put('ty-chart-title', t('Тертя від температури дороги: {road}', { road: surfaceName(state.surface).toLowerCase() }));
    this.el('ty-chart').setAttribute('aria-label', t('Тертя п’яти типів шин залежно від температури дороги. Зараз {at}: {list}', {
      at: degrees(comparison.road), list: comparison.lanes.map((lane) => `${TYRE_NAMES[lane.type]} ${num(lane.friction, 2)}`).join(', '),
    }));
  }

  private showTitle(): void {
    const { state, comparison } = this;
    this.figuresShown = this.wantsFigures();
    this.ctx.title.set({
      title: t('П’ять шин, один поворот'),
      sub: `${esc(carBodyById(state.car)!.name)} · ${esc(surfaceName(state.surface).toLowerCase())}, ${degrees(comparison.road)} · ${speedText(comparison.speed)}`,
      actions: this.figuresShown ? [{ key: 'ty-figures', label: leftLabel(), run: () => this.toggleFigures() }] : [],
    });
    document.title = t('{title}. Анатомія авто', { title: t('П’ять шин, один поворот') });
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

  private drawBend(): void {
    const { comparison } = this;
    const outline = outlineOf(carBodyById(this.state.car)!);
    this.bend.draw({
      comparison,
      outline,
      time: this.clock,
      view: this.ctx.view.mode,
      labels: comparison.lanes.map((lane) => ({ long: `${TYRE_NAMES[lane.type]} · ${holdsTo(lane)}`, short: TYRE_NAMES[lane.type] })),
    });
    const scale = this.bend.enlarged(outline);
    this.put('ty-scale', scale > 1.05 ? t('авто намальовано ×{n}', { n: num(scale, 1) }) : '');
    this.ctx.time.clock(Math.min(this.clock, comparison.ends));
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
      this.borrow(() => slots.panelTitle.textContent ?? '', (v) => (slots.panelTitle.textContent = v), t('Про шини')),
      this.borrow(() => results.hidden, (v) => (results.hidden = v), false),
      this.borrow(() => results.getAttribute('aria-label') ?? '', (v) => results.setAttribute('aria-label', v), leftLabel()),
      // The body's classes are another section's modes but for the shell's own.
      this.borrow(() => body.className, (v) => (body.className = v), [BODY_CLASS, ...(body.classList.contains(PANEL_CLOSED) ? [PANEL_CLOSED] : [])].join(' ')),
      this.borrow(() => body.style.getPropertyValue('--dash-h'), (v) => (v ? body.style.setProperty('--dash-h', v) : body.style.removeProperty('--dash-h')), `${dashHeight(212, small)}px`),
    ];
    if (toggle) this.borrowed.push(this.borrow(() => toggle.textContent ?? '', (v) => (toggle.textContent = v), t('Про шини')));
    slots.partCard.hidden = true;
    keys.use(TYRE_KEY_CONTEXTS);
    panels.frame({ kind: 'catalogue', settings: true, left: true, first: 'settings' });
    panels.setOpen('right', !small);
    panels.setOpen('left', !small && window.innerWidth >= BOTH_PANELS);
    this.ctx.time.refresh();
    panels.relayout();
  }

  private dashPx(asked: DashHeight, small: boolean): number {
    const height = dashHeight(asked, small);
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
