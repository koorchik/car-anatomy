// The dash's chart: the acceleration each drive allows against the speed. The flat part is the tyres' limit, the falling
// one the power, the same for all four, so each curve joins the others where its own tyres stop mattering. A dot rides each curve in the
// race; two marks show where the ideal all-wheel drive and the car's own drive come off their tyres. Once the whole car's
// runs are here (RaceRuns.full), each draws its own acceleration and the bound stays under it as a thin line.

import { G } from '../../vehicle/constants.ts';
import { t } from '../../i18n/t.ts';
import type { LaunchMoment } from '../../drive-layout/launch-bound.ts';
import { curveAt, curveSpeedAt, type RaceRuns } from '../../drive-layout/launch-replay.ts';
import type { Seconds } from '../../shared/units.ts';
import { accelAt, type Race } from './race.ts';
import { laneColours, type LaneColours } from './race-view.ts';
import { num } from './words.ts';

/** The numbers of the two marks need this much between them, px. */
const MARK_GAP = 26;
const FONT = "'Fira Sans', system-ui, sans-serif";

export class AccelChart {
  private readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private lanes: LaneColours | null = null;
  private inks = { bone: '', dim: '', rule: '' };
  private width = 0;
  private height = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d')!;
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

  /** `t` is the race's clock, s. */
  draw(race: Race, moments: readonly LaunchMoment[], { runs, full }: RaceRuns, t0: number): void {
    const g = this.g;
    if (this.width < 60 || this.height < 40) return;
    if (!this.lanes) {
      const css = getComputedStyle(this.canvas);
      const read = (name: string): string => css.getPropertyValue(name).trim();
      this.lanes = laneColours(this.canvas);
      this.inks = { bone: read('--bone'), dim: read('--bone-dim'), rule: read('--rule') };
    }
    const { bone, dim, rule } = this.inks;
    g.clearRect(0, 0, this.width, this.height);
    const left = 30;
    const right = this.width - 10;
    const top = 16;
    const bottom = this.height - 18;
    const vMax = 160;
    const peak = Math.max(...race.lanes.map((l) => l.limitG));
    const step = peak > 0.6 ? 0.25 : peak > 0.25 ? 0.1 : 0.05;
    const gMax = Math.max(step * 2, Math.ceil(peak / step) * step);
    const x = (kmh: number): number => left + (kmh / vMax) * (right - left);
    const y = (acc: number): number => bottom - (acc / gMax) * (bottom - top);
    const text = (words: string, px: number, py: number, align: CanvasTextAlign, colour = dim): void => {
      g.font = `11.5px ${FONT}`;
      g.textAlign = align;
      g.fillStyle = colour;
      g.fillText(words, px, py);
    };
    g.lineWidth = 1;
    g.strokeStyle = rule;
    g.beginPath();
    for (let a = 0; a <= gMax + 1e-9; a += step) {
      g.moveTo(left, Math.round(y(a)) + 0.5);
      g.lineTo(right, Math.round(y(a)) + 0.5);
      text(num(a, step < 0.1 || step === 0.25 ? 2 : 1), left - 5, y(a) + 4, 'right');
    }
    g.stroke();
    // The axis's end carries the unit: a number that would run into it stays out.
    for (let v = 0; v < vMax; v += 40) if (x(v) < right - 80) text(num(v), x(v), this.height - 4, 'center');
    text(t('g'), left + 4, 11, 'left');
    text(t('{v} км/год', { v: num(vMax) }), right, this.height - 4, 'right');
    race.lanes.forEach((lane) => {
      g.strokeStyle = this.lanes![lane.lane];
      g.lineWidth = full ? 1 : lane.lane === race.own ? 3 : 1.75;
      g.globalAlpha = full ? 0.6 : 1;
      g.setLineDash(lane.lane === 'ideal' ? [6, 4] : []);
      g.beginPath();
      for (let px = left; px <= right; px += 2) {
        const v = (((px - left) / (right - left)) * vMax) / 3.6;
        const py = y(accelAt(race, lane, v) / G);
        if (px === left) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.stroke();
    });
    g.globalAlpha = 1;
    g.setLineDash([]);
    // To the strip's end: what a car does past it is no part of the race.
    runs.forEach(({ curve, lane, to100MS, endS }) => {
      if (!curve) return;
      const last = to100MS ?? endS;
      g.strokeStyle = this.lanes![lane];
      g.lineWidth = lane === race.own ? 3 : 1.75;
      g.beginPath();
      curve.v.forEach((v, i) => {
        if (3.6 * v > vMax || i * curve.stepS > last) return;
        const py = y(Math.min(gMax, Math.max(0, curve.a[i]! / G)));
        if (i) g.lineTo(x(3.6 * v), py);
        else g.moveTo(x(3.6 * v), py);
      });
      g.stroke();
    });
    // Where the power takes over: the ideal all-wheel drive's mark, then the own drive's, past which the all-wheel drive no longer leads it.
    const marks: Array<[number, string]> = [
      // The own drive that is the ideal one has one mark.
      ...(race.own === 'ideal' ? [] : ([[race.vAwdKmh, dim]] as Array<[number, string]>)),
      [race.vOwnKmh, bone],
    ];
    // Two numbers that would run into each other stand each on its own side.
    const close = marks.length > 1 && race.vOwnKmh <= vMax && x(race.vOwnKmh) - x(race.vAwdKmh) < MARK_GAP;
    for (const [i, [v, colour]] of marks.entries()) {
      if (v > vMax) continue;
      g.strokeStyle = colour;
      g.lineWidth = 1;
      g.setLineDash([2, 3]);
      g.beginPath();
      g.moveTo(x(v), top);
      g.lineTo(x(v), bottom);
      g.stroke();
      g.setLineDash([]);
      text(num(v), x(v) + (close ? 4 * i - 2 : 0), top - 5, close ? (i ? 'left' : 'right') : 'center', colour);
    }
    race.lanes.forEach((lane, i) => {
      const m = moments[i]!;
      const { curve, to100MS } = runs[i]!;
      // A car over the strip stops where its curve ends, even when it is driven on (the launch scene).
      const at = Math.min(t0, to100MS ?? t0);
      const kmh = 3.6 * (curve ? curveSpeedAt(curve, at as Seconds) : m.v);
      if (kmh > vMax) return;
      g.beginPath();
      const acc = curve ? Math.min(gMax * G, Math.max(0, curveAt(curve, at as Seconds))) : accelAt(race, lane, m.v);
      g.arc(x(kmh), y(acc / G), 4.5, 0, 2 * Math.PI);
      g.fillStyle = this.lanes![lane.lane];
      g.fill();
      g.strokeStyle = bone;
      g.lineWidth = 1.25;
      g.stroke();
    });
  }
}
