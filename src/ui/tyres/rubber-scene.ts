// The scene «Rubber» of a type's page (#/tyres/<type>?s=rubber, stage T3c): one block of its tread, a hundred times life
// size and cut open, on asphalt stones, on snow or on ice. The temperature changes it under the hand: cold rubber stays
// on the peaks, warm rubber flows round them, overheated rubber smears. «Slide» moves it past every stone of the road
// once, slowed down. The friction is the type's (rubber-reading.ts); the shape is a drawing of the mechanism.

import * as THREE from 'three';
import './rubber.css';
import { t } from '../../i18n/t.ts';
import { treadColour } from '../../scene/tyres/heat-colour.ts';
import type { RubberRoad } from '../../scene/tyres/rubber-look.ts';
import { RubberModel, type RubberFrame } from '../../scene/tyres/rubber-model.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import type { PanelSizes, StatusCard, TimeCapabilities, Viewport } from '../../shell/section.ts';
import { Celsius, FrictionCoefficient, Millimetres, Seconds } from '../../shared/units.ts';
import { treadMarks } from '../../tyres/warmth.ts';
import { ActionColumn } from '../widgets/action-column.ts';
import { dashHeight } from '../widgets/dash-size.ts';
import { Chart } from '../widgets/line-chart.ts';
import { ticks } from './patch-curves.ts';
import { SAYS, SCALE_NOTE, rubberAboutHtml, rubberDashHtml, rubberFiguresHtml, rubberSetupHtml, type RubberRow } from './rubber-markup.ts';
import { readRubber, rubberCurve, rubberQueryOf, rubberStateOf, SLIDE, SLIDE_S, type RubberReading } from './rubber-reading.ts';
import { titleRoom } from './room.ts';
import type { CompareState } from './state.ts';
import type { TypeHost, TypeScene } from './type-scene.ts';
import { TYRE_NAMES } from '../../data/tyre-names.ts';
import { degrees, inSentence, num } from './words.ts';

/** The cut from in front, turned a little to show the tail of the block and the road it has passed. */
const HOME: readonly [number, number, number] = [0.9, 0.24, 0.26];
const BODY_CLASS = 'ty-rubber';
/** Where the block stands before it slides: a stone under its middle and a hollow behind it. */
const START = Millimetres(12);
/** The share of the slide in which the sipes fill. */
const FILLS_IN = 0.35;
/** A stage this wide has the title and the status card side by side, px; on a narrower one the block gives way to the card by its whole width. */
const ROOMY = 900;
const BESIDE_CARD = 300;
/** Where the status card ends in a low window, px from its top. */
const UNDER_CARD = 195;
/** The tool row there takes two lines, for this scene has the choice of its slowdown, px: the rubber on the road stands over them. */
const TWO_TOOL_ROWS = 130;
/** Of the stage's free part: the block may come close to its edges, the road runs past them. */
const FILLS = 0.93;
const INK = '#f1efe6';
const DIM = '#8fa4ab';

export class RubberScene implements TypeScene {
  readonly id = 'rubber' as const;
  readonly opens = 'slowdown' as const;
  readonly goLabel = t('Ковзнути блоком');
  readonly ownWords = true as const;
  readonly ownRoad = true as const;
  readonly setup = rubberSetupHtml;
  readonly about = rubberAboutHtml;
  readonly figures = rubberFiguresHtml;
  readonly dash = rubberDashHtml;
  readonly stateOf = rubberStateOf;
  readonly queryOf = rubberQueryOf;
  private host!: TypeHost;
  private state!: CompareState;
  private reading!: RubberReading;
  private model: RubberModel | null = null;
  private chart!: Chart;
  private card!: StatusCard;
  /** Seconds into the slide; null while the block stands. */
  private slid: Seconds | null = null;
  private readonly shape: RubberFrame = { tread: Celsius(20), friction: FrictionCoefficient(1), travel: START, filled: 1 };
  /** The figures and the chart are out of date; and the chart's canvas its size. */
  private stale = true;
  private unsized = true;
  private readonly heat = new THREE.Color();

  mount(host: TypeHost): void {
    this.host = host;
    this.chart = new Chart(host.el<HTMLCanvasElement>('typ-rubber-chart'));
    this.card = host.ctx.status.card('tyre-rubber');
    new ActionColumn(host.el('typ-rubber-action'), { primary: () => this.go() });
    onSegment(host.el('typ-rubber-road'), (road) => host.edit({ surface: road as RubberRoad }, null));
    host.el('typ-rubber-heat').querySelector('input')!.addEventListener('input', (event) => {
      host.edit({ rubber: Celsius(Number((event.target as HTMLInputElement).value)) }, null);
    });
    host.el('typ-rubber-usual').addEventListener('click', () => host.edit({ rubber: null }, null));
  }

  enter(state: CompareState): void {
    this.slid = null;
    document.body.classList.add(BODY_CLASS);
    this.change(state);
    // Posed before the stage gets it: the stage frames a model by its bounds at once.
    this.model = new RubberModel(this.reading);
    this.pose();
    this.host.show(this.model, { home: HOME, fitScale: FILLS });
    this.card.show(true);
  }

  leave(): void {
    this.slid = null;
    this.model = null;
    this.card.show(false);
    document.body.classList.remove(BODY_CLASS);
  }

  change(state: CompareState): void {
    this.state = state;
    this.reading = readRubber(state);
    this.model?.setKind(this.reading);
    this.stale = true;
  }

  go(): void {
    this.slid = Seconds(0);
  }

  laidOut(): void {
    this.unsized = true;
  }

  /** Between both panels the status card has no room beside the title and comes down over the stage: the block stands to its left. */
  cover(viewport: Viewport): PanelSizes['cover'] {
    const { width, small } = viewport;
    const { panels } = this.host.ctx;
    const right = panels.isOpen('right') ? 380 : 0;
    const left = panels.isOpen('left') ? 320 : 0;
    // In a low window the page keeps the title's side free, so the block stands under the card.
    if (titleRoom(viewport, left, right) > 0) return { top: UNDER_CARD, bottom: dashHeight(212, false) + TWO_TOOL_ROWS };
    const free = width - right - left;
    return small || free > ROOMY ? undefined : { right: right + BESIDE_CARD };
  }

  time(): TimeCapabilities {
    return {
      modes: ['slowdown'],
      slowdown: [0.01, 0.005, 0.002],
      unavailable: {
        slow: t('Тут немає двигуна: ковзання сповільнює «Уповільнення»'),
        readable: t('Тут нічого не крутиться: ковзання сповільнює «Уповільнення»'),
        real: t('Блок проїжджає п’ять сантиметрів за двадцяту частку секунди: у реальному часі цього не встигнеш побачити'),
      },
    };
  }

  frame(dt: number): void {
    let moved = false;
    if (this.slid !== null && dt > 0) {
      this.slid = Seconds(this.slid + dt * this.host.ctx.time.factor);
      if (this.slid >= SLIDE_S) this.slid = null;
      moved = true;
    }
    if (this.unsized) {
      this.unsized = false;
      this.chart.resize();
      this.stale = true;
    }
    if (moved || this.stale) this.pose();
    if (!this.stale) return;
    this.stale = false;
    this.draw();
    this.write();
  }

  /** Every frame of the slide: allocates nothing. */
  private pose(): void {
    const { shape, reading, slid } = this;
    const share = slid === null ? 1 : slid / SLIDE_S;
    shape.tread = reading.tread;
    shape.friction = reading.friction;
    shape.travel = (START + share * SLIDE.way) as Millimetres;
    shape.filled = Math.min(1, share / FILLS_IN);
    this.model?.update(shape);
  }

  private draw(): void {
    const { reading } = this;
    const { xs, own, beside } = rubberCurve(reading);
    const dry = reading.road === 'dry';
    const top = 1.12 * Math.max(...own, ...(beside ?? []));
    this.chart.draw({
      x: [xs[0]!, xs.at(-1)!], y: [0, top], xTicks: dry ? [-20, 20, 60, 100, 140] : [-20, -15, -10, -5, 0], yTicks: ticks(top),
      xTitle: dry ? t('гума, °C') : t('дорога, °C'), yTitle: '',
      series: [...(beside ? [{ xs, ys: beside, color: DIM, width: 1.5, dash: [5, 4] }] : []), { xs, ys: own, color: INK, width: 2.2 }],
      marks: [{ kind: 'dot', x: reading.tread, y: reading.friction, color: INK }],
    });
  }

  // ---- What the scene says

  private write(): void {
    const { host, reading, state } = this;
    const { type, road, tread, friction, best, beside, says } = reading;
    const dry = road === 'dry';
    const { title, text } = SAYS[says]();
    this.card.set({ title, text: `${text} ${SCALE_NOTE()}`, tone: says === 'smears' ? 'warn' : 'info' });

    setSegment(host.el('typ-rubber-road'), road);
    const heat = host.el('typ-rubber-heat');
    heat.hidden = !dry;
    host.el('typ-rubber-cold').hidden = dry;
    const input = heat.querySelector('input')!;
    if (dry && Number(input.value) !== tread) input.value = String(tread);
    input.setAttribute('aria-valuetext', degrees(tread));
    heat.querySelector('output')!.textContent = degrees(tread);
    const { from, to } = treadMarks(type);
    heat.querySelector('.ty-note')!.textContent = `${t('Вікно цього типу — від {from} до {to} °C (оцінка).', { from: num(from), to: num(to) })} ${state.rubber === null ? t('Зараз гума така, як після звичайної їзди, коли дорога має {road}.', { road: degrees(state.temperature) }) : ''}`;
    host.el('typ-rubber-usual').hidden = state.rubber === null;

    const rows: Readonly<Record<RubberRow, readonly [string, string] | null>> = {
      tread: [t('Гума'), degrees(tread)],
      friction: [t('Тертя зараз'), num(friction, 2)],
      best: best && [t('Найбільше, за {at}', { at: degrees(best.tread) }), num(best.friction, 2)],
      left: best && [t('Лишилося від найбільшого'), t('{n} %', { n: num((100 * friction) / best.friction) })],
      beside: beside && [t('Поруч: {type}', { type: TYRE_NAMES[beside.type] }), num(beside.friction, 2)],
    };
    for (const line of host.el('typ-rubber-figures').querySelectorAll<HTMLElement>('tr')) {
      const row = rows[line.dataset.row as RubberRow];
      line.hidden = !row;
      if (!row) continue;
      line.querySelector('th')!.textContent = row[0];
      line.querySelector('td')!.textContent = row[1];
    }
    host.put('typ-rubber-status', {
      dry: () => t('Найбільше тертя — середнє з тестів цього типу або оцінка за ними. Наскільки воно падає поза робочим вікном, оцінено для кожного типу.'),
      snow: () => t('Тертя на снігу — з тестів гальмування або оцінка за ними. Як воно залежить від температури, ніхто не опублікував.'),
      ice: () => t('За 0 і за −14 °C тертя виміряно, а між ними проведено пряму. Для решти типів узято частку від тертя фрикційних шин.'),
    }[road]());
    host.put('typ-rubber-chart-note', road === 'snow' && beside ? t('пунктиром — {type}; вплив температури не виміряно', { type: inSentence(beside.type) }) : dry ? t('оцінка') : beside ? t('пунктиром — без шипів') : '');
    host.put('typ-rubber-mu', num(friction, 2));
    host.el('typ-rubber-water').hidden = road !== 'ice';
    const swatch = host.el('typ-rubber-swatch');
    swatch.hidden = !dry;
    swatch.style.background = `#${treadColour(type, tread, this.heat).getHexString()}`;
    host.put('typ-rubber-at', best ? t('{at}: {n} % від найбільшого', { at: degrees(tread), n: num((100 * friction) / best.friction) }) : degrees(tread));
    host.el('typ-rubber-action').querySelector('.action-status')!.textContent = title;
  }

  /** For checks in the browser. */
  get shown(): RubberReading {
    return this.reading;
  }
}
