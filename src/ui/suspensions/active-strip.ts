// The active-suspension scene's strip (stage P14): the whole road along the bottom, in seconds, and three lines over
// it in millimetres: the road under the wheel, the body with the passive damper (pale) and the body with the chosen
// mode. A line marks the moment the 3D plays. The run is fixed between changes, so everything but that line is drawn
// once into a layer and a frame only copies it.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { ACTIVE_SETTLE_S, type ActiveTrace } from '../../suspension/active-scene.ts';

export const ACTIVE_COLORS = { road: 'rgba(111, 125, 120, 0.9)', passive: '#ffd9a0', mode: '#7fd3ff' } as const;
const PAD = { left: 34, right: 8, top: 8, bottom: 18 };

const fmt = (v: number, digits: number): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits });

export const activeLegendHtml = (): string => `<div class="susp-strip-legend">
    <span style="--c: ${ACTIVE_COLORS.road}">${t('Дорога, мм')}</span>
    <span style="--c: ${ACTIVE_COLORS.passive}">${t('Кузов, пасивна')}</span>
    <span style="--c: ${ACTIVE_COLORS.mode}" id="susp-active-legend-mode"></span>
  </div>`;

export class ActiveStrip {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly layer: HTMLCanvasElement;
  private readonly layerCtx: CanvasRenderingContext2D | null;
  private passive: ActiveTrace | null = null;
  private mode: ActiveTrace | null = null;
  private stale = true;
  private width = 0;
  private height = 0;
  private tau = Number.NaN;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.layer = document.createElement('canvas');
    this.layerCtx = this.layer.getContext('2d');
  }

  /** The two runs (null while one is being computed: the old picture stays). */
  set(passive: ActiveTrace | null, mode: ActiveTrace | null): void {
    this.passive = passive;
    this.mode = mode;
    this.stale = true;
    this.draw(this.tau);
  }

  resize(): void {
    const box = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = Math.max(1, Math.round(box.width));
    this.height = Math.max(1, Math.round(box.height));
    for (const c of [this.canvas, this.layer]) {
      c.width = Math.round(this.width * dpr);
      c.height = Math.round(this.height * dpr);
    }
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.layerCtx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.stale = true;
    this.draw(this.tau);
  }

  private get seconds(): number {
    const tr = this.mode ?? this.passive;
    return tr ? tr.n * tr.dt - ACTIVE_SETTLE_S : 1;
  }

  private xOf(s: number): number {
    return PAD.left + (s / this.seconds) * (this.width - PAD.left - PAD.right);
  }

  /** Draws the strip with the playhead at `tau` s from the start of the run (settling included). */
  draw(tau: number): void {
    this.tau = tau;
    const ctx = this.ctx;
    if (!ctx || this.width < 80 || this.height < 40 || !(this.mode ?? this.passive)) return;
    if (this.stale) {
      this.drawLayer();
      this.stale = false;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.layer, 0, 0);
    const dpr = this.canvas.width / this.width;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!Number.isFinite(tau)) return;
    const x = Math.round(this.xOf(Math.max(0, tau - ACTIVE_SETTLE_S))) + 0.5;
    ctx.strokeStyle = 'rgba(255, 179, 107, 0.9)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, PAD.top);
    ctx.lineTo(x, this.height - PAD.bottom);
    ctx.stroke();
  }

  private drawLayer(): void {
    const ctx = this.layerCtx;
    if (!ctx) return;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);
    const traces = [this.passive, this.mode].filter((tr): tr is ActiveTrace => tr !== null);
    const first = Math.round(ACTIVE_SETTLE_S / traces[0]!.dt);
    let lo = Infinity;
    let hi = -Infinity;
    for (const tr of traces) {
      for (let i = first; i < tr.n; i++) {
        lo = Math.min(lo, tr.roadZ[i]!, tr.bodyZ[i]!);
        hi = Math.max(hi, tr.roadZ[i]!, tr.bodyZ[i]!);
      }
    }
    lo = Math.floor((lo * 1000 - 5) / 10) * 10;
    hi = Math.ceil((hi * 1000 + 5) / 10) * 10;
    const y0 = h - PAD.bottom;
    const y1 = PAD.top;
    const yOf = (m: number): number => y0 - ((m * 1000 - lo) / (hi - lo)) * (y0 - y1);
    ctx.save();
    ctx.font = '11px "Fira Sans", sans-serif';
    ctx.strokeStyle = 'rgba(236, 230, 214, 0.1)';
    ctx.fillStyle = 'rgba(180, 192, 187, 0.95)';
    ctx.lineWidth = 1;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const stepMm = hi - lo > 80 ? 20 : 10;
    for (let v = Math.ceil(lo / stepMm) * stepMm; v <= hi; v += stepMm) {
      const y = Math.round(yOf(v / 1000)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(PAD.left, y);
      ctx.lineTo(w - PAD.right, y);
      ctx.stroke();
      ctx.fillText(fmt(v, 0), PAD.left - 4, y);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const total = this.seconds;
    const every = total > 16 ? 4 : 2;
    for (let s = 0; s <= total + 1e-9; s += every) {
      const x = Math.round(this.xOf(s)) + 0.5;
      ctx.fillText(s === 0 ? t('{value} с', { value: 0 }) : fmt(s, 0), x, y0 + 3);
    }
    const line = (tr: ActiveTrace, key: 'roadZ' | 'bodyZ', color: string, width: number): void => {
      const cols = Math.max(1, Math.round(w - PAD.left - PAD.right));
      const per = Math.max(1, Math.floor((tr.n - first) / cols));
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      const v = tr[key];
      ctx.beginPath();
      // Each column goes through its lowest and highest sample: a short hump between two columns still shows.
      for (let i = first, k = 0; i < tr.n; i += per, k++) {
        let a = v[i]!;
        let b = a;
        for (let j = i + 1; j < Math.min(tr.n, i + per); j++) [a, b] = [Math.min(a, v[j]!), Math.max(b, v[j]!)];
        const x = this.xOf((i - first) * tr.dt);
        if (k === 0) ctx.moveTo(x, yOf(a));
        else ctx.lineTo(x, yOf(a));
        if (b !== a) ctx.lineTo(x, yOf(b));
      }
      ctx.stroke();
    };
    const base = traces[0]!;
    // The road as ground under its line, so the two bodies stand out above it.
    ctx.fillStyle = 'rgba(111, 125, 120, 0.22)';
    ctx.beginPath();
    ctx.moveTo(this.xOf(0), y0);
    for (let i = first; i < base.n; i += Math.max(1, Math.floor((base.n - first) / Math.max(1, w)))) ctx.lineTo(this.xOf((i - first) * base.dt), yOf(base.roadZ[i]!));
    ctx.lineTo(this.xOf((base.n - 1 - first) * base.dt), y0);
    ctx.closePath();
    ctx.fill();
    line(base, 'roadZ', ACTIVE_COLORS.road, 1.2);
    if (this.passive) line(this.passive, 'bodyZ', ACTIVE_COLORS.passive, 1.3);
    if (this.mode) line(this.mode, 'bodyZ', ACTIVE_COLORS.mode, 2);
    ctx.restore();
  }
}
