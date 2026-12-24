// The braking and acceleration scene's chart (suspensions plan, the pitch scene, step 3): the body's pitch against the
// longitudinal acceleration, from the tyres' braking limit to their drive limit, for the car as shown (bright) and the
// same car with 0 % and 100 % anti-dive (pale, dashed), with a line at the acceleration shown. The load transfer is the
// same on every line, which the scene's caption says with the model's numbers. Canvas only; the scene gives it numbers.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { DEG_PER_RAD, G } from '../../shared/units.ts';

export interface PitchSeries {
  label: string;
  color: string;
  faint: boolean;
  /** Longitudinal accelerations, m/s², and the body's pitch at each, rad (positive nose down). */
  ax: number[];
  pitch: number[];
}

const fmt = (v: number, digits: number): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−');

export class PitchChart {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private width = 0;
  private height = 0;
  private series: PitchSeries[] = [];
  private cursor = 0;
  /** The series or the size changed since the last drawing. */
  private stale = true;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  set(series: PitchSeries[]): void {
    this.series = series;
    this.stale = true;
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
    this.stale = true;
    this.draw(this.cursor);
  }

  /** Draws with the line at `ax`, m/s²; nothing to do when neither the line nor the series moved. */
  draw(ax: number): void {
    if (!this.stale && ax === this.cursor) return;
    this.cursor = ax;
    const ctx = this.ctx;
    if (!ctx || this.width < 40 || this.height < 40) return;
    this.stale = false;
    ctx.clearRect(0, 0, this.width, this.height);
    const series = this.series.filter((s) => s.ax.length > 1);
    if (!series.length) return;
    let xLo = 0;
    let xHi = 0;
    let lo = 0;
    let hi = 0;
    for (const s of series) {
      for (const a of s.ax) (xLo = Math.min(xLo, a / G)), (xHi = Math.max(xHi, a / G));
      for (const p of s.pitch) (lo = Math.min(lo, p * DEG_PER_RAD)), (hi = Math.max(hi, p * DEG_PER_RAD));
    }
    lo = Math.floor(lo * 2) / 2;
    hi = Math.ceil(hi * 2) / 2;
    if (hi - lo < 1) hi = lo + 1;
    const pad = { l: 36, r: 10, t: 16, b: 14 };
    const left = pad.l;
    const top = pad.t;
    const pw = this.width - pad.l - pad.r;
    const ph = this.height - pad.t - pad.b;
    const X = (a: number): number => left + ((a / G - xLo) / (xHi - xLo || 1)) * pw;
    const Y = (p: number): number => top + ((hi - p * DEG_PER_RAD) / (hi - lo)) * ph;
    ctx.font = '11px "Fira Sans", sans-serif';
    ctx.fillStyle = 'rgba(236, 230, 214, 0.85)';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(t('Тангаж кузова, ° (угорі ніс униз)'), 4, 1, this.width - 8);
    ctx.strokeStyle = 'rgba(236, 230, 214, 0.16)';
    ctx.lineWidth = 1;
    ctx.strokeRect(left, top, pw, ph);
    ctx.beginPath();
    if (lo < 0 && hi > 0) {
      ctx.moveTo(left, Y(0));
      ctx.lineTo(left + pw, Y(0));
    }
    ctx.moveTo(X(0), top);
    ctx.lineTo(X(0), top + ph);
    ctx.stroke();
    ctx.fillStyle = 'rgba(236, 230, 214, 0.6)';
    ctx.textAlign = 'right';
    ctx.fillText(fmt(hi, 1), left - 4, top - 1);
    ctx.textBaseline = 'bottom';
    ctx.fillText(fmt(lo, 1), left - 4, top + ph + 1);
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(t('гальмо, {value} g', { value: fmt(-xLo, 1) }), left + 2, top + ph + 1);
    ctx.textAlign = 'right';
    ctx.fillText(t('газ, {value} g', { value: fmt(xHi, 1) }), left + pw - 2, top + ph + 1);
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, pw, ph);
    ctx.clip();
    for (const s of [...series].sort((a, b) => Number(b.faint) - Number(a.faint))) {
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = s.faint ? 0.6 : 1;
      ctx.lineWidth = s.faint ? 1.3 : 2.2;
      ctx.setLineDash(s.faint ? [4, 3] : []);
      ctx.beginPath();
      s.ax.forEach((a, i) => (i ? ctx.lineTo(X(a), Y(s.pitch[i]!)) : ctx.moveTo(X(a), Y(s.pitch[i]!))));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(X(ax), top);
    ctx.lineTo(X(ax), top + ph);
    ctx.stroke();
    ctx.restore();
  }
}
