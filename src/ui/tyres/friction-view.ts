// The chart of friction against the road's temperature on a canvas: five curves with their brand bands, solid where a
// test measured the type and dashed where the curve is an estimate, the points of the tests, and the line «now», which
// the visitor drags. A tap on a point gives it to the page, a drag anywhere gives the temperature.

import { TYRE_LANE } from '../../scene/palette.ts';
import { t } from '../../i18n/t.ts';
import { Celsius } from '../../shared/units.ts';
import { axisOf, type ChartPoint, type FrictionCurve } from './friction-chart.ts';
import { TEMPERATURE } from './state.ts';
import { degrees, num } from './words.ts';

const FONT = "'Fira Sans', system-ui, sans-serif";
/** How near a tap must land to a point, px. */
const REACH = { mouse: 11, touch: 22 } as const;
/** From this width on the curves carry their names at their ends. */
const NAMED_FROM = 520;
/** A press that goes further is a drag and opens no point, px. */
const DRAG_PX = 4;

interface Handlers {
  temperature(at: Celsius): void;
  point(point: ChartPoint, lane: number): void;
}

interface Placed {
  readonly x: number;
  readonly top: number;
  readonly bottom: number;
  readonly lane: number;
  readonly point: ChartPoint;
}

export class FrictionView {
  private readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private inks: { bone: string; dim: string; rule: string; back: string } | null = null;
  private width = 0;
  private height = 0;
  private placed: Placed[] = [];
  /** The plot's edges, px, as last drawn. */
  private plot = { left: 0, right: 1 };

  constructor(canvas: HTMLCanvasElement, handlers: Handlers) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d')!;
    let from: { x: number; y: number } | null = null;
    let dragged = false;
    const move = (event: PointerEvent): void => handlers.temperature(this.temperatureAt(event.offsetX));
    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      from = { x: event.offsetX, y: event.offsetY };
      dragged = false;
      canvas.setPointerCapture(event.pointerId);
      if (!this.pointAt(event)) move(event);
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!from) {
        canvas.style.cursor = this.pointAt(event) ? 'pointer' : 'ew-resize';
        return;
      }
      if (!dragged && Math.hypot(event.offsetX - from.x, event.offsetY - from.y) < DRAG_PX) return;
      dragged = true;
      move(event);
    });
    canvas.addEventListener('pointerup', (event) => {
      const hit = from && !dragged ? this.pointAt(event) : null;
      from = null;
      if (hit) handlers.point(hit.point, hit.lane);
    });
    canvas.addEventListener('pointercancel', () => (from = null));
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

  private temperatureAt(x: number): Celsius {
    const { left, right } = this.plot;
    const share = Math.min(1, Math.max(0, (x - left) / (right - left)));
    return Celsius(Math.round(TEMPERATURE.min + share * (TEMPERATURE.max - TEMPERATURE.min)));
  }

  private pointAt(event: PointerEvent): Placed | null {
    const reach = event.pointerType === 'touch' ? REACH.touch : REACH.mouse;
    let nearest: Placed | null = null;
    let least: number = reach;
    for (const p of this.placed) {
      const y = Math.min(p.bottom, Math.max(p.top, event.offsetY));
      const d = Math.hypot(event.offsetX - p.x, event.offsetY - y);
      if (d < least) {
        least = d;
        nearest = p;
      }
    }
    return nearest;
  }

  /** `road` is the temperature of the line «now»; `names` the types' names in the lanes' order. */
  draw(curves: readonly FrictionCurve[], road: Celsius, names: readonly string[], chosen: ChartPoint | null): void {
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
    const text = (words: string, x: number, y: number, align: CanvasTextAlign, colour = dim, size = 11.5): number => {
      g.font = `${size}px ${FONT}`;
      g.textAlign = align;
      g.fillStyle = colour;
      g.fillText(words, x, y);
      return g.measureText(words).width;
    };
    g.font = `11.5px ${FONT}`;
    const named = this.width >= NAMED_FROM;
    const namesW = named ? Math.max(...names.map((n) => g.measureText(n).width)) + 14 : 0;
    // Tests that name no temperature stand in a strip of their own beside the axis.
    const undated = curves.some((c) => c.points.some((p) => p.test.road === null));
    const stripW = undated ? 58 : 0;
    const left = 30;
    const right = this.width - 8 - namesW - stripW;
    const top = 18;
    const bottom = this.height - 17;
    this.plot = { left, right };
    const { low, high, step } = axisOf(curves);
    const x = (at: number): number => left + ((at - TEMPERATURE.min) / (TEMPERATURE.max - TEMPERATURE.min)) * (right - left);
    const y = (mu: number): number => bottom - ((mu - low) / (high - low)) * (bottom - top);

    g.strokeStyle = rule;
    g.lineWidth = 1;
    g.beginPath();
    for (let mu = low; mu <= high + 1e-9; mu += step) {
      g.moveTo(left, Math.round(y(mu)) + 0.5);
      g.lineTo(right, Math.round(y(mu)) + 0.5);
      text(num(mu, step < 0.1 ? 2 : 1), left - 5, y(mu) + 4, 'right');
    }
    g.stroke();
    const every = right - left > 260 ? 10 : 20;
    for (let at = -20; at <= 40; at += every) if (x(at) < right - 24) text(num(at), x(at), this.height - 3, 'center');
    text(t('°C'), right, this.height - 3, 'right');
    if (undated) text(t('без t°'), right + stripW / 2 + 2, this.height - 3, 'center');

    // Where this road does not go, the reason stands in its place.
    const [first] = curves;
    const from = first!.from;
    const to = from + first!.values.length - 1;
    const gap = from > TEMPERATURE.min ? [left, x(from)] : to < TEMPERATURE.max ? [x(to), right] : null;
    if (gap && gap[1]! - gap[0]! > 90) text(from > TEMPERATURE.min ? t('тут уже лід') : t('теплішим не буває'), (gap[0]! + gap[1]!) / 2, (top + bottom) / 2, 'center');

    // The brand bands lie under every curve.
    curves.forEach((c, i) => {
      g.fillStyle = TYRE_LANE[i]!;
      g.globalAlpha = 0.09;
      g.beginPath();
      c.values.forEach((mu, k) => g.lineTo(x(c.from + k), y(mu * (1 + c.band))));
      for (let k = c.values.length - 1; k >= 0; k--) g.lineTo(x(c.from + k), y(c.values[k]! * (1 - c.band)));
      g.fill();
      g.globalAlpha = 1;
    });
    curves.forEach((c, i) => {
      const line = (from: number, to: number, dashed: boolean): void => {
        if (to <= from) return;
        g.strokeStyle = TYRE_LANE[i]!;
        g.lineWidth = dashed ? 1.75 : 3;
        g.setLineDash(dashed ? [5, 4] : []);
        g.beginPath();
        for (let at = from; at <= to; at++) g.lineTo(x(at), y(c.values[at - c.from]!));
        g.stroke();
        g.setLineDash([]);
      };
      const end = c.from + c.values.length - 1;
      const [cold, warm] = c.measured ?? [end, end];
      line(c.from, cold, true);
      line(cold, warm, false);
      line(warm, end, true);
    });

    // The line «now», under the points: the points stay to be tapped.
    const now = Math.round(x(road)) + 0.5;
    g.strokeStyle = bone;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(now, top - 4);
    g.lineTo(now, bottom);
    g.stroke();
    const label = t('зараз {at}', { at: degrees(road) });
    g.font = `600 12px ${FONT}`;
    const half = g.measureText(label).width / 2 + 6;
    const at = Math.min(right - half, Math.max(left + half, now));
    g.fillStyle = bone;
    g.beginPath();
    g.roundRect(at - half, 0, 2 * half, 16, 3);
    g.fill();
    g.fillStyle = back;
    g.textAlign = 'center';
    g.fillText(label, at, 12);

    const placed: Placed[] = [];
    curves.forEach((c, i) => {
      const loose = c.points.filter((p) => p.test.road === null).length;
      let k = 0;
      for (const point of c.points) {
        const { road: roads } = point.test;
        // Each type its own place in the strip, so that the spans of two types do not lie on one another.
        const px = roads ? x((roads[0] + roads[1]) / 2) + (i - 2) * 2.5 : right + 7 + (i + (loose > 1 ? k++ / loose : 0)) * ((stripW - 8) / curves.length);
        placed.push({ x: px, top: y(point.high), bottom: y(point.low), lane: i, point });
      }
    });
    // A long span under a short one, so that a single tyre is never hidden behind another type's whole test.
    this.placed = placed.sort((a, b) => b.bottom - b.top - (a.bottom - a.top));
    for (const p of this.placed) this.point(p, p.point === chosen);
    curves.forEach((c, i) => {
      const mu = c.values[Math.min(c.values.length - 1, Math.max(0, road - c.from))]!;
      g.beginPath();
      g.arc(now, y(mu), 4, 0, 2 * Math.PI);
      g.fillStyle = bone;
      g.fill();
      g.strokeStyle = TYRE_LANE[i]!;
      g.lineWidth = 2;
      g.stroke();
    });
    if (named) this.names(curves, names, right + stripW, y, top, text);
  }

  /** A test: its best and worst tyre as a span, one tyre as a point. */
  private point({ x, top, bottom, lane }: Placed, chosen: boolean): void {
    const g = this.g;
    g.beginPath();
    g.roundRect(x - 3.5, top - 3.5, 7, bottom - top + 7, 3.5);
    g.fillStyle = TYRE_LANE[lane]!;
    g.fill();
    g.strokeStyle = this.inks!.bone;
    g.lineWidth = chosen ? 3 : 1.25;
    g.stroke();
  }

  /** The names at the curves' warm ends, moved apart where the ends come close, each on a short lead to its curve. */
  private names(curves: readonly FrictionCurve[], names: readonly string[], from: number, y: (mu: number) => number, top: number, text: (words: string, x: number, y: number, align: CanvasTextAlign, colour?: string) => number): void {
    const g = this.g;
    const rows = curves.map((c, i) => ({ i, at: y(c.values.at(-1)!) })).sort((a, b) => a.at - b.at);
    const gap = Math.min(14, (this.height - top - 12) / rows.length);
    let last = top - gap + 6;
    for (const row of rows) last = row.at = Math.max(row.at, last + gap);
    let next = this.height - 14 + gap;
    for (const row of [...rows].reverse()) next = row.at = Math.min(row.at, next - gap);
    for (const { i, at } of rows) {
      g.fillStyle = TYRE_LANE[i]!;
      g.fillRect(from + 2, at - 4, 8, 8);
      text(names[i]!, from + 14, at + 4, 'left', this.inks!.bone);
    }
  }
}
