// The yaw moment over the radius of the turn, for the dash of the scene 'Vector in a turn': the formula of each device as
// a line, the radii at which the outer wheel outruns the clutches' housing shaded between their two roots, and a dot
// where the whole model has been asked. The radius runs in octaves: half of what there is to see lies under 20 m. The
// caller keeps the numbers; this only draws.

import { num } from '../words.ts';
import { axisStep } from './time-chart.ts';

const FONT = "'Fira Sans', system-ui, sans-serif";
const TICKS = [4, 5, 7, 10, 15, 20, 30, 50, 70, 100];
/** Two radii on the axis stand at least this far apart, px. */
const TICK_PX = 26;
const POINTS = 240;

export interface RadiusLine {
  colour: string;
  at(radiusM: number): number;
  width: number;
}

export interface RadiusDot {
  radiusM: number;
  nm: number;
  colour: string;
  /** The lane and the radius shown now: drawn whole, the rest as rings. */
  now: boolean;
}

export interface RadiusModel {
  minM: number;
  maxM: number;
  lines: readonly RadiusLine[];
  /** Radii between which the outer clutch cannot drive its wheel, m, and what is written there; null: there are none. */
  dead: { from: number; to: number; text: string } | null;
  dots: readonly RadiusDot[];
  radiusM: number;
  /** The unit of the radius, at the right end of its axis. */
  unit: string;
}

export class RadiusChart {
  private readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private model: RadiusModel | null = null;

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
    this.draw();
  }

  set(model: RadiusModel): void {
    this.model = model;
    this.draw();
  }

  private draw(): void {
    const { g, model, width, height } = this;
    if (!model || width < 80 || height < 50) return;
    const css = getComputedStyle(this.canvas);
    const ink = (name: string): string => css.getPropertyValue(name).trim();
    const [bone, dim, rule, warn] = [ink('--bone'), ink('--bone-dim'), ink('--rule'), ink('--warn')];
    g.clearRect(0, 0, width, height);
    g.font = `11.5px ${FONT}`;
    const [left, right, top, bottom] = [46, width - 8, 18, height - 16];
    const { minM, maxM } = model;
    const x = (r: number): number => left + (Math.log(r / minM) / Math.log(maxM / minM)) * (right - left);
    const radius = (i: number): number => minM * (maxM / minM) ** (i / POINTS);
    let low = 0;
    let high = 0;
    const count = (v: number): void => void ([low, high] = [Math.min(low, v), Math.max(high, v)]);
    for (const line of model.lines) for (let i = 0; i <= POINTS; i++) count(line.at(radius(i)));
    for (const d of model.dots) count(d.nm);
    const step = axisStep(Math.max(100, high - low), 4);
    // A dot a few newton metres below zero does not open a step of the scale for itself.
    low = Math.floor(low / step + 0.05) * step;
    high = Math.max(low + step, Math.ceil(high / step - 1e-9) * step);
    const y = (v: number): number => bottom - ((v - low) / (high - low)) * (bottom - top);
    const text = (words: string, px: number, py: number, align: CanvasTextAlign, colour = dim): void => {
      g.textAlign = align;
      g.fillStyle = colour;
      g.fillText(words, px, py);
    };
    const stroke = (colour: string, w: number, path: () => void): void => {
      g.strokeStyle = colour;
      g.lineWidth = w;
      g.beginPath();
      path();
      g.stroke();
    };
    const { dead } = model;
    if (dead) {
      const [a, b] = [x(Math.max(minM, dead.from)), x(Math.min(maxM, dead.to))];
      if (b > a) {
        g.globalAlpha = 0.14;
        g.fillStyle = warn;
        g.fillRect(a, top, b - a, bottom - top);
        g.globalAlpha = 1;
        text(dead.text, (a + b) / 2, top - 6, 'center', warn);
      }
    }
    for (let v = low; v <= high + step / 2; v += step) {
      const at = Math.round(y(v)) + 0.5;
      stroke(Math.abs(v) < step / 2 ? dim : rule, 1, () => void (g.moveTo(left, at), g.lineTo(right, at)));
      text(num(v), left - 5, at + 4, 'right');
    }
    let taken = Number.NEGATIVE_INFINITY;
    const end = right - g.measureText(model.unit).width - 6;
    for (const r of TICKS) {
      if (r < minM || r > maxM || x(r) - taken < TICK_PX || x(r) > end) continue;
      taken = x(r);
      text(num(r), taken, height - 3, 'center');
    }
    text(model.unit, right, height - 3, 'right');
    for (const line of model.lines) stroke(line.colour, line.width, () => {
      for (let i = 0; i <= POINTS; i++) g[i ? 'lineTo' : 'moveTo'](x(radius(i)), y(line.at(radius(i))));
    });
    stroke(bone, 1.5, () => void (g.moveTo(x(model.radiusM), top), g.lineTo(x(model.radiusM), bottom)));
    for (const d of [...model.dots].sort((a, b) => Number(a.now) - Number(b.now))) {
      g.beginPath();
      g.arc(x(d.radiusM), y(d.nm), d.now ? 5 : 3.5, 0, 2 * Math.PI);
      g.fillStyle = d.now ? d.colour : ink('--petrol-deep');
      g.fill();
      stroke(d.colour, 1.5, () => g.arc(x(d.radiusM), y(d.nm), d.now ? 5 : 3.5, 0, 2 * Math.PI));
    }
  }
}
