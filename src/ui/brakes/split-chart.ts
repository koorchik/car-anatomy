// The plan of the scene 'A split road': the road from above to one scale, what lies on its two halves, the lane the car
// is to keep, and on it the ways of two cars laid one over the other, with the cars where they are now. splitPlan() is
// pure, for the tests; SplitChart draws it and moves the cars.

import { t } from '../../i18n/t.ts';
import { carOutline, type PathCar, type PathPoint } from '../../scene/brakes/path-trace.ts';
import { roadShare } from '../../brakes/grip.ts';
import type { SurfaceId } from '../../vehicle/surface.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { esc, num, surfaceName } from './words.ts';

export const PLAN = { w: 480, h: 164, top: 4, bottom: 18, left: 6, right: 8 } as const;
/** Kept clear round the ways, m. */
const ROOM_M = 3;
/** A car every so often along its way, s, and as many at most. */
const STROBE_S = 0.5;
const STROBES = 14;

/** Metres of the road to pixels of the plan: x along the road, y to its left, which is up. */
export interface PlanScale {
  px: number;
  x(m: number): number;
  y(m: number): number;
}

/** The scale both ways fit at, from the foot's touch at `brakeAtM` on; the line of the road stays in sight. */
export function splitPlan(ways: ReadonlyArray<readonly PathPoint[]>, laneHalfM: number): PlanScale {
  let [x0, x1, y0, y1] = [0, 20, -laneHalfM - ROOM_M, laneHalfM + ROOM_M];
  for (const way of ways)
    for (const [x, y] of way) {
      x0 = Math.min(x0, x - ROOM_M);
      x1 = Math.max(x1, x + ROOM_M);
      y0 = Math.min(y0, y - ROOM_M);
      y1 = Math.max(y1, y + ROOM_M);
    }
  const w = PLAN.w - PLAN.left - PLAN.right;
  const h = PLAN.h - PLAN.top - PLAN.bottom;
  const px = Math.min(w / (x1 - x0), h / (y1 - y0));
  // What is left over goes to both sides of the road alike.
  const up = PLAN.top + (h - px * (y1 - y0)) / 2;
  return { px, x: (m) => PLAN.left + (m - x0) * px, y: (m) => up + (y1 - m) * px };
}

const r1 = (v: number): string => String(Math.round(v * 10) / 10);
const line = (way: readonly PathPoint[], s: PlanScale): string => way.map(([x, y], i) => `${i ? 'L' : 'M'}${r1(s.x(x))} ${r1(s.y(y))}`).join('');

export const splitChartHtml = (): string => `<section class="dash-col brk-sp-plan-col"><svg class="brk-chart brk-sp-plan" id="brk-sp-plan" viewBox="0 0 ${PLAN.w} ${PLAN.h}" role="img" aria-label="${esc(t('Шлях авто згори проти прямої, поруч із другим заїздом'))}">
      <g id="brk-sp-plan-road"></g>
      <g class="brk-sp-other"><path class="brk-sp-way" id="brk-sp-plan-other"/><g id="brk-sp-plan-other-was"></g><path class="brk-sp-car" id="brk-sp-plan-other-car"/><text class="brk-c-name" id="brk-sp-plan-other-a">A</text></g>
      <g class="brk-sp-now"><path class="brk-sp-way ahead" id="brk-sp-plan-ahead"/><path class="brk-sp-way" id="brk-sp-plan-now" pathLength="1"/><g id="brk-sp-plan-now-was"></g><path class="brk-sp-car" id="brk-sp-plan-now-car"/></g>
      <g id="brk-sp-plan-text"></g>
    </svg></section>`;

export class SplitChart {
  private readonly el: (id: string) => SVGElement;
  private scale: PlanScale | null = null;
  /** Along the way shown, m, by its points. */
  private gone: number[] = [];
  private way: readonly PathPoint[] = [];

  constructor(root: ParentNode) {
    this.el = (id) => root.querySelector<SVGElement>(`#brk-sp-plan-${id}`)!;
  }

  /** The two ways over the road; `brakeAtM` is where the foot came down. */
  show(now: readonly PathPoint[], other: readonly PathPoint[] | null, car: PathCar, tyre: TyreId, sides: readonly [left: SurfaceId, right: SurfaceId], laneHalfM: number, brakeAtM: number): void {
    const s = splitPlan(other ? [now, other] : [now], laneHalfM);
    this.scale = s;
    this.way = now;
    this.gone = [0];
    for (let i = 1; i < now.length; i++) this.gone.push(this.gone[i - 1]! + Math.hypot(now[i]![0] - now[i - 1]![0], now[i]![1] - now[i - 1]![1]));
    const base = PLAN.h - PLAN.bottom;
    const mid = s.y(0);
    const edge = (m: number): string => `<path class="brk-sp-lane" d="M0 ${r1(s.y(m))}H${PLAN.w}"/>`;
    const span = (PLAN.w - PLAN.left - PLAN.right) / s.px;
    const step = [10, 20, 50, 100, 200].find((m) => span / m <= 7) ?? 500;
    const ticks = Array.from({ length: Math.floor((span - brakeAtM) / step) + 1 }, (_, i) => i * step).filter((m) => s.x(brakeAtM + m) < PLAN.w - 14);
    this.el('road').innerHTML = `<rect class="brk-sp-side ${sides[0]}" x="0" y="0" width="${PLAN.w}" height="${r1(mid)}"/>
      <rect class="brk-sp-side ${sides[1]}" x="0" y="${r1(mid)}" width="${PLAN.w}" height="${r1(base - mid)}"/>
      ${edge(laneHalfM)}${edge(-laneHalfM)}<path class="brk-sp-line" d="M0 ${r1(mid)}H${PLAN.w}"/>
      ${ticks.map((m, i) => `<path class="brk-c-axis" d="M${r1(s.x(brakeAtM + m))} ${base}v4"/><text class="brk-c-num" x="${r1(s.x(brakeAtM + m))}" y="${PLAN.h - 2}" text-anchor="${i ? 'middle' : 'start'}">${i ? esc(t('{n} м', { n: num(m) })) : '0'}</text>`).join('')}`;
    this.el('text').innerHTML = `<text class="brk-c-name" x="${PLAN.w - 6}" y="${PLAN.top + 11}" text-anchor="end">${esc(sideText(tyre, sides[0]))}</text><text class="brk-c-name" x="${PLAN.w - 6}" y="${base - 5}" text-anchor="end">${esc(sideText(tyre, sides[1]))}</text>`;
    const outline = carOutline(car);
    const shape = outline.map(([ahead, left], i) => `${i ? 'L' : 'M'}${r1(ahead * s.px)} ${r1(-left * s.px)}`).join('') + 'Z';
    const was = (way: readonly PathPoint[]): string => strobes(way).map((p) => `<path class="brk-sp-was" d="${shape}" transform="${this.place(p)}"/>`).join('');
    const path = line(now, s);
    this.el('now').setAttribute('d', path);
    this.el('ahead').setAttribute('d', path);
    this.el('now-was').innerHTML = was(now);
    this.el('now-car').setAttribute('d', shape);
    this.el('other').setAttribute('d', other ? line(other, s) : '');
    this.el('other-was').innerHTML = other ? was(other) : '';
    this.el('other-car').setAttribute('d', other ? shape : '');
    // Beside where it stopped, on the side away from the other way.
    const last = other?.at(-1);
    const below = last && last[1] < now.at(-1)![1];
    this.el('other-a').setAttribute('x', last ? r1(s.x(last[0])) : '-20');
    this.el('other-a').setAttribute('y', last ? r1(s.y(last[1]) + (below ? 22 : -12)) : '-20');
  }

  /** The cars now; the way of this one behind it is drawn full. */
  move(now: PathPoint, other: PathPoint | null): void {
    if (!this.scale) return;
    this.el('now-car').setAttribute('transform', this.place(now));
    if (other) this.el('other-car').setAttribute('transform', this.place(other));
    const { way, gone } = this;
    let i = 0;
    while (i < way.length - 1 && way[i + 1]![3] <= now[3]) i++;
    const share = gone.at(-1)! > 0 ? gone[i]! / gone.at(-1)! : 0;
    this.el('now').setAttribute('stroke-dasharray', `${share.toFixed(4)} 2`);
  }

  private place([x, y, yaw]: PathPoint): string {
    const s = this.scale!;
    return `translate(${r1(s.x(x))} ${r1(s.y(y))}) rotate(${r1((-yaw * 180) / Math.PI)})`;
  }
}

/** Places along a way at even times, but not the first and the last. */
export function strobes(way: readonly PathPoint[]): PathPoint[] {
  const end = way.at(-1)?.[3] ?? 0;
  const every = Math.max(STROBE_S, end / STROBES);
  const out: PathPoint[] = [];
  for (const p of way) if (p[3] >= (out.length + 1) * every && p[3] < end - every / 2) out.push(p);
  return out;
}

const sideText = (tyre: TyreId, id: SurfaceId): string => t('{road}: тримає {n} %', { road: surfaceName(id), n: num(100 * roadShare(tyre, id)) });
