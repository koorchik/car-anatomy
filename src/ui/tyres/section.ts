// The comparison of tyres (`#/tyres`): the same car of the site in five lanes on five types of tyre, or on five widths,
// pressures or depths of tread of one type, all entering one bend at one speed. The panel is its whole state (state.ts);
// every change works the five lanes out again (compare.ts) and shows at once where the cars end up, so the line «now»
// of either chart can be dragged with the cars moving under the hand. The strip over the picture follows what the
// control touched last does to the car (chain-pick.ts). The button and Space only play the drive again.

import './tyres.css';
import { Millimetres, mpsToKmh, Seconds, type KmPerH, type MetresPerS } from '../../shared/units.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';
import { t } from '../../i18n/t.ts';
import { TYRE_NAMES } from '../../data/tyre-names.ts';
import { carBodyById } from '../../data/car-bodies.ts';
import { leftLabel } from '../../shell/panels.ts';
import { phoneLayout } from '../../shell/phone.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import type { PanelSizes, Route, Section, SectionContext, TimeCapabilities, Viewport } from '../../shell/section.ts';
import { PUDDLE } from '../../tyres/chain.ts';
import { drivingMassKg } from '../../vehicle/mass.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { ActionColumn } from '../widgets/action-column.ts';
import { dashHeight } from '../widgets/dash-size.ts';
import { pickChain, tellingLane, typeOfChain, type Control } from './chain-pick.ts';
import { compareWalk } from './catalogue.ts';
import { ChainStrip } from './chain-strip.ts';
import { BEND, compare, type Comparison } from './compare.ts';
import { demosOfPage } from './demo-list.ts';
import { TyreDemoPlayer, type DemoStage } from './demo-player.ts';
import { measureDemo } from './demo-room.ts';
import { BendView, outlineOf } from './compare-view.ts';
import { pointCardHtml, testsHtml } from './evidence.ts';
import { curveOf, isMeasured, type ChartPoint, type FrictionCurve } from './friction-chart.ts';
import { FrictionView } from './friction-view.ts';
import { TYRE_KEY_CONTEXTS, tyreKeys } from './keys.ts';
import { fitAhead, laneWidths, usualLane, widthsAlike } from './lanes.ts';
import { bendHtml, dashHtml, resultsHtml, settingsHtml } from './markup.ts';
import { stopOfTypesHref } from './pages.ts';
import { roomForBoth } from './room.ts';
import { holdsTo, laneName, limitText, typeReason, verdict } from './says.ts';
import { boundNote, SetupPanel } from './setup-panel.ts';
import { compareHeading } from './compare-heading.ts';
import { allowed, DEFAULT_STATE, factorySizes, queryOf, stateOf, withType, type CompareState, type Differ } from './state.ts';
import type { WaterPanel } from './water-panel.ts';
import { degrees, mm, num, signed, sizeText, speedText, surfaceName } from './words.ts';

const BODY_CLASS = 'section-tyres';
const PANEL_CLOSED = 'panel-closed';
/** From this height of the window down the chart gives some of its own to the bend, px. */
const LOW_PX = 820;
/** The cars stand where they came to a moment before the clock stops, s. */
const AFTER_S = Seconds(0.4);
/** The address follows a slider only once it rests: a browser takes a hundred addresses in half a minute. */
const ADDRESS_MS = 300;
/** What the page pours on a road without puddles when the pressure or the tread is to differ: they show there most. */
const POURED = PUDDLE;

export class CompareTyres implements Omit<Section, 'id' | 'solidLabel'>, DemoStage<CompareState> {
  ctx!: SectionContext;
  private state!: CompareState;
  private comparison!: Comparison;
  private curves!: readonly FrictionCurve[];
  private chosen: ChartPoint | null = null;
  private clock = Seconds(0);
  private playing = false;
  present = false;
  private article: (() => string) | null = null;
  private readonly demos = new TyreDemoPlayer<CompareState>(this, () => withDictionaries(['tyres-demos'], () => import('./demo-steps-compare.ts')));
  /** The control touched last and the lane chosen, which the strip of effects tells of. */
  private touched: Control | null = null;
  private lane = 0;
  /** The page itself put the water there and takes it away again. */
  private poured = false;
  private bend!: BendView;
  private chart!: FrictionView;
  /** The chart in place of the friction's where the lanes differ in anything but the type: fetched the first time. */
  private water: WaterPanel | null = null;
  private waterCode: typeof import('./water-panel.ts') | null = null;
  private waterComing = false;
  private setup!: SetupPanel;
  private chain!: ChainStrip;
  private bendDirty = true;
  private chartDirty = true;
  private addressTimer: ReturnType<typeof setTimeout> | undefined;
  private dropFitting: () => void = () => undefined;
  private figuresShown = false;
  private borrowed: Array<() => void> = [];
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** The article is a chunk of its own: the first text had it (first-text.ts), and the page stands with it at once. */
  async prepare(): Promise<void> {
    await withDictionaries(['tyres-article', 'tyre-names'], () => import('./article.ts')).then(
      (m) => (this.article = m.articleHtml),
      (error: unknown) => console.error(error),
    );
  }

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    const { slots } = ctx;
    slots.status.add(bendHtml());
    slots.panel.add(settingsHtml());
    slots.results.add(resultsHtml());
    slots.dash.add(dashHtml());
    if (this.article) this.el('ty-article').innerHTML = this.article();
    else void this.prepare().then(() => (this.el('ty-article').innerHTML = this.article?.() ?? ''));
    this.bend = new BendView(this.el<HTMLCanvasElement>('ty-canvas'));
    this.chart = new FrictionView(this.el<HTMLCanvasElement>('ty-chart'), {
      temperature: (temperature) => this.edit({ temperature }, 'temperature'),
      point: (point) => this.choose(point === this.chosen ? null : point),
    });
    this.chain = new ChainStrip(ctx.status.card('tyre-chain'));
    this.setup = new SetupPanel(this.el('ty-settings'), {
      change: (change, control) => this.edit(change.types ? { types: withType(this.state.types, 0, change.types[0]!) } : change, control),
    });
    new ActionColumn(this.el('ty-action'), { primary: () => this.go() });
    onSegment(this.el('ty-differ'), (differ) => this.differBy(differ as Differ));
    this.el('ty-differ-list').addEventListener('change', (e) => this.differBy((e.target as HTMLSelectElement).value as Differ));
    this.el('ty-lanes').addEventListener('click', (e) => {
      const lane = (e.target as HTMLElement).closest<HTMLElement>('button[data-lane]')?.dataset.lane;
      if (lane !== undefined) this.follows(Number(lane));
    });
    this.el<HTMLInputElement>('ty-speed').addEventListener('input', (e) => this.edit({ speed: Number((e.target as HTMLInputElement).value) as KmPerH }));
    this.el('ty-car').addEventListener('change', (e) => this.edit({ car: (e.target as HTMLSelectElement).value }));
    for (const select of this.typeSelects()) {
      select.addEventListener('change', () => {
        const lane = Number(select.dataset.lane);
        this.touched = null;
        this.lane = lane || tellingLane(this.state);
        this.edit({ types: withType(this.state.types, lane, select.value as TyreId) });
      });
    }
    this.el('ty-reset').addEventListener('click', () => {
      this.touched = null;
      this.lane = tellingLane(DEFAULT_STATE);
      this.poured = false;
      this.edit(DEFAULT_STATE);
    });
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
    this.follow('ty-water', () => {
      this.water?.resize();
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
    this.demos.moveOn();
    const arriving = !this.present;
    if (arriving) this.takePlaces();
    clearTimeout(this.addressTimer);
    const state = stateOf(route.query);
    if (arriving || state.differ !== this.state.differ) {
      this.touched = null;
      this.lane = tellingLane(state);
    }
    // Another address brings water of its own, which is not the page's to take away.
    if (arriving || state.water !== this.state.water) this.poured = false;
    this.set(state);
    if (arriving) {
      this.dropFitting = this.ctx.idle.add(fitAhead(this.state.types));
      this.go(!this.reducedMotion);
      if (this.reducedMotion) this.clock = this.last;
      this.demos.offer(demosOfPage('compare'));
    } else this.demos.resume(route.query.demo);
  }

  leave(): void {
    // A slider let go of a moment ago still belongs in the address the visitor comes back to; the shell has already
    // written the next one, so it is dropped.
    clearTimeout(this.addressTimer);
    this.demos.moveOn();
    this.dropFitting();
    this.present = false;
    this.playing = false;
    this.choose(null);
    // The shell keeps a section's cards together: the section's other page would stand under this one's.
    this.chain.show(null);
    this.ctx.time.clock(null);
    this.ctx.keys.use([]);
    for (const giveBack of this.borrowed.reverse()) giveBack();
    this.borrowed = [];
  }

  layout({ width, height, small }: Viewport): PanelSizes {
    measureDemo(this.ctx);
    // Both panels at once leave the bend of a narrow or a low desktop no room: the left one gives way.
    const { panels } = this.ctx;
    if (!small && !roomForBoth(width, height) && panels.isOpen('left') && panels.isOpen('right')) panels.setOpen('left', false);
    return { right: 380, left: 320, dash: dashHeight(height <= LOW_PX ? 168 : 212, small), rightLabel: t('Про шини') };
  }

  laidOut(): void {
    this.bend.resize();
    this.chart.resize();
    this.water?.resize();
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
    this.demos.frame();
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
      if (this.state.differ === 'type') this.chart.draw(this.curves, this.comparison.road, this.state.types.map((id) => TYRE_NAMES[id]), this.chosen);
      else this.drawWater();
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

  // ---- The demonstrations (demo-player.ts)

  keep(): () => void {
    this.writeAddress();
    const { state, touched, lane, poured, chosen, clock, playing } = this;
    // The first step drives at the true speed. After it the speed is the visitor's: he may slow a step down and play it again.
    this.ctx.time.open('real');
    return () => {
      Object.assign(this, { touched, lane, poured });
      this.set(state);
      this.choose(chosen);
      Object.assign(this, { clock, playing });
    };
  }

  perform(state: CompareState): void {
    this.touched = null;
    this.lane = tellingLane(state);
    this.set(state);
    this.go(!this.reducedMotion);
    if (this.reducedMotion) this.clock = this.last;
  }

  // ---- The state

  /** Something of the panel or the chart moved; `control` is what the strip of effects follows from now on. */
  private edit(change: Partial<CompareState>, control: Control | null = this.touched): void {
    this.demos.touched();
    this.touched = control;
    const { surface, water } = change;
    if (water !== undefined || surface !== undefined) this.poured = false;
    // Each road has a speed of its own that tells the tyres apart: 80 km/h says something on asphalt and nothing on ice.
    // And water stands on a wet road alone, so the hand that pours it wets the road.
    const road = surface !== undefined ? { speed: null } : water ? { surface: 'wet' as const } : {};
    this.set(allowed({ ...this.state, ...change, ...road }));
    clearTimeout(this.addressTimer);
    // The neighbours in the title keep the road from the address, so it goes first where the change is no drag.
    const picked = ['types', 'surface', 'car', 'differ'].some((key) => key in change);
    if (!picked) this.addressTimer = setTimeout(() => this.writeAddress(), ADDRESS_MS);
    else this.writeAddress();
  }

  /** Another thing to tell the five cars apart by. */
  private differBy(differ: Differ): void {
    const { surface, water } = this.state;
    const inWater = differ === 'pressure' || differ === 'tread';
    const pour = inWater && surface === 'wet' && water === 0;
    const drain = !inWater && this.poured;
    this.touched = null;
    this.edit({ differ, speed: null, ...(pour ? { water: POURED } : drain ? { water: Millimetres(0) } : {}) });
    this.poured = pour || (this.poured && inWater);
    this.follows(tellingLane(this.state));
    this.go(!this.reducedMotion);
  }

  /** The strip of effects tells of this lane beside the usual one. */
  private follows(lane: number): void {
    this.touched = null;
    this.lane = lane === usualLane(this.state) ? tellingLane(this.state) : lane;
    this.writeLanes();
    this.writeChain();
  }

  private writeAddress(): void {
    clearTimeout(this.addressTimer);
    if (!this.present) return;
    const now = this.ctx.router.current.query;
    const query = { ...now, ...queryOf(this.state, now) };
    this.ctx.router.replace({ query: Object.fromEntries(Object.entries(query).filter((entry): entry is [string, string] => entry[1] !== undefined)) });
    this.showTitle();
  }

  private set(state: CompareState): void {
    const was = this.state as CompareState | undefined;
    this.state = state;
    // Another car's usual width may stand in the very lane that was chosen (the LuAZ has no narrower ones).
    if (this.lane === usualLane(state)) this.lane = tellingLane(state);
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
    this.writeLanes();
    this.writeSays();
    this.writeChain();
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

  /** The controls the lanes stand for in each comparison. */
  private static readonly HIDDEN: Readonly<Record<Differ, readonly Control[]>> = { type: ['type'], width: ['front', 'rear'], pressure: ['pressure'], tread: ['tread'] };

  private writePanel(): void {
    const { state, comparison } = this;
    this.setup.show(state, CompareTyres.HIDDEN[state.differ]);
    const { telling } = comparison;
    const speed = Math.round(mpsToKmh(comparison.speed));
    const input = this.el<HTMLInputElement>('ty-speed');
    if (Number(input.value) !== speed) input.value = String(speed);
    input.setAttribute('aria-valuetext', speedText(comparison.speed));
    this.put('ty-speed-value', speedText(comparison.speed));
    const alike = comparison.lanes.every((lane) => lane.limitSpeed === comparison.lanes[0]!.limitSpeed);
    this.put('ty-speed-note', alike ? t('На цій дорозі всі п’ять мають ту саму межу.') : speed === telling ? t('На цій швидкості різниця між шинами найпомітніша.') : t('Найпомітніша різниця тут на {v} км/год.', { v: num(telling) }));
    this.el<HTMLSelectElement>('ty-car').value = state.car;
    this.put('ty-car-note', t('{n} кг із водієм, на кожній доріжці те саме авто.', { n: num(drivingMassKg(carBodyById(state.car)!)) }));
    for (const select of this.typeSelects()) select.value = state.types[Number(select.dataset.lane)]!;
    setSegment(this.el('ty-differ'), state.differ);
    this.el<HTMLSelectElement>('ty-differ-list').value = state.differ;
    const byType = state.differ === 'type';
    this.el('ty-results').classList.toggle('ty-short', !byType);
    this.el('ty-types').hidden = !byType;
    this.el('ty-lanes').hidden = byType;
    this.el('ty-by-weather').hidden = !byType;
    this.el('ty-by-water').hidden = byType;
    const stop = stopOfTypesHref(state);
    this.el('ty-stop').hidden = stop === null;
    if (stop) this.el<HTMLAnchorElement>('ty-stop-link').href = stop;
  }

  /** The five widths, pressures or treads; the one pressed is the one the strip of effects tells of. */
  private writeLanes(): void {
    const { state, comparison } = this;
    const { differ } = state;
    if (differ === 'type') return;
    const usual = usualLane(state);
    const factory = factorySizes(state.car);
    this.put('ty-lanes-title', { width: t('П’ять ширин, від зовнішньої доріжки'), pressure: t('П’ять тисків, від зовнішньої доріжки'), tread: t('П’ять протекторів, від зовнішньої доріжки') }[differ]);
    this.el('ty-lanes').querySelectorAll<HTMLButtonElement>('button[data-lane]').forEach((button, i) => {
      const { set } = comparison.lanes[i]!.car;
      const [front, rear] = set.sizes;
      const change = {
        width: () => t('{n} мм', { n: signed(laneWidths(factory)[i]!) }),
        pressure: () => t('{n} бар', { n: signed(set.pressure - comparison.lanes[usual]!.car.set.pressure, 1) }),
        tread: () => (i === comparison.lanes.length - 1 ? t('межа за законом') : t('стерта')),
      }[differ];
      const words = differ === 'width' && sizeText(front) !== sizeText(rear) ? t('{front} і {rear}', { front: sizeText(front), rear: sizeText(rear) }) : differ === 'width' ? sizeText(front) : laneName(comparison.lanes[i]!, differ);
      button.querySelector('span')!.textContent = words;
      button.querySelector('small')!.textContent = i === usual ? { width: t('заводська'), pressure: t('звичайний'), tread: t('нова') }[differ] : change();
      button.setAttribute('aria-pressed', String(this.touched === null && i === this.lane));
    });
    const bounds = widthsAlike(factory);
    const note = {
      width: () => [t('Профіль кожної підібрано так, щоб діаметр не відійшов від заводського більше ніж на 3 %.'), bounds.min > -40 ? t('Вужче не можна. {why}', { why: boundNote(bounds.why.min) }) : '', bounds.max < 40 ? t('Ширше не можна. {why}', { why: boundNote(bounds.why.max) }) : ''].filter(Boolean).join(' '),
      pressure: () => t('Звичайний тиск типу — оцінка: у записах авто його немає.'),
      tread: () => t('Від нової до 1,6 мм, межі за законом.'),
    }[differ];
    this.put('ty-lanes-note', `${note()} ${t('Торкнися рядка, і ланцюг над поворотом розкаже про нього.')}`);
  }

  private writeChain(): void {
    // The card of a demonstration tells it, and there is no room for both.
    if (this.demos.playing) {
      this.chain.show(null);
      return;
    }
    const chain = pickChain(this.comparison, this.touched, this.lane);
    const type = typeOfChain(this.comparison, chain);
    this.chain.show(chain, type ? TYRE_NAMES[type] : '');
  }

  private writeResults(): void {
    const { comparison } = this;
    const { differ, surface, water } = this.state;
    this.put('ty-asked', t('Поворот радіусом {r} м на {speed} просить {g} g.', { r: BEND.radius, speed: speedText(comparison.speed), g: num(comparison.asked / 9.81, 2) }));
    const paved = surface === 'dry' || surface === 'wet';
    comparison.lanes.forEach((lane, i) => {
      const put = (table: string, cells: Record<string, string>): void => {
        const row = this.el(table).querySelector<HTMLElement>(`tr[data-lane="${i}"]`)!;
        row.classList.toggle('lost', lane.outcome === 'leaves' || lane.outcome === 'floats');
        for (const [cell, text] of Object.entries({ name: laneName(lane, differ), ...cells })) row.querySelector(`[data-cell="${cell}"]`)!.textContent = text;
      };
      const kn = (force: number): string => t('{n} кН', { n: num(force / 1000, 1) });
      const measured = differ === 'type' && water === 0 && isMeasured(this.curves[i]!, comparison.road);
      const floats = mpsToKmh(Math.min(...lane.floats) as MetresPerS);
      put('ty-grip', {
        friction: `${measured ? '' : '≈'}${num(lane.friction, 2)}`,
        speed: limitText(lane, differ),
        floats: paved ? (floats > 200 ? t('понад 200') : num(floats)) : '—',
      });
      put('ty-patch', { patch: `${num(lane.patch.length)} × ${num(lane.patch.width)}`, dry: t('{n} %', { n: num(100 * lane.patch.dry) }) });
      put('ty-wheel', { asked: kn(lane.wheels[0].asked), holds: kn(lane.wheels[0].holds) });
    });
    this.put('ty-grip-note', [
      t('«≈» — оцінка. «Межа» — найбільша швидкість усього авто в цьому повороті.'),
      !paved ? '' : water > 0 ? t('«Спливає» — швидкість, на якій вода підіймає першу вісь.') : t('«Спливає» — швидкість, на якій калюжа {n} підіймає першу вісь.', { n: mm(PUDDLE) }),
    ].filter(Boolean).join(' '));
    this.put('ty-patch-note', t('Оцінка для авто, що стоїть рівно. Площу задають вага й тиск, а ширина міняє лише форму.'));
    this.put('ty-wheel-note', t('Важче авто просить у шин більше, але й притискає їх міцніше, тож межа швидкості в усіх авто майже однакова.'));
  }

  private writeSays(): void {
    const { comparison, state } = this;
    const says = verdict(comparison);
    this.put('ty-verdict', says);
    this.put('ty-reason', state.differ === 'type' ? typeReason(comparison) : (this.waterCode?.reason(comparison) ?? ''));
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
    const heading = compareHeading(comparison, (id) => carBodyById(id)!.name);
    this.ctx.title.set({
      ...heading,
      walk: compareWalk(state.types[0]!, this.kept()),
      actions: this.figuresShown ? [{ key: 'ty-figures', label: leftLabel(), run: () => this.toggleFigures() }] : [],
    });
    document.title = t('{title}. Анатомія авто', { title: heading.title });
  }

  /** What the neighbours keep of the comparison: its car, its road and its settings, but not the other lanes. */
  private kept(): Record<string, string> {
    const { t: _types, ...query } = queryOf(this.state, this.ctx.router.current.query);
    return Object.fromEntries(Object.entries(query).filter((entry): entry is [string, string] => entry[1] !== undefined));
  }

  /** A narrow or a low desktop has room for one side panel: the left one waits behind a button of the title. A phone has it in the top bar. */
  private wantsFigures(): boolean {
    return !phoneLayout() && (!roomForBoth() || !this.ctx.panels.isOpen('left'));
  }

  private toggleFigures(): void {
    const { panels } = this.ctx;
    const open = !panels.isOpen('left');
    panels.setOpen('left', open);
    if (open && !roomForBoth()) panels.setOpen('right', false);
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
      labels: comparison.lanes.map((lane) => {
        const name = laneName(lane, this.state.differ);
        return { long: `${name} · ${holdsTo(lane, this.state.differ)}`, short: name };
      }),
    });
    const scale = this.bend.enlarged(outline);
    this.put('ty-scale', scale > 1.05 ? t('авто намальовано ×{n}', { n: num(scale, 1) }) : '');
    this.ctx.time.clock(Math.min(this.clock, comparison.ends));
  }

  private drawWater(): void {
    if (this.water) this.water.draw(this.state, this.comparison);
    else this.fetchWater();
  }

  private readonly fetchWater = (): void => {
    if (this.waterComing) return;
    this.waterComing = true;
    const coming = withDictionaries(['tyres', 'tyres-water-chart', 'tyre-names'], () => import('./water-panel.ts'));
    this.ctx.loading.part(coming, this.fetchWater);
    coming.then(
      (code) => {
        this.waterCode = code;
        this.water = new code.WaterPanel(this.el<HTMLCanvasElement>('ty-water'), (water) => this.edit({ water }, 'water'));
        this.water.resize();
        this.writeSays();
        this.chartDirty = true;
      },
      // The shell has said so, and asks for it again (ctx.loading).
      () => (this.waterComing = false),
    );
  };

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
      this.borrow(() => results.getAttribute('aria-label') ?? '', (v) => results.setAttribute('aria-label', v), leftLabel()),
      // The body's classes are another section's modes but for the shell's own.
      this.borrow(() => body.className, (v) => (body.className = v), [BODY_CLASS, ...(body.classList.contains(PANEL_CLOSED) ? [PANEL_CLOSED] : [])].join(' ')),
    ];
    slots.partCard.hidden = true;
    keys.use(TYRE_KEY_CONTEXTS);
    panels.frame({ kind: 'catalogue', settings: true, left: true, first: 'settings' });
    panels.setOpen('right', !small);
    panels.setOpen('left', !small && roomForBoth());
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
