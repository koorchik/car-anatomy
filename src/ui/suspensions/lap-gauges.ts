// The lap scene's two instruments on canvases: the g-g diagram with the tyres' μ circle and a trail, and the map of the
// lap coloured by speed, with the places where the point lap overfills a friction circle in red. Each sizes itself to
// its box and allocates nothing per frame. They read as the oil page's (src/ui/sump/gauges.ts) but carry no oil.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { LapTrace } from '../../vehicle/lap.ts';
import { G } from '../../vehicle/constants.ts';

const BONE = '#ece6d6';
const DIM = 'rgba(236, 230, 214, 0.55)';
const RULE = 'rgba(236, 230, 214, 0.16)';
const RED = '#ff3b30';
const DOT = '#ffd23d';
const FORMAT = new Intl.NumberFormat(numberLocale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

abstract class Canvas {
  readonly element = document.createElement('canvas');
  protected readonly ctx = this.element.getContext('2d')!;
  protected w = 1;
  protected h = 1;

  constructor(label: string) {
    this.element.setAttribute('role', 'img');
    this.element.setAttribute('aria-label', label);
  }

  resize(width: number, height: number): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = Math.max(1, width);
    this.h = Math.max(1, height);
    this.element.width = Math.round(this.w * dpr);
    this.element.height = Math.round(this.h * dpr);
    this.element.style.width = `${this.w}px`;
    this.element.style.height = `${this.h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
}

/** Accelerations of the car: the tyres' μ circle, a three-second trail and the point now. */
export class LapGg extends Canvas {
  private readonly trailX = new Float32Array(90);
  private readonly trailY = new Float32Array(90);
  private head = 0;
  private count = 0;
  private label = '';
  private labelOf = NaN;

  constructor() {
    super(t('Діаграма перевантажень: гальмування й розгін угору-вниз, повороти вліво-вправо'));
  }

  clear(): void {
    this.count = 0;
  }

  /** ax forward and ay left, m/s²; `mu` the tyres'; `push` adds the point to the trail. */
  draw(ax: number, ay: number, mu: number, push: boolean): void {
    const c = this.ctx;
    const { w, h } = this;
    c.clearRect(0, 0, w, h);
    const r = Math.min(w, h) / 2 - 6;
    const cx = w / 2;
    const cy = h / 2;
    const scale = r / 1.8;
    c.lineWidth = 1;
    c.strokeStyle = RULE;
    c.beginPath();
    c.moveTo(cx - r, cy);
    c.lineTo(cx + r, cy);
    c.moveTo(cx, cy - r);
    c.lineTo(cx, cy + r);
    c.stroke();
    c.strokeStyle = BONE;
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(cx, cy, mu * scale, 0, Math.PI * 2);
    c.stroke();
    if (push) {
      this.trailX[this.head] = ay / G;
      this.trailY[this.head] = ax / G;
      this.head = (this.head + 1) % this.trailX.length;
      this.count = Math.min(this.trailX.length, this.count + 1);
    }
    // The trail fades by its age through the alpha, so a frame makes no colour strings.
    c.fillStyle = DOT;
    for (let k = 0; k < this.count; k++) {
      const i = (this.head - 1 - k + this.trailX.length) % this.trailX.length;
      c.globalAlpha = (1 - k / this.trailX.length) * 0.7;
      // A left turn to the left of the dial, braking at the bottom.
      c.fillRect(cx - this.trailX[i]! * scale - 1, cy - this.trailY[i]! * scale - 1, 2, 2);
    }
    c.globalAlpha = 1;
    c.beginPath();
    c.arc(cx - (ay / G) * scale, cy - (ax / G) * scale, 4, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = DIM;
    c.font = '10px Fira Sans, sans-serif';
    c.textAlign = 'right';
    c.textBaseline = 'top';
    // The figure is formatted only when its last digit changes.
    const hundredths = Math.round((Math.hypot(ax, ay) / G) * 100);
    if (hundredths !== this.labelOf) {
      this.labelOf = hundredths;
      this.label = `${FORMAT.format(hundredths / 100)} g`;
    }
    c.fillText(this.label, w - 3, 2);
  }
}

/** The lap from above, coloured by speed, red where `marks` says, the car as a dot. A click finds a time on the lap. */
export class LapMap extends Canvas {
  private trace: LapTrace | null = null;
  private marks: Uint8Array | null = null;
  private readonly transform = { s: 1, ox: 0, oy: 0 };
  /** The lap itself, drawn once per lap and size: a frame copies it and adds the car. */
  private readonly layer = document.createElement('canvas');
  private layerDirty = true;

  constructor() {
    super(t('Мапа кола з автомобілем'));
  }

  setLap(trace: LapTrace | null, marks: Uint8Array | null): void {
    this.trace = trace;
    this.marks = marks;
    this.layerDirty = true;
  }

  override resize(width: number, height: number): void {
    super.resize(width, height);
    this.layerDirty = true;
  }

  /** Lap time of the track point nearest a click, or null. */
  timeAt(x: number, y: number): number | null {
    const tr = this.trace;
    if (!tr) return null;
    const { s, ox, oy } = this.transform;
    let best = Infinity;
    let at = 0;
    for (let i = 0; i < tr.track.n; i += 2) {
      const d = Math.hypot(ox + tr.track.x[i]! * s - x, oy - tr.track.y[i]! * s - y);
      if (d < best) [best, at] = [d, i];
    }
    return best < 24 ? tr.t[at]! : null;
  }

  draw(index: number): void {
    const c = this.ctx;
    const { w, h } = this;
    c.clearRect(0, 0, w, h);
    const tr = this.trace;
    if (!tr) return;
    const track = tr.track;
    if (this.layerDirty) this.drawLayer(tr);
    c.drawImage(this.layer, 0, 0, w, h);
    const { s, ox, oy } = this.transform;
    const i = Math.max(0, Math.min(track.n - 1, index));
    c.fillStyle = BONE;
    c.strokeStyle = '#0e2a33';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(ox + track.x[i]! * s, oy - track.y[i]! * s, 5, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }

  /** The lap coloured by speed and the marks, into the layer, at the canvas' own resolution. */
  private drawLayer(tr: LapTrace): void {
    this.layerDirty = false;
    const { w, h } = this;
    this.layer.width = this.element.width;
    this.layer.height = this.element.height;
    const c = this.layer.getContext('2d')!;
    c.setTransform(this.element.width / w, 0, 0, this.element.height / h, 0, 0);
    const track = tr.track;
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (let i = 0; i < track.n; i += 8) {
      x0 = Math.min(x0, track.x[i]!);
      x1 = Math.max(x1, track.x[i]!);
      y0 = Math.min(y0, track.y[i]!);
      y1 = Math.max(y1, track.y[i]!);
    }
    const s = Math.min((w - 12) / (x1 - x0), (h - 12) / (y1 - y0));
    const ox = (w - (x1 - x0) * s) / 2 - x0 * s;
    const oy = (h + (y1 - y0) * s) / 2 + y0 * s;
    this.transform.s = s;
    this.transform.ox = ox;
    this.transform.oy = oy;
    let vMax = 0;
    for (let i = 0; i < track.n; i += 4) vMax = Math.max(vMax, tr.v[i]!);
    c.lineWidth = 3;
    c.lineCap = 'round';
    for (let i = 0; i < track.n; i += 3) {
      // The circuit is closed: the last stroke runs on to the start.
      const j = (i + 3) % track.n;
      const share = tr.v[i]! / vMax;
      c.strokeStyle = this.marks?.[i] ? RED : `rgba(${Math.round(98 + 140 * share)}, ${Math.round(198 - 30 * share)}, ${Math.round(236 - 180 * share)}, 0.9)`;
      c.beginPath();
      c.moveTo(ox + track.x[i]! * s, oy - track.y[i]! * s);
      c.lineTo(ox + track.x[j]! * s, oy - track.y[j]! * s);
      c.stroke();
    }
  }
}
