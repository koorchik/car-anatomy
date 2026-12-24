// The four stops drawn from above on a 2D canvas, as the drivetrains' race is (src/ui/drivetrains/race-view.ts): a lane
// for each, lying across the picture on a desktop and standing up on a phone. Each lane's way lies on its road: hatched
// as far as the car goes while the driver still reacts, solid where it brakes, dark where a wheel slides. The car's nose
// marks how far it is; the car is drawn larger than the road, or it would be a few pixels long. The dashed line across all
// four is the place where the first of them stopped, and each lane says how fast its car still goes there.
//
// Everything of a car is drawn in the lane's own frame, u along the road and w across it to the car's right.

import { G } from '../../../vehicle/constants.ts';
import { drivingMassKg } from '../../../vehicle/car.ts';
import { DRIVE_OVERLAY, STOP_LAMP } from '../../../scene/palette.ts';
import type { ViewMode } from '../../../scene/model-types.ts';
import { outerDiameterM, parseTyreSize } from '../../../vehicle/tyre-size.ts';
import { carBodyById } from '../../../data/car-bodies.ts';
import { t } from '../../../i18n/t.ts';
import { num } from '../words.ts';
import { laneAt, newLaneMoment, shownM, skidsOf, speedAt, standings, totalM, type LaneMoment, type LaneResult } from './results.ts';

/** The page's words of a lane. */
export interface StopLaneWords {
  name: string;
  note: string;
  /** What sets it apart, for a phone's narrow lane. */
  mark: string;
}

export interface StopPicture {
  results: readonly LaneResult[];
  words: readonly StopLaneWords[];
  /** The way each lane is drawn for while its run is not there, m. */
  roughM: readonly number[];
  /** Metres somebody measured under the lane's conditions, from the foot on the pedal. */
  measuredM: readonly (number | null)[];
}

interface Colours {
  lanes: string[];
  bone: string;
  dim: string;
  rule: string;
  road: string;
  body: string;
  bad: string;
  dark: string;
}

const FONT = "'Fira Sans', system-ui, sans-serif";
const DISPLAY = "'Fira Sans Extra Condensed', 'Fira Sans', system-ui, sans-serif";
/** Below this width the lanes stand up, px, when the picture is tall enough to stand in. */
const UPRIGHT_BELOW = 560;
const UPRIGHT_FROM_HEIGHT = 260;
/** A lying lane lower than this, px, has its words before the road. */
const TIGHT_LANE_PX = 34;

/** The ends a road may have, m: the same one for neighbouring speeds, so that the picture does not creep with the slider. */
const ROADS = [20, 30, 40, 50, 60, 80, 100, 120, 150, 200, 250, 300, 400, 500, 600, 800, 1000, 1200, 1500, 2000, 2500, 3000, 4000] as const;
const TICKS = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000] as const;

export const LANE_COLOURS = ['--brs-lane-0', '--brs-lane-1', '--brs-lane-2', '--brs-lane-3'] as const;
export function laneColours(el: Element): string[] {
  const css = getComputedStyle(el);
  return LANE_COLOURS.map((name) => css.getPropertyValue(name).trim());
}

/** What a lane's car is drawn by, m and N: read off its record once, not at every frame. */
interface CarPlan {
  lengthM: number;
  widthM: number;
  frontOverhangM: number;
  wheelbaseM: number;
  weightN: number;
  /** Of the front axle and of the rear one. */
  axles: ReadonlyArray<{ trackM: number; tyreWideM: number; tyreLongM: number }>;
}

function planOf(id: string): CarPlan {
  const car = carBodyById(id)!;
  const { lengthM, widthM, frontOverhangM } = car.dimensions!;
  const axle = (trackM: number, size: string): CarPlan['axles'][number] => {
    const tyre = parseTyreSize(size);
    return { trackM, tyreWideM: tyre.widthMm / 1000, tyreLongM: outerDiameterM(tyre) };
  };
  const axles = [axle(car.body.trackFrontM, car.tyre.size), axle(car.body.trackRearM, car.tyre.sizeRear ?? car.tyre.size)];
  return { lengthM, widthM, frontOverhangM, wheelbaseM: car.body.wheelbaseM, weightN: drivingMassKg(car) * G, axles };
}

/** Where things stand along a lane, px. */
interface Road {
  start: number;
  end: number;
  metres: number;
  /** Across: the middle of the car, and half of its painted way. */
  mid: number;
  half: number;
}

/** Where the metres of a car that stands begin, px along the lane: `gap` past its nose, or past the mark of the measured stop where they would lie across it. */
export const metresFrom = (nose: number, mark: number | null, gap: number, length: number): number =>
  mark !== null && mark > nose + gap - 6 && mark < nose + gap + length ? mark + gap : nose + gap;

export class StopView {
  /** The moment of each lane as last drawn: the dash reads it. */
  readonly moments: LaneMoment[] = [0, 1, 2, 3].map(() => newLaneMoment());
  /** How many times larger than the road the cars are drawn. */
  enlarged = 1;
  private readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private colours: Colours | null = null;
  private width = 0;
  private height = 0;
  private picture: StopPicture | null = null;
  private skids: ReturnType<typeof skidsOf>[] = [];
  private plans: CarPlan[] = [];
  private roadM = 100;
  /** Where the first car stopped, m, and how fast each lane goes there. */
  private firstM: number | null = null;
  private speedsThere: number[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d')!;
  }

  /** Takes the canvas's size on the page. */
  resize(): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const [w, h] = [Math.round(width * dpr), Math.round(height * dpr)];
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.width = width;
    this.height = height;
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /** Another comparison, or another of its runs has come. */
  set(picture: StopPicture): void {
    this.picture = picture;
    const { results, roughM } = picture;
    this.skids = results.map((r) => {
      const run = r.stop ?? r.tipped;
      return run ? skidsOf(run) : [];
    });
    this.plans = results.map((r) => planOf(r.lane.car));
    const longest = Math.max(...results.map((r, i) => (r.stop || r.failed ? shownM(r) : r.reactionM + roughM[i]!)));
    this.roadM = ROADS.find((m) => m >= longest) ?? Math.ceil(longest / 1000) * 1000;
    const all = results.every((r) => r.stop || r.failed);
    const first = totalM(results[standings(results)[0]!]!);
    this.firstM = all && first !== null && longest - first > 1 ? first : null;
    this.speedsThere = results.map((r) => (this.firstM === null || !r.stop ? 0 : speedAt(r, this.firstM)));
  }

  draw(clock: number, view: ViewMode): void {
    const { picture } = this;
    if (!picture) return;
    picture.results.forEach((r, i) => laneAt(r, clock, this.moments[i]!));
    if (this.width < 40 || this.height < 40) return;
    const g = this.g;
    g.clearRect(0, 0, this.width, this.height);
    g.lineJoin = 'round';
    if (this.width < UPRIGHT_BELOW && this.height >= UPRIGHT_FROM_HEIGHT) this.drawUpright(picture, view);
    else this.drawLying(picture, view);
  }

  private get c(): Colours {
    if (this.colours) return this.colours;
    const css = getComputedStyle(this.canvas);
    const read = (name: string): string => css.getPropertyValue(name).trim();
    this.colours = {
      lanes: laneColours(this.canvas),
      bone: read('--bone'),
      dim: read('--bone-dim'),
      rule: read('--rule'),
      road: read('--petrol'),
      body: read('--petrol-lit'),
      bad: read('--bad'),
      dark: read('--petrol-deep'),
    };
    return this.colours;
  }

  // ---- The lanes across the picture

  private drawLying(p: StopPicture, view: ViewMode): void {
    const g = this.g;
    const axisH = 18;
    // On a phone held sideways a lane is no higher than its words: they stand before the road, not over it.
    const tight = (this.height - axisH) / 4 < TIGHT_LANE_PX;
    const gap = tight ? 3 : 6;
    const laneH = (this.height - axisH - 3 * gap) / 4;
    const textH = tight ? 0 : Math.max(14, Math.min(20, laneH * 0.22));
    const size = tight ? 13 : textH - 4;
    const strip = laneH - textH;
    const nameW = tight ? Math.min(this.width * 0.34, Math.max(...p.words.map((w) => this.widthOf(w.name, size, 600) + 8 + this.widthOf(w.mark, 12)))) + 14 : 0;
    const { scale, longestM } = this.carScale(Math.min(46, strip * 0.52), this.width * 0.17);
    // Room for a whole car behind the line, and for the metres ahead of a car that stands.
    const start = 12 + nameW + scale * longestM;
    const end = this.width - 78;
    this.enlarged = (scale * this.roadM) / (end - start);
    const perM = (end - start) / this.roadM;
    p.results.forEach((r, i) => {
      const y = i * (laneH + gap);
      const words = p.words[i]!;
      g.fillStyle = this.c.road;
      g.fillRect(0, y, this.width, laneH);
      this.ticks(start, end, this.width / 110, (u, _label, strong) => this.line(u, y + textH, u, y + laneH, strong ? this.c.dim : this.c.rule));
      g.fillStyle = this.c.lanes[i]!;
      g.fillRect(0, y, 4, laneH);
      if (tight) {
        const base = y + laneH / 2 + 4.5;
        const mark = Math.min(this.widthOf(words.mark, 12), nameW * 0.4);
        this.fit(words.name, 12, base, size, nameW - 22 - mark, this.c.bone, 600);
        this.fit(words.mark, 12 + Math.min(this.widthOf(words.name, size, 600), nameW - 22 - mark) + 8, base, 12, mark, this.c.dim);
      } else {
        const base = y + textH - (textH > 16 ? 5 : 3);
        const nameEnd = 12 + this.text(words.name, 12, base, size, this.c.bone, 'left', 600);
        const noteSize = Math.min(13, size);
        const fits = nameEnd + 24 + this.widthOf(words.note, noteSize) < this.width;
        this.text(fits ? words.note : words.mark, nameEnd + 12, base, noteSize, this.c.dim, 'left');
      }
      const road: Road = { start, end, metres: this.roadM, mid: strip * (tight ? 0.5 : 0.44), half: Math.min(20, strip * 0.24) };
      g.save();
      g.translate(0, y + textH);
      this.way(p, i, road, true);
      this.published(p, i, road, perM, true, strip);
      g.save();
      g.translate(start + this.moments[i]!.x * perM, road.mid);
      this.car(this.plans[i]!, this.moments[i]!, scale, view);
      g.restore();
      const nose = start + this.moments[i]!.x * perM;
      this.lyingText(r, i, nose, road, strip, this.markAt(p, i, start, perM));
      g.restore();
    });
    this.ticks(start, end, this.width / 110, (u, label) => this.text(label, u, this.height - 4, 11.5, this.c.dim, 'center'));
    if (this.firstM !== null) {
      const u = start + this.firstM * perM;
      this.dashed(u, 0, u, this.height - axisH);
      p.results.forEach((_, i) => {
        const kmh = 3.6 * this.speedsThere[i]!;
        if (kmh < 3 || this.moments[i]!.x < this.firstM!) return;
        const said = t('тут ще {v} км/год', { v: num(kmh) });
        const y = i * (laneH + gap) + (tight ? laneH / 2 + 4 : laneH - 4);
        if (tight) this.halo(said, u - 6, y, 12);
        else this.text(said, u - 6, y, 12, this.c.bone, 'right', 600);
      });
    }
  }

  /** Where the mark of the measured stop stands, px along a lane that begins at `start`. */
  private markAt(p: StopPicture, i: number, start: number, perM: number): number | null {
    const m = p.measuredM[i];
    return m === null || m === undefined ? null : start + (p.results[i]!.reactionM + m) * perM;
  }

  private lyingText(r: LaneResult, i: number, nose: number, road: Road, strip: number, markU: number | null): void {
    const m = this.moments[i]!;
    const size = Math.max(14, Math.min(24, strip * 0.4));
    const y = road.mid + size / 3;
    if (r.failed && !r.tipped) this.text(t('не вийшло порахувати'), nose + 12, y, 13, this.c.bad, 'left');
    else if (m.phase === 'tipped') this.text(t('перекидається вперед'), nose + 12, y, 13, this.c.bad, 'left', 600);
    else if (m.phase === 'waiting') this.text(t('рахую…'), nose + 12, y, 13, this.c.dim, 'left');
    else if (m.phase === 'stopped') this.text(t('{m} м', { m: num(totalM(r)!) }), metresFrom(nose, markU, 10, 3 * size), y, size, this.c.bone, 'left', 600, DISPLAY);
    else if (m.phase === 'braking') this.text(num(3.6 * m.v), nose + 10, y, size * 0.8, this.c.dim, 'left', 600, DISPLAY);
  }

  // ---- The lanes standing up

  private drawUpright(p: StopPicture, view: ViewMode): void {
    const g = this.g;
    const axisW = 26;
    const gap = 4;
    const laneW = (this.width - axisW - 3 * gap) / 4;
    const textH = 62;
    const { scale, longestM } = this.carScale(laneW * 0.36, (this.height - textH) * 0.17);
    const start = this.height - 6 - scale * longestM;
    const end = textH + 26;
    this.enlarged = (scale * this.roadM) / (start - end);
    const perM = (start - end) / this.roadM;
    p.results.forEach((_, i) => {
      const x = axisW + i * (laneW + gap);
      g.fillStyle = this.c.road;
      g.fillRect(x, 0, laneW, this.height);
      g.fillStyle = this.c.lanes[i]!;
      g.fillRect(x, 0, laneW, 4);
    });
    this.ticks(start, end, 9, (u, label, strong) => {
      this.line(axisW, u, this.width, u, strong ? this.c.dim : this.c.rule);
      this.text(label.replace(/\D+$/, ''), axisW - 3, u + 4, 11, this.c.dim, 'right');
    });
    p.results.forEach((r, i) => {
      const x = axisW + i * (laneW + gap);
      const words = p.words[i]!;
      const room = laneW - 7;
      const [first, second] = halves(words.name);
      this.fit(first, x + 5, 18, 13, room, this.c.bone, 600);
      this.fit(second, x + 5, 32, 13, room, this.c.bone, 600);
      this.fit(words.mark, x + 5, 48, 12, room, this.c.dim);
      const m = this.moments[i]!;
      const road: Road = { start: 0, end: start - end, metres: this.roadM, mid: 0, half: Math.min(16, laneW * 0.2) };
      g.save();
      g.translate(x + laneW / 2, start);
      g.rotate(-Math.PI / 2);
      this.way(p, i, road, false);
      this.published(p, i, road, perM, false, laneW);
      g.translate(m.x * perM, 0);
      this.car(this.plans[i]!, m, scale, view);
      g.restore();
      const nose = start - m.x * perM;
      const say = (text: string, size: number, colour: string, family = DISPLAY, u = nose - 7): void => void this.text(text, x + laneW / 2, u, size, colour, 'center', 600, family);
      if (r.failed && !r.tipped) this.fit(t('не вийшло порахувати'), x + 5, nose - 7, 12, room, this.c.bad);
      else if (m.phase === 'tipped') this.fit(t('перекидається вперед'), x + 5, nose - 7, 12, room, this.c.bad, 600);
      else if (m.phase === 'waiting') say(t('рахую…'), 12, this.c.dim, FONT);
      else if (m.phase === 'stopped') say(t('{m} м', { m: num(totalM(r)!) }), 21, this.c.bone, DISPLAY, start - metresFrom(start - nose, this.markAt(p, i, 0, perM), 7, 21));
      else if (m.phase === 'braking') say(num(3.6 * m.v), 17, this.c.dim);
    });
    if (this.firstM !== null) {
      const u = start - this.firstM * perM;
      this.dashed(axisW, u, this.width, u);
      p.results.forEach((_, i) => {
        const kmh = 3.6 * this.speedsThere[i]!;
        if (kmh < 3 || this.moments[i]!.x < this.firstM!) return;
        const x = axisW + i * (laneW + gap) + laneW - 3;
        // Under the line where the metres over a car that stands just past it need the place.
        const nose = start - this.moments[i]!.x * perM;
        this.halo(t('ще {v}', { v: num(kmh) }), x, u - nose < 26 ? u + 13 : u - 4, 12);
      });
    }
  }

  // ---- The road

  /** Pixels per metre of a car: as wide as `widthPx`, unless the longest would be longer than `lengthPx`. */
  private carScale(widthPx: number, lengthPx: number): { scale: number; longestM: number } {
    const longestM = Math.max(...this.plans.map((d) => d.lengthM));
    return { scale: Math.min(widthPx / Math.max(...this.plans.map((d) => d.widthM)), lengthPx / longestM), longestM };
  }

  /** A lane's way: faint to where it will end, in full as far as the car has come. */
  private way(p: StopPicture, i: number, road: Road, words: boolean): void {
    const g = this.g;
    const r = p.results[i]!;
    const { start, mid, half } = road;
    const perM = (road.end - road.start) / road.metres;
    const colour = this.c.lanes[i]!;
    const at = this.moments[i]!.x;
    const from = start + r.reactionM * perM;
    const to = start + shownM(r) * perM;
    const band = (upTo: number, alpha: number): void => {
      const reach = Math.min(upTo, from);
      g.globalAlpha = alpha;
      // The driver has not touched the pedal yet: hatched.
      if (reach > start) {
        g.save();
        g.beginPath();
        g.rect(start, mid - half, reach - start, 2 * half);
        g.clip();
        g.strokeStyle = colour;
        g.lineWidth = 2;
        g.beginPath();
        for (let u = start - 2 * half; u < reach; u += 8) {
          g.moveTo(u, mid + half);
          g.lineTo(u + 2 * half, mid - half);
        }
        g.stroke();
        g.restore();
      }
      if (upTo > from) {
        g.fillStyle = colour;
        g.fillRect(from, mid - half, Math.min(upTo, to) - from, 2 * half);
      }
    };
    band(to, 0.16);
    band(start + at * perM, 0.5);
    g.globalAlpha = 1;
    // The wheels that slid, as far as the car has come. Left and right of the track, front and rear over each other.
    const plan = this.plans[i]!;
    g.fillStyle = this.c.dark;
    this.skids[i]!.forEach((slides, w) => {
      const track = plan.axles[w < 2 ? 0 : 1]!.trackM / plan.widthM;
      const side = mid + (w % 2 ? 1 : -1) * half * 0.86 * track;
      for (const [a, b] of slides) {
        const last = Math.min(b, at - r.reactionM);
        if (last > a) g.fillRect(from + a * perM, side - 1.75, (last - a) * perM, 3.5);
      }
    });
    if (!words) return;
    const label = (text: string, a: number, b: number): void => {
      if (b - a > this.widthOf(text, 12, 600) + 12 && start + at * perM >= b - 1) this.halo(text, a + 6, mid + 4, 12, 'left');
    };
    // The car stands over the end of its way: the metres of the braking go before it.
    label(t('{m} м', { m: num(r.reactionM) }), start, from);
  }

  /** Where the measured stop would end. */
  private published(p: StopPicture, i: number, road: Road, perM: number, words: boolean, strip: number): void {
    const g = this.g;
    const u = this.markAt(p, i, road.start, perM);
    if (u === null || u > road.end + 60) return;
    g.strokeStyle = this.c.bone;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(u, road.mid - road.half - 5);
    g.lineTo(u, road.mid + road.half + 5);
    g.stroke();
    if (words && strip > 44) {
      g.fillStyle = this.c.bone;
      g.beginPath();
      g.moveTo(u, road.mid - road.half - 5);
      g.lineTo(u - 4, road.mid - road.half - 11);
      g.lineTo(u + 4, road.mid - road.half - 11);
      g.fill();
    }
  }

  private ticks(start: number, end: number, room: number, mark: (u: number, label: string, strong: boolean) => void): void {
    const step = TICKS.find((s) => this.roadM / s <= Math.max(4, room)) ?? 1000;
    for (let m = 0; m <= this.roadM + 1e-6; m += step) mark(start + (m / this.roadM) * (end - start), t('{m} м', { m: num(m) }), m === 0);
  }

  private line(x0: number, y0: number, x1: number, y1: number, colour: string): void {
    const g = this.g;
    g.strokeStyle = colour;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(Math.round(x0) + 0.5, Math.round(y0) + 0.5);
    g.lineTo(Math.round(x1) + 0.5, Math.round(y1) + 0.5);
    g.stroke();
  }

  private dashed(x0: number, y0: number, x1: number, y1: number): void {
    this.g.setLineDash([5, 4]);
    this.line(x0, y0, x1, y1, this.c.bone);
    this.g.setLineDash([]);
  }

  /** Text from the left, smaller where a narrow lane has no room for it. */
  private fit(text: string, x: number, y: number, size: number, room: number, colour: string, weight = 400): void {
    this.text(text, x, y, Math.min(size, (size * room) / Math.max(1, this.widthOf(text, size, weight))), colour, 'left', weight);
  }

  private widthOf(text: string, size: number, weight = 400): number {
    this.g.font = `${weight} ${size}px ${FONT}`;
    return this.g.measureText(text).width;
  }

  private text(text: string, x: number, y: number, size: number, colour: string, align: CanvasTextAlign, weight = 400, family = FONT): number {
    const g = this.g;
    g.font = `${weight} ${size}px ${family}`;
    g.textAlign = align;
    g.fillStyle = colour;
    g.fillText(text, x, y);
    return g.measureText(text).width;
  }

  /** Text over a band: an edge of the road's dark around it. */
  private halo(text: string, x: number, y: number, size: number, align: CanvasTextAlign = 'right'): void {
    const g = this.g;
    g.font = `600 ${size}px ${FONT}`;
    g.textAlign = align;
    g.strokeStyle = this.c.dark;
    g.lineWidth = 3.5;
    g.strokeText(text, x, y);
    this.text(text, x, y, size, this.c.bone, align, 600);
  }

  // ---- One car, its nose at the origin, forward along +u

  private car(plan: CarPlan, m: LaneMoment, scale: number, view: ViewMode): void {
    const g = this.g;
    const { lengthM, widthM, frontOverhangM, wheelbaseM, weightN } = plan;
    const len = scale * lengthM;
    const half = (scale * widthM) / 2;
    const front = -scale * frontOverhangM;
    const rear = front - scale * wheelbaseM;
    const brakes = m.phase === 'braking' || m.phase === 'stopped' || m.phase === 'tipped';
    this.wheels(plan, m, scale, front, rear);
    if (view !== 'mechanism') this.body(len, half, front, rear, view === 'solid');
    // The lamps at the tail: they light as the foot meets the pedal.
    g.fillStyle = brakes ? STOP_LAMP : this.c.dark;
    for (const side of [-1, 1]) g.fillRect(-len - 1, side * half * 0.72 - half * 0.17, Math.max(2.5, scale * 0.12), half * 0.34);
    if (m.phase !== 'braking') return;
    // What each axle brakes with against what its tyres could, a whole wheelbase for the car's weight.
    const perN = (scale * wheelbaseM) / weightN;
    for (const [u, w] of [[front, 0], [rear, 2]] as const) {
      const force = Math.max(0, -(m.stop.fx[w]! + m.stop.fx[w + 1]!));
      const cap = Math.max(force, ((m.stop.fz[w]! + m.stop.fz[w + 1]!) * force) / Math.max(1, m.stop.fz[w]! * m.stop.use[w]! + m.stop.fz[w + 1]! * m.stop.use[w + 1]!));
      this.arrow(u, force * perN, cap * perN, half);
    }
  }

  /** The wheels, a locked one in the colour of trouble; without the body over them, their discs glow with what they take. */
  private wheels(plan: CarPlan, m: LaneMoment, scale: number, front: number, rear: number): void {
    const g = this.g;
    for (let w = 0; w < 4; w++) {
      const { trackM, tyreWideM, tyreLongM } = plan.axles[w < 2 ? 0 : 1]!;
      const wide = scale * tyreWideM;
      const long = scale * tyreLongM;
      const locked = m.phase === 'braking' && m.stop.slip[w]! < -0.9;
      g.beginPath();
      g.roundRect((w < 2 ? front : rear) - long / 2, ((w % 2 ? 1 : -1) * scale * trackM) / 2 - wide / 2, long, wide, 2);
      g.fillStyle = locked ? this.c.bad : this.c.dark;
      g.fill();
      g.strokeStyle = this.c.dim;
      g.lineWidth = 0.75;
      g.stroke();
    }
  }

  private arrow(u: number, force: number, cap: number, half: number): void {
    if (cap < 1) return;
    const g = this.g;
    const w = Math.max(3, half * 0.26);
    const head = Math.min(cap * 0.6, w * 1.9);
    g.beginPath();
    g.moveTo(u, -w * 0.55);
    g.lineTo(u - cap + head, -w * 0.55);
    g.lineTo(u - cap + head, -w * 1.15);
    g.lineTo(u - cap, 0);
    g.lineTo(u - cap + head, w * 1.15);
    g.lineTo(u - cap + head, w * 0.55);
    g.lineTo(u, w * 0.55);
    g.closePath();
    g.fillStyle = this.c.dark;
    g.fill();
    // Filled as far as the force goes: the whole outline is what the tyres could hold.
    g.save();
    g.clip();
    g.fillStyle = DRIVE_OVERLAY.along;
    g.fillRect(u - force, -2 * w, force, 4 * w);
    g.restore();
    g.strokeStyle = this.c.bone;
    g.lineWidth = 1;
    g.stroke();
  }

  /** The body from above: whole, or as a line over what is under it. */
  private body(len: number, half: number, front: number, rear: number, solid: boolean): void {
    const g = this.g;
    const tail = -len;
    g.beginPath();
    g.moveTo(-0.01 * len, 0);
    g.quadraticCurveTo(0, -half * 0.62, -0.055 * len, -half * 0.84);
    g.quadraticCurveTo(-0.12 * len, -half, front, -half);
    g.lineTo(rear, -half);
    g.quadraticCurveTo(tail + 0.03 * len, -half, tail + 0.01 * len, -half * 0.72);
    g.quadraticCurveTo(tail, 0, tail + 0.01 * len, half * 0.72);
    g.quadraticCurveTo(tail + 0.03 * len, half, rear, half);
    g.lineTo(front, half);
    g.quadraticCurveTo(-0.12 * len, half, -0.055 * len, half * 0.84);
    g.quadraticCurveTo(0, half * 0.62, -0.01 * len, 0);
    g.closePath();
    g.globalAlpha = solid ? 1 : 0.28;
    g.fillStyle = this.c.body;
    g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = this.c.dim;
    g.lineWidth = 1.25;
    g.stroke();
    // The glasshouse: the windscreen behind the front axle, the rear window over the rear one.
    const glass = front - (front - rear) * 0.2;
    const back = rear + (front - rear) * 0.06;
    g.beginPath();
    g.moveTo(glass, -half * 0.74);
    g.quadraticCurveTo(glass + 0.045 * len, 0, glass, half * 0.74);
    g.lineTo(back, half * 0.66);
    g.quadraticCurveTo(back - 0.02 * len, 0, back, -half * 0.66);
    g.closePath();
    if (solid) {
      g.fillStyle = this.c.dark;
      g.globalAlpha = 0.55;
      g.fill();
      g.globalAlpha = 1;
    }
    g.lineWidth = 0.75;
    g.stroke();
  }
}

/** A car's name on two lines of about the same length. */
export function halves(name: string): readonly [string, string] {
  const words = name.split(' ');
  let best: readonly [string, string] = [name, ''];
  for (let i = 1; i < words.length; i++) {
    const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')] as const;
    if (Math.max(pair[0].length, pair[1].length) < Math.max(best[0].length, best[1].length)) best = pair;
  }
  return best;
}
