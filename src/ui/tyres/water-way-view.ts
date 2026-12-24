// The car of the scene «Water», seen from above on a small canvas: its steering is turned for the bend, and it takes
// the arc its front tyres still give it (wayOf in water-reading.ts), wide of the road when the dry patch is small and
// straight on when there is none. The way ahead is drawn whole, so that a still picture tells it too.

import { ROAD_FILM, ROAD_WATER } from '../../scene/palette.ts';
import type { ViewMode } from '../../scene/model-types.ts';
import type { Metres } from '../../shared/units.ts';
import { drawCarAbove, type CarInks, type Outline } from './car-above.ts';
import { placeOnWay, WAY, type Way, type WayPlace } from './water-reading.ts';

/** The car is drawn larger than its road, so that its wheels show. */
const CAR_PX = 70;
/** Room over the straight and under the end of the bend, m. */
const [OVER, UNDER] = [6.5, 13.5];
/** The road is drawn this much further than the car drives, for a wide picture, m. */
const PAST = 40;
/** Water lies on the road from here on, m before the bend. */
const PUDDLE_FROM = 9;
/** How far the front wheels are turned, rad: far more than the bend asks, so that it shows [illustration]. */
const STEER = 0.38;

export interface WayMoment {
  readonly way: Way;
  readonly outline: Outline;
  /** How far the car has driven from the picture's edge. */
  readonly driven: Metres;
  readonly water: boolean;
  readonly view: ViewMode;
}

export class WayView {
  private readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private inks: (CarInks & { rule: string }) | null = null;
  private width = 0;
  private height = 0;
  private readonly place: WayPlace = { x: 0, y: 0, heading: 0 };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d')!;
  }

  resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  draw({ way, outline, driven, water, view }: WayMoment): void {
    const { g, width, height } = this;
    if (width < 60 || height < 30) return;
    if (!this.inks) {
      const css = getComputedStyle(this.canvas);
      const read = (name: string): string => css.getPropertyValue(name).trim();
      this.inks = { bone: read('--bone'), dark: read('--petrol-deep'), body: read('--petrol-lit'), rule: read('--rule') };
    }
    const { bone } = this.inks;
    g.clearRect(0, 0, width, height);
    const s = Math.min(width / (WAY.length - 4), height / (OVER + UNDER));
    g.save();
    g.translate(0, (height - (OVER + UNDER) * s) / 2 + OVER * s);

    this.line(WAY.radius, -4, WAY.length + PAST, s, 0);
    g.lineWidth = 2 * WAY.halfRoad * s;
    g.strokeStyle = this.inks.rule;
    g.stroke();
    if (water) {
      this.line(WAY.radius, WAY.lead - PUDDLE_FROM, WAY.length + PAST, s, 0);
      g.strokeStyle = ROAD_FILM.wet;
      g.stroke();
    }
    g.lineWidth = 1;
    g.strokeStyle = bone;
    g.globalAlpha = 0.7;
    for (const side of [-1, 1] as const) {
      this.line(WAY.radius, -4, WAY.length + PAST, s, side * WAY.halfRoad);
      g.stroke();
    }
    g.globalAlpha = 1;

    // Where it goes: dashed ahead of the car, whole behind it.
    g.lineWidth = 2.5;
    g.strokeStyle = way.outcome === 'holds' ? ROAD_WATER.dry : ROAD_WATER.wedge;
    this.line(way.radius, driven, WAY.length + PAST, s, 0);
    g.setLineDash([5, 5]);
    g.stroke();
    g.setLineDash([]);
    this.line(way.radius, 0, driven, s, 0);
    g.stroke();

    placeOnWay(way.radius, driven, this.place);
    g.translate(this.place.x * s, this.place.y * s);
    g.rotate(this.place.heading);
    // Its wheels show through the body: they are what answers the steering.
    drawCarAbove(g, outline, { scale: Math.max(s, CAR_PX / outline.lengthM), view: view === 'solid' ? 'xray' : view, steer: driven > WAY.lead - 3 ? STEER : 0, line: bone, inks: this.inks });
    g.restore();
  }

  /** A line along a way from one distance to another, `off` metres to its right. */
  private line(radius: Metres, from: number, to: number, s: number, off: number): void {
    const { g, place } = this;
    const steps = Math.max(1, Math.ceil((to - from) / 2.5));
    g.beginPath();
    for (let i = 0; i <= steps; i++) {
      placeOnWay(radius, from + ((to - from) * i) / steps, place);
      const x = (place.x - off * Math.sin(place.heading)) * s;
      const y = (place.y + off * Math.cos(place.heading)) * s;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
  }
}
