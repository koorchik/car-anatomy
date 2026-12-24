// The strip of the scene 'Heat': over the time of the run the disc through and on its face, the fluid with the line where
// it boils, and the window where a race engineer keeps iron discs; under them the foot and the braking. The remembered set
// lies over it dashed. The quarter of an hour of the stand has a part of the width to itself, or a stop would be a pixel.
//
// timeAxis and heatScale are pure, for the tests; HeatChart draws a record once into a layer and moves the line of now over
// it: what has been is bright, what will be is pale. A press puts the time there.

import { HEAT_STRIDE, heatCarChannel, heatDuration, heatWheelChannel, type HeatRecord } from '../../brakes/runs/heat-record.ts';
import { t } from '../../i18n/t.ts';
import { BRAKE_FLUID, HEAT_CURVE } from '../../scene/palette.ts';
import { G } from '../../shared/units.ts';
import { num } from './words.ts';

/** AP Racing keeps a race car's iron discs between these, °C, through the ring (docs/research/brakes.md, 4). */
export const AP_WINDOW = { from: 400, to: 600 } as const;
/** What part of the width the run has beside the stand. */
export const RUN_SHARE = 0.72;
/** The most the pedal's scale shows, N, and the braking's, g. */
const PEDAL_TOP = 500;
const DECEL_TOP = 1.5;

export interface TimeAxis {
  /** 0 … 1 across the strip. */
  x(t: number): number;
  t(x: number): number;
}

/** `halt` is where the run ends and the stand begins; a run without one takes all the width. */
export function timeAxis(halt: number, end: number): TimeAxis {
  if (!(end > halt)) return { x: (at) => at / end, t: (x) => x * end };
  return {
    x: (at) => (at <= halt ? (RUN_SHARE * at) / halt : RUN_SHARE + ((1 - RUN_SHARE) * (at - halt)) / (end - halt)),
    t: (x) => (x <= RUN_SHARE ? (halt * x) / RUN_SHARE : halt + ((end - halt) * (x - RUN_SHARE)) / (1 - RUN_SHARE)),
  };
}

/** The top of the temperatures' scale, °C: over everything drawn, in whole hundreds. */
export const heatScale = (hottest: number, boils: number, window: boolean): number => 100 * Math.ceil((Math.max(hottest, boils, window ? AP_WINDOW.to : 0) + 15) / 100);

/** The hottest rubbed face of a wheel over a record, °C. */
export function hottestFace(r: HeatRecord, wheel: number): number {
  const at = heatWheelChannel('surface', wheel);
  let top = 0;
  for (let i = 0; i < r.samples; i++) top = Math.max(top, r.data[i * HEAT_STRIDE + at]!);
  return top;
}

export interface HeatChartData {
  now: HeatRecord;
  /** The run of the remembered set, or null. */
  a: HeatRecord | null;
  /** The same laps with the most and with the least air on the discs: between them lies what is estimated. */
  band: { warm: HeatRecord; cool: HeatRecord } | null;
  /** The wheel drawn. */
  wheel: number;
  /** Boiling point of the fluid, and of the remembered set's where it is another, °C. */
  boils: number;
  boilsA: number | null;
  /** Whether the engineers' window belongs here, for discs and not for drums, and whether the scale reaches up to it: on a track. */
  window: boolean;
  track: boolean;
}

const BONE = '#ece6d6';
const DIM = 'rgba(236, 230, 214, 0.62)';
const RULE = 'rgba(236, 230, 214, 0.14)';
const BAND = 'rgba(255, 176, 46, 0.13)';
const PLATE = '#0e2a33';
const FONT = '11px Fira Sans, sans-serif';

/** Room for the numbers of the scale, and between the two strips, px. */
const LEFT = 30;
const GAP = 7;
/** What the temperatures take of the height. */
const UPPER = 0.66;

export class HeatChart {
  private readonly canvas: HTMLCanvasElement;
  private readonly c: CanvasRenderingContext2D;
  private readonly layer = document.createElement('canvas');
  private data: HeatChartData | null = null;
  private axis: TimeAxis | null = null;
  private w = 1;
  private h = 1;
  private at = 0;
  private dirty = true;
  private drawnAt = NaN;
  /** The words over the curves: the same strength before the line of now and after it. */
  private words: Array<{ text: string; x: number; y: number; color: string }> = [];

  /** Works the canvas inside `box`, which gives it its size. */
  constructor(box: HTMLElement, onSeek: (t: number) => void) {
    this.canvas = box.querySelector('canvas')!;
    this.c = this.canvas.getContext('2d')!;
    this.canvas.setAttribute('aria-label', t('Як із часом змінюється температура диска й гальмівної рідини, а нижче — сила на педалі й сповільнення'));
    const seek = (e: PointerEvent): void => {
      if (this.axis && this.w > LEFT) onSeek(this.axis.t(Math.min(1, Math.max(0, (e.clientX - this.canvas.getBoundingClientRect().left - LEFT) / (this.w - LEFT)))));
    };
    this.canvas.addEventListener('pointerdown', (e) => {
      // A finger swipes the dash along; a touch alone comes as a click.
      if (e.pointerType === 'touch') return;
      this.canvas.setPointerCapture(e.pointerId);
      seek(e);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (this.canvas.hasPointerCapture(e.pointerId)) seek(e);
    });
    this.canvas.addEventListener('click', (e) => seek(e as PointerEvent));
    new ResizeObserver(() => {
      const { clientWidth, clientHeight } = box;
      if (clientWidth < 2 || clientHeight < 2) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      this.w = clientWidth;
      this.h = clientHeight;
      for (const el of [this.canvas, this.layer]) {
        el.width = Math.round(this.w * dpr);
        el.height = Math.round(this.h * dpr);
      }
      this.dirty = true;
      this.move(this.at);
    }).observe(box);
  }

  show(data: HeatChartData): void {
    this.data = data;
    this.axis = timeAxis(data.now.result.standsAt ?? heatDuration(data.now), heatDuration(data.now));
    this.dirty = true;
  }

  /** The line of now. */
  move(at: number): void {
    this.at = at;
    if (!this.axis || (!this.dirty && this.drawnAt === at)) return;
    if (this.dirty) this.drawLayer();
    this.drawnAt = at;
    const { c, w, h } = this;
    const dpr = this.canvas.width / w;
    const x = LEFT + this.axis.x(at) * (w - LEFT);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    c.globalAlpha = 0.38;
    c.drawImage(this.layer, 0, 0, w, h);
    c.globalAlpha = 1;
    c.save();
    c.beginPath();
    c.rect(0, 0, x, h);
    c.clip();
    c.clearRect(0, 0, x, h);
    c.drawImage(this.layer, 0, 0, w, h);
    c.restore();
    c.fillStyle = BONE;
    c.fillRect(x - 0.75, 0, 1.5, h);
    // On a plate of the panel's colour.
    c.font = FONT;
    c.textBaseline = 'middle';
    for (const word of this.words) {
      const width = c.measureText(word.text).width;
      const left = Math.min(word.x, w - width - 2);
      c.fillStyle = PLATE;
      c.globalAlpha = 0.72;
      c.fillRect(left - 2, word.y - 7, width + 4, 14);
      c.globalAlpha = 1;
      c.fillStyle = word.color;
      c.fillText(word.text, left, word.y);
    }
  }

  private drawLayer(): void {
    this.dirty = false;
    const { now, a, band, wheel, boils, boilsA, window: ap, track } = this.data!;
    const { w, h } = this;
    const c = this.layer.getContext('2d')!;
    const dpr = this.layer.width / w;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    c.font = FONT;
    c.lineJoin = 'round';
    const upper = Math.round(UPPER * (h - GAP));
    const top = heatScale(Math.max(hottestFace(now, wheel), a ? hottestFace(a, wheel) : 0, band ? hottestFace(band.warm, wheel) : 0), Math.max(boils, boilsA ?? 0), track);
    const y = (celsius: number): number => 2 + (upper - 3) * (1 - celsius / top);
    const right = w - LEFT;

    if (ap && top > AP_WINDOW.from) {
      c.fillStyle = BAND;
      const to = y(Math.min(top, AP_WINDOW.to));
      c.fillRect(LEFT, to, right, y(AP_WINDOW.from) - to);
    }
    c.textBaseline = 'middle';
    c.textAlign = 'right';
    const step = top > 600 ? 200 : 100;
    for (let v = 0; v <= top; v += step) {
      c.fillStyle = RULE;
      c.fillRect(LEFT, Math.round(y(v)), right, 1);
      // The words of the scale stand clear of the edges.
      if (v > 0 && y(v) > 6) {
        c.fillStyle = DIM;
        c.fillText(num(v), LEFT - 4, y(v));
      }
    }
    // The other strip: the foot up to 500 N and the braking.
    const base = h - 1;
    const low = h - upper - GAP;
    c.fillStyle = RULE;
    c.fillRect(LEFT, base, right, 1);

    const draw = (r: HeatRecord, channel: number, height: (v: number) => number, color: string, width: number, dash: readonly number[] = [], fill = false): void => {
      const own = timeAxis(r.result.standsAt ?? heatDuration(r), heatDuration(r));
      // Another set's run is a little longer or shorter: over the same seconds, not over the same share of the width.
      const x = (at: number): number => (r === now ? this.axis!.x(at) : at <= (r.result.standsAt ?? Infinity) ? Math.min(RUN_SHARE, this.axis!.x(at)) : own.x(at));
      c.beginPath();
      for (let i = 0; i < r.samples; i++) {
        const row = i * HEAT_STRIDE;
        const px = LEFT + x(r.data[row]!) * right;
        const py = height(r.data[row + channel]!);
        if (i) c.lineTo(px, py);
        else c.moveTo(px, py);
      }
      if (fill) {
        c.lineTo(LEFT + right, base);
        c.lineTo(LEFT, base);
        c.globalAlpha = 0.35;
        c.fillStyle = color;
        c.fill();
        c.globalAlpha = 1;
        return;
      }
      c.setLineDash([...dash]);
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
      c.setLineDash([]);
    };

    if (band) {
      const bulk = heatWheelChannel('bulk', wheel);
      c.beginPath();
      for (let i = 0; i < band.warm.samples; i++) c.lineTo(LEFT + this.axis!.x(band.warm.data[i * HEAT_STRIDE]!) * right, y(band.warm.data[i * HEAT_STRIDE + bulk]!));
      for (let i = band.cool.samples - 1; i >= 0; i--) c.lineTo(LEFT + this.axis!.x(band.cool.data[i * HEAT_STRIDE]!) * right, y(band.cool.data[i * HEAT_STRIDE + bulk]!));
      c.globalAlpha = 0.3;
      c.fillStyle = HEAT_CURVE.bulk;
      c.fill();
      c.globalAlpha = 1;
    }
    draw(now, heatCarChannel('decel'), (v) => base - (low * Math.min(DECEL_TOP, Math.max(0, v / G))) / DECEL_TOP, HEAT_CURVE.decel, 0, [], true);
    draw(now, heatCarChannel('pedalN'), (v) => base - (low * Math.min(PEDAL_TOP, v)) / PEDAL_TOP, HEAT_CURVE.pedal, 1.2);
    draw(now, heatWheelChannel('surface', wheel), y, HEAT_CURVE.surface, 1);
    draw(now, heatWheelChannel('bulk', wheel), y, HEAT_CURVE.bulk, 2);
    draw(now, heatWheelChannel('fluid', wheel), y, BRAKE_FLUID.fluid, 2);
    if (a) {
      draw(a, heatWheelChannel('bulk', wheel), y, HEAT_CURVE.remembered, 1.6, [5, 3]);
      draw(a, heatWheelChannel('fluid', wheel), y, HEAT_CURVE.remembered, 1.2, [2, 3]);
    }
    c.setLineDash([7, 4]);
    c.lineWidth = 1;
    const boiling = (celsius: number, color: string): void => {
      c.strokeStyle = color;
      c.beginPath();
      c.moveTo(LEFT, y(celsius));
      c.lineTo(w, y(celsius));
      c.stroke();
    };
    if (boilsA !== null && boilsA !== boils) boiling(boilsA, HEAT_CURVE.remembered);
    boiling(boils, BRAKE_FLUID.fluid);
    c.setLineDash([]);

    this.words = [];
    const say = (text: string, x: number, y: number, color: string): void => void this.words.push({ text, x, y, color });
    if (now.result.standsAt !== null) {
      const x = LEFT + RUN_SHARE * right;
      c.fillStyle = DIM;
      c.fillRect(x, 0, 1, h);
      say(t('стоїть 15 хв'), x + 5, upper + GAP + 7, DIM);
    }
    // Little room for words on a phone: the panel has the boiling point, and the window's own is the longer.
    const small = upper < 70;
    say(small ? t('кипить') : t('рідина кипить, {n} °C', { n: num(boils) }), LEFT + 5, Math.max(9, y(boils) - 8), BRAKE_FLUID.fluid);
    if (ap && !small && top > AP_WINDOW.from) say(t('чавун на треку: 400–600 °C'), LEFT + 5, y(Math.min(top, AP_WINDOW.to)) + 9, DIM);
  }
}
