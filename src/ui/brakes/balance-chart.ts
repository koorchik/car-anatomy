// The chart of the balance scene: the brake force of the front axle along, of the rear one up, both over the car's
// weight and to one scale, so that a diagonal is a deceleration. On it the ideal parabola (both axles use the same
// friction), the line of the car's own split with whatever its valve does to it, where the two cross, the edges the tyres
// hold on this road, the same parabola of the car the split came from, and the live point: what the brakes ask, and once
// a wheel is locked what the tyres give. The brakes remembered as A have a line and a crossing of their own.
//
// chartLines() is pure, for the tests; BalanceChart draws it and moves the points.

import { brakeForces, idealDecelG, idealFrontShare, rearLiftG, transferPerG, type BrakeCar, type BrakeSplit } from '../../brakes/balance.ts';
import { t } from '../../i18n/t.ts';
import { esc, inG } from './words.ts';

/** A point of the chart: the axles' forces over the weight, g. */
export type Point = readonly [front: number, rear: number];

export interface ChartLines {
  ideal: Point[];
  split: Point[];
  /** What the front tyres and the rear ones hold; they meet on the parabola at the friction of the road. */
  frontEdge: Point[];
  rearEdge: Point[];
  twin: Point[] | null;
  /** Where the brakes with their valve are ideal; null when they never are, or that is no braking the chart shows. */
  crossing: { at: Point; g: number } | null;
}

/** What the chart has room for, g. */
export const CHART = { front: 1.16, rear: 0.62 } as const;
/** The decelerations of its diagonals, g. */
const DIAGONALS = [0.4, 0.8, 1.2] as const;
const STEPS = 60;

const parabola = (car: BrakeCar, toG: number): Point[] =>
  Array.from({ length: STEPS + 1 }, (_, i): Point => {
    const z = (toG * i) / STEPS;
    const front = Math.min(1, idealFrontShare(car, z));
    return [front * z, (1 - front) * z];
  });

export function chartLines(car: BrakeCar, split: BrakeSplit, mu: number, twin: BrakeCar | null, demandG: number): ChartLines {
  const k = transferPerG(car);
  const f = car.frontShare;
  const span = (at: (s: number) => Point): Point[] => [at(0), at(1)];
  const g = idealDecelG(car, split);
  return {
    ideal: parabola(car, Math.min(rearLiftG(car), CHART.front + CHART.rear)),
    split: Array.from({ length: STEPS + 1 }, (_, i): Point => {
      const at = brakeForces(car, split, (demandG * i) / STEPS);
      return [at.front, at.rear];
    }),
    // front = μ·(f + k·(front + rear)), and rear = μ·(1 − f − k·(front + rear)).
    frontEdge: span((s) => [(mu * (f + k * s * CHART.rear)) / (1 - mu * k), s * CHART.rear]),
    rearEdge: span((s) => [s * CHART.front, Math.max(0, (mu * (1 - f - k * s * CHART.front)) / (1 + mu * k))]),
    twin: twin && parabola(twin, Math.min(rearLiftG(twin), CHART.front + CHART.rear)),
    crossing: g !== null && g > 0.05 ? { at: [idealFrontShare(car, g) * g, (1 - idealFrontShare(car, g)) * g], g } : null,
  };
}

/** Pixels of the drawing for a g, and its margins. */
const PX = 300;
const BOX = { left: 8, top: 8, bottom: 22, right: 6 } as const;
const W = BOX.left + CHART.front * PX + BOX.right;
const H = BOX.top + CHART.rear * PX + BOX.bottom;
const x = (front: number): number => BOX.left + front * PX;
const y = (rear: number): number => BOX.top + (CHART.rear - rear) * PX;
const r1 = (v: number): string => String(Math.round(v * 10) / 10);
const path = (points: readonly Point[]): string => points.map(([a, b], i) => `${i ? 'L' : 'M'}${r1(x(a))} ${r1(y(b))}`).join('');

export const balanceChartHtml = (): string => `<section class="dash-col brk-chart-col"><svg class="brk-chart" id="brk-chart" viewBox="0 0 ${r1(W)} ${r1(H)}" role="img">
      <defs><clipPath id="brk-chart-clip"><rect x="${BOX.left}" y="${BOX.top}" width="${r1(CHART.front * PX)}" height="${r1(CHART.rear * PX)}"/></clipPath></defs>
      <g id="brk-chart-lines"></g>
      <circle class="brk-c-given" id="brk-c-given" r="6"/>
      <circle class="brk-c-asked" id="brk-c-asked" r="6"/>
    </svg></section>`;

export class BalanceChart {
  private readonly svg: SVGElement;
  private readonly lines: SVGElement;
  private readonly asked: SVGElement;
  private readonly given: SVGElement;

  /** Works the markup of balanceChartHtml inside `root`. */
  constructor(root: ParentNode) {
    this.svg = root.querySelector('#brk-chart')!;
    this.lines = root.querySelector('#brk-chart-lines')!;
    this.asked = root.querySelector('#brk-c-asked')!;
    this.given = root.querySelector('#brk-c-given')!;
  }

  /** Everything but the live point. `twinName` stands at the other car's parabola; `a` is what is compared with. */
  draw(lines: ChartLines, twinName: string | null, a: Pick<ChartLines, 'ideal' | 'split' | 'crossing'> | null = null): void {
    const base = y(0);
    const { crossing, twin } = lines;
    const grid = DIAGONALS.map((g) => `<path class="brk-c-grid" d="${path([[g, 0], [Math.max(0, g - CHART.rear), Math.min(g, CHART.rear)]])}"/>`).join('');
    const gridText = DIAGONALS.filter((g) => g <= CHART.front - 0.05)
      .map((g) => `<text class="brk-c-num" x="${r1(x(g))}" y="${r1(base + 15)}" text-anchor="middle">${esc(inG(g))}</text>`)
      .join('');
    let mark = '';
    // Past the edge of the chart it is a figure of the panel alone.
    if (crossing && crossing.at[0] <= CHART.front && crossing.at[1] <= CHART.rear) {
      const [cx, cy] = [x(crossing.at[0]), y(crossing.at[1])];
      mark = `<circle class="brk-c-cross" cx="${r1(cx)}" cy="${r1(cy)}" r="4.5"/><text class="brk-c-cross-text" x="${r1(cx - 6)}" y="${r1(cy - 12)}" text-anchor="end">${esc(inG(crossing.g))}</text>`;
    }
    let remembered = '';
    if (a) {
      const own = path(a.ideal);
      const at = a.crossing?.at;
      const end = [...a.split].reverse().find(([front, rear]) => front <= CHART.front - 0.04 && rear <= CHART.rear - 0.04) ?? a.split[0]!;
      // The load in the boot moves the ideal curve as well.
      remembered = `${own === path(lines.ideal) ? '' : `<path class="brk-c-a ideal" d="${own}"/>`}<path class="brk-c-a" d="${path(a.split)}"/>${at ? `<circle class="brk-c-a-cross" cx="${r1(x(at[0]))}" cy="${r1(y(at[1]))}" r="4"/>` : ''}<text class="brk-c-a-text" x="${r1(x(end[0]) + 4)}" y="${r1(y(end[1]) + 12)}">A</text>`;
    }
    this.lines.innerHTML = `<g clip-path="url(#brk-chart-clip)">${grid}
      <path class="brk-c-edge" d="${path(lines.frontEdge)}"/><path class="brk-c-edge" d="${path(lines.rearEdge)}"/>
      ${twin ? `<path class="brk-c-twin" d="${path(twin)}"/>` : ''}
      <path class="brk-c-ideal" d="${path(lines.ideal)}"/>${remembered}<path class="brk-c-split" d="${path(lines.split)}"/>${mark}</g>
      <path class="brk-c-axis" d="M${BOX.left} ${BOX.top}V${r1(base)}H${r1(W - BOX.right)}"/>${gridText}
      <text class="brk-c-name" x="${BOX.left + 6}" y="${BOX.top + 11}">${esc(t('↑ сила ззаду'))}</text>
      <text class="brk-c-name" x="${r1(W - BOX.right)}" y="${r1(base - 6)}" text-anchor="end">${esc(t('сила спереду →'))}</text>`;
    this.svg.setAttribute(
      'aria-label',
      crossing
        ? t('Гальмівна сила передньої осі проти задньої: лінія гальм перетинає ідеальну криву на {g}', { g: inG(crossing.g) })
        : t('Гальмівна сила передньої осі проти задньої: лінія гальм не перетинає ідеальної кривої'),
    );
    this.svg.dataset.twin = twinName ?? '';
  }

  /** The live point: what the brakes ask, and what the tyres give, which is another place once an axle is locked. */
  move(asked: Point, given: Point, locked: boolean): void {
    const at = (el: SVGElement, [front, rear]: Point): void => {
      el.setAttribute('cx', r1(x(Math.min(CHART.front, front))));
      el.setAttribute('cy', r1(y(Math.min(CHART.rear, rear))));
    };
    at(this.asked, asked);
    at(this.given, given);
    this.svg.classList.toggle('locked', locked);
  }
}
