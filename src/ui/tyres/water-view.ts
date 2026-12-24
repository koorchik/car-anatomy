// The chart of the water on a canvas: for each of the five cars a solid line, the highest speed it holds the bend at,
// and a dashed one over it, the speed its tyres float up at, against the depth of the water. The visitor drags the line
// «now» to put more or less water on the road; the level line is the speed the cars drive in at.

import { TYRE_LANE } from '../../scene/palette.ts';
import { t } from '../../i18n/t.ts';
import { Millimetres, mpsToKmh, type MetresPerS } from '../../shared/units.ts';
import { WATER } from './state-code.ts';
import { DEPTHS, SPEEDS, type FloatTest, type WaterCurve } from './water-chart.ts';
import { mm, num } from './words.ts';

const FONT = "'Fira Sans', system-ui, sans-serif";
/** From this width on the lanes' names stand beside the plot and the fields between the lines are named. */
const NAMED_FROM = 520;

export interface WaterMoment {
  readonly curves: readonly WaterCurve[];
  readonly names: readonly string[];
  /** Standing on the road now; null on a road that has none. */
  readonly water: Millimetres | null;
  readonly speed: MetresPerS;
  readonly tests: readonly FloatTest[];
}

export class WaterView {
  private readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private inks: { bone: string; dim: string; rule: string; back: string } | null = null;
  private width = 0;
  private height = 0;
  private plot = { left: 0, right: 1 };

  constructor(canvas: HTMLCanvasElement, moved: (water: Millimetres) => void) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d')!;
    let held = false;
    const move = (event: PointerEvent): void => {
      const { left, right } = this.plot;
      const share = Math.min(1, Math.max(0, (event.offsetX - left) / (right - left)));
      moved(Millimetres(Math.round((share * WATER.max) / WATER.step) * WATER.step));
    };
    canvas.style.cursor = 'ew-resize';
    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      held = true;
      canvas.setPointerCapture(event.pointerId);
      move(event);
    });
    canvas.addEventListener('pointermove', (event) => held && move(event));
    for (const end of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(end, () => (held = false));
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

  draw({ curves, names, water, speed, tests }: WaterMoment): void {
    const g = this.g;
    if (this.width < 120 || this.height < 50) return;
    if (!this.inks) {
      const css = getComputedStyle(this.canvas);
      const read = (name: string): string => css.getPropertyValue(name).trim();
      this.inks = { bone: read('--bone'), dim: read('--bone-dim'), rule: read('--rule'), back: read('--petrol') };
    }
    const { bone, dim, rule, back } = this.inks;
    g.clearRect(0, 0, this.width, this.height);
    g.lineJoin = 'round';
    const text = (words: string, x: number, y: number, align: CanvasTextAlign, colour = dim, font = `11.5px ${FONT}`): void => {
      g.font = font;
      g.textAlign = align;
      g.fillStyle = colour;
      g.fillText(words, x, y);
    };
    const tag = (words: string, x: number, y: number): void => {
      g.font = `600 12px ${FONT}`;
      const half = g.measureText(words).width / 2 + 6;
      const at = Math.min(right - half, Math.max(left + half, x));
      g.fillStyle = bone;
      g.beginPath();
      g.roundRect(at - half, y, 2 * half, 16, 3);
      g.fill();
      text(words, at, y + 12, 'center', back, `600 12px ${FONT}`);
    };
    const named = this.width >= NAMED_FROM;
    g.font = `11.5px ${FONT}`;
    const namesW = named ? Math.max(...names.map((n) => g.measureText(n).width)) + 26 : 0;
    const left = 30;
    const right = this.width - 10 - namesW;
    const top = 18;
    const bottom = this.height - 17;
    this.plot = { left, right };
    const x = (depth: number): number => left + ((depth - WATER.min) / (WATER.max - WATER.min)) * (right - left);
    const y = (kmh: number): number => bottom - ((kmh - SPEEDS.min) / (SPEEDS.max - SPEEDS.min)) * (bottom - top);

    g.strokeStyle = rule;
    g.lineWidth = 1;
    g.beginPath();
    for (let kmh: number = SPEEDS.min; kmh <= SPEEDS.max; kmh += SPEEDS.step) {
      g.moveTo(left, Math.round(y(kmh)) + 0.5);
      g.lineTo(right, Math.round(y(kmh)) + 0.5);
      text(num(kmh), left - 5, y(kmh) + 4, 'right');
    }
    g.stroke();
    for (let depth: number = WATER.min; depth < WATER.max; depth += 2) if (x(depth) < right - 40) text(num(depth), x(depth), this.height - 3, 'center');
    text(mm(WATER.max), right, this.height - 3, 'right');

    g.save();
    g.beginPath();
    g.rect(left, top, right - left, bottom - top);
    g.clip();
    const line = (values: readonly number[], lane: number, dashed: boolean): void => {
      g.strokeStyle = TYRE_LANE[lane]!;
      g.lineWidth = dashed ? 1.75 : 2.75;
      g.setLineDash(dashed ? [5, 4] : []);
      g.beginPath();
      values.forEach((kmh, i) => {
        // Hardly any water floats a tyre at a speed far off the chart: the line comes in from over the edge.
        if (Number.isFinite(kmh)) g.lineTo(x(DEPTHS[i]!), y(kmh));
      });
      g.stroke();
      g.setLineDash([]);
    };
    curves.forEach((c, i) => line(c.floats, i, true));
    curves.forEach((c, i) => line(c.holds, i, false));
    g.restore();
    if (named) {
      text(t('спливає і їде прямо'), right - 6, top + 14, 'right');
      text(t('тримає поворот'), left + 8, bottom - 6, 'left');
    }

    for (const { test, water: depth, kmh } of tests) {
      g.beginPath();
      g.roundRect(x(depth) - 3.5, y(kmh[1]) - 3.5, 7, y(kmh[0]) - y(kmh[1]) + 7, 3.5);
      // Another tyre than any of the lanes', hence no lane's colour.
      g.fillStyle = back;
      g.fill();
      g.strokeStyle = bone;
      g.lineWidth = 1.5;
      g.stroke();
      if (!named) continue;
      const words = t('тест шини {size}: {a}–{b}', { size: test.size ?? '', a: num(kmh[0]), b: num(kmh[1]) });
      // On a low or a narrow chart it would run over the field's name or out of the plot; the article gives the test too.
      const at = y(kmh[1]) - 2;
      g.font = `11.5px ${FONT}`;
      if (at - (top + 14) >= 13 && x(depth) + 8 + g.measureText(words).width <= right) text(words, x(depth) + 8, at, 'left', bone);
    }

    const kmh = mpsToKmh(speed);
    const level = Math.round(y(Math.min(SPEEDS.max, Math.max(SPEEDS.min, kmh)))) + 0.5;
    const now = Math.round(x(water ?? WATER.min)) + 0.5;
    g.strokeStyle = bone;
    // On a road without water the cars go by other limits than these lines.
    if (water !== null) {
      g.lineWidth = 1;
      g.globalAlpha = 0.6;
      g.beginPath();
      g.moveTo(left, level);
      g.lineTo(right, level);
      g.stroke();
      g.globalAlpha = 1;
    }
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(now, top - 4);
    g.lineTo(now, bottom);
    g.stroke();
    tag(water === null ? (named ? t('зараз без води, а лінії — для мокрої дороги') : t('зараз без води')) : water > 0 ? t('зараз {at}', { at: mm(water, water % 1 ? 1 : 0) }) : t('зараз тонка плівка'), now, 0);
    if (water !== null) {
      g.beginPath();
      g.arc(now, level, 4.5, 0, 2 * Math.PI);
      g.fillStyle = bone;
      g.fill();
    }

    if (!named) return;
    const gap = Math.min(16, (bottom - top) / names.length);
    names.forEach((name, i) => {
      const at = top + gap * (i + 0.7);
      g.fillStyle = TYRE_LANE[i]!;
      g.fillRect(right + 12, at - 4, 8, 8);
      text(name, right + 26, at + 4, 'left', bone);
    });
  }
}
