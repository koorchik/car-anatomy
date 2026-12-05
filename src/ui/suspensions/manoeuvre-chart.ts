// The handling scene's chart for the manoeuvres of stage P12b (suspensions plan, the handling scene): one line of the
// car (B) drawn up to the moment shown, the line of setup A faint beside it, and for the moose test the lanes of the
// track as boxes. The step steer draws the yaw rate against time, the moose test the car's path from above, braking in
// a turn the car's distance off its circle against time. Canvas only; the scene gives it numbers.

import { numberLocale } from '../../i18n/locale.ts';
import { HANDLING_COLORS } from './handling-chart.ts';

/** One line: x and y per sample, drawn from `from` to `n`. */
export interface ChartLine {
  x: ArrayLike<number>;
  y: ArrayLike<number>;
  from: number;
  n: number;
}

export interface ManoeuvreChartData {
  title: string;
  xLabel: string;
  /** Digits of the axis labels. */
  xDigits: number;
  yDigits: number;
  run: ChartLine;
  /** Setup A's line, or null. */
  reference: ChartLine | null;
  /** Boxes drawn behind the lines (the lanes), in the chart's units. */
  boxes?: ReadonlyArray<{ x0: number; x1: number; y0: number; y1: number }>;
  /** A level drawn dashed (the steady value), or NaN. */
  level?: number;
  /** A vertical mark (the brakes going on), or NaN. */
  mark?: number;
}

const fmt = (v: number, digits: number): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−');

/** The axis labels, formatted once each (toLocaleString is slow for every frame). */
const labels = new Map<string, string>();
const label = (v: number, digits: number): string => {
  const key = `${numberLocale} ${digits} ${v}`;
  let s = labels.get(key);
  if (s === undefined) labels.set(key, (s = fmt(v, digits)));
  return s;
};

/** A round step for an axis spanning `span`. */
function niceStep(span: number): number {
  const raw = span / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

export class ManoeuvreChart {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private width = 0;
  private height = 0;
  private data: ManoeuvreChartData | null = null;
  private shown = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  set(data: ManoeuvreChartData): void {
    this.data = data;
    this.draw(this.shown);
  }

  resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const box = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, Math.round(box.width));
    this.height = Math.max(1, Math.round(box.height));
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.draw(this.shown);
  }

  /** Draws the car's line up to sample `shown` (fractional). */
  draw(shown: number): void {
    this.shown = shown;
    const ctx = this.ctx;
    const d = this.data;
    if (!ctx || !d || this.width < 40 || this.height < 40) return;
    ctx.clearRect(0, 0, this.width, this.height);
    const lines = [d.run, d.reference].filter((l): l is ChartLine => !!l && l.n > l.from);
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const l of lines) {
      for (let k = l.from; k < l.n; k++) {
        const x = l.x[k]!;
        const y = l.y[k]!;
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
    }
    for (const b of d.boxes ?? []) {
      x0 = Math.min(x0, b.x0);
      x1 = Math.max(x1, b.x1);
      y0 = Math.min(y0, b.y0);
      y1 = Math.max(y1, b.y1);
    }
    if (Number.isFinite(d.level ?? Number.NaN)) {
      y0 = Math.min(y0, d.level!);
      y1 = Math.max(y1, d.level!);
    }
    if (!Number.isFinite(x0) || !Number.isFinite(y0)) return;
    y0 = Math.min(y0, 0);
    if (x1 - x0 < 1e-6) x1 = x0 + 1;
    if (y1 - y0 < 1e-6) y1 = y0 + 1;
    const ys = niceStep(y1 - y0);
    y0 = Math.floor(y0 / ys) * ys;
    y1 = Math.ceil(y1 / ys) * ys;
    const pad = { l: 34, r: 10, t: 16, b: 14 };
    const left = pad.l;
    const top = pad.t;
    const pw = this.width - pad.l - pad.r;
    const ph = this.height - pad.t - pad.b;
    ctx.font = '11px "Fira Sans", sans-serif';
    ctx.fillStyle = 'rgba(236, 230, 214, 0.85)';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(d.title, 4, 1, this.width - 8);
    ctx.strokeStyle = 'rgba(236, 230, 214, 0.16)';
    ctx.lineWidth = 1;
    ctx.strokeRect(left, top, pw, ph);
    ctx.fillStyle = 'rgba(236, 230, 214, 0.6)';
    ctx.textAlign = 'right';
    ctx.fillText(label(y1, d.yDigits), left - 4, top - 1);
    ctx.textBaseline = 'bottom';
    ctx.fillText(label(y0, d.yDigits), left - 4, top + ph + 1);
    ctx.textBaseline = 'top';
    ctx.textAlign = 'center';
    ctx.fillText(d.xLabel, left + pw / 2, top + ph + 1);
    ctx.textAlign = 'left';
    ctx.fillText(label(Math.round(x0 * 10 ** d.xDigits) / 10 ** d.xDigits, d.xDigits), left, top + ph + 1);
    ctx.textAlign = 'right';
    ctx.fillText(label(Math.round(x1 * 10 ** d.xDigits) / 10 ** d.xDigits, d.xDigits), left + pw, top + ph + 1);
    const X = (v: number): number => left + ((v - x0) / (x1 - x0)) * pw;
    const Y = (v: number): number => top + ((y1 - v) / (y1 - y0)) * ph;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, pw, ph);
    ctx.clip();
    ctx.fillStyle = 'rgba(236, 230, 214, 0.09)';
    for (const b of d.boxes ?? []) ctx.fillRect(X(b.x0), Y(b.y1), X(b.x1) - X(b.x0), Y(b.y0) - Y(b.y1));
    if (y0 < 0 && y1 > 0) {
      ctx.strokeStyle = 'rgba(236, 230, 214, 0.2)';
      ctx.beginPath();
      ctx.moveTo(left, Y(0));
      ctx.lineTo(left + pw, Y(0));
      ctx.stroke();
    }
    ctx.setLineDash([2, 4]);
    ctx.strokeStyle = HANDLING_COLORS.base;
    if (Number.isFinite(d.level ?? Number.NaN)) {
      ctx.beginPath();
      ctx.moveTo(left, Y(d.level!));
      ctx.lineTo(left + pw, Y(d.level!));
      ctx.stroke();
    }
    if (Number.isFinite(d.mark ?? Number.NaN)) {
      ctx.beginPath();
      ctx.moveTo(X(d.mark!), top);
      ctx.lineTo(X(d.mark!), top + ph);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    const draw = (l: ChartLine, n: number, color: string, width: number): void => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let k = l.from; k < n; k++) (k > l.from ? ctx.lineTo(X(l.x[k]!), Y(l.y[k]!)) : ctx.moveTo(X(l.x[k]!), Y(l.y[k]!)));
      ctx.stroke();
    };
    if (d.reference && d.reference.n > d.reference.from) draw(d.reference, d.reference.n, HANDLING_COLORS.factory, 1.3);
    const upto = Math.min(d.run.n, Math.floor(shown) + 1);
    if (upto > d.run.from) {
      draw(d.run, upto, HANDLING_COLORS.run, 2.2);
      const k = upto - 1;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(X(d.run.x[k]!), Y(d.run.y[k]!), 3, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.restore();
  }
}
