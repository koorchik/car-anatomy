// The scene «Water» of a type's page (#/tyres/<type>?s=water, stage T3d): the car's front wheel rolls over a glass road
// under water. A wedge grows ahead of the print and under it, and what stands on the road shrinks with the square of the
// speed until the tyre floats. The chart tells the same for this tyre, the type's new and its worn tread, and a small car
// from above tells what is left of the steering. «Get going» takes the wheel from 40 km/h past the speed of floating.
// Every figure comes from water-reading.ts.

import { carBodyById } from '../../data/car-bodies.ts';
import { t } from '../../i18n/t.ts';
import { ROAD_WATER } from '../../scene/palette.ts';
import type { MoveOptions } from '../../scene/stage.ts';
import { WaterModel } from '../../scene/tyres/water-model.ts';
import { phoneLayout } from '../../shell/phone.ts';
import type { PanelSizes, TimeCapabilities, Viewport } from '../../shell/section.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import { KmPerH, kmhToMps, mmToScene, mpsToKmh, type Metres, type MetresPerS, type Millimetres, type SceneUnits, type Seconds } from '../../shared/units.ts';
import { LEAST_OF_HORNE } from '../../tyres/water.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { ActionColumn } from '../widgets/action-column.ts';
import { dashHeight } from '../widgets/dash-size.ts';
import { Chart } from '../widgets/line-chart.ts';
import { outlineOf, type Outline } from './car-above.ts';
import { LOW } from './room.ts';
import type { CompareState } from './state.ts';
import { ROLLS } from './state-code.ts';
import { SCENE_ATTR, type TypeHost, type TypeScene } from './type-scene.ts';
import { LOOKS, looksHtml, WATER_FIGURES, waterAboutHtml, waterDashHtml, waterFiguresHtml, waterSetupHtml, wayHtml, type Look, type WaterFigure } from './water-markup.ts';
import { asNew, asWorn, CHART_SPEEDS, CHART_TESTS, dryCurve, readWater, RUN_S, runSpeed, waterQueryOf, WATER_OPENS, waterStateOf, WAY, wayOf, type WaterReading } from './water-reading.ts';
import { WayView } from './water-way-view.ts';
import { mm, num, speedText } from './words.ts';
import { carNamed } from './state.ts';
import type { QueryText } from '../../shell/routes.ts';

/** From where the wheel is seen: under the glass, a little ahead of it; and beside it, where the wedge shows its height. */
const FROM: Readonly<Record<Look, readonly [number, number, number]>> = { below: [0.4, -0.86, 0.42], aside: [1, 0.1, 0.12] };
/** The picture rolls this much slower than the car would: at its true speed the blocks of the tread are a blur. */
export const SLOWER = 50;
/** The car from above starts here, in the bend, so that a page held still tells its way too. */
const STARTS = 46 as Metres;
/** The strip of effects takes this much of the wheel's side, px: about half its card, since the print leans away from it. */
const STRIP_PX = 170;
/** On an upright phone the tool row and, over it, the strip of effects stand on the dash, px: the print keeps above both. */
const UPRIGHT_STRIP_PX = 124;
/** A phone held upright: its dash scrolls sideways, and its stage is taller than wide. */
const upright = (): boolean => phoneLayout() && window.innerHeight > window.innerWidth;
const INK = '#f1efe6';
const DIM = '#8fa4ab';

export class WaterScene implements TypeScene {
  readonly id = 'water' as const;
  readonly opens = 'readable' as const;
  readonly goLabel = t('Розігнати');
  readonly setup = waterSetupHtml;
  readonly about = waterAboutHtml;
  readonly figures = waterFiguresHtml;
  readonly dash = waterDashHtml;
  private host!: TypeHost;
  private state!: CompareState;
  private model: WaterModel | null = null;
  private action!: ActionColumn;
  private chart!: Chart;
  private wayView!: WayView;
  private way!: HTMLElement;
  /** Stands over the stage, not in the dash. */
  private over = false;
  /** Where the car's band ended when the page was laid out last, px; 0 while it stands in the dash. */
  private covered = 0;
  private looks!: HTMLElement;
  private outline!: Outline;
  private look: Look = 'below';
  private reading!: WaterReading;
  private asNew!: WaterReading;
  private asWorn!: WaterReading;
  /** Seconds into the run; null while the wheel rolls at the visitor's own speed. */
  private run: Seconds | null = null;
  private rolled = 0;
  private driven: number = STARTS;
  private dirty = true;
  private unsized = true;

  mount(host: TypeHost): void {
    this.host = host;
    const made = (html: string): HTMLElement => {
      const template = document.createElement('template');
      template.innerHTML = html;
      return template.content.firstElementChild as HTMLElement;
    };
    this.way = made(wayHtml());
    this.way.setAttribute(SCENE_ATTR, this.id);
    // The page's host counts as the page's own what its mount leaves in the shared places.
    host.el('tyw-action').after(this.way);
    this.looks = made(looksHtml());
    this.chart = new Chart(host.el<HTMLCanvasElement>('tyw-chart'));
    this.wayView = new WayView(host.el<HTMLCanvasElement>('tyw-way'));
    // The band hangs under the title block, whose lines and font come after the first layout.
    new ResizeObserver(() => {
      if (this.model && this.over && this.way.getBoundingClientRect().bottom !== this.covered) host.ctx.panels.relayout();
    }).observe(host.ctx.slots.title.parent);
    this.action = new ActionColumn(host.el('tyw-action'), { primary: () => this.go() });
    this.rolls().addEventListener('input', () => {
      this.run = null;
      host.edit({ rolls: KmPerH(Number(this.rolls().value)) });
    });
    onSegment(this.looks, (look) => {
      this.look = LOOKS.find((id) => id === look) ?? 'below';
      this.aim();
      setSegment(this.looks, this.look);
    });
    host.el('tyw-car').addEventListener('change', (event) => host.edit({ car: carNamed((event.target as HTMLSelectElement).value) }, null));
    host.el('tyw-reset').addEventListener('click', () => {
      this.run = null;
      host.edit(WATER_OPENS, null);
    });
  }

  /** Turns the camera to the look chosen: the whole foot from below, or close by from the side, where the wedge is a few millimetres high. */
  private aim(move: MoveOptions = {}): void {
    const { stage } = this.host.ctx;
    const to = { ...move, direction: FROM[this.look] };
    if (this.look === 'below') stage.focusWhole(to);
    else if (this.model) stage.focus(this.model.foot(), to);
  }

  private rolls(): HTMLInputElement {
    return this.host.el('tyw-rolls').querySelector('input')!;
  }

  stateOf(type: TyreId, query: QueryText): CompareState {
    return waterStateOf(type, query);
  }

  queryOf(state: CompareState, now: QueryText): ReturnType<typeof waterQueryOf> {
    return waterQueryOf(state, now);
  }

  /** The strip of effects tells of the speed the wheel rolls at. */
  chainSpeed({ rolls }: CompareState): MetresPerS {
    return kmhToMps(rolls);
  }

  enter(state: CompareState): void {
    this.run = null;
    this.driven = STARTS;
    // The tool row is the whole section's: a switch left there would stand on its other pages.
    this.host.ctx.tools.add(this.looks);
    this.change(state);
    this.read();
    const { type, size, depth } = this.reading;
    // Posed before the stage gets it: the stage frames a model by its bounds at once.
    this.model = new WaterModel({ type, size, depth });
    this.pose();
    this.host.show(this.model, { home: FROM[this.look] });
    if (this.look === 'aside') this.aim({ durationS: 0 });
  }

  leave(): void {
    this.looks.remove();
    this.run = null;
    this.model = null;
  }

  change(state: CompareState): void {
    this.state = state;
    this.outline = outlineOf(carBodyById(state.car)!);
    this.dirty = true;
  }

  go(): void {
    this.run = 0 as Seconds;
    this.dirty = true;
  }

  rest(): void {
    this.run = null;
  }

  laidOut(): void {
    this.unsized = true;
    this.placeWay();
    // The stage has framed the whole wheel anew.
    if (this.look === 'aside') this.aim({ durationS: 0 });
  }

  /** On a phone held upright the car goes over the wheel, where the whole of it is in sight; elsewhere it has its own column between the button and the chart. */
  private placeWay(): void {
    const over = upright();
    if (this.over === over) return;
    this.over = over;
    this.way.classList.toggle('tyw-over', over);
    this.way.classList.toggle('dash-col', !over);
    if (over) this.host.ctx.slots.status.add(this.way);
    else this.host.el('tyw-action').after(this.way);
  }

  /** Beside the car's band on a phone, and on a desktop past the strip of effects, whose card lies over the wheel's side; a low window has that card over the rim. */
  cover({ small, height }: Viewport): PanelSizes['cover'] {
    if (!small) return height <= LOW.height ? undefined : { right: this.host.ctx.panels.isOpen('right') ? 380 + STRIP_PX : STRIP_PX };
    // The shell asks before it lays the page out, so the band may still stand in the dash.
    this.placeWay();
    this.covered = this.over ? this.way.getBoundingClientRect().bottom : 0;
    return this.covered > 0 ? { top: this.covered, bottom: dashHeight(212, true) + UPRIGHT_STRIP_PX } : undefined;
  }

  time(): TimeCapabilities {
    const blur = t('На справжній швидкості блоки протектора зливаються, тож колесо тут котиться у {n} разів повільніше', { n: SLOWER });
    return { modes: ['readable'], unavailable: { real: blur, slow: t('Тут немає двигуна: швидкість задає повзунок'), slowdown: blur } };
  }

  frame(dt: number): void {
    if (this.run !== null && dt > 0) {
      this.run = (this.run + dt) as Seconds;
      if (this.run >= RUN_S) this.run = null;
      this.dirty = true;
    }
    if (this.unsized) {
      this.unsized = false;
      this.chart.resize();
      this.wayView.resize();
      this.dirty = true;
    }
    if (this.dirty) {
      this.dirty = false;
      this.read();
      this.draw();
      this.write();
    }
    const { speed } = this.reading;
    this.rolled += mmToScene(((1000 * speed * dt) / SLOWER) as Millimetres);
    this.driven = (this.driven + speed * dt) % WAY.length;
    this.pose();
    this.wayView.draw({ way: wayOf(this.reading), outline: this.outline, driven: this.driven as Metres, water: this.state.water > 0, view: this.host.ctx.view.mode });
  }

  private read(): void {
    const { state } = this;
    this.reading = readWater(state);
    const { floats } = this.reading;
    if (this.run !== null) this.reading = readWater(state, kmhToMps(runSpeed(this.run, floats, state.rolls)));
    const { speed } = this.reading;
    this.asNew = readWater(asNew(state), speed);
    this.asWorn = readWater(asWorn(state), speed);
  }

  private pose(): void {
    const { model, reading } = this;
    if (!model) return;
    const { type, size, depth, print, dry, water, speed } = reading;
    model.setLook({ type, size, depth });
    // More of it flies the faster it rolls and the deeper the water [illustration].
    const thrown = Math.min(1, water / 6) * Math.min(1, speed / 25);
    model.update({ print, dry, water, thrown, rolled: this.rolled as SceneUnits });
  }

  private draw(): void {
    const { reading } = this;
    const xs = CHART_SPEEDS;
    const share = (of: WaterReading): number[] => dryCurve(of.floats).map((dry) => 100 * dry);
    this.chart.draw({
      x: [ROLLS.min, ROLLS.max], y: [0, 104], xTicks: [0, 40, 80, 120, 160], yTicks: this.host.phone ? [0, 50, 100] : [0, 25, 50, 75, 100], xTitle: t('км/год'), yTitle: '',
      series: [
        { xs, ys: share(this.asWorn), color: DIM, width: 1.6, dash: [2, 4] },
        { xs, ys: share(this.asNew), color: DIM, width: 1.6, dash: [7, 4] },
        { xs, ys: share(reading), color: INK, width: 2.4 },
      ],
      marks: [
        ...CHART_TESTS.map(({ kmh: [from, to] }) => ({ kind: 'span' as const, x: from, to, y: 0, color: ROAD_WATER.wedge })),
        { kind: 'dot', x: mpsToKmh(reading.speed), y: 100 * reading.dry, color: INK },
      ],
    });
  }

  // ---- What the scene says

  private write(): void {
    const { host, reading, state } = this;
    const { dry, floats, rearFloats, speed, water, depth } = reading;

    const cells = (of: WaterReading): Record<WaterFigure, string> => ({
      floats: Number.isFinite(of.floats) ? num(mpsToKmh(of.floats)) : '—',
      dry: num(100 * of.dry),
      length: num(of.dry * of.print.length),
      carried: num(100 * (1 - of.dry)),
      friction: num(of.friction, 2),
    });
    const rows = { now: cells(reading), new: cells(this.asNew), worn: cells(this.asWorn) };
    const table = host.el('tyw-figures');
    for (const row of WATER_FIGURES) {
      for (const [key, of] of Object.entries(rows)) table.querySelector(`tr[data-row="${row}"] [data-cell="${key}"]`)!.textContent = of[row];
    }
    host.put('tyw-horne', [
      t('За правилом Horne гладка шина з таким тиском на глибокій воді спливає на {v}. Проте шини в тестах спливали раніше, ніж випливає з правила, тож модель бере від нього лише нижню межу: {n} цієї швидкості.', { v: speedText(reading.horne), n: num(LEAST_OF_HORNE, 1) }),
      reading.atLeast ? t('Ця шина вже на цій межі: ні ширина, ні глибша вода тут нічого не міняють.') : '',
    ].filter(Boolean).join(' '));
    const rear = { v: speedText(rearFloats) };
    host.put('tyw-rear', !Number.isFinite(floats) || Math.round(mpsToKmh(rearFloats)) === Math.round(mpsToKmh(floats)) ? ''
      : rearFloats < floats ? t('Задні колеса цього авто ширші: у такій самій воді вони спливли б раніше, на {v}, і справжнє авто могло б занести.', rear)
        : t('Задні колеса цього авто вужчі: у такій самій воді вони спливли б пізніше, на {v}.', rear));

    const input = this.rolls();
    const kmh = Math.round(mpsToKmh(speed));
    if (Number(input.value) !== kmh) input.value = String(kmh);
    input.setAttribute('aria-valuetext', speedText(speed));
    const box = host.el('tyw-rolls');
    box.querySelector('output')!.textContent = speedText(speed);
    box.querySelector('.ty-note')!.textContent = !Number.isFinite(floats)
      ? t('Калюж немає, тож спливати ні на чому.')
      : t('У воді завглибшки {water}, із протектором {tread} шина спливає на {v} (оцінка).', { water: mm(water, water % 1 ? 1 : 0), tread: mm(depth, 1), v: speedText(floats) });

    host.put('tyw-chart-text', Number.isFinite(floats) ? t('спливає на {v}, оцінка', { v: speedText(floats) }) : t('без калюж не спливає'));
    this.action.setLabel(t('Розігнати'), this.run !== null);
    this.action.setStatus(dry > 0 ? t('{v}: на дорозі {n} % плями', { v: speedText(speed), n: num(100 * dry) }) : t('{v}: шина пливе', { v: speedText(speed) }));
    host.put('tyw-way-text', speed === 0 ? t('Авто стоїть.') : {
      holds: () => t('Авто слухається керма: воно входить у поворот.'),
      wide: () => t('Тертя замало: авто виносить із повороту.'),
      straight: () => t('Сухої плями немає: кермо повернуто, а авто їде прямо.'),
    }[wayOf(reading).outcome]());
    host.el<HTMLSelectElement>('tyw-car').value = state.car;
    setSegment(this.looks, this.look);
  }

  /** For checks in the browser. */
  get shown(): WaterReading {
    return this.reading;
  }
}
