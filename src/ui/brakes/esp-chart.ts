// The charts of the scene 'ESP and traction'. Over time: how fast the car turns against what the steering asks, with the
// rule's two limits on a sine with dwell, or how much faster than the road a driven wheel runs; under it the pressure of
// the wheel braked the most, or the motors' torque. And the moose test from above, both cars among its cones.
// timePlan() and moosePlan() are pure, for the tests; EspCharts draws them and moves the moment.

import { t } from '../../i18n/t.ts';
import { carOutline, type PathCar, type PathPoint } from '../../scene/brakes/path-trace.ts';
import { ESP_COLOUR } from '../../scene/palette.ts';
import type { MooseTrack } from '../../suspension/moose.ts';
import { RULE_AT, type EspPlayback } from './esp-playback.ts';
import { PLAN, splitPlan, type PlanScale } from './way-plan.ts';
import { esc, num } from './words.ts';

/** The upper band, the lower one, and the seconds under them. */
export const TIME = { w: 480, h: 164, left: 36, right: 10, top: 16, upEnd: 96, lowTop: 112, lowEnd: 146 } as const;
/** One point of a line for so many samples of a record. */
const THIN = 2;
/** No turn is drawn beyond this, °/s: a car that spins would flatten the rest. */
export const TURN_TOP = 90;

const r1 = (v: number): string => String(Math.round(v * 10) / 10);

export interface TimePlan {
  /** s to pixels, and the values of the two bands to pixels. */
  readonly x: (s: number) => number;
  readonly up: (v: number) => number;
  readonly low: (v: number) => number;
  /** The values the upper band spans, and the most of the lower one. */
  readonly from: number;
  readonly to: number;
  readonly most: number;
}

/** A round step that cuts a span into at most `n` parts. */
export function roundStep(span: number, n: number): number {
  const base = 10 ** Math.floor(Math.log10(span / n));
  return [1, 2, 5, 10].map((k) => k * base).find((s) => span / s <= n) ?? 10 * base;
}

/** The scale of the two bands for these lines; the upper one keeps nought in sight and goes no further than `top`. */
export function timePlan(endS: number, upper: ReadonlyArray<readonly number[]>, lower: ReadonlyArray<readonly number[]>, leastLow: number, top = Infinity): TimePlan {
  let [from, to] = [0, 0];
  for (const line of upper) for (const v of line) {
    from = Math.min(from, Math.max(-top, v));
    to = Math.max(to, Math.min(top, v));
  }
  const room = 0.06 * Math.max(1, to - from);
  if (from < 0) from -= room;
  to += room;
  let most = leastLow;
  for (const line of lower) for (const v of line) most = Math.max(most, v);
  const [a, b] = [from, to];
  return {
    from, to, most,
    x: (s) => TIME.left + (s / endS) * (TIME.w - TIME.left - TIME.right),
    up: (v) => TIME.upEnd - ((Math.min(b, Math.max(a, v)) - a) / (b - a)) * (TIME.upEnd - TIME.top),
    low: (v) => TIME.lowEnd - (Math.max(0, v) / most) * (TIME.lowEnd - TIME.lowTop),
  };
}

const trace = (values: readonly number[], sampleS: number, x: (s: number) => number, y: (v: number) => number): string => {
  let d = '';
  for (let i = 0; i < values.length; i += THIN) d += `${d ? 'L' : 'M'}${r1(x(i * sampleS))} ${r1(y(values[i]!))}`;
  return d;
};

/** The limits of the rule on the turn of a run: where it looks, and how much of the peak may be left there, °/s with the turn's sign. */
export function ruleLimits(play: EspPlayback): Array<{ t: number; limit: number; turns: number; share: number; within: boolean }> {
  const r = play.record.result;
  if (r.event !== 'dwell') return [];
  // The second peak is to the right.
  const peak = -r.peak * (180 / Math.PI);
  return RULE_AT.flatMap(({ t: at, share }, i) => {
    // A run that ended before was never looked at then.
    if (at > play.duration) return [];
    const left = i === 0 ? r.first : r.second;
    return { t: at, share, limit: share * peak, turns: left * peak, within: Math.abs(left) <= share };
  });
}

/** The moose test at one scale with both ways: the room of the plan of 'A split road'. */
export function moosePlan(ways: ReadonlyArray<readonly PathPoint[]>, track: MooseTrack): PlanScale {
  const corners = track.lanes.flatMap(({ x0, x1, yLo, yHi }): PathPoint[] => [[x0, yLo, 0, 0], [x1, yHi, 0, 0]]);
  return splitPlan([...ways, corners], 0);
}

export const espChartHtml = (): string => `<section class="dash-col brk-sp-plan-col brk-e-chart-col">
    <svg class="brk-chart brk-e-chart" id="brk-e-time" viewBox="0 0 ${TIME.w} ${TIME.h}" role="img" aria-label="${esc(t('Як змінюються поворот авто й тиск, порівняно з другим заїздом'))}">
      <g id="brk-e-time-frame"></g>
      <path class="brk-e-other" id="brk-e-time-other"/><path class="brk-e-asked" id="brk-e-time-asked" style="stroke:${ESP_COLOUR.asked}"/><path class="brk-e-now" id="brk-e-time-now"/>
      <path class="brk-e-other" id="brk-e-time-low-other"/><path class="brk-e-low" id="brk-e-time-low"/>
      <g id="brk-e-time-rule"></g><path class="brk-e-at" id="brk-e-time-at" d="M0 ${TIME.top - 6}V${TIME.lowEnd}"/>
    </svg>
    <svg class="brk-chart brk-sp-plan" id="brk-e-plan" viewBox="0 0 ${PLAN.w} ${PLAN.h}" role="img" aria-label="${esc(t('Лосиний тест згори: конуси й шлях обох авто'))}">
      <g id="brk-e-plan-road"></g>
      <g class="brk-sp-other"><path class="brk-sp-way" id="brk-e-plan-other"/><path class="brk-sp-car" id="brk-e-plan-other-car"/></g>
      <g class="brk-sp-now"><path class="brk-sp-way" id="brk-e-plan-now"/><path class="brk-sp-car" id="brk-e-plan-now-car"/></g>
    </svg></section>`;

/** What the time chart shows of two runs of one event. */
export interface TimeLines {
  now: EspPlayback;
  other: EspPlayback | null;
  /** The rolling radii of the wheels, m. */
  radii: ArrayLike<number>;
  /** Under the turn stands the motors' torque in place of the pressure. */
  motors: boolean;
}

export class EspCharts {
  private readonly el: (id: string) => SVGElement;
  private time: TimePlan | null = null;
  private plan: PlanScale | null = null;

  constructor(root: ParentNode) {
    this.el = (id) => root.querySelector<SVGElement>(`#brk-e-${id}`)!;
  }

  /** Which of the two is on the dash. */
  private turnTo(plan: boolean): void {
    this.el('time').classList.toggle('off', plan);
    this.el('plan').classList.toggle('off', !plan);
  }

  showTime({ now, other, radii, motors }: TimeLines): void {
    this.turnTo(false);
    const gas = now.record.result.event === 'gas';
    const upper = (p: EspPlayback): number[] => (gas ? p.spins(radii) : p.turns());
    const lower = (p: EspPlayback): number[] => (motors ? p.engine() : p.pressures());
    const [a, b] = [upper(now), other ? upper(other) : []];
    const [lowA, lowB] = [lower(now), other ? lower(other) : []];
    const asked = gas ? [] : now.asked();
    const end = Math.max(now.duration, other?.duration ?? 0);
    const s = timePlan(end, [a, b, asked], [lowA, lowB], motors ? 100 : 40, gas ? Infinity : TURN_TOP);
    this.time = s;
    const { sampleS } = now.record;
    this.el('time-now').setAttribute('d', trace(a, sampleS, s.x, s.up));
    this.el('time-other').setAttribute('d', other ? trace(b, other.record.sampleS, s.x, s.up) : '');
    this.el('time-asked').setAttribute('d', trace(asked, sampleS, s.x, s.up));
    this.el('time-low').style.stroke = motors ? ESP_COLOUR.turns : ESP_COLOUR.wheel;
    this.el('time-low').setAttribute('d', trace(lowA, sampleS, s.x, s.low));
    this.el('time-low-other').setAttribute('d', other ? trace(lowB, other.record.sampleS, s.x, s.low) : '');
    const step = roundStep(s.to - s.from, 4);
    const lines = Array.from({ length: Math.floor(s.to / step) - Math.ceil(s.from / step) + 1 }, (_, i) => (Math.ceil(s.from / step) + i) * step);
    const right = TIME.w - TIME.right;
    const row = (y: number, text: string): string => `<path class="brk-c-grid" d="M${TIME.left} ${r1(y)}H${right}"/><text class="brk-c-num" x="${TIME.left - 4}" y="${r1(y + 4)}" text-anchor="end">${text}</text>`;
    const lowStep = roundStep(s.most, 2);
    this.el('time-frame').innerHTML = `${lines.map((v) => row(s.up(v), num(v))).join('')}${[0, lowStep].map((v) => row(s.low(v), num(v))).join('')}
      <path class="brk-c-axis" d="M${TIME.left} ${r1(s.up(0))}H${right}"/>
      ${Array.from({ length: Math.floor(end) + 1 }, (_, i) => `<text class="brk-c-num" x="${r1(s.x(i))}" y="${TIME.h - 4}" text-anchor="middle">${i ? esc(t('{n} с', { n: num(i) })) : '0'}</text>`).join('')}
      <text class="brk-c-name" x="${TIME.left + 2}" y="${TIME.top - 5}">${esc(gas ? t('колесо швидше за авто, км/год') : t('швидкість повороту авто, °/с'))}</text>
      <text class="brk-c-name" x="${TIME.left + 2}" y="${TIME.lowTop - 3}">${esc(motors ? t('мотори, Н·м') : t('тиск у гальмі, бар'))}</text>`;
    this.el('time-rule').innerHTML = ruleLimits(now).map(({ t: at, limit, turns, share, within }) => {
      const x = s.x(at);
      return `<path class="brk-e-limit" d="M${r1(x - 9)} ${r1(s.up(limit))}H${r1(x + 9)}M${r1(x)} ${r1(s.up(0))}V${r1(s.up(limit))}"/><circle class="brk-e-found ${within ? 'in' : 'out'}" cx="${r1(x)}" cy="${r1(s.up(turns))}" r="3.5"/><text class="brk-c-num" x="${r1(x)}" y="${r1(s.up(0) - 7)}" text-anchor="middle">${esc(t('до {n} %', { n: num(100 * share) }))}</text>`;
    }).join('');
  }

  showMoose(track: MooseTrack, now: readonly PathPoint[], other: readonly PathPoint[] | null, car: PathCar): void {
    this.turnTo(true);
    this.time = null;
    const s = moosePlan(other ? [now, other] : [now], track);
    this.plan = s;
    const line = (way: readonly PathPoint[]): string => way.map(([x, y], i) => `${i ? 'L' : 'M'}${r1(s.x(x))} ${r1(s.y(y))}`).join('');
    const base = PLAN.h - PLAN.bottom;
    const span = Math.ceil(track.lengthM / 20);
    this.el('plan-road').innerHTML = `<rect class="brk-sp-side" x="0" y="0" width="${PLAN.w}" height="${base}"/>
      ${track.lanes.map(({ x0, x1, yLo, yHi }) => `<path class="brk-sp-lane" d="M${r1(s.x(x0))} ${r1(s.y(yLo))}H${r1(s.x(x1))}M${r1(s.x(x0))} ${r1(s.y(yHi))}H${r1(s.x(x1))}"/>`).join('')}
      ${track.cones.map(({ x, y }) => `<circle cx="${r1(s.x(x))}" cy="${r1(s.y(y))}" r="2.6" style="fill:${ESP_COLOUR.cone}"/>`).join('')}
      ${Array.from({ length: span + 1 }, (_, i) => 20 * i).filter((m) => s.x(m) < PLAN.w - 14).map((m) => `<path class="brk-c-axis" d="M${r1(s.x(m))} ${base}v4"/><text class="brk-c-num" x="${r1(s.x(m))}" y="${PLAN.h - 2}" text-anchor="middle">${m ? esc(t('{n} м', { n: num(m) })) : '0'}</text>`).join('')}`;
    const shape = carOutline(car).map(([ahead, left], i) => `${i ? 'L' : 'M'}${r1(ahead * s.px)} ${r1(-left * s.px)}`).join('') + 'Z';
    this.el('plan-now').setAttribute('d', line(now));
    this.el('plan-other').setAttribute('d', other ? line(other) : '');
    this.el('plan-now-car').setAttribute('d', shape);
    this.el('plan-other-car').setAttribute('d', other ? shape : '');
  }

  /** The moment, s of the record, and both cars now. */
  move(at: number, now: PathPoint, other: PathPoint | null): void {
    if (this.time) {
      this.el('time-at').setAttribute('transform', `translate(${r1(this.time.x(at))} 0)`);
      return;
    }
    const s = this.plan;
    if (!s) return;
    const place = ([x, y, yaw]: PathPoint): string => `translate(${r1(s.x(x))} ${r1(s.y(y))}) rotate(${r1((-yaw * 180) / Math.PI)})`;
    this.el('plan-now-car').setAttribute('transform', place(now));
    if (other) this.el('plan-other-car').setAttribute('transform', place(other));
  }
}
