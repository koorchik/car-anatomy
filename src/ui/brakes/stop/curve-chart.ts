// The dash's chart: the whole way to a standstill against the speed, a curve a lane, with a dot at the speed set now. The
// dot is the computed stop; the curve goes through it by the law of the square (curveM). The straight dashed line under
// them is the reaction alone, which only grows with the speed.

import { t } from '../../../i18n/t.ts';
import { num } from '../words.ts';
import { SPEED } from './comparison.ts';
import { curveM, totalM, type LaneResult } from './results.ts';
import { laneColours } from './stop-view.ts';

const FONT = "'Fira Sans', system-ui, sans-serif";
/** The most lines the distance's axis has. */
const LINES = 5;
const STEPS = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000] as const;

/** The end of the speeds' axis: some way past the speed set, so that the dot stands on its curve and not at its end. */
export const chartEnd = (speedKmh: number): number => Math.min(SPEED.max, Math.max(80, Math.ceil((speedKmh * 1.4) / 20) * 20));

export class CurveChart {
  private readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private inks: { lanes: string[]; bone: string; dim: string; rule: string } | null = null;
  private width = 0;
  private height = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d')!;
  }

  resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    const [w, h] = [Math.round(this.width * dpr), Math.round(this.height * dpr)];
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  draw(results: readonly LaneResult[], speedKmh: number): void {
    const { g, width, height } = this;
    if (width < 60 || height < 40) return;
    if (!this.inks) {
      const css = getComputedStyle(this.canvas);
      const read = (ink: string): string => css.getPropertyValue(ink).trim();
      this.inks = { lanes: laneColours(this.canvas), bone: read('--bone'), dim: read('--bone-dim'), rule: read('--rule') };
    }
    const { lanes, bone, dim, rule } = this.inks;
    g.clearRect(0, 0, width, height);
    const done = results.map((r, i) => ({ r, i })).filter(({ r }) => r.stop);
    const vMax = chartEnd(speedKmh);
    // Until the first run has come, the reaction alone sets the scale.
    const reactionM = (results[0]?.reactionS ?? 0) * (vMax / 3.6);
    const most = Math.max(20, 1.05 * reactionM, ...done.map(({ r }) => curveM(r, vMax)));
    const step = STEPS.find((s) => most / s <= LINES) ?? 1000;
    const [left, right, top, bottom] = [40, width - 12, 16, height - 18];
    const x = (kmh: number): number => left + (kmh / vMax) * (right - left);
    const y = (m: number): number => bottom - (m / most) * (bottom - top);
    const text = (words: string, px: number, py: number, align: CanvasTextAlign, colour = dim): void => {
      g.font = `11.5px ${FONT}`;
      g.textAlign = align;
      g.fillStyle = colour;
      g.fillText(words, px, py);
    };
    g.lineWidth = 1;
    g.strokeStyle = rule;
    g.beginPath();
    for (let m = 0; m <= most; m += step) {
      g.moveTo(left, Math.round(y(m)) + 0.5);
      g.lineTo(right, Math.round(y(m)) + 0.5);
      text(num(m), left - 5, y(m) + 4, 'right');
    }
    g.stroke();
    text(t('м'), left + 4, 11, 'left');
    const tick = vMax > 120 ? 40 : 20;
    // The axis's end carries the unit: a number that would run into it stays out.
    for (let v = 0; v < vMax; v += tick) if (x(v) < right - 70) text(num(v), x(v), height - 4, 'center');
    text(t('{v} км/год', { v: num(vMax) }), right, height - 4, 'right');
    g.strokeStyle = dim;
    g.setLineDash([4, 4]);
    g.beginPath();
    g.moveTo(x(speedKmh), top);
    g.lineTo(x(speedKmh), bottom);
    const [any] = results;
    if (any) {
      g.moveTo(x(0), y(0));
      g.lineTo(x(vMax), y(reactionM));
    }
    g.stroke();
    g.setLineDash([]);
    if (any) {
      // Over the line's end where the lanes leave it room, under it where the axis does, and else not at all.
      const end = y(reactionM);
      const lowest = Math.min(...done.map(({ r }) => curveM(r, 0.92 * vMax)), most);
      if (end - y(lowest) > 20) text(t('реакція'), right, end - 5, 'right');
      else if (bottom - end > 18) text(t('реакція'), right, end + 14, 'right');
    }
    // The longest way first, so that a shorter one is not hidden where two run together.
    done.sort((a, b) => totalM(b.r)! - totalM(a.r)!);
    for (const { r, i } of done) {
      g.strokeStyle = lanes[i]!;
      g.lineWidth = 2;
      g.beginPath();
      for (let px = left; px <= right; px += 3) g.lineTo(px, y(curveM(r, ((px - left) / (right - left)) * vMax)));
      g.stroke();
    }
    for (const { r, i } of done) {
      g.beginPath();
      g.arc(x(speedKmh), y(totalM(r)!), 4.5, 0, 2 * Math.PI);
      g.fillStyle = lanes[i]!;
      g.fill();
      g.strokeStyle = bone;
      g.lineWidth = 1.25;
      g.stroke();
    }
  }
}
