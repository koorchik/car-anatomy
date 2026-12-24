// The handling scene's chart (suspensions plan, the handling scene, step 2): the road-wheel steer against the
// lateral acceleration on the skidpad. A car whose tyres did not slip would need L/R at any speed (the dashed level);
// the line rises above it by the understeer, its slope over the linear range is the understeer gradient (the dashed
// fit), and it ends at the limit (the mark). The run is drawn up to the moment shown; the factory car's run stays faint
// behind a changed one. Canvas only; the scene gives it numbers.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { DEG_PER_RAD, G } from '../../shared/units.ts';

/** One run as the chart draws it. */
export interface SteerSeries {
  /** Lateral acceleration, m/s², and steer, rad, per sample; samples before `from` (the run settling on the circle)
   *  and past `n` are not drawn. */
  ay: Float32Array;
  steer: Float32Array;
  from: number;
  n: number;
  /** The fit δ = L/R + intercept + gradient·a_y/g over the linear range, rad and rad per g (NaN until there is one). */
  base: number;
  intercept: number;
  gradient: number;
  /** The limit, m/s², and the sample it was held at (NaN and n until the run has ended). */
  limit: number;
  limitAt: number;
}

/** Samples drawn past the limit. */
const PAST_LIMIT = 15;

const fmt = (v: number, digits: number): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−');

/** The axis labels, formatted once each: the chart draws every frame, and toLocaleString is slow for that. */
const labels = new Map<string, string>();
const label = (v: number, digits: number): string => {
  const key = `${numberLocale} ${digits} ${v}`;
  let s = labels.get(key);
  if (s === undefined) labels.set(key, (s = fmt(v, digits)));
  return s;
};

export const HANDLING_COLORS = { run: '#ff9b3d', fit: 'rgba(236, 230, 214, 0.85)', base: 'rgba(236, 230, 214, 0.45)', factory: 'rgba(124, 196, 255, 0.75)' };

export class HandlingChart {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private width = 0;
  private height = 0;
  private run: SteerSeries | null = null;
  private factory: SteerSeries | null = null;
  private shown = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  /** The run and, when the car was changed, the factory car's run beside it. */
  set(run: SteerSeries, factory: SteerSeries | null): void {
    this.run = run;
    this.factory = factory;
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

  /** Draws the run up to sample `shown` (fractional). */
  draw(shown: number): void {
    this.shown = shown;
    const ctx = this.ctx;
    const run = this.run;
    if (!ctx || !run || this.width < 40 || this.height < 40) return;
    ctx.clearRect(0, 0, this.width, this.height);
    const upto = Math.min(run.n, Math.floor(shown) + 1);
    const runs = [run, this.factory].filter((s): s is SteerSeries => !!s);
    let xMax = 1;
    let hi = run.base * DEG_PER_RAD + 1;
    for (const s of runs) {
      for (let k = s.from; k < s.n; k++) {
        xMax = Math.max(xMax, s.ay[k]! / G);
        hi = Math.max(hi, s.steer[k]! * DEG_PER_RAD);
      }
    }
    xMax = Math.ceil(xMax * 5) / 5;
    // Past the limit the steer runs away as the driver winds on lock: the scale stops a little above the limit's.
    const capAt = (s: SteerSeries): number => {
      let top = 0;
      for (let k = s.from; k < Math.min(s.n, s.limitAt + 1); k++) top = Math.max(top, s.steer[k]! * DEG_PER_RAD);
      return top;
    };
    hi = Math.min(hi, Math.max(...runs.map(capAt)) * 1.25 + 0.5);
    // From a little under L/R, so the rise above it (the understeer) fills the chart; before the run has left its
    // settling there is no steer to scale to, and the top stays above L/R.
    const lo = Math.max(0, Math.floor(run.base * DEG_PER_RAD - 1));
    hi = Math.max(Math.ceil(hi), Math.ceil(run.base * DEG_PER_RAD + 1), lo + 1);
    const pad = { l: 30, r: 10, t: 16, b: 14 };
    const left = pad.l;
    const top = pad.t;
    const pw = this.width - pad.l - pad.r;
    const ph = this.height - pad.t - pad.b;
    ctx.font = '11px "Fira Sans", sans-serif';
    ctx.fillStyle = 'rgba(236, 230, 214, 0.85)';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(t('Кут повороту передніх коліс, °'), 4, 1, this.width - 8);
    ctx.strokeStyle = 'rgba(236, 230, 214, 0.16)';
    ctx.lineWidth = 1;
    ctx.strokeRect(left, top, pw, ph);
    ctx.fillStyle = 'rgba(236, 230, 214, 0.6)';
    ctx.textAlign = 'right';
    ctx.fillText(label(hi, 0), left - 4, top - 1);
    ctx.textBaseline = 'bottom';
    ctx.fillText(label(lo, 0), left - 4, top + ph + 1);
    ctx.textBaseline = 'top';
    ctx.textAlign = 'center';
    ctx.fillText(t('бокове прискорення, g'), left + pw / 2, top + ph + 1);
    ctx.textAlign = 'right';
    ctx.fillText(label(xMax, 1), left + pw, top + ph + 1);
    const X = (a: number): number => left + (a / G / xMax) * pw;
    const Y = (v: number): number => top + ((hi - v * DEG_PER_RAD) / (hi - lo)) * ph;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, pw, ph);
    ctx.clip();
    // L/R: the steer of a car whose tyres do not slip.
    ctx.strokeStyle = HANDLING_COLORS.base;
    ctx.setLineDash([2, 4]);
    ctx.beginPath();
    ctx.moveTo(left, Y(run.base));
    ctx.lineTo(left + pw, Y(run.base));
    ctx.stroke();
    const line = (s: SteerSeries, n: number, color: string, width: number): void => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash([]);
      ctx.beginPath();
      for (let k = s.from; k < n; k++) (k > s.from ? ctx.lineTo(X(s.ay[k]!), Y(s.steer[k]!)) : ctx.moveTo(X(s.ay[k]!), Y(s.steer[k]!)));
      ctx.stroke();
    };
    // Past the limit the driver winds on lock while the car runs wide: a little of that shows, not all.
    const past = (s: SteerSeries): number => Math.min(s.n, s.limitAt + PAST_LIMIT);
    if (this.factory) line(this.factory, past(this.factory), HANDLING_COLORS.factory, 1.3);
    line(run, Math.min(upto, past(run)), HANDLING_COLORS.run, 2.2);
    if (Number.isFinite(run.gradient)) {
      ctx.strokeStyle = HANDLING_COLORS.fit;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      const at = (g: number): number => run.base + run.intercept + run.gradient * g;
      ctx.moveTo(X(0), Y(at(0)));
      ctx.lineTo(X(xMax * G), Y(at(xMax)));
      ctx.stroke();
    }
    if (Number.isFinite(run.limit) && upto >= run.n) {
      ctx.setLineDash([]);
      ctx.strokeStyle = HANDLING_COLORS.run;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(X(run.limit), top);
      ctx.lineTo(X(run.limit), top + ph);
      ctx.stroke();
    }
    // The moment shown.
    if (upto > run.from) {
      const k = Math.min(upto, past(run)) - 1;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(X(run.ay[k]!), Y(run.steer[k]!), 3, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.restore();
  }
}
