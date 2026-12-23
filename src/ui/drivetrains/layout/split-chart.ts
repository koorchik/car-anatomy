// The chart of the scene 'Why 41:59': how hard the car can pull away at every front share of the torque, from rear drive
// at the left to front drive at the right, with the best share marked. The dots are the car itself: the runs that are
// over and the one going now. Under the curve, on the same axis, a bar shows how far the centre that stands there can
// move the share. Shares and accelerations come from split-run.ts; nothing is computed here but pixels.

import { CURVE_POINTS, type SplitCurve, type SplitResult } from '../../../drive-layout/split-run.ts';
import { t } from '../../../i18n/t.ts';
import { num, splitLabel } from '../words.ts';

const FONT = "'Fira Sans', system-ui, sans-serif";
/** Two labels on the axis need this much between their middles, px. */
const LABEL_GAP = 46;

export interface SplitPicture {
  curve: SplitCurve;
  /** The share the car is made with. */
  factory: number;
  /** The share the visitor's slider holds; null while another device stands there. */
  split: number | null;
  /** The least and the most the front axle can get. */
  range: readonly [number, number];
  /** The car now, on the curve at its share of the force at the road and on the bar at its shafts'; a share of NaN is a car that does not pull. */
  live: SplitResult | null;
  /** The runs that are over on this road, but the one shown as `live`. */
  past: readonly SplitResult[];
}

export class SplitChart {
  private readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private inks = { bone: '', dim: '', rule: '', best: '', band: '' };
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
    const w = Math.round(this.width * dpr);
    const h = Math.round(this.height * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  draw(p: SplitPicture): void {
    const { g, width, height } = this;
    if (width < 60 || height < 60) return;
    if (!this.inks.bone) {
      const css = getComputedStyle(this.canvas);
      const read = (name: string): string => css.getPropertyValue(name).trim();
      this.inks = { bone: read('--bone'), dim: read('--bone-dim'), rule: read('--rule'), best: read('--ignition'), band: read('--intake') };
    }
    const { bone, dim, rule, best, band } = this.inks;
    g.clearRect(0, 0, width, height);
    const [left, right, top] = [34, width - 12, 20];
    const bar = height - 28;
    const bottom = bar - 10;
    const step = p.curve.bestG > 0.6 ? 0.25 : 0.1;
    const most = Math.ceil((1.02 * p.curve.bestG) / step) * step;
    const x = (s: number): number => left + s * (right - left);
    const y = (a: number): number => bottom - (a / most) * (bottom - top);
    const text = (words: string, px: number, py: number, align: CanvasTextAlign, ink = dim): void => {
      g.font = `12px ${FONT}`;
      g.textAlign = align;
      g.fillStyle = ink;
      g.fillText(words, px, py);
    };
    const line = (x0: number, y0: number, x1: number, y1: number, ink: string, w = 1): void => {
      g.strokeStyle = ink;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
    };
    for (let k = 0; k * step <= most + 1e-9; k++) {
      const at = Math.round(y(k * step)) + 0.5;
      line(left, at, right, at, rule);
      text(num(k * step, step === 0.25 ? 2 : 1), left - 6, at + 4, 'right');
    }
    text(t('g'), left - 6, 11, 'right');

    // What the centre can do with the share.
    g.fillStyle = rule;
    g.fillRect(left, bar, right - left, 8);
    const [from, to] = [x(p.range[0]), x(p.range[1])];
    g.fillStyle = band;
    g.fillRect(Math.min(from, to - 3), bar, Math.max(3, to - from), 8);

    g.strokeStyle = bone;
    g.lineWidth = 2;
    g.beginPath();
    for (let k = 0; k < CURVE_POINTS; k++) g.lineTo(x(k / (CURVE_POINTS - 1)), y(p.curve.g[k]!));
    g.stroke();

    // The best share: its line down to the bar, its name over the plot, turned in at the edges.
    g.setLineDash([4, 3]);
    line(x(p.curve.best), top - 4, x(p.curve.best), bar + 8, best, 1.5);
    g.setLineDash([]);
    const label = t('найкращий {split}', { split: splitLabel(p.curve.best) });
    const half = 52;
    const middle = Math.min(right - half, Math.max(left + half, x(p.curve.best)));
    text(label, middle, top - 8, 'center', best);

    // The shares worth a name on the axis; the car's own stays, the round ones give way to it.
    const axis = height - 6;
    text(splitLabel(p.factory), x(p.factory), axis, 'center', bone);
    line(x(p.factory), bar - 4, x(p.factory), bar + 11, bone);
    for (const s of [0, 0.25, 0.5, 0.75, 1]) {
      if (Math.abs(x(s) - x(p.factory)) < LABEL_GAP) continue;
      text(splitLabel(s), s === 0 ? left - 4 : s === 1 ? right + 8 : x(s), axis, s === 0 ? 'left' : s === 1 ? 'right' : 'center');
    }

    // What the slider's share allows, before any run.
    const dot = (s: number, a: number, r: number, fill: string | null, ink: string): void => {
      g.beginPath();
      g.arc(x(s), y(a), r, 0, 2 * Math.PI);
      if (fill) {
        g.fillStyle = fill;
        g.fill();
      }
      g.strokeStyle = ink;
      g.lineWidth = 1.5;
      g.stroke();
    };
    if (p.split !== null) dot(p.split, p.curve.g[Math.round(p.split * (CURVE_POINTS - 1))]!, 5.5, null, bone);
    for (const run of p.past) dot(run.thrust, run.g, 3, dim, dim);
    if (p.live && Number.isFinite(p.live.share)) {
      const s = Math.min(1, Math.max(0, p.live.share));
      const road = Math.min(1, Math.max(0, p.live.thrust));
      line(x(road), y(p.live.g), x(s), bar + 8, band, 1.5);
      dot(road, p.live.g, 4.5, band, bone);
      g.fillStyle = bone;
      g.fillRect(x(s) - 1.5, bar - 3, 3, 14);
    }
  }
}
