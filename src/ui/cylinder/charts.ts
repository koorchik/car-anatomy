// The page's two charts: the pressure against the volume and against the crank's angle. The curves are drawn once for a
// cycle onto a canvas of their own; a frame only lays that picture down and puts the dot on it, and makes nothing.

import type { CycleRecord } from '../../combustion/cycle.ts';
import { signedAngle, type CylinderMoment } from '../../scene/cylinder/moment.ts';
import { GAS_COLORS } from '../../scene/palette.ts';
import { t } from '../../i18n/t.ts';
import { fmt, STROKES } from './words.ts';

const BONE = '#ece6d6';
const DIM = 'rgba(236, 230, 214, 0.62)';
const RULE = 'rgba(236, 230, 214, 0.14)';
const CURVE = GAS_COLORS.fire;
const PALE = 'rgba(236, 230, 214, 0.42)';
const SPARK = '#9fd0ff';
const FONT = '12px Fira Sans, sans-serif';
const MARGIN = { left: 34, right: 10, top: 26, bottom: 20 };

export type ChartKind = 'volume' | 'angle';

export interface ChartCycle {
  shown: CycleRecord;
  before: CycleRecord | null;
}

/** Round steps of an axis that ends at `most`: about four of them. */
export function axisStep(most: number): number {
  const rough = most / 4;
  const ten = 10 ** Math.floor(Math.log10(rough));
  for (const k of [1, 2, 2.5, 5, 10]) if (k * ten >= rough) return k * ten;
  return 10 * ten;
}

/** The top of the pressure axis, bar: what both cycles need, in steps, so that it does not creep with the slider. */
export function pressureTop(cycle: ChartCycle): number {
  const peak = Math.max(cycle.shown.sums.peakPressure, cycle.before?.sums.peakPressure ?? 0) / 1e5;
  return Math.max(20, Math.ceil((peak * 1.06) / 20) * 20);
}

export class CycleChart {
  readonly element = document.createElement('canvas');
  private readonly kind: ChartKind;
  private readonly ctx = this.element.getContext('2d')!;
  private readonly back = document.createElement('canvas');
  private readonly backCtx = this.back.getContext('2d')!;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private cycle: ChartCycle | null = null;
  private top = 80;
  /** cm³ at the axis's end. */
  private most = 600;

  constructor(kind: ChartKind) {
    this.kind = kind;
    this.element.setAttribute('role', 'img');
    this.element.setAttribute('aria-label', kind === 'volume' ? t('Тиск у циліндрі залежно від об’єму над поршнем') : t('Тиск у циліндрі залежно від кута колінвала'));
  }

  resize(width: number, height: number): void {
    if (width < 1 || height < 1) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = width;
    this.h = height;
    for (const canvas of [this.element, this.back]) {
      canvas.width = Math.round(width * this.dpr);
      canvas.height = Math.round(height * this.dpr);
    }
    this.element.style.width = `${width}px`;
    this.element.style.height = `${height}px`;
    this.paint();
  }

  /** The cycle on show changed: the curves are drawn anew. */
  set(cycle: ChartCycle | null): void {
    this.cycle = cycle;
    if (cycle) {
      this.top = pressureTop(cycle);
      let most = 0;
      for (let i = 0; i < cycle.shown.samples; i++) most = Math.max(most, cycle.shown.volume[i]!);
      this.most = most * 1e6;
    }
    this.paint();
  }

  /** The dot at this moment, over the curves. */
  draw(m: CylinderMoment): void {
    const c = this.ctx;
    if (this.w === 0) return;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.element.width, this.element.height);
    c.drawImage(this.back, 0, 0);
    if (!this.cycle) return;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const x = this.kind === 'volume' ? this.xOfVolume(m.volume) : this.xOfAngle(signedAngle(m.angle));
    const y = this.yOf(m.pressure);
    c.strokeStyle = RULE;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x, this.h - MARGIN.bottom);
    c.stroke();
    c.beginPath();
    c.arc(x, y, 5.5, 0, Math.PI * 2);
    c.fillStyle = BONE;
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = CURVE;
    c.stroke();
  }

  /** The angle, −360 to 360, under a point of the angle chart, px from its left edge. */
  angleAt(x: number): number {
    const wide = this.w - MARGIN.left - MARGIN.right;
    return Math.min(360, Math.max(-360, ((x - MARGIN.left) / wide) * 720 - 360));
  }

  private xOfVolume(v: number): number {
    return MARGIN.left + ((v * 1e6) / this.most) * (this.w - MARGIN.left - MARGIN.right);
  }

  private xOfAngle(a: number): number {
    return MARGIN.left + ((a + 360) / 720) * (this.w - MARGIN.left - MARGIN.right);
  }

  private yOf(p: number): number {
    return this.h - MARGIN.bottom - (p / 1e5 / this.top) * (this.h - MARGIN.top - MARGIN.bottom);
  }

  private paint(): void {
    const c = this.backCtx;
    const { w, h, cycle, kind } = this;
    if (w === 0) return;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    c.font = FONT;
    const bottom = h - MARGIN.bottom;
    // Pressure up the side, in steps the height has room for.
    const step = this.top / 20 > (h - 40) / 26 ? 40 : 20;
    c.lineWidth = 1;
    c.textAlign = 'right';
    c.textBaseline = 'middle';
    for (let p = 0; p <= this.top; p += step) {
      const y = this.yOf(p * 1e5);
      c.strokeStyle = RULE;
      c.beginPath();
      c.moveTo(MARGIN.left, y);
      c.lineTo(w - MARGIN.right, y);
      c.stroke();
      c.fillStyle = DIM;
      c.fillText(fmt(p), MARGIN.left - 5, y);
    }
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    c.fillStyle = DIM;
    c.fillText(t('бар'), 4, 12);
    c.textAlign = 'center';
    if (kind === 'volume') {
      const every = axisStep(this.most);
      for (let v = 0; v <= this.most; v += every) c.fillText(fmt(v), this.xOfVolume(v / 1e6), h - 6);
      c.textAlign = 'right';
      c.fillText(t('об’єм, см³'), w - MARGIN.right, 12);
    } else {
      const quarter = (w - MARGIN.left - MARGIN.right) / 4;
      for (let a = -360; a <= 360; a += 180) {
        const x = this.xOfAngle(a);
        c.strokeStyle = RULE;
        c.beginPath();
        c.moveTo(x, MARGIN.top);
        c.lineTo(x, bottom);
        c.stroke();
        // A phone's chart has no room for every label: the ends and TDC are left.
        if (Math.abs(a) === 180 && quarter < 48) continue;
        c.textAlign = a === -360 ? 'left' : a === 360 ? 'right' : 'center';
        c.fillText(a === 0 ? t('ВМТ') : `${fmt(a)}°`, x, h - 6);
      }
      // The strokes over their quarters: intake, compression, power, exhaust from the left.
      c.textAlign = 'center';
      if (quarter > 62) [2, 3, 0, 1].forEach((stroke, i) => c.fillText(STROKES[stroke]!.toLocaleLowerCase(), MARGIN.left + quarter * (i + 0.5), 12));
    }
    if (!cycle) return;
    if (cycle.before) this.curve(cycle.before, PALE, 1.5);
    if (kind === 'volume') {
      // The loop's area is the work: lightly filled between the two strokes that make it.
      c.globalAlpha = 0.13;
      c.fillStyle = CURVE;
      this.trace(cycle.shown, -180, 180);
      c.closePath();
      c.fill();
      c.globalAlpha = 1;
    }
    this.curve(cycle.shown, CURVE, 2);
    if (kind === 'angle') {
      const x = this.xOfAngle(cycle.shown.operating.spark);
      c.strokeStyle = SPARK;
      c.lineWidth = 1.5;
      c.setLineDash([4, 3]);
      c.beginPath();
      c.moveTo(x, bottom);
      c.lineTo(x, MARGIN.top + 14);
      c.stroke();
      c.setLineDash([]);
      c.fillStyle = SPARK;
      c.textAlign = 'right';
      c.fillText(t('іскра'), x - 4, MARGIN.top + 22);
    }
  }

  private curve(r: CycleRecord, color: string, width: number): void {
    const c = this.backCtx;
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineJoin = 'round';
    this.trace(r, -360, 360);
    c.stroke();
  }

  /** A path over the samples between two angles, −360 to 360. */
  private trace(r: CycleRecord, from: number, to: number): void {
    const c = this.backCtx;
    const n = r.samples;
    c.beginPath();
    for (let k = Math.round(from / r.step); k <= Math.round(to / r.step); k++) {
      const i = ((k % n) + n) % n;
      const x = this.kind === 'volume' ? this.xOfVolume(r.volume[i]!) : this.xOfAngle(k * r.step);
      const y = this.yOf(r.pressure[i]!);
      if (k * r.step === from) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
  }
}
