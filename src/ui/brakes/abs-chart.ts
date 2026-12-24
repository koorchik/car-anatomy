// The charts of the scene 'ABS'. The slip curve is the site's own tyre (mfForces) at the load of this very moment, with
// where the wheel is on it now and the way it came in the last moments: the tyre lags behind its curve while the slip
// changes fast. The trace is the record around now: the car and its wheel over the road, what the valves do, and the
// pressure at the wheel under the one the foot asks for.

import { VALVE } from '../../brakes/control.ts';
import { STOP_STRIDE, stopCarAt, stopWheelAt, type StopRecord } from '../../brakes/runs/stop-record.ts';
import { t } from '../../i18n/t.ts';
import { percentText } from '../../i18n/units.ts';
import type { Tyre } from '../../vehicle/tyre.ts';
import { slipCurve } from './abs-playback.ts';
import { esc, num } from './words.ts';

const r1 = (v: number): string => String(Math.round(v * 10) / 10);

// ---- The slip curve ----

const S = { w: 330, h: 176, left: 38, right: 8, top: 10, bottom: 24 } as const;
/** The way the point came over this long, s of the record, in so many steps. */
const TAIL_S = 0.12;
const TAIL_STEPS = 12;
/** The curve is drawn anew once the load has gone this far off the one it stands for. */
const LOAD_STEP = 0.03;
const POINTS = 40;

export const slipChartHtml = (): string => `<section class="dash-col brk-a-chart-col"><svg class="brk-chart brk-a-chart" id="brk-a-slip" viewBox="0 0 ${S.w} ${S.h}" role="img" aria-label="${esc(t('Як міцно тримає шина залежно від ковзання колеса'))}">
      <g id="brk-a-slip-frame"></g><path class="brk-a-curve" id="brk-a-slip-curve"/>
      <path class="brk-a-peak" id="brk-a-slip-peak"/><text class="brk-c-num" id="brk-a-slip-peak-text" y="${S.top + 8}"></text>
      <path class="brk-a-tail" id="brk-a-slip-tail"/><circle class="brk-c-asked" id="brk-a-slip-now" r="7"/>
    </svg></section>`;

export class SlipChart {
  private readonly el: (id: string) => SVGElement;
  private tyre!: Tyre;
  private surfaceMu = 1;
  private plough = 0;
  private top = 1;
  private loadN = 0;

  constructor(root: ParentNode) {
    this.el = (id) => root.querySelector<SVGElement>(`#brk-a-slip-${id}`)!;
  }

  /** Another tyre or road: `loadN` is what the wheel carries at rest, the scale is for the most the site's tyres hold on it. */
  show(tyre: Tyre, surfaceMu: number, loadN: number, plough = 0): void {
    this.tyre = tyre;
    this.surfaceMu = surfaceMu;
    this.plough = plough;
    const peak = Math.max(...slipCurve(tyre, 0.5 * loadN, surfaceMu, POINTS, plough).map(([, mu]) => mu));
    this.top = peak * 1.12;
    this.loadN = 0;
    const step = [0.5, 0.2, 0.1, 0.05].find((s) => this.top / s >= 2) ?? 0.05;
    const lines = Array.from({ length: Math.floor(this.top / step) }, (_, i) => (i + 1) * step);
    const base = S.h - S.bottom;
    this.el('frame').innerHTML = `${lines.map((mu) => `<path class="brk-c-grid" d="M${S.left} ${r1(this.y(mu))}H${S.w - S.right}"/><text class="brk-c-num" x="${S.left - 4}" y="${r1(this.y(mu) + 4)}" text-anchor="end">${num(mu, step < 0.1 ? 2 : 1)}</text>`).join('')}
      <path class="brk-c-axis" d="M${S.left} ${S.top}V${base}H${S.w - S.right}"/>
      ${[0, 50, 100].map((p) => `<text class="brk-c-num" x="${r1(this.x(p / 100))}" y="${base + 16}" text-anchor="${p === 0 ? 'start' : p === 100 ? 'end' : 'middle'}">${p === 100 ? esc(t('заблоковано')) : percentText(p)}</text>`).join('')}
      <text class="brk-c-name" x="${S.w - S.right}" y="${base - 6}" text-anchor="end">${esc(t('ковзання →'))}</text>`;
  }

  /** The wheel now: its slip, 0 to 1, force and load, N; `came` gives the slip and μ of some moment ago, s. */
  move(slip: number, forceN: number, loadN: number, came: (ago: number) => readonly [slip: number, mu: number]): void {
    const load = Math.max(200, loadN);
    if (Math.abs(load - this.loadN) > LOAD_STEP * this.loadN) this.curve(load);
    let tail = '';
    for (let i = TAIL_STEPS; i >= 0; i--) {
      const [s, mu] = came((TAIL_S * i) / TAIL_STEPS);
      tail += `${tail ? 'L' : 'M'}${r1(this.x(s))} ${r1(this.y(mu))}`;
    }
    this.el('tail').setAttribute('d', tail);
    const now = this.el('now');
    now.setAttribute('cx', r1(this.x(slip)));
    now.setAttribute('cy', r1(this.y(forceN / load)));
  }

  private curve(loadN: number): void {
    this.loadN = loadN;
    const points = slipCurve(this.tyre, loadN, this.surfaceMu, POINTS, this.plough);
    this.el('curve').setAttribute('d', points.map(([s, mu], i) => `${i ? 'L' : 'M'}${r1(this.x(s))} ${r1(this.y(mu))}`).join(''));
    const [at] = points.reduce((best, p) => (p[1] > best[1] ? p : best));
    const x = r1(this.x(at));
    this.el('peak').setAttribute('d', `M${x} ${S.top}V${S.h - S.bottom}`);
    const text = this.el('peak-text');
    // On gravel the most is at a locked wheel, the chart's right edge: the words stand before the line there.
    const past = at > 0.6;
    text.setAttribute('x', r1(this.x(at) + (past ? -5 : 5)));
    text.setAttribute('text-anchor', past ? 'end' : 'start');
    text.textContent = t('найбільше за {n} %', { n: num(100 * at) });
  }

  private x(slip: number): number {
    return S.left + Math.min(1, Math.max(0, slip)) * (S.w - S.left - S.right);
  }

  private y(mu: number): number {
    return S.h - S.bottom - (Math.min(this.top, Math.max(0, mu)) / this.top) * (S.h - S.top - S.bottom);
  }
}

// ---- The trace ----

const T = { w: 420, h: 176, speedTop: 14, speedEnd: 84, bandTop: 90, bandEnd: 104, pressTop: 112, pressEnd: 170, now: 0.7 } as const;
/** Pixels of the drawing for a second. */
const PX_S = 420;
const CLASS: Readonly<Record<number, string>> = { [VALVE.hold]: 'hold', [VALVE.dump]: 'dump', [VALVE.build]: 'build', [VALVE.pump]: 'build' };

export const traceHtml = (): string => `<section class="dash-col brk-a-chart-col"><svg class="brk-chart brk-a-chart" id="brk-a-trace" viewBox="0 0 ${T.w} ${T.h}" role="img" aria-label="${esc(t('Швидкість авто й колеса, клапани й тиск за останні миті'))}">
      <defs><clipPath id="brk-a-trace-clip"><rect x="0" y="0" width="${T.w}" height="${T.h}"/></clipPath></defs>
      <g clip-path="url(#brk-a-trace-clip)"><g id="brk-a-trace-run"></g></g>
      <path class="brk-a-now" d="M${T.w * T.now} 4V${T.h - 4}"/>
      <text class="brk-c-name" x="4" y="58">${esc(t('швидкість'))}</text><text class="brk-c-name" x="4" y="${T.pressEnd - 20}">${esc(t('тиск'))}</text>
    </svg></section>`;

export class TraceChart {
  private readonly run: SVGElement;
  private at = '';

  constructor(root: ParentNode) {
    this.run = root.querySelector('#brk-a-trace-run')!;
  }

  /** Draws the whole record of a wheel once; move() only slides it. */
  show({ data, samples, sampleS, fromMs }: StopRecord, wheel: number, rollingM: number): void {
    const [u, omega, valve, pressure, driver] = [stopCarAt('u'), stopWheelAt('omega', wheel), stopWheelAt('valve', wheel), stopWheelAt('pressure', wheel), stopWheelAt('driver', wheel)];
    let most = 1;
    for (let i = 0; i < samples; i++) most = Math.max(most, data[i * STOP_STRIDE + pressure]!);
    // What the foot asks may be far over what the tyre lets the wheel have: it only touches the top then.
    const line = (channel: number, value: (v: number) => number): string => {
      let d = '';
      for (let i = 0; i < samples; i++) d += `${i ? 'L' : 'M'}${r1(i * sampleS * PX_S)} ${r1(value(data[i * STOP_STRIDE + channel]!))}`;
      return d;
    };
    const speed = (ms: number): number => T.speedEnd - (Math.min(1.05, Math.max(0, ms / fromMs)) * (T.speedEnd - T.speedTop));
    const press = (pa: number): number => T.pressEnd - Math.min(1.12, pa / most) * ((T.pressEnd - T.pressTop) / 1.12);
    let bands = '';
    let since = 0;
    for (let i = 1; i <= samples; i++) {
      const was = data[(i - 1) * STOP_STRIDE + valve]!;
      if (i < samples && data[i * STOP_STRIDE + valve] === was) continue;
      if (CLASS[was]) bands += `<rect class="brk-a-band" data-phase="${CLASS[was]}" x="${r1(since * sampleS * PX_S)}" y="${T.bandTop}" width="${r1((i - since) * sampleS * PX_S)}" height="${T.bandEnd - T.bandTop}"/>`;
      since = i;
    }
    this.run.innerHTML = `<path class="brk-c-grid" d="M0 ${T.speedEnd}H${r1(samples * sampleS * PX_S)}M0 ${T.pressEnd}H${r1(samples * sampleS * PX_S)}"/>${bands}
      <path class="brk-a-car-line" d="${line(u, speed)}"/><path class="brk-a-wheel-line" d="${line(omega, (v) => speed(v * rollingM))}"/>
      <path class="brk-a-foot-line" d="${line(driver, press)}"/><path class="brk-a-press-line" d="${line(pressure, press)}"/>`;
    this.at = '';
  }

  move(seconds: number): void {
    const at = `translate(${r1(T.w * T.now - seconds * PX_S)} 0)`;
    if (at === this.at) return;
    this.at = at;
    this.run.setAttribute('transform', at);
  }
}
