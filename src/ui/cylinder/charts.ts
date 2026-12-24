// The page's two charts: the pressure against the volume and against the crank's angle. The curves are drawn once for a
// cycle onto a canvas of their own; a frame only lays that picture down and puts the dot on it, and makes nothing.

import { KNOCK_SHOWN_DEG, ringingPressure } from '../../scene/cylinder/knock-ring.ts';
import { signedAngle, type CylinderMoment } from '../../scene/cylinder/moment.ts';
import { FLUID, GAS_COLORS, VALVE_SIDES } from '../../scene/palette.ts';
import { t } from '../../i18n/t.ts';
import type { CycleRecord } from '../../combustion/cycle.ts';
import type { PageCycle } from './kind.ts';
import { fmt, STROKES } from './words.ts';

const BONE = '#ece6d6';
const DIM = 'rgba(236, 230, 214, 0.62)';
const RULE = 'rgba(236, 230, 214, 0.14)';
const CURVE = GAS_COLORS.fire;
const PALE = 'rgba(236, 230, 214, 0.42)';
const SPARK = '#9fd0ff';
const FUEL = FLUID.fuel;
const LIT = GAS_COLORS.flash;
const FONT = '12px Fira Sans, sans-serif';
const MARGIN = { left: 34, right: 10, top: 26, bottom: 20 };
/** Under this height, px, the charts keep no row for the words over them. */
const LOW = 120;

export type ChartKind = 'volume' | 'angle';

/**
 * The bottom of the volume chart close by: 'loop' has the strokes that change the gas, a hundredth of the peak high;
 * 'release' reaches up to where the exhaust opens.
 */
export type Closeup = 'loop' | 'release';

export interface ChartCycle {
  shown: PageCycle;
  before: PageCycle | null;
}

/** What of the cycle the angle chart shows: all of it, or the fire round firing TDC. */
export const WHOLE = [-360, 360] as const;
export const NEAR = [-60, 120] as const;

/** Round steps of an axis that ends at `most`: about four of them. */
export function axisStep(most: number): number {
  const rough = most / 4;
  const ten = 10 ** Math.floor(Math.log10(rough));
  for (const k of [1, 2, 2.5, 5, 10]) if (k * ten >= rough) return k * ten;
  return 10 * ten;
}

/** The top of the pressure axis, bar: what both cycles need, in steps, so that it does not creep with the slider. */
export function pressureTop(cycle: ChartCycle): number {
  const peak = Math.max(peakOf(cycle.shown), cycle.before ? peakOf(cycle.before) : 0) / 1e5;
  return Math.max(20, Math.ceil((peak * 1.06) / 20) * 20);
}

/** The highest the curve goes, with the ring of a knock on it. */
function peakOf({ record, knock }: PageCycle): number {
  let most: number = record.sums.peakPressure;
  if (!knock) return most;
  for (let d = 0; d < KNOCK_SHOWN_DEG; d += 1) {
    const i = Math.round((knock.angle + d) / record.step);
    most = Math.max(most, ringingPressure(record.pressure[((i % record.samples) + record.samples) % record.samples]!, knock, knock.angle + d));
  }
  return most;
}

/** The top of the pressure axis close by, bar: over both pressures the valves meet, or over what an early exhaust lets go. */
export function closeupTop(cycle: ChartCycle, look: Closeup): number {
  let most = 0;
  for (const { record: r } of cycle.before ? [cycle.shown, cycle.before] : [cycle.shown]) {
    const { intakePressure, exhaustPressure } = r.operating;
    // At 130° most exhausts are open: a chart that ends there shows how the pressure falls and not only that it does.
    most = Math.max(most, 1.35 * intakePressure, 1.35 * exhaustPressure, look === 'release' ? 1.3 * r.pressure[Math.round(130 / r.step)]! : 0);
    // An exhaust that shuts early squeezes what is left: that belongs to the loop too.
    for (let i = Math.round(240 / r.step); i <= 540 / r.step; i++) most = Math.max(most, 1.05 * r.pressure[i]!);
  }
  return Math.max(1.5, Math.ceil((most / 1e5) * 2) / 2);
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
  private span: readonly [number, number] = WHOLE;
  /** The dot draws the curve as it goes, from the start of the intake; otherwise the whole of it is there. */
  private draws = false;
  private near: Closeup | null = null;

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
      this.scale();
      // Less compression is a larger chamber: the axis holds both cycles.
      let most = 0;
      for (const { record } of cycle.before ? [cycle.shown, cycle.before] : [cycle.shown]) for (let i = 0; i < record.samples; i++) most = Math.max(most, record.volume[i]!);
      this.most = most * 1e6;
    }
    this.paint();
  }

  /** The bottom of the chart close by, or all of it. */
  closeup(look: Closeup | null): void {
    if (this.near === look) return;
    this.near = look;
    this.scale();
    this.paint();
  }

  private scale(): void {
    if (this.cycle) this.top = this.near ? closeupTop(this.cycle, this.near) : pressureTop(this.cycle);
  }

  /** Lets the dot draw the curve, or shows it whole. */
  reveal(byDot: boolean): void {
    if (this.draws === byDot) return;
    this.draws = byDot;
    this.paint();
  }

  /** The angle chart's stretch of the cycle. */
  window(span: readonly [number, number]): void {
    if (this.span === span) return;
    this.span = span;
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
    const { shown } = this.cycle;
    const angle = signedAngle(m.angle);
    if (this.kind === 'angle' && (angle < this.span[0] || angle > this.span[1])) return;
    if (this.draws) {
      c.strokeStyle = CURVE;
      c.lineWidth = 2;
      c.lineJoin = 'round';
      c.save();
      this.clip(c);
      this.trace(c, shown, -360, angle);
      c.stroke();
      c.restore();
    }
    const x = this.kind === 'volume' ? this.xOfVolume(m.volume) : this.xOfAngle(angle);
    const high = this.yOf(ringingPressure(m.pressure, shown.knock, m.angle));
    // Close by the peak is far over the chart: a hollow dot waits at its top till the pressure is back.
    const y = Math.max(high, this.above);
    c.strokeStyle = RULE;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x, this.h - MARGIN.bottom);
    c.stroke();
    c.beginPath();
    c.arc(x, y, 5.5, 0, Math.PI * 2);
    c.fillStyle = BONE;
    if (y === high) c.fill();
    c.lineWidth = 2;
    c.strokeStyle = CURVE;
    c.stroke();
  }

  /** The angle, within the chart's stretch, under a point of the angle chart, px from its left edge. */
  angleAt(x: number): number {
    const wide = this.w - MARGIN.left - MARGIN.right;
    const [lo, hi] = this.span;
    return Math.min(hi, Math.max(lo, lo + ((x - MARGIN.left) / wide) * (hi - lo)));
  }

  private xOfVolume(v: number): number {
    return MARGIN.left + ((v * 1e6) / this.most) * (this.w - MARGIN.left - MARGIN.right);
  }

  private xOfAngle(a: number): number {
    const [lo, hi] = this.span;
    return MARGIN.left + ((a - lo) / (hi - lo)) * (this.w - MARGIN.left - MARGIN.right);
  }

  private get above(): number {
    return this.h < LOW ? 8 : MARGIN.top;
  }

  private yOf(p: number): number {
    return this.h - MARGIN.bottom - (p / 1e5 / this.top) * (this.h - this.above - MARGIN.bottom);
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
    const step = this.near ? (this.top > 6 ? 2 : this.top > 3 ? 1 : 0.5) : this.top / 20 > (h - 40) / 26 ? 40 : 20;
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
      c.fillText(fmt(p, step < 1 ? 1 : 0), MARGIN.left - 5, y);
    }
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    c.fillStyle = DIM;
    if (this.above === MARGIN.top) c.fillText(t('бар'), 4, 12);
    else c.fillText(t('бар'), MARGIN.left + 4, this.near === 'loop' ? bottom - 5 : this.above + 10);
    c.textAlign = 'center';
    if (kind === 'volume') {
      const every = axisStep(this.most);
      const low = this.above < MARGIN.top;
      for (let v = low ? every : 0; v <= this.most; v += every) c.fillText(fmt(v), this.xOfVolume(v / 1e6), h - 6);
      c.textAlign = 'left';
      if (low) c.fillText(t('{n} см³', { n: fmt(0) }), MARGIN.left - 4, h - 6);
      else c.fillText(t('об’єм, см³'), MARGIN.left + 6, 12);
    } else {
      const [lo, hi] = this.span;
      const whole = this.span === WHOLE;
      const every = whole ? 180 : 30;
      const quarter = (w - MARGIN.left - MARGIN.right) / 4;
      for (let a = lo; a <= hi; a += every) {
        const x = this.xOfAngle(a);
        c.strokeStyle = RULE;
        c.beginPath();
        c.moveTo(x, this.above);
        c.lineTo(x, bottom);
        c.stroke();
        if (whole ? quarter < 50 && Math.abs(a) === 180 : quarter < 80 && a % 60 !== 0) continue;
        c.textAlign = a === lo ? 'left' : a === hi ? 'right' : 'center';
        c.fillText(a === 0 ? t('ВМТ') : `${fmt(a)}°`, x, h - 6);
      }
      // The strokes over their quarters: intake, compression, power, exhaust from the left.
      c.textAlign = 'center';
      if (whole && this.above === MARGIN.top && quarter > 62) [2, 3, 0, 1].forEach((stroke, i) => c.fillText(STROKES[stroke]!.toLocaleLowerCase(), MARGIN.left + quarter * (i + 0.5), 12));
    }
    if (!cycle) return;
    // A close look at the fire cuts the words at the chart's edges too.
    c.save();
    c.beginPath();
    c.rect(MARGIN.left - 1, 0, w - MARGIN.left - MARGIN.right + 2, h);
    c.clip();
    this.curves(c, cycle, bottom);
    c.restore();
  }

  private curves(c: CanvasRenderingContext2D, cycle: ChartCycle, bottom: number): void {
    const { kind } = this;
    c.save();
    this.clip(c);
    if (this.near === 'loop') this.levels(cycle.shown);
    if (cycle.before) this.curve(cycle.before, PALE, 1.5);
    if (kind === 'volume' && !this.draws && !this.near) {
      // The loop's area is the work: lightly filled between the two strokes that make it.
      c.globalAlpha = 0.13;
      c.fillStyle = CURVE;
      this.trace(c, cycle.shown, -180, 180);
      c.closePath();
      c.fill();
      c.globalAlpha = 1;
    }
    if (this.near && !this.draws) {
      // What the strokes that change the gas cost is the other loop's area, in the colour of the air that is drawn in.
      const gives = cycle.shown.record.sums.pumpingPressure < 0;
      c.globalAlpha = 0.3;
      c.fillStyle = gives ? CURVE : VALVE_SIDES.intake;
      this.trace(c, cycle.shown, 180, 540);
      c.closePath();
      c.fill();
      c.globalAlpha = 1;
    }
    if (!this.draws) this.curve(cycle.shown, CURVE, 2);
    c.restore();
    if (kind === 'angle') this.openValves(cycle.shown);
    if (cycle.shown.record.diesel) {
      // The fire is far over the bottom of the loop.
      if (!this.near) this.fuel(c, cycle.shown.record, bottom);
    } else if (kind === 'angle') {
      const { knock, record } = cycle.shown;
      const words = this.above + (this.above === MARGIN.top ? 22 : 10);
      if (knock) {
        // The swing is drawn slower than it is, so its true pitch is written beside it.
        c.fillStyle = BONE;
        c.textAlign = 'left';
        c.fillText(t('дзвін {f} кГц', { f: fmt(knock.frequency / 1e3, 1) }), this.xOfAngle(Math.max(0, signedAngle(knock.angle)) + 48), words);
      }
      const x = this.xOfAngle(record.operating.spark);
      c.strokeStyle = SPARK;
      c.lineWidth = 1.5;
      c.setLineDash([4, 3]);
      c.beginPath();
      c.moveTo(x, bottom);
      c.lineTo(x, words - 8);
      c.stroke();
      c.setLineDash([]);
      c.fillStyle = SPARK;
      c.textAlign = 'right';
      c.fillText(t('іскра'), x - 4, words);
    }
  }

  /** A diesel's fuel: the stretches of the curve while the injector is open, and a ring where the fuel lights. */
  private fuel(c: CanvasRenderingContext2D, r: CycleRecord, bottom: number): void {
    const { injection } = r.operating;
    const { ignition, mainIgnition } = r.diesel!;
    if (!injection) return;
    const { pilot } = injection;
    const angle = this.kind === 'angle';
    const words = this.above + (this.above === MARGIN.top ? 0 : 10);
    for (const shot of pilot ? [pilot, injection] : [injection]) {
      const end = shot.start + shot.duration;
      if (angle) {
        const x = this.xOfAngle(shot.start);
        c.globalAlpha = 0.16;
        c.fillStyle = FUEL;
        c.fillRect(x, words, Math.max(1.5, this.xOfAngle(end) - x), bottom - words);
        c.globalAlpha = 1;
      }
      if (this.draws) continue;
      c.strokeStyle = FUEL;
      c.lineWidth = 4;
      this.trace(c, { record: r, knock: null }, shot.start, Math.max(end, shot.start + r.step));
      c.stroke();
    }
    const start = this.xOfAngle(injection.start);
    // Round the top of the loop and in a phone's low chart there is no room beside the lines: the words stand in the corner
    // that the pressure has left, under the button of the loop.
    const low = this.above !== MARGIN.top;
    if (low || !angle) {
      const right = this.w - MARGIN.right - 2;
      const row = words + (low ? 2 : 14);
      c.textAlign = 'right';
      c.fillStyle = FUEL;
      c.fillText(`━ ${t('упорскування')}`, right, row);
      if (ignition !== null && !this.draws) {
        c.fillStyle = LIT;
        c.fillText(`● ${t('займання')}`, right, row + 15);
      }
    } else {
      c.fillStyle = FUEL;
      c.textAlign = 'right';
      c.fillText(t('упорскування'), this.xOfAngle((pilot ?? injection).start) - 4, words + 12);
    }
    if (ignition === null || this.draws) return;
    for (const at of mainIgnition === null || mainIgnition === ignition ? [ignition] : [ignition, mainIgnition]) {
      const [x, y] = this.pointAt(r, at);
      c.beginPath();
      c.arc(x, y, 4, 0, Math.PI * 2);
      c.fillStyle = LIT;
      c.fill();
      c.lineWidth = 1.5;
      c.strokeStyle = CURVE;
      c.stroke();
    }
    if (!angle) return;
    const x = this.xOfAngle(ignition);
    c.strokeStyle = LIT;
    c.lineWidth = 1.5;
    c.setLineDash([4, 3]);
    c.beginPath();
    c.moveTo(x, bottom);
    c.lineTo(x, low ? words : words + 18);
    c.stroke();
    c.setLineDash([]);
    if (low) return;
    c.fillStyle = LIT;
    c.textAlign = 'right';
    const word = t('займання');
    c.fillText(word, Math.max(MARGIN.left + c.measureText(word).width + 2, Math.min(x, start) - 4), words + 28);
  }

  /** On the curve at an angle, px. */
  private pointAt(r: CycleRecord, angle: number): [x: number, y: number] {
    const i = ((Math.round(angle / r.step) % r.samples) + r.samples) % r.samples;
    return [this.kind === 'volume' ? this.xOfVolume(r.volume[i]!) : this.xOfAngle(angle), this.yOf(r.pressure[i]!)];
  }

  /** Nothing of a curve leaves the axes: close by, most of the cycle is over their top. */
  private clip(c: CanvasRenderingContext2D): void {
    c.beginPath();
    c.rect(MARGIN.left - 1, this.above - 2, this.w - MARGIN.left - MARGIN.right + 3, this.h - MARGIN.bottom - this.above + 3);
    c.clip();
  }

  /** The pressures on the other side of the valves, which the piston works between. */
  private levels({ record }: PageCycle): void {
    const c = this.backCtx;
    const { intakePressure, exhaustPressure } = record.operating;
    const right = this.w - MARGIN.right;
    // Where the two stand close together their words go to different sides of the lines.
    const over = exhaustPressure >= intakePressure;
    for (const [p, color, text, up] of [
      [exhaustPressure, VALVE_SIDES.exhaust, t('у вихлопі {p}', { p: fmt(exhaustPressure / 1e5, 2) }), over],
      [intakePressure, VALVE_SIDES.intake, t('перед клапанами {p}', { p: fmt(intakePressure / 1e5, 2) }), !over],
    ] as const) {
      const y = this.yOf(p);
      c.strokeStyle = color;
      c.lineWidth = 1;
      c.setLineDash([5, 4]);
      c.beginPath();
      c.moveTo(MARGIN.left, y);
      c.lineTo(right, y);
      c.stroke();
      c.setLineDash([]);
      // A phone's chart is too low for words between its lines; the step and the line under it say the figures.
      if (this.above < MARGIN.top) continue;
      c.fillStyle = color;
      c.textAlign = 'right';
      c.fillText(text, right - 4, up ? y - 6 : y + 14);
    }
  }

  /** When each side's valves stand open, as strips along the bottom of the angle chart. */
  private openValves({ record }: PageCycle): void {
    const c = this.backCtx;
    const bottom = this.h - MARGIN.bottom;
    const { intake, exhaust } = record.cylinder;
    for (const [set, color, up] of [[exhaust, VALVE_SIDES.exhaust, 4], [intake, VALVE_SIDES.intake, 8]] as const) {
      c.fillStyle = color;
      // From −360 to 360 an opening may run over the edge: its two parts stand at both ends.
      for (const turn of [-720, 0]) {
        const from = Math.max(this.span[0], set.opens + turn);
        const to = Math.min(this.span[1], set.closes + turn);
        if (to > from) c.fillRect(this.xOfAngle(from), bottom - up, this.xOfAngle(to) - this.xOfAngle(from), 3);
      }
    }
  }

  private curve(cycle: PageCycle, color: string, width: number): void {
    const c = this.backCtx;
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineJoin = 'round';
    this.trace(c, cycle, -360, 360);
    c.stroke();
  }

  /** A path over the samples between two angles, −360 to 360, with the ring of a knock on the pressure. */
  private trace(c: CanvasRenderingContext2D, { record: r, knock }: Pick<PageCycle, 'record' | 'knock'>, from: number, to: number): void {
    const n = r.samples;
    const first = Math.round(from / r.step);
    c.beginPath();
    for (let k = first; k <= Math.round(to / r.step); k++) {
      const i = ((k % n) + n) % n;
      const x = this.kind === 'volume' ? this.xOfVolume(r.volume[i]!) : this.xOfAngle(k * r.step);
      const y = this.yOf(ringingPressure(r.pressure[i]!, knock, k * r.step));
      if (k === first) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
  }
}
