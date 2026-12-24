// The solid-axle rig's chart (stage P6b): the outer (right) wheel's camber to the road against the body's roll, for the
// solid axle and for the same car on an independent axle, with a line at the roll shown. The solid axle's line stays
// flat at its static camber; the independent one leans out with the roll as much as its links do not recover. Canvas
// only; the scene gives it numbers.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { DEG_PER_RAD } from '../../shared/units.ts';

export interface SolidChartSeries {
  color: string;
  faint: boolean;
  /** Roll, rad, and the outer wheel's camber to the road at each, rad. */
  roll: number[];
  camber: number[];
}

const fmt = (v: number, digits: number): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−');

export class SolidChart {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private width = 0;
  private height = 0;
  private series: SolidChartSeries[] = [];
  private cursor = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  set(series: SolidChartSeries[]): void {
    this.series = series;
    this.draw(this.cursor);
  }

  resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const box = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, Math.round(box.width));
    this.height = Math.max(1, Math.round(box.height));
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.draw(this.cursor);
  }

  /** Draws with the line at the roll `rollRad`. */
  draw(rollRad: number): void {
    this.cursor = rollRad;
    const ctx = this.ctx;
    if (!ctx || this.width < 40 || this.height < 40 || !this.series.length) return;
    ctx.clearRect(0, 0, this.width, this.height);
    const xs = this.series.flatMap((s) => s.roll);
    const ys = this.series.flatMap((s) => s.camber.map((c) => c * DEG_PER_RAD));
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const span = Math.max(2, Math.max(...ys.map(Math.abs)) * 1.15);
    const lo = -Math.ceil(span);
    const hi = Math.ceil(span);
    const pad = { l: 30, r: 8, t: 16, b: 14 };
    const pw = this.width - pad.l - pad.r;
    const ph = this.height - pad.t - pad.b;
    const X = (r: number): number => pad.l + ((r - x0) / (x1 - x0)) * pw;
    const Y = (deg: number): number => pad.t + ((hi - deg) / (hi - lo)) * ph;
    ctx.font = '11px "Fira Sans", sans-serif';
    ctx.fillStyle = 'rgba(236, 230, 214, 0.85)';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(t('Розвал зовнішнього колеса відносно дороги, °'), 4, 1, this.width - 8);
    ctx.strokeStyle = 'rgba(236, 230, 214, 0.16)';
    ctx.lineWidth = 1;
    ctx.strokeRect(pad.l, pad.t, pw, ph);
    ctx.beginPath();
    ctx.moveTo(pad.l, Y(0));
    ctx.lineTo(pad.l + pw, Y(0));
    ctx.moveTo(X(0), pad.t);
    ctx.lineTo(X(0), pad.t + ph);
    ctx.stroke();
    ctx.fillStyle = 'rgba(236, 230, 214, 0.6)';
    ctx.textAlign = 'right';
    ctx.fillText(fmt(hi, 0), pad.l - 4, pad.t - 1);
    ctx.textBaseline = 'bottom';
    ctx.fillText(fmt(lo, 0), pad.l - 4, pad.t + ph + 1);
    ctx.textBaseline = 'top';
    ctx.textAlign = 'center';
    ctx.fillText(t('крен кузова, від {lo}° до {hi}°', { lo: fmt(x0 * DEG_PER_RAD, 0), hi: fmt(x1 * DEG_PER_RAD, 0) }), pad.l + pw / 2, pad.t + ph + 1);
    for (const s of [...this.series].sort((a, b) => Number(b.faint) - Number(a.faint))) {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.faint ? 1.5 : 2.5;
      ctx.setLineDash(s.faint ? [5, 4] : []);
      ctx.beginPath();
      s.roll.forEach((r, i) => (i ? ctx.lineTo(X(r), Y(s.camber[i]! * DEG_PER_RAD)) : ctx.moveTo(X(r), Y(s.camber[i]! * DEG_PER_RAD))));
      ctx.stroke();
    }
    ctx.setLineDash([]);
    const cx = X(Math.min(x1, Math.max(x0, rollRad)));
    ctx.strokeStyle = 'rgba(236, 230, 214, 0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, pad.t);
    ctx.lineTo(cx, pad.t + ph);
    ctx.stroke();
  }
}
