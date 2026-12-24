// The bend drawn from above on a 2D canvas: five lanes one behind the other, the same car in each on another type of
// tyre. Everything stands in one scale, the metres of compare.ts, but for the cars, which are drawn larger than life so
// that their wheels can be seen. Under each wheel its friction circle and the arrow of what the bend asks of it: an
// arrow longer than its circle is a wheel asked for more than it has.
//
// A lane's name lies on its own asphalt along the bend, so that no name is ever far from its car.

import { DRIVE_OVERLAY, TYRE_LANE } from '../../scene/palette.ts';
import type { ViewMode } from '../../scene/model-types.ts';
import type { CarBody } from '../../vehicle/car.ts';
import { Metres, type MetresPerS, type Seconds } from '../../shared/units.ts';
import type { RoadSurfaceId } from '../../vehicle/surface.ts';
import { outerDiameterM, parseTyreSize } from '../../vehicle/tyre-size.ts';
import { BEND, distanceAt, newPlace, placeOnPath, type Comparison, type Lane, type WheelAsk } from './compare.ts';

/** The ground, by the road's state [illustration]. */
const GROUND: Readonly<Record<RoadSurfaceId, { road: string; edge: string; ink: string; verge: string; mown: string }>> = {
  dry: { road: '#454b4f', edge: '#cfd3cf', ink: '#f3efe4', verge: '#2f4a34', mown: '#35543a' },
  wet: { road: '#2b3942', edge: '#9fb0b8', ink: '#f3efe4', verge: '#263f33', mown: '#2b4838' },
  snow: { road: '#a9bac4', edge: '#7d919d', ink: '#0e2a33', verge: '#c3d0d7', mown: '#ccd8de' },
  ice: { road: '#8fb9cc', edge: '#6b93a6', ink: '#0e2a33', verge: '#b8c8d0', mown: '#c2d1d8' },
};

const FONT = "'Fira Sans', system-ui, sans-serif";
/** How long a car is drawn, px, where its lane leaves the room, and how many times its size at most. */
const CAR_PX = 62;
const CAR_LARGEST = 3;
/** The lanes stand this far apart, m: near enough for a phone, or further where the picture is tall. */
const PITCH = { least: 10, most: 14 } as const;

/** A car's outline, m. A record without its dimensions gets a body around its wheels [illustration]. */
interface Outline {
  readonly lengthM: Metres;
  readonly widthM: Metres;
  readonly wheelbaseM: Metres;
  readonly trackM: readonly [Metres, Metres];
  /** Wheels: diameter and width, front and rear. */
  readonly tyres: ReadonlyArray<readonly [Metres, Metres]>;
}

export function outlineOf(car: CarBody): Outline {
  const { wheelbaseM, trackFrontM, trackRearM } = car.body;
  const size = (text: string): readonly [Metres, Metres] => {
    const tyre = parseTyreSize(text);
    return [Metres(outerDiameterM(tyre)), Metres(tyre.widthMm / 1000)];
  };
  return {
    lengthM: Metres(car.dimensions?.lengthM ?? wheelbaseM + 1.8),
    widthM: Metres(car.dimensions?.widthM ?? Math.max(trackFrontM, trackRearM) + 0.28),
    wheelbaseM: Metres(wheelbaseM),
    trackM: [Metres(trackFrontM), Metres(trackRearM)],
    tyres: [size(car.tyre.size), size(car.tyre.sizeRear ?? car.tyre.size)],
  };
}

export interface BendMoment {
  readonly comparison: Comparison;
  readonly outline: Outline;
  /** Seconds since the cars set off; past the end they stand where they came to. */
  readonly time: Seconds;
  readonly view: ViewMode;
  /** What stands on each lane's asphalt, longer and, for a narrow picture, shorter. */
  readonly labels: ReadonlyArray<{ long: string; short: string }>;
}

interface Frame {
  /** Pixels in a metre. */
  s: number;
  cx: number;
  /** The bend's centre of the first, outermost lane, px down. */
  cy: number;
  pitch: number;
  /** The car's own scale, px in a metre of it. */
  car: number;
}

const HALF = BEND.turn / 2;
const WIDTH_M = 2 * (BEND.radius * Math.sin(HALF) + BEND.tail * Math.cos(HALF)) + 14;
/** From the top of a lane down to its ends. */
const DROP_M = BEND.radius * (1 - Math.cos(HALF)) + BEND.tail * Math.sin(HALF);
/** Over the first lane for the car that leaves it, under the last for the car that is through it, larger than life. */
const ABOVE_M = 6.5;
const BELOW_M = 6;

export class BendView {
  private readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private inks: { bone: string; dark: string; body: string } | null = null;
  private width = 0;
  private height = 0;
  private dpr = 1;
  /** The empty road, drawn once for a size and a surface: a moment only lays the names and the cars over it. */
  private readonly ground = document.createElement('canvas');
  private groundKey = '';

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d')!;
  }

  resize(): void {
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(this.width * this.dpr);
    const h = Math.round(this.height * this.dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  /** How many times larger than the road the cars are drawn. */
  enlarged(outline: Outline): number {
    if (this.width < 40 || this.height < 40) return 1;
    const f = this.frameOf(outline);
    return f.car / f.s;
  }

  draw(at: BendMoment): void {
    if (this.width < 40 || this.height < 40) return;
    const g = this.g;
    if (!this.inks) {
      const css = getComputedStyle(this.canvas);
      const read = (name: string): string => css.getPropertyValue(name).trim();
      this.inks = { bone: read('--bone'), dark: read('--petrol-deep'), body: read('--petrol-lit') };
    }
    const f = this.frameOf(at.outline);
    this.drawGround(at.comparison.state.surface, f);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.ground, 0, 0);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const { comparison } = at;
    const place = newPlace();
    // Every circle to one scale: the wheel that holds most fills the room there is. Afloat none holds anything, and the
    // arrows of what is asked keep to the room.
    const most = Math.max(...comparison.lanes.flatMap((lane) => lane.wheels.map((w) => Math.max(w.holds, w.asked * 0.6))));
    const perN = Math.min(0.5 * at.outline.trackM[0], 0.42 * at.outline.wheelbaseM) * 1.15 * (f.car / most);
    const look = GROUND[comparison.state.surface];
    const gone = comparison.lanes.map((lane) => distanceAt(lane, comparison.speed, at.time));
    comparison.lanes.forEach((lane, i) => {
      const cy = f.cy + i * f.pitch * f.s;
      g.save();
      g.translate(f.cx, cy);
      this.trail(lane, i, gone[i]!, f);
      g.restore();
      // Over the car's trail, on a piece of clean asphalt of its own.
      const { long, short } = at.labels[i]!;
      this.roadText(f.s >= 4 ? [long, short] : [short], TYRE_LANE[i]!, look, f, cy, this.restsAt(lane, comparison.speed, at.outline, f));
    });
    comparison.lanes.forEach((lane, i) => {
      const s = gone[i]!;
      g.save();
      g.translate(f.cx, f.cy + i * f.pitch * f.s);
      placeOnPath(lane.radius, s, place);
      g.translate(place.x * f.s, -place.y * f.s);
      g.rotate(place.heading);
      this.car(at, lane, i, f.car, perN, s > BEND.lead && s < BEND.lead + lane.radius * BEND.turn);
      g.restore();
    });
  }

  private frameOf(outline: Outline): Frame {
    const least = ABOVE_M + DROP_M + 4 * PITCH.least + BELOW_M;
    const s = Math.min(this.width / WIDTH_M, this.height / least);
    const pitch = Math.min(PITCH.most, PITCH.least + (this.height / s - least) / 4);
    const tall = ABOVE_M + DROP_M + 4 * pitch + BELOW_M;
    return {
      s,
      cx: this.width / 2,
      cy: Math.max(0, (this.height - tall * s) / 2) + (ABOVE_M + BEND.radius) * s,
      pitch,
      car: Math.min(CAR_LARGEST * s, Math.max(s, CAR_PX / outline.lengthM), (0.62 * pitch * s) / outline.widthM),
    };
  }

  /** The part of the bend, its angles from the top, that the car covers where it comes to rest. */
  private restsAt(lane: Lane, speed: MetresPerS, outline: Outline, f: Frame): readonly [number, number] {
    const { x, y } = placeOnPath(lane.radius, distanceAt(lane, speed, lane.ends));
    const half = (outline.lengthM * f.car) / f.s / 2 / BEND.radius;
    return [Math.atan2(x, y) - half, Math.atan2(x, y) + half];
  }

  // ---- The road

  private drawGround(surface: RoadSurfaceId, f: Frame): void {
    const key = [this.canvas.width, this.canvas.height, surface, f.pitch].join('|');
    if (key === this.groundKey) return;
    this.groundKey = key;
    this.ground.width = this.canvas.width;
    this.ground.height = this.canvas.height;
    const g = this.ground.getContext('2d')!;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const look = GROUND[surface];
    g.fillStyle = look.verge;
    g.fillRect(0, 0, this.width, this.height);
    // Mown strips six metres wide, as the site's roads have them: they give the eye a measure of the ground.
    g.fillStyle = look.mown;
    for (let x = f.cx % (12 * f.s); x < this.width; x += 12 * f.s) g.fillRect(x, 0, 6 * f.s, this.height);
    for (let i = 0; i < TYRE_LANE.length; i++) {
      const lane = (width: number, colour: string, off = 0): void => {
        g.strokeStyle = colour;
        g.lineWidth = width;
        g.beginPath();
        this.lanePath(g, f, f.cy + i * f.pitch * f.s, off);
        g.stroke();
      };
      lane(2 * BEND.halfRoad * f.s, look.road);
      for (const side of [-1, 1]) lane(Math.max(1, 0.15 * f.s), look.edge, side * (BEND.halfRoad - 0.25));
    }
  }

  /** The middle of a lane, or a line beside it: straight, bend, straight, run on past the picture's edges. */
  private lanePath(g: CanvasRenderingContext2D, f: Frame, cy: number, off: number): void {
    const r = (BEND.radius + off) * f.s;
    const run = BEND.tail * 2.5 * f.s;
    const x = r * Math.sin(HALF);
    const y = r * Math.cos(HALF);
    g.moveTo(f.cx - x - run * Math.cos(HALF), cy - y + run * Math.sin(HALF));
    g.arc(f.cx, cy, r, -Math.PI / 2 - HALF, -Math.PI / 2 + HALF);
    g.lineTo(f.cx + x + run * Math.cos(HALF), cy - y + run * Math.sin(HALF));
  }

  /**
   * A lane's name along its own asphalt with the lane's colour before it. Of `texts` the first that ends at the top of the
   * bend before the place where the car comes to rest; past the car where it leaves so early that none does.
   */
  private roadText(texts: readonly string[], colour: string, { ink, road }: { ink: string; road: string }, f: Frame, cy: number, [rear, front]: readonly [number, number]): void {
    const g = this.g;
    const size = Math.min(15, Math.max(10.5, 2.5 * f.s));
    g.font = `600 ${size}px ${FONT}`;
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    const r = BEND.radius * f.s - size * 0.34;
    const chip = size * 0.72;
    const halfOf = (text: string): number => (chip + size * 1.7 + g.measureText(text).width) / 2 / r;
    const before = texts.find((text) => halfOf(text) <= rear);
    const words = before ?? texts.find((text) => front + 2 * halfOf(text) <= HALF) ?? texts.at(-1)!;
    const letters = Array.from(words);
    const half = halfOf(words);
    const middle = before === undefined ? Math.min(HALF - half, front + half) : 0;
    // Measured from the start of the text, so that the letters keep their kerning.
    const ends = letters.map((_, i) => g.measureText(letters.slice(0, i + 1).join('')).width);
    const total = chip + size * 0.5 + (ends.at(-1) ?? 0);
    // Clean asphalt under the words.
    g.strokeStyle = road;
    g.lineWidth = size * 1.5;
    g.beginPath();
    g.arc(f.cx, cy, BEND.radius * f.s, middle - Math.PI / 2 - half, middle - Math.PI / 2 + half);
    g.stroke();
    const at = (along: number, draw: () => void): void => {
      g.save();
      g.translate(f.cx, cy);
      g.rotate(middle + (along - total / 2) / r);
      g.translate(0, -r);
      draw();
      g.restore();
    };
    at(0, () => {
      g.fillStyle = colour;
      g.strokeStyle = ink;
      g.lineWidth = 1;
      g.fillRect(0, -chip, chip, chip);
      g.strokeRect(0, -chip, chip, chip);
    });
    g.fillStyle = ink;
    letters.forEach((letter, i) => at(chip + size * 0.5 + (i ? ends[i - 1]! : 0), () => g.fillText(letter, 0, 0)));
  }

  // ---- The cars

  /** Where the car has been, in its lane's colour. */
  private trail(lane: Lane, i: number, s: Metres, f: Frame): void {
    const g = this.g;
    const place = newPlace();
    const steps = Math.max(2, Math.ceil(s / 1.5));
    const line = (): void => {
      g.beginPath();
      for (let k = 0; k <= steps; k++) {
        placeOnPath(lane.radius, ((s * k) / steps) as Metres, place);
        if (k) g.lineTo(place.x * f.s, -place.y * f.s);
        else g.moveTo(place.x * f.s, -place.y * f.s);
      }
      g.stroke();
    };
    g.lineCap = 'round';
    // A dark edge keeps the line apart from asphalt and from snow alike.
    g.strokeStyle = this.inks!.dark;
    g.globalAlpha = 0.55;
    g.lineWidth = Math.max(3.5, 0.75 * f.s);
    line();
    g.strokeStyle = TYRE_LANE[i]!;
    g.globalAlpha = 1;
    g.lineWidth = Math.max(2, 0.4 * f.s);
    line();
    g.lineCap = 'butt';
  }

  /** The car about its middle, nose along +x; `turning` while the bend asks its tyres for anything. */
  private car({ outline: o, view }: BendMoment, lane: Lane, i: number, scale: number, perN: number, turning: boolean): void {
    const g = this.g;
    const { bone, dark, body } = this.inks!;
    const len = o.lengthM * scale;
    const half = (o.widthM * scale) / 2;
    const axles = [o.wheelbaseM / 2, -o.wheelbaseM / 2];
    // The car turns right: its left side, up in its own frame, is the outer one, and lane.wheels gives that first.
    const wheels = axles.flatMap((x, axle) => [-1, 1].map((side) => ({ x: x * scale, y: (side * o.trackM[axle]! * scale) / 2, size: o.tyres[axle]!, front: axle === 0 })));
    if (view === 'mechanism') {
      g.strokeStyle = bone;
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(axles[0]! * scale, 0);
      g.lineTo(axles[1]! * scale, 0);
      axles.forEach((x, axle) => {
        g.moveTo(x * scale, (-o.trackM[axle]! * scale) / 2);
        g.lineTo(x * scale, (o.trackM[axle]! * scale) / 2);
      });
      g.stroke();
    }
    const steer = turning ? Math.min(0.3, (o.wheelbaseM / lane.radius) * 2.5) : 0;
    for (const wheel of wheels) {
      const [d, w] = wheel.size;
      g.save();
      g.translate(wheel.x, wheel.y);
      if (wheel.front) g.rotate(steer);
      g.fillStyle = dark;
      g.strokeStyle = bone;
      g.lineWidth = 0.75;
      g.beginPath();
      g.roundRect((-d * scale) / 2, (-w * scale) / 2, d * scale, w * scale, 1.5);
      g.fill();
      g.stroke();
      g.restore();
    }
    if (view !== 'mechanism') {
      g.beginPath();
      g.roundRect(-len / 2, -half, len, 2 * half, [half * 0.45, half * 0.75, half * 0.75, half * 0.45]);
      g.globalAlpha = view === 'solid' ? 0.92 : 0.45;
      g.fillStyle = body;
      g.fill();
      g.globalAlpha = 1;
      g.strokeStyle = TYRE_LANE[i]!;
      g.lineWidth = 2;
      g.stroke();
      // The cabin, set back: which way the car faces.
      g.fillStyle = dark;
      g.globalAlpha = view === 'solid' ? 0.75 : 0.35;
      g.beginPath();
      g.roundRect(-len * 0.3, -half * 0.74, len * 0.46, half * 1.48, half * 0.35);
      g.fill();
      g.globalAlpha = 1;
    }
    wheels.forEach((wheel, k) => this.circle(wheel.x, wheel.y, lane.wheels[k]!, perN, turning));
  }

  /** A wheel's friction circle and, in the bend, the side force asked of it, towards the bend's middle. */
  private circle(x: number, y: number, { holds, asked }: WheelAsk, perN: number, turning: boolean): void {
    const g = this.g;
    const over = asked > holds;
    const colour = over ? DRIVE_OVERLAY.circleFull : DRIVE_OVERLAY.circle;
    const r = holds * perN;
    g.fillStyle = colour;
    g.globalAlpha = 0.22;
    g.beginPath();
    g.arc(x, y, r, 0, 2 * Math.PI);
    g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = colour;
    g.lineWidth = 1.5;
    g.stroke();
    if (!turning) return;
    const to = y + asked * perN;
    const head = Math.min(5, asked * perN * 0.45);
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x, to - head * 0.6);
    g.stroke();
    g.fillStyle = colour;
    g.beginPath();
    g.moveTo(x, to);
    g.lineTo(x - head * 0.7, to - head);
    g.lineTo(x + head * 0.7, to - head);
    g.fill();
  }
}
