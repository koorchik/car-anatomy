// A small chart of the dash over the time of a run: a few lines in their own colours, a head at the moment shown, a mark
// at the moment that matters, and a dashed line to compare with. The lines carry their names at the right end, so the
// chart needs no legend. The caller keeps the numbers; this only draws.

import { num } from '../words.ts';

const FONT = "'Fira Sans', system-ui, sans-serif";
/** Two names at the right end stand at least this far apart, px. */
const NAME_GAP = 13;
/** And two times on the axis, px. */
const TICK_PX = 30;
/** Between the last figure of the axis and its end in words, px. */
const TICK_GAP = 5;
/** What is less than this share of the largest value under zero is let run over the axis. */
const NEGLIGIBLE = 0.02;

export interface ChartLine {
  name: string;
  colour: string;
  /** A number a sample; NaN where the line has ended, as a shorter run to compare with. */
  values: Float64Array;
  width?: number;
  dashed?: boolean;
}

export interface ChartModel {
  sampleS: number;
  samples: number;
  lines: readonly ChartLine[];
  /** The end of the time axis in words; the unit of the lines stands in the chart's heading. */
  endName: string;
  /** The moment marked, s, and what is written there. */
  mark: { t: number; text: string } | null;
  /** A value worth reading off a line, at its moment, s, with the span of time before it that it came of. */
  point?: { from: number; t: number; value: number; text: string; colour: string } | null;
}

/** A run longer than this has another step of its time axis, s. */
const LONG_S = 5;

/** The last number of a line. */
function lastOf(values: Float64Array): number {
  let i = values.length - 1;
  while (i > 0 && Number.isNaN(values[i]!)) i--;
  return values[i] ?? 0;
}

/** A step of the axis that is easy to read, for about `lines` lines over `span`. */
export function axisStep(span: number, lines: number): number {
  const raw = span / lines;
  const power = 10 ** Math.floor(Math.log10(raw));
  return power * ([1, 2, 5].find((k) => k * power >= raw) ?? 10);
}

export class TimeChart {
  private readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private inks: { bone: string; dim: string; rule: string; ground: string } | null = null;
  private width = 0;
  private height = 0;
  private model: ChartModel | null = null;
  /** Where the plot begins and ends across the canvas, px: what stands under it lines up with it. */
  readonly plot = { left: 0, right: 0 };
  private low = 0;
  private high = 1;
  private step = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d')!;
  }

  resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    const [w, h] = [Math.round(this.width * dpr), Math.round(this.height * dpr)];
    if (this.canvas.width !== w || this.canvas.height !== h) [this.canvas.width, this.canvas.height] = [w, h];
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  set(model: ChartModel): void {
    this.model = model;
    let low = 0;
    let high = 0;
    for (const { values } of model.lines) {
      for (const v of values) {
        if (v < low) low = v;
        if (v > high) high = v;
      }
    }
    // A torque that dips a hair under zero needs no step of the axis for it.
    if (-low < NEGLIGIBLE * high) low = 0;
    this.step = axisStep(Math.max(1, high - low), 4);
    this.low = Math.floor(low / this.step + 1e-9) * this.step;
    this.high = Math.max(this.low + this.step, Math.ceil(high / this.step - 1e-9) * this.step);
  }

  /** Draws the chart with its head at `t`, s. */
  draw(t: number): void {
    const { g, model } = this;
    if (!model || this.width < 80 || this.height < 50) return;
    if (!this.inks) {
      const css = getComputedStyle(this.canvas);
      const read = (name: string): string => css.getPropertyValue(name).trim();
      this.inks = { bone: read('--bone'), dim: read('--bone-dim'), rule: read('--rule'), ground: read('--petrol-deep') };
    }
    const { bone, dim, rule, ground } = this.inks;
    g.clearRect(0, 0, this.width, this.height);
    g.font = `11.5px ${FONT}`;
    const names = Math.max(...model.lines.map((l) => g.measureText(l.name).width));
    const [left, right, top, bottom] = [40, this.width - names - 10, 16, this.height - 16];
    this.plot.left = left;
    this.plot.right = right;
    const end = (model.samples - 1) * model.sampleS;
    const x = (s: number): number => left + (s / end) * (right - left);
    const y = (v: number): number => bottom - ((v - this.low) / (this.high - this.low)) * (bottom - top);
    const text = (words: string, px: number, py: number, align: CanvasTextAlign, colour = dim): void => {
      g.textAlign = align;
      g.fillStyle = colour;
      g.fillText(words, px, py);
    };
    const line = (x0: number, y0: number, x1: number, y1: number, colour: string, width = 1): void => {
      g.strokeStyle = colour;
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
    };
    for (let v = this.low; v <= this.high + this.step / 2; v += this.step) {
      const at = Math.round(y(v)) + 0.5;
      const zero = Math.abs(v) < this.step / 2;
      line(left, at, right, at, zero ? dim : rule);
      text(num(v, this.step < 1 ? 1 : 0), left - 5, at + 4, 'right');
    }
    // Half a second apart on a short run, or a second where the labels would touch; a long one takes a rounder step, and
    // the last figure leaves room for the unit.
    const long = end > LONG_S;
    const tick = long ? axisStep(end, Math.min(8, (right - left) / TICK_PX)) : x(0.5) - x(0) < TICK_PX ? 1 : 0.5;
    const free = right - g.measureText(model.endName).width - TICK_GAP;
    for (let s = 0; s < end - (long ? tick / 2 : 0.2); s += tick) {
      const label = num(s, tick < 1 ? 1 : 0);
      if (s > 0 && x(s) + g.measureText(label).width / 2 > free) break;
      text(label, x(s), this.height - 3, s === 0 && this.low < 0 ? 'left' : 'center');
    }
    text(model.endName, right, this.height - 3, 'right');
    if (model.mark) {
      const at = x(model.mark.t);
      g.setLineDash([2, 3]);
      line(at, top, at, bottom, bone);
      g.setLineDash([]);
      text(model.mark.text, at + 4, top - 5, 'left', bone);
    }
    // The names at the ends of their lines, moved apart where two would run into each other.
    const ends = model.lines.map((l) => ({ l, y: y(lastOf(l.values)) })).sort((a, b) => a.y - b.y);
    ends.forEach((e, i) => (e.y = i ? Math.max(e.y, ends[i - 1]!.y + NAME_GAP) : Math.max(e.y, top)));
    for (let i = ends.length - 1; i >= 0; i--) ends[i]!.y = Math.min(ends[i]!.y, i === ends.length - 1 ? bottom : ends[i + 1]!.y - NAME_GAP);
    for (const { l, y: at } of ends) text(l.name, right + 6, at + 4, 'left', l.colour);
    const at = Math.min(end, Math.max(0, t));
    for (const { values, colour, width = 2, dashed } of model.lines) {
      g.strokeStyle = colour;
      g.lineWidth = width;
      g.setLineDash(dashed ? [5, 4] : []);
      g.beginPath();
      for (let i = 0; i < model.samples; i++) if (!Number.isNaN(values[i])) g[i ? 'lineTo' : 'moveTo'](x(i * model.sampleS), y(values[i]!));
      g.stroke();
      g.setLineDash([]);
    }
    if (model.point) {
      const { from, t: when, value, text: words, colour } = model.point;
      const [px, py] = [x(when), y(value)];
      line(x(from), py, px, py, colour);
      line(px, py, px, bottom, colour);
      g.strokeStyle = colour;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(px, py, 5, 0, 2 * Math.PI);
      g.stroke();
      // Over the lines it may cross, on an edge of the panel's own colour.
      const base = Math.min(bottom - 4, py + 14);
      g.strokeStyle = ground;
      g.lineWidth = 5;
      g.lineJoin = 'round';
      g.textAlign = 'left';
      g.strokeText(words, px + 9, base);
      text(words, px + 9, base, 'left', colour);
    }
    line(x(at), top, x(at), bottom, bone, 1.5);
    const i = Math.min(model.samples - 2, Math.floor(at / model.sampleS));
    const f = at / model.sampleS - i;
    for (const { values, colour, dashed } of model.lines) {
      if (dashed || Number.isNaN(values[i]! + values[i + 1]!)) continue;
      g.beginPath();
      g.arc(x(at), y(values[i]! + (values[i + 1]! - values[i]!) * f), 3.5, 0, 2 * Math.PI);
      g.fillStyle = colour;
      g.fill();
    }
  }
}
