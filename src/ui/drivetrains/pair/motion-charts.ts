// The two pictures in the dash of the pair on the move, on 2D canvases. The slip strip: a row for each axle of each car
// along the time of the start, in the overlays' colours of a slipping tyre, with a mark where an axle first slips and
// where a coupling reaches half of its capacity. The trail map: both cars from one point, seen from above, the way each
// middle took from the moment of the gas against the circle both were on. The caller keeps the numbers.

import type { SlipHistory } from '../../../drive-layout/pair-motion.ts';
import { SLIP_NEAR } from '../../../drive-layout/overlay-frame.ts';
import { t } from '../../../i18n/t.ts';
import { DRIVE_OVERLAY, POWER } from '../../../scene/palette.ts';
import { num } from '../words.ts';

const FONT = "'Fira Sans', system-ui, sans-serif";

interface Inks {
  bone: string;
  dim: string;
  rule: string;
  ground: string;
}

abstract class DashCanvas {
  protected readonly g: CanvasRenderingContext2D;
  protected width = 0;
  protected height = 0;
  private read: Inks | null = null;
  private readonly canvas: HTMLCanvasElement;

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

  protected get inks(): Inks {
    if (!this.read) {
      const css = getComputedStyle(this.canvas);
      const of = (name: string): string => css.getPropertyValue(name).trim();
      this.read = { bone: of('--bone'), dim: of('--bone-dim'), rule: of('--rule'), ground: of('--petrol-deep') };
    }
    return this.read;
  }

  protected line(x0: number, y0: number, x1: number, y1: number, colour: string, width = 1): void {
    const { g } = this;
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  }

  protected text(words: string, x: number, y: number, align: CanvasTextAlign, colour: string): void {
    const { g } = this;
    g.textAlign = align;
    g.fillStyle = colour;
    g.fillText(words, x, y);
  }

  /** Words over a drawing, on an edge of the panel's own colour. */
  protected edged(words: string, x: number, y: number, align: CanvasTextAlign, colour: string): void {
    const { g } = this;
    g.strokeStyle = this.inks.ground;
    g.lineWidth = 4;
    g.lineJoin = 'round';
    g.textAlign = align;
    g.strokeText(words, x, y);
    this.text(words, x, y, align, colour);
  }
}

// ---- The slip strip ----

export interface StripCar {
  readonly name: string;
  readonly colour: string;
  readonly slip: SlipHistory;
  /** When each axle first slips, s; null: never. */
  readonly first: readonly [number | null, number | null];
  /** When the coupling can hold half, s; null: never; undefined: the car has none. */
  readonly halfS: number | null | undefined;
}

export interface StripModel {
  readonly cars: readonly [StripCar, StripCar];
  readonly endS: number;
}

/** Left of the time axis stand the names, px. */
const NAMES_PX = 160;
const AXIS_PX = 16;
/** Before the first moment the coupling's mark of a car that starts with it pressed, px. */
const BEFORE_PX = 14;
const CAR_GAP_PX = 6;

export class SlipStrip extends DashCanvas {
  private model: StripModel | null = null;

  set(model: StripModel | null): void {
    this.model = model;
  }

  draw(at: number): void {
    const { g, model, width, height } = this;
    if (width < 160 || height < 50) return;
    g.clearRect(0, 0, width, height);
    if (!model) return;
    const { bone, dim, rule } = this.inks;
    g.font = `12px ${FONT}`;
    const [left, right, bottom] = [NAMES_PX + BEFORE_PX, width - 6, height - AXIS_PX];
    const x = (s: number): number => left + (s / model.endS) * (right - left);
    const block = (bottom - CAR_GAP_PX) / 2;
    const row = block / 2;
    model.cars.forEach((car, c) => {
      const top = c * (block + CAR_GAP_PX);
      g.fillStyle = car.colour;
      g.fillRect(0, top + 2, 3, block - 4);
      ([
        [t('перед'), car.slip.front, car.first[0]],
        [t('зад'), car.slip.rear, car.first[1]],
      ] as const).forEach(([axle, values, first], a) => {
        const y = top + a * row;
        const middle = y + row / 2 + 4;
        if (a === 0) this.text(this.fit(car.name, NAMES_PX - 46), 8, middle, 'left', bone);
        this.text(axle, NAMES_PX - 4, middle, 'right', dim);
        g.fillStyle = rule;
        g.fillRect(left, y + 1.5, right - left, row - 3);
        // A run of samples of one colour at a time; red from the peak itself, where the mark of the first slip stands.
        const colourOf = (v: number): string => (v > 1 ? DRIVE_OVERLAY.slipPast : v > SLIP_NEAR ? DRIVE_OVERLAY.slipNear : DRIVE_OVERLAY.slipBelow);
        // The picture ends as the first car is over the line; the other one's record goes on.
        const until = Math.min(values.length, Math.ceil(model.endS / car.slip.sampleS));
        for (let i = 0, from = 0; i < until; i++) {
          const colour = colourOf(values[i]!);
          if (i + 1 < until && colourOf(values[i + 1]!) === colour) continue;
          g.fillStyle = colour;
          g.fillRect(x(from * car.slip.sampleS), y + 1.5, Math.max(1.5, x(Math.min(model.endS, (i + 1) * car.slip.sampleS)) - x(from * car.slip.sampleS)), row - 3);
          from = i + 1;
        }
        if (first === null || first > model.endS) return;
        const px = x(first);
        this.line(px, y, px, y + row, bone, 2);
        // The times of two marks near each other stand in rows of their own.
        this.edged(t('{s} с', { s: num(first, 2) }), px + 4, middle, 'left', bone);
      });
      if (car.halfS === undefined || car.halfS === null) return;
      const px = car.halfS > 0 ? x(car.halfS) : left - BEFORE_PX / 2;
      const y = top + block / 2;
      g.fillStyle = bone;
      g.beginPath();
      g.moveTo(px, y - 6);
      g.lineTo(px + 5, y);
      g.lineTo(px, y + 6);
      g.lineTo(px - 5, y);
      g.fill();
    });
    const step = model.endS > 12 ? 5 : model.endS > 5 ? 2 : 1;
    for (let s = 0; s < model.endS - step / 3; s += step) this.text(num(s), x(s), height - 3, 'center', dim);
    this.text(t('с'), right, height - 3, 'right', dim);
    const head = x(Math.min(model.endS, Math.max(0, at)));
    this.line(head, 0, head, bottom, bone, 1.5);
  }

  /** A name cut to its place. */
  private fit(name: string, px: number): string {
    const { g } = this;
    if (g.measureText(name).width <= px) return name;
    let cut = name;
    while (cut.length > 3 && g.measureText(`${cut}…`).width > px) cut = cut.slice(0, -1).trimEnd();
    return `${cut}…`;
  }
}

// ---- The map of the trails ----

export interface MapCar {
  readonly name: string;
  readonly colour: string;
  /** The way of the car's middle on the shared plane, `x, y` a sample. */
  readonly path: Float32Array;
  readonly yaw: Float32Array;
}

export interface MapModel {
  readonly cars: readonly [MapCar, MapCar];
  readonly sampleS: number;
  readonly radiusM: number;
  /** The gas goes down at this sample, and the picture ends at the other. */
  readonly from: number;
  readonly to: number;
}

const EDGE_PX = 12;
/** Left of the gas's mark the cars come up to it. */
const COMING_PX = 22;
/** A car on the map, m. */
const CAR_M = [4.6, 1.9] as const;

export class TrailMap extends DashCanvas {
  private model: MapModel | null = null;
  private scale = 1;
  /** The plane turned so that the way goes across the picture, and where its corner is. */
  private turn = { c: 1, s: 0, x: 0, y: 0 };
  /** The ways on the picture, `x, y` px a sample: laid once, drawn every frame. */
  private ways: readonly Float32Array[] = [];

  set(model: MapModel | null): void {
    this.model = model;
    this.lay();
  }

  override resize(): void {
    super.resize();
    this.lay();
  }

  private lay(): void {
    const { model } = this;
    if (!model || this.width < 80) return;
    const end = (path: Float32Array): [number, number] => {
      const i = Math.min(model.to, path.length / 2 - 1);
      return [path[2 * i]!, path[2 * i + 1]!];
    };
    const [a, b] = model.cars.map((c) => end(c.path));
    const [sx, sy] = [model.cars[0].path[2 * model.from]!, model.cars[0].path[2 * model.from + 1]!];
    const angle = Math.atan2((a![1] + b![1]) / 2 - sy, (a![0] + b![0]) / 2 - sx);
    const [c, s] = [Math.cos(-angle), Math.sin(-angle)];
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    const take = (px: number, py: number): void => {
      const [u, v] = [px * c - py * s, px * s + py * c];
      [x0, x1, y0, y1] = [Math.min(x0, u), Math.max(x1, u), Math.min(y0, v), Math.max(y1, v)];
    };
    for (const { path } of model.cars) for (let i = model.from; i <= Math.min(model.to, path.length / 2 - 1); i++) take(path[2 * i]!, path[2 * i + 1]!);
    // Names at the ends need some room on the right.
    const [w, h] = [this.width - 2 * EDGE_PX - COMING_PX - 60, this.height - 2 * EDGE_PX];
    this.scale = Math.max(0.1, Math.min(w / Math.max(4, x1 - x0), h / Math.max(4, y1 - y0)));
    // Left is up on the plane, as it is for one who looks along the way.
    this.turn = { c, s, x: EDGE_PX + COMING_PX - x0 * this.scale + (w - (x1 - x0) * this.scale) / 2, y: EDGE_PX + y1 * this.scale + (h - (y1 - y0) * this.scale) / 2 };
    this.ways = model.cars.map(({ path }) => {
      const way = new Float32Array(path.length);
      for (let i = 0; i < path.length; i += 2) [way[i], way[i + 1]] = this.at(path[i]!, path[i + 1]!);
      return way;
    });
  }

  private at(px: number, py: number): [number, number] {
    const { c, s, x, y } = this.turn;
    return [x + (px * c - py * s) * this.scale, y - (px * s + py * c) * this.scale];
  }

  draw(t0: number): void {
    const { g, model, width, height } = this;
    if (width < 80 || height < 50) return;
    g.clearRect(0, 0, width, height);
    if (!model || !this.ways.length) return;
    const { bone, dim } = this.inks;
    g.font = `12px ${FONT}`;
    // The circle both were on.
    const [cx, cy] = this.at(0, model.radiusM);
    g.strokeStyle = dim;
    g.lineWidth = 1.2;
    g.setLineDash([6, 5]);
    g.beginPath();
    g.arc(cx, cy, model.radiusM * this.scale, 0, 2 * Math.PI);
    g.stroke();
    g.setLineDash([]);
    const now = t0 / model.sampleS;
    model.cars.forEach(({ colour }, c) => {
      const way = this.ways[c]!;
      const last = Math.min(model.to, way.length / 2 - 1);
      for (const [until, alpha, thick] of [[last, 0.35, 1.5], [Math.min(last, Math.floor(now)), 1, 3]] as const) {
        g.globalAlpha = alpha;
        g.strokeStyle = colour;
        g.lineWidth = thick;
        g.beginPath();
        for (let i = model.from; i <= until; i++) {
          if (i === model.from) g.moveTo(way[2 * i]!, way[2 * i + 1]!);
          else g.lineTo(way[2 * i]!, way[2 * i + 1]!);
        }
        g.stroke();
      }
      g.globalAlpha = 1;
    });
    const [gx, gy] = this.at(model.cars[0].path[2 * model.from]!, model.cars[0].path[2 * model.from + 1]!);
    g.fillStyle = POWER;
    g.beginPath();
    g.arc(gx, gy, 5, 0, 2 * Math.PI);
    g.fill();
    this.edged(t('газ'), gx + 2, gy + 18, 'left', bone);
    const ends = model.cars.map(({ path }) => {
      const last = Math.min(model.to, path.length / 2 - 1);
      return this.at(path[2 * last]!, path[2 * last + 1]!);
    });
    // Two ends near each other: the outer one's name goes under, the inner one's over.
    const under = ends[0]![1] > ends[1]![1] ? 0 : 1;
    model.cars.forEach(({ name, colour }, k) => this.edged(name, Math.min(width - 4, ends[k]![0] + 40), ends[k]![1] + (k === under ? 20 : -12), 'right', colour));
    const i = Math.max(model.from, Math.min(now, model.to));
    for (const { path, yaw, colour } of model.cars) {
      const k = Math.min(path.length / 2 - 1, Math.floor(i));
      const [x, y] = this.at(path[2 * k]!, path[2 * k + 1]!);
      g.save();
      g.translate(x, y);
      g.rotate(-(yaw[k]! + Math.atan2(this.turn.s, this.turn.c)));
      const [l, w] = [Math.max(14, CAR_M[0] * this.scale), Math.max(6, CAR_M[1] * this.scale)];
      g.fillStyle = colour;
      g.globalAlpha = 0.85;
      g.fillRect(-l / 2, -w / 2, l, w);
      g.restore();
    }
  }
}
