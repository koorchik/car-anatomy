// The lap of the scene 'Heat' from above: the site's test circuit, drawn the thicker and the warmer where the front discs
// take heat, so that the braking zones stand out, and the car on it. A press on the lap puts the time there.

import { HEAT_STRIDE, heatCarChannel, heatWheelChannel, type HeatRecord } from '../../brakes/runs/heat-record.ts';
import { t } from '../../i18n/t.ts';
import { HEAT_CURVE } from '../../scene/palette.ts';
import { buildTrack, TEST_CIRCUIT, type Track } from '../../vehicle/track.ts';

const LINE = 'rgba(236, 230, 214, 0.42)';
const BONE = '#ece6d6';
const PLATE = '#0e2a33';
const MARGIN = 10;
/** A mark every so many metres of the lap. */
const EVERY_M = 6;

/** Power of a front brake along the last fast lap of a record, W, a value for every EVERY_M of the way. */
export function lapPower(r: HeatRecord, lengthM: number): Float32Array {
  const n = Math.ceil(lengthM / EVERY_M);
  const powerW = new Float32Array(n);
  const seen = new Uint8Array(n);
  const s = heatCarChannel('lapS');
  const phase = heatCarChannel('phase');
  const power = heatWheelChannel('powerW', 0);
  const lapPhase = r.data[phase]!;
  const slow = r.result.laps.find((lap) => lap.cool)?.at ?? Infinity;
  for (let i = 0; i < r.samples; i++) {
    const row = i * HEAT_STRIDE;
    if (r.data[row + phase] !== lapPhase || r.data[row]! >= slow) break;
    const k = Math.min(n - 1, Math.floor(r.data[row + s]! / EVERY_M));
    powerW[k] = r.data[row + power]!;
    seen[k] = 1;
  }
  // A fast car passes a mark between two samples.
  for (let k = 1; k < n; k++) if (!seen[k]) powerW[k] = powerW[k - 1]!;
  return powerW;
}

export class HeatMap {
  private readonly canvas: HTMLCanvasElement;
  private readonly c: CanvasRenderingContext2D;
  private readonly layer = document.createElement('canvas');
  private track: Track | null = null;
  private zones: Float32Array | null = null;
  private w = 1;
  private h = 1;
  private scale = 1;
  private ox = 0;
  private oy = 0;
  private dirty = true;
  private at = 0;
  private drawnAt = NaN;

  constructor(box: HTMLElement, onSeek: (lapS: number) => void) {
    this.canvas = box.querySelector('canvas')!;
    this.c = this.canvas.getContext('2d')!;
    this.canvas.setAttribute('aria-label', t('Коло згори: товста лінія там, де гріються передні гальма'));
    this.canvas.addEventListener('click', (e) => {
      const { track } = this;
      if (!track) return;
      const box = this.canvas.getBoundingClientRect();
      const [px, py] = [e.clientX - box.left, e.clientY - box.top];
      let best = Infinity;
      let near = 0;
      for (let i = 0; i < track.n; i += 2) {
        const d = Math.hypot(this.sx(i) - px, this.sy(i) - py);
        if (d < best) [best, near] = [d, i];
      }
      if (best < 24) onSeek(near * track.ds);
    });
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

  /** The named parts of the circuit. */
  get sectors(): Track['sectors'] {
    return (this.track ??= buildTrack(TEST_CIRCUIT, 1)).sectors;
  }

  show(r: HeatRecord): void {
    this.track ??= buildTrack(TEST_CIRCUIT, 1);
    this.zones = lapPower(r, this.track.length);
    this.dirty = true;
  }

  private readonly sx = (i: number): number => this.ox + this.track!.x[i]! * this.scale;
  private readonly sy = (i: number): number => this.oy - this.track!.y[i]! * this.scale;

  /** The car, `lapS` metres past the start line. */
  move(lapS: number): void {
    this.at = lapS;
    const { track, zones, c, w, h } = this;
    if (!track || !zones || (!this.dirty && this.drawnAt === lapS)) return;
    this.drawnAt = lapS;
    if (this.dirty) this.drawLayer(track, zones);
    const dpr = this.canvas.width / w;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    c.drawImage(this.layer, 0, 0, w, h);
    const i = Math.min(track.n - 1, Math.max(0, Math.round(lapS / track.ds)));
    c.beginPath();
    c.arc(this.sx(i), this.sy(i), 5, 0, Math.PI * 2);
    c.fillStyle = BONE;
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = PLATE;
    c.stroke();
  }

  private drawLayer(track: Track, powerW: Float32Array): void {
    this.dirty = false;
    const { w, h } = this;
    const [x0, x1, y0, y1] = [Math.min(...track.x), Math.max(...track.x), Math.min(...track.y), Math.max(...track.y)];
    this.scale = Math.min((w - 2 * MARGIN) / (x1 - x0), (h - 2 * MARGIN) / (y1 - y0));
    this.ox = (w - (x1 + x0) * this.scale) / 2;
    this.oy = (h + (y1 + y0) * this.scale) / 2;
    const c = this.layer.getContext('2d')!;
    const dpr = this.layer.width / w;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.strokeStyle = LINE;
    c.lineWidth = 2.5;
    c.beginPath();
    for (let i = 0; i < track.n; i += 3) c.lineTo(this.sx(i), this.sy(i));
    c.closePath();
    c.stroke();
    const most = Math.max(1, ...powerW);
    c.strokeStyle = HEAT_CURVE.bulk;
    const step = Math.round(EVERY_M / track.ds);
    for (let k = 0; k < powerW.length; k++) {
      const share = powerW[k]! / most;
      if (share < 0.02) continue;
      c.globalAlpha = 0.45 + 0.55 * share;
      c.lineWidth = 3 + 4 * Math.sqrt(share);
      c.beginPath();
      c.moveTo(this.sx(k * step), this.sy(k * step));
      const next = Math.min(track.n - 1, (k + 1) * step);
      c.lineTo(this.sx(next), this.sy(next));
      c.stroke();
    }
    c.globalAlpha = 1;
  }
}
