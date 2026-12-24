// The race drawn from above on a 2D canvas: four lanes, the same car in each with another drive. A car's nose marks how
// far it is; the car itself is drawn larger than the strip, or it would be a few pixels long. On each axle an arrow along
// the road: its outline is what the axle's tyres can carry now, its filling the thrust they carry. Beside each axle a
// bar of its load, with a mark where the load stands at rest: under thrust the bars move from the front axle to the rear.
//
// The lanes lie across the picture on a desktop and stand up on a phone. Everything of a car is drawn in the lane's own
// frame, u along the road and w across it to the car's right, which the canvas turns.

import { G } from '../../vehicle/constants.ts';
import { POWER } from '../../scene/palette.ts';
import type { ViewMode } from '../../scene/model-types.ts';
import { LAUNCH_DISTANCE_M, newLaunchMoment, type LaunchLane, type LaunchMoment } from '../../drive-layout/launch-bound.ts';
import { carById } from '../../data/cars.ts';
import { outlineOf, type CarOutline } from '../../data/drive-layouts.ts';
import type { RaceRuns } from '../../drive-layout/launch-replay.ts';
import { t } from '../../i18n/t.ts';
import { Newtons, type Seconds } from '../../shared/units.ts';
import { parseTyreSize, outerDiameterM } from '../../vehicle/tyre-size.ts';
import type { Race } from './race.ts';
import { num, signedGap, TIE_S } from './words.ts';

/** The page's words of a lane, written by the section. */
export interface LaneWords {
  name: string;
  /** The line beside the name: the site's 0–100 on the own lane, the difference on the others. */
  note: string;
  /** The same for a narrow lane, and a second line for it: whose figure it is when the car or the road is another one. */
  short: string;
  under: string;
}

export interface RaceMoment {
  /** Seconds since the start; negative while the cars wait on the line. */
  t: number;
  words: Readonly<Record<LaunchLane, LaneWords>>;
  view: ViewMode;
  /** The launches played, in the race's order of lanes. */
  runs: RaceRuns;
}

/** The colours of the lanes, from the page's stylesheet: one for each drive, here, in the chart and in the tables. */
export type LaneColours = Record<LaunchLane, string>;

interface Colours {
  lanes: LaneColours;
  bone: string;
  dim: string;
  rule: string;
  road: string;
  roadOwn: string;
  body: string;
  bad: string;
  dark: string;
}

const FONT = "'Fira Sans', system-ui, sans-serif";
const DISPLAY = "'Fira Sans Extra Condensed', 'Fira Sans', system-ui, sans-serif";
/** The share of what an axle's tyres hold from which its arrow stands at the limit: the bound sits on it exactly, a driver keeps the wheels about it. */
const AT_LIMIT = { bound: 0.999, full: 0.95 } as const;
/** Below this width the lanes stand up, px, when the picture is tall enough to stand in. */
const UPRIGHT_BELOW = 560;
const UPRIGHT_FROM_HEIGHT = 260;
/** A lane lower than this, px (a phone held sideways), has no line for its words over the car: they stand before the strip. */
const WORDS_OVER_FROM = 34;

/** The lane colours as the stylesheet has them now. */
export function laneColours(el: Element): LaneColours {
  const css = getComputedStyle(el);
  const read = (name: string): string => css.getPropertyValue(name).trim();
  return { fwd: read('--lane-fwd'), rwd: read('--lane-rwd'), split: read('--lane-split'), ideal: read('--lane-ideal') };
}

export class RaceView {
  /** The moment of each lane, as last drawn, in the race's order: the dash reads it. */
  readonly moments: LaunchMoment[] = [0, 1, 2, 3].map(() => newLaunchMoment());
  private readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private colours: Colours | null = null;
  private width = 0;
  private height = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d')!;
  }

  /** Takes the canvas's size on the page. */
  resize(): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (this.canvas.width !== Math.round(width * dpr) || this.canvas.height !== Math.round(height * dpr)) {
      this.canvas.width = Math.round(width * dpr);
      this.canvas.height = Math.round(height * dpr);
    }
    this.width = width;
    this.height = height;
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  get upright(): boolean {
    return this.width < UPRIGHT_BELOW && this.height >= UPRIGHT_FROM_HEIGHT;
  }

  /** The thrust an arrow as long as the car's wheelbase stands for, N: the axles' whole weight on this road. */
  arrowScaleN(race: Race): number {
    return race.car.massKg * G * race.car.peakMu(Newtons((race.car.massKg * G) / 4));
  }

  draw(race: Race, at: RaceMoment): void {
    // A car over the strip stays as it crossed the line.
    at.runs.runs.forEach((run, i) => run.at(Math.min(at.t, run.to100MS ?? at.t) as Seconds, this.moments[i]!));
    if (this.width < 40 || this.height < 40) return;
    const g = this.g;
    g.clearRect(0, 0, this.width, this.height);
    g.lineJoin = 'round';
    if (this.upright) this.drawUpright(race, at);
    else this.drawLying(race, at);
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
      roadOwn: read('--petrol-up'),
      body: read('--petrol-lit'),
      bad: read('--bad'),
      dark: read('--petrol-deep'),
    };
    return this.colours;
  }

  // ---- The lanes across the picture

  private drawLying(race: Race, at: RaceMoment): void {
    const g = this.g;
    const axisH = 18;
    const gap = this.height < 160 ? 3 : 6;
    const laneH = (this.height - axisH - 3 * gap) / 4;
    const beside = laneH < WORDS_OVER_FROM;
    const textH = beside ? 0 : Math.max(14, Math.min(20, laneH * 0.22));
    const outline = outlineOf(race.record);
    const base = textH > 16 ? 5 : 3;
    const size = beside ? Math.max(10, Math.min(13, laneH - 4)) : textH - 4;
    // The names' column and the figures' after it, where the words stand before the strip.
    const all = race.lanes.map((lane) => at.words[lane.lane]);
    const names = beside ? 12 + Math.max(...all.map((w) => this.widthOf(w.name, size, 600))) : 0;
    const aside = beside ? names + 10 + Math.max(...all.map((w) => this.widthOf(w.short, size))) : 0;
    // The car, then the bars under it.
    const carW = beside ? laneH * 0.8 : Math.min(64, (laneH - textH) * 0.56);
    const scale = Math.min(carW / outline.widthM, (this.width * 0.24) / outline.lengthM);
    const barRoom = beside ? 0 : laneH - textH - scale * outline.widthM - 7;
    const wheelbase = scale * race.car.wheelbaseM;
    // Room behind a car on the line for its tail and for the number beside its rear bar.
    const start = aside + 10 + Math.max(scale * outline.lengthM, scale * outline.frontOverhangM + wheelbase + (barRoom > 0 ? 48 : 0));
    const end = this.width - 10 - Math.max(12, wheelbase * 0.75 - scale * outline.frontOverhangM);
    this.ticks(start, end, (u, label, strong) => {
      this.line(u, 0, u, this.height - axisH, strong);
      this.text(label, u, this.height - 4, 11.5, this.c.dim, 'center');
    });
    race.lanes.forEach((lane, i) => {
      const y = i * (laneH + gap);
      const own = lane.lane === race.own;
      const words = at.words[lane.lane];
      this.laneBack(0, y, this.width, laneH, own);
      // The strip's marks over the lane's own backing.
      this.ticks(start, end, (u, _label, strong) => this.line(u, y + textH, u, y + laneH, strong));
      g.fillStyle = this.c.lanes[lane.lane];
      g.fillRect(0, y, 4, laneH);
      const ink = own ? this.c.bone : this.c.dim;
      const line = beside ? y + laneH / 2 + size * 0.35 : y + textH - base;
      const nameEnd = 12 + this.text(words.name, 12, line, size, this.c.bone, 'left', 600);
      const noteSize = Math.min(13, size);
      const fits = !beside && nameEnd + 24 + this.widthOf(words.note, noteSize) < this.width;
      this.text(fits ? words.note : words.short, beside ? names + 10 : nameEnd + 12, line, noteSize, ink, 'left');
      const m = this.moments[i]!;
      const nose = start + (Math.min(m.x, LAUNCH_DISTANCE_M) / LAUNCH_DISTANCE_M) * (end - start);
      g.save();
      const middle = beside ? y + laneH / 2 : y + textH + 2 + (scale * outline.widthM) / 2;
      g.translate(nose, middle);
      this.car(race, lane.lane, m, outline, scale, barRoom, at, true);
      g.restore();
      const gapText = this.finishText(at.runs, i, at.t);
      const gapSize = Math.min(24, laneH * (beside ? 0.9 : 0.34));
      if (gapText) this.text(gapText, nose - scale * outline.lengthM - 12, middle + gapSize / 3, gapSize, this.c.bone, 'right', 600, DISPLAY);
    });
  }

  // ---- The lanes standing up

  private drawUpright(race: Race, at: RaceMoment): void {
    const g = this.g;
    const axisW = 22;
    const gap = 4;
    const laneW = (this.width - axisW - 3 * gap) / 4;
    const textH = 66;
    const outline = outlineOf(race.record);
    const scale = Math.min((laneW * 0.46) / outline.widthM, ((this.height - textH) * 0.26) / outline.lengthM);
    const barRoom = laneW - scale * outline.widthM - 12;
    const start = this.height - 6 - scale * outline.lengthM;
    const wheelbase = scale * race.car.wheelbaseM;
    const end = textH + Math.max(12, wheelbase * 0.75 - scale * outline.frontOverhangM);
    race.lanes.forEach((lane, i) => {
      const x = axisW + i * (laneW + gap);
      const own = lane.lane === race.own;
      this.laneBack(x, 0, laneW, this.height, own);
      g.fillStyle = this.c.lanes[lane.lane];
      g.fillRect(x, 0, laneW, 4);
    });
    this.ticks(start, end, (u, label, strong) => {
      this.line(axisW, u, this.width, u, strong);
      this.text(label.replace(/\D+$/, ''), axisW - 3, u + 4, 11, this.c.dim, 'right');
    });
    race.lanes.forEach((lane, i) => {
      const x = axisW + i * (laneW + gap);
      const words = at.words[lane.lane];
      const [first, ...rest] = words.name.split(' ');
      const room = laneW - 7;
      this.fit(first!, x + 5, 18, 13, room, this.c.bone, 600);
      this.fit(rest.join(' '), x + 5, 32, 13, room, this.c.bone, 600);
      const ink = lane.lane === race.own ? this.c.bone : this.c.dim;
      this.fit(words.short, x + 5, 47, 12, room, ink);
      this.fit(words.under, x + 5, 60, 11, room, ink);
      const m = this.moments[i]!;
      const nose = start + (Math.min(m.x, LAUNCH_DISTANCE_M) / LAUNCH_DISTANCE_M) * (end - start);
      g.save();
      g.translate(x + 5 + (scale * outline.widthM) / 2, nose);
      g.rotate(-Math.PI / 2);
      this.car(race, lane.lane, m, outline, scale, barRoom, at, false);
      g.restore();
      const gapText = this.finishText(at.runs, i, at.t);
      if (gapText) this.text(gapText, x + laneW / 2, nose + scale * outline.lengthM + 24, 20, this.c.bone, 'center', 600, DISPLAY);
    });
  }

  /** What a lane over the strip says: first, or how much later. */
  private finishText({ runs, firstS }: RaceRuns, i: number, time: number): string {
    const s = runs[i]!.to100MS;
    if (s === null || time < s) return '';
    const late = s - firstS;
    // A lane a few hundredths behind is not level with the first; one nearer than that is, as at the best split.
    return late < TIE_S ? t('перший') : t('{d} с', { d: signedGap(late) });
  }

  /** Every 10 m of the strip; the start, each 20 m and the end carry a number. */
  private ticks(start: number, end: number, mark: (u: number, label: string, strong: boolean) => void): void {
    for (let m = 0; m <= LAUNCH_DISTANCE_M; m += 10) {
      const strong = m === 0 || m === LAUNCH_DISTANCE_M;
      mark(start + (m / LAUNCH_DISTANCE_M) * (end - start), m % 20 ? '' : t('{m} м', { m }), strong);
    }
  }

  private laneBack(x: number, y: number, w: number, h: number, own: boolean): void {
    this.g.fillStyle = own ? this.c.roadOwn : this.c.road;
    this.g.fillRect(x, y, w, h);
  }

  private line(x0: number, y0: number, x1: number, y1: number, strong: boolean): void {
    const g = this.g;
    g.strokeStyle = strong ? this.c.dim : this.c.rule;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(Math.round(x0) + 0.5, Math.round(y0) + 0.5);
    g.lineTo(Math.round(x1) + 0.5, Math.round(y1) + 0.5);
    g.stroke();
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

  // ---- One car, its nose at the origin, forward along +u

  private car(race: Race, lane: LaunchLane, m: LaunchMoment, o: CarOutline, scale: number, barRoom: number, at: RaceMoment, numbers: boolean): void {
    const g = this.g;
    const { record, car } = race;
    const len = scale * o.lengthM;
    const half = (scale * o.widthM) / 2;
    const front = -scale * o.frontOverhangM;
    const rear = front - scale * car.wheelbaseM;
    const drivesFront = lane !== 'rwd' && !(lane === 'split' && race.setup.splitFront === 0);
    const drivesRear = lane !== 'fwd' && !(lane === 'split' && race.setup.splitFront === 1);
    const wheel = (u: number, trackM: number, size: string, driven: boolean): void => {
      const tyre = parseTyreSize(size);
      const w = (scale * tyre.widthMm) / 1000;
      const d = scale * outerDiameterM(tyre);
      g.fillStyle = driven ? POWER : this.c.dark;
      for (const side of [-1, 1]) {
        g.beginPath();
        g.roundRect(u - d / 2, (side * scale * trackM) / 2 - w / 2, d, w, 2);
        g.fill();
        g.strokeStyle = this.c.dim;
        g.lineWidth = 0.75;
        g.stroke();
      }
    };
    wheel(front, record.body.trackFrontM, record.tyre.size, drivesFront);
    wheel(rear, record.body.trackRearM, record.tyre.sizeRear ?? record.tyre.size, drivesRear);
    if (at.view !== 'mechanism') this.body(len, half, front, rear, at.view === 'solid');
    if (at.view !== 'solid') this.driveline(race, scale, front, rear, drivesFront, drivesRear);
    // The bars of the axle loads, down from the car's side.
    const weight = car.massKg * G;
    const top = half + 4;
    const barW = Math.max(8, scale * 0.62);
    const bar = (u: number, load: number, rest: number, side: -1 | 1): void => {
      const k = barRoom / 0.92;
      g.fillStyle = this.c.lanes[lane];
      g.fillRect(u - barW / 2, top, barW, Math.min(barRoom, (load / weight) * k));
      g.strokeStyle = this.c.bone;
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(u - barW / 2 - 3, top + rest * k);
      g.lineTo(u + barW / 2 + 3, top + rest * k);
      g.stroke();
      // Outwards of the two bars, so that the numbers of a small car do not meet.
      if (numbers && barRoom > 10) this.text(t('{n} %', { n: num((100 * load) / weight) }), u + side * (barW / 2 + 6), top + Math.min(12, barRoom), 12, this.c.bone, side < 0 ? 'right' : 'left');
    };
    if (barRoom > 0) {
      bar(front, m.loadF, car.frontShare, 1);
      bar(rear, m.loadR, 1 - car.frontShare, -1);
    }
    // The arrows of the thrust against what the tyres can carry.
    const perN = (scale * car.wheelbaseM) / this.arrowScaleN(race);
    const near = at.runs.full ? AT_LIMIT.full : AT_LIMIT.bound;
    if (drivesFront) this.arrow(front, m.driveF * perN, m.capF * perN, half, m.onLimit && m.driveF >= m.capF * near);
    if (drivesRear) this.arrow(rear, m.driveR * perN, m.capR * perN, half, m.onLimit && m.driveR >= m.capR * near);
  }

  private arrow(u: number, force: number, cap: number, half: number, atLimit: boolean): void {
    const g = this.g;
    const w = Math.max(3.5, half * 0.3);
    const shape = (length: number): void => {
      const head = Math.min(length * 0.6, w * 1.9);
      g.beginPath();
      g.moveTo(u, -w * 0.55);
      g.lineTo(u + length - head, -w * 0.55);
      g.lineTo(u + length - head, -w * 1.15);
      g.lineTo(u + length, 0);
      g.lineTo(u + length - head, w * 1.15);
      g.lineTo(u + length - head, w * 0.55);
      g.lineTo(u, w * 0.55);
      g.closePath();
    };
    if (cap < 1) return;
    shape(cap);
    g.fillStyle = this.c.dark;
    g.fill();
    if (force > 0.5) {
      // Filled as far as the thrust goes: the whole outline at the limit.
      g.save();
      g.clip();
      g.fillStyle = POWER;
      g.fillRect(u, -2 * w, force, 4 * w);
      g.restore();
      shape(cap);
    }
    g.strokeStyle = atLimit ? this.c.bad : this.c.bone;
    g.lineWidth = atLimit ? 2 : 1.25;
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

  /** The engine where the car has it, and shafts to the axles this lane drives. */
  private driveline(race: Race, scale: number, front: number, rear: number, drivesFront: boolean, drivesRear: boolean): void {
    const g = this.g;
    const { mount, body } = carById(race.record.id)!;
    const across = mount.axis === 'transverse';
    const length = scale * (across ? 0.42 : 0.62);
    const width = scale * (across ? 0.72 : 0.5);
    const at = mount.position === 'front' ? front + scale * (across ? 0.18 : -0.12) : mount.position === 'mid' ? rear + scale * 0.6 : rear - scale * 0.5;
    g.strokeStyle = POWER;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(at, 0);
    if (drivesFront) g.lineTo(front, 0);
    g.moveTo(at, 0);
    if (drivesRear) g.lineTo(rear, 0);
    if (drivesFront) {
      g.moveTo(front, (-scale * body.trackFrontM) / 2);
      g.lineTo(front, (scale * body.trackFrontM) / 2);
    }
    if (drivesRear) {
      g.moveTo(rear, (-scale * body.trackRearM) / 2);
      g.lineTo(rear, (scale * body.trackRearM) / 2);
    }
    g.stroke();
    g.fillStyle = this.c.dim;
    g.fillRect(at - length / 2, -width / 2, length, width);
    g.strokeStyle = this.c.dark;
    g.lineWidth = 1;
    g.strokeRect(at - length / 2, -width / 2, length, width);
  }
}
