// The steering scene's two canvases (stage P13). The plan: the car from above, its front wheels at their steer, the line
// of each wheel's axis to where the wheel alone would turn about on the rear axle's line, and the arcs both contact
// patches really run on, round the one centre the car finds between those points (turning-circle.ts); with a split-μ
// stop, ice under the left wheels, the brake forces and which way the car and the steering wheel are pulled. The chart:
// a few lines over one axis with a cursor (the Ackermann curve, the torque at the steering wheel, a steered axle's bump
// steer). Canvas only; the scene gives them numbers.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { Metres, Radians } from '../../shared/units.ts';
import { turnCentres } from '../../suspension/steering-rig.ts';
import { carTurn } from '../../suspension/turning-circle.ts';

const fmt = (v: number, digits: number): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−');

const BONE = 'rgba(236, 230, 214, 0.85)';
const BONE_DIM = 'rgba(236, 230, 214, 0.55)';
const RULE = 'rgba(236, 230, 214, 0.16)';
/** The left and right front wheels' colours (their circles and axis lines). */
export const WHEEL_COLORS = { left: '#ffb36b', right: '#7fd1e8' } as const;
const ICE = 'rgba(150, 205, 255, 0.16)';
const BRAKE = '#ff7a6b';

/** A canvas sized to its box at the device's pixel ratio. */
class Canvas {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D | null;
  width = 0;
  height = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const box = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, Math.round(box.width));
    this.height = Math.max(1, Math.round(box.height));
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
}

export interface PlanState {
  wheelbaseM: number;
  halfTrackM: number;
  /** Front wheels' steer, rad, positive left. */
  left: number;
  right: number;
  /** Ice under the left wheels and the brakes on: the force difference of the fronts (N, for the arrows' lengths) and
   *  which way the steering wheel is pulled (+1 right, −1 left, 0 not). */
  splitMu: { pull: -1 | 0 | 1 } | null;
}

/** The car from above with its turning circles. */
export class PlanView {
  private readonly c: Canvas;
  private state: PlanState | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.c = new Canvas(canvas);
  }

  resize(): void {
    this.c.resize();
    this.draw();
  }

  set(state: PlanState): void {
    this.state = state;
    this.draw();
  }

  draw(): void {
    const { ctx, width: W, height: H } = this.c;
    const s = this.state;
    if (!ctx || !s || W < 60 || H < 60) return;
    ctx.clearRect(0, 0, W, H);
    const L = s.wheelbaseM;
    const ht = s.halfTrackM;
    const centres = turnCentres(s.left, s.right, L, ht);
    const turn = carTurn(Radians(s.left), Radians(s.right), Metres(L), Metres(ht));
    // The scale shows the car and, as the wheels turn, the turn centres (up to 7 m to the side): the same reach either
    // side, so the car stays in the middle and the scale changes smoothly through straight ahead.
    const nearest = Math.min(Math.abs(centres.left.y), Math.abs(centres.right.y), 7);
    const spanY = Math.max(ht + 0.6, nearest + 0.6);
    const spanX = L + 1.6;
    const scale = Math.min(H / spanX, (W / 2 - 8) / spanY);
    const cx = W / 2;
    const top = (H - spanX * scale) / 2 + 0.8 * scale;
    const px = (x: number, y: number): [number, number] => [cx - y * scale, top - x * scale];
    if (s.splitMu) {
      // Ice under the left side.
      ctx.fillStyle = ICE;
      const [ix] = px(0, 0);
      ctx.fillRect(0, 0, ix, H);
      ctx.fillStyle = 'rgba(150, 205, 255, 0.8)';
      ctx.font = '11px "Fira Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(t('лід'), 4, H - 3);
    }
    // The body and the rear wheels.
    ctx.strokeStyle = RULE;
    ctx.lineWidth = 1;
    const [bx0, by0] = px(0.75, ht + 0.12);
    const [bx1, by1] = px(-L - 0.6, -ht - 0.12);
    ctx.strokeRect(bx0, by0, bx1 - bx0, by1 - by0);
    // The rear axle's line, where the turn centres are.
    ctx.strokeStyle = 'rgba(236, 230, 214, 0.25)';
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(0, px(-L, 0)[1]);
    ctx.lineTo(W, px(-L, 0)[1]);
    ctx.stroke();
    ctx.setLineDash([]);
    const tyre = (x: number, y: number, heading: number, color: string): void => {
      const [u, v] = px(x, y);
      ctx.save();
      ctx.translate(u, v);
      ctx.rotate(-heading);
      ctx.fillStyle = color;
      const len = Math.max(8, 0.62 * scale);
      const wid = Math.max(3, 0.2 * scale);
      ctx.fillRect(-wid / 2, -len / 2, wid, len);
      ctx.restore();
    };
    tyre(-L, ht, 0, BONE_DIM);
    tyre(-L, -ht, 0, BONE_DIM);
    // Each front wheel: its axis to its own centre and the arc its patch runs on round the car's.
    const wheels: Array<{ y: number; steer: number; c: (typeof centres)['left']; r: number; color: string }> = [
      { y: ht, steer: s.left, c: centres.left, r: turn?.leftR ?? Infinity, color: WHEEL_COLORS.left },
      { y: -ht, steer: s.right, c: centres.right, r: turn?.rightR ?? Infinity, color: WHEEL_COLORS.right },
    ];
    for (const w of wheels) {
      if (Number.isFinite(w.c.r)) {
        const [u0, v0] = px(0, w.y);
        const [u1, v1] = px(w.c.x, w.c.y);
        ctx.strokeStyle = w.color;
        ctx.globalAlpha = 0.6;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(u0, v0);
        ctx.lineTo(u1, v1);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
        ctx.fillStyle = w.color;
        ctx.beginPath();
        ctx.arc(u1, v1, 2, 0, 2 * Math.PI);
        ctx.fill();
      }
      if (turn && Number.isFinite(w.r)) {
        const [u, v] = px(-L, turn.y);
        ctx.strokeStyle = w.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(u, v, w.r * scale, 0, 2 * Math.PI);
        ctx.stroke();
        ctx.lineWidth = 1;
      }
      tyre(0, w.y, w.steer, w.color);
    }
    if (turn) {
      const [u, v] = px(-L, turn.y);
      ctx.fillStyle = BONE;
      ctx.beginPath();
      ctx.arc(u, v, 3.5, 0, 2 * Math.PI);
      ctx.fill();
    }
    if (s.splitMu) {
      // Brake forces: short on the ice, long on the dry road; the car yaws toward the dry side.
      const arrow = (x: number, y: number, len: number, color: string): void => {
        const [u, v] = px(x, y);
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(u, v);
        ctx.lineTo(u, v + len);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(u - 4, v + len - 5);
        ctx.lineTo(u, v + len + 1);
        ctx.lineTo(u + 4, v + len - 5);
        ctx.fill();
        ctx.lineWidth = 1;
      };
      const long = Math.max(16, 0.9 * scale);
      for (const x of [0, -L]) {
        arrow(x, ht, long * 0.15, BRAKE);
        arrow(x, -ht, long, BRAKE);
      }
      ctx.font = '11px "Fira Sans", sans-serif';
      ctx.fillStyle = BRAKE;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(t('авто розвертає вправо'), W - 4, H - 3);
      const pull = s.splitMu.pull;
      ctx.fillStyle = BONE;
      ctx.textBaseline = 'bottom';
      const [kx, ky] = px(0.75, 0);
      ctx.fillText(pull > 0 ? t('кермо тягне вправо →') : pull < 0 ? t('← кермо тягне вліво') : t('кермо не тягне'), kx, ky - 4);
    }
  }
}

export interface ChartSeries {
  color: string;
  dashed?: boolean;
  faint?: boolean;
  label: string;
  x: number[];
  y: number[];
}

export interface ChartSpec {
  title: string;
  /** What the x axis runs over, with its ends written in. */
  xLabel: string;
  series: ChartSeries[];
  /** Digits of the y axis' end labels. */
  yDigits: number;
  /** Start the y axis at zero. */
  fromZero?: boolean;
}

/** Lines over one axis with a cursor. */
export class LineChart {
  private readonly c: Canvas;
  private spec: ChartSpec | null = null;
  private cursor: number | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.c = new Canvas(canvas);
  }

  resize(): void {
    this.c.resize();
    this.draw();
  }

  set(spec: ChartSpec): void {
    this.spec = spec;
    this.draw();
  }

  setCursor(x: number | null): void {
    this.cursor = x;
    this.draw();
  }

  draw(): void {
    const { ctx, width: W, height: H } = this.c;
    const spec = this.spec;
    if (!ctx || !spec || W < 60 || H < 50) return;
    ctx.clearRect(0, 0, W, H);
    const xs = spec.series.flatMap((s) => s.x);
    const ys = spec.series.flatMap((s) => s.y).filter(Number.isFinite);
    if (!xs.length || !ys.length) return;
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    let lo = spec.fromZero ? 0 : Math.min(...ys);
    let hi = Math.max(...ys);
    if (hi - lo < 1e-9) {
      lo -= 1;
      hi += 1;
    }
    const padY = (hi - lo) * 0.08;
    if (!spec.fromZero) lo -= padY;
    hi += padY;
    const pad = { l: 34, r: 8, t: 16, b: 14 };
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;
    const X = (v: number): number => pad.l + ((v - x0) / (x1 - x0 || 1)) * pw;
    const Y = (v: number): number => pad.t + ((hi - v) / (hi - lo)) * ph;
    ctx.font = '11px "Fira Sans", sans-serif';
    ctx.fillStyle = BONE;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(spec.title, 4, 1, W - 8);
    ctx.strokeStyle = RULE;
    ctx.lineWidth = 1;
    ctx.strokeRect(pad.l, pad.t, pw, ph);
    if (lo < 0 && hi > 0) {
      ctx.beginPath();
      ctx.moveTo(pad.l, Y(0));
      ctx.lineTo(pad.l + pw, Y(0));
      ctx.stroke();
    }
    ctx.fillStyle = BONE_DIM;
    ctx.textAlign = 'right';
    ctx.fillText(fmt(hi, spec.yDigits), pad.l - 4, pad.t - 1);
    ctx.textBaseline = 'bottom';
    ctx.fillText(fmt(lo, spec.yDigits), pad.l - 4, pad.t + ph + 1);
    ctx.textBaseline = 'top';
    ctx.textAlign = 'center';
    ctx.fillText(spec.xLabel, pad.l + pw / 2, pad.t + ph + 1, pw);
    for (const s of [...spec.series].sort((a, b) => Number(b.faint ?? false) - Number(a.faint ?? false))) {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.faint ? 1.25 : 2.25;
      ctx.setLineDash(s.dashed ? [5, 4] : []);
      ctx.beginPath();
      let started = false;
      s.x.forEach((x, i) => {
        const y = s.y[i]!;
        if (!Number.isFinite(y)) return;
        if (started) ctx.lineTo(X(x), Y(y));
        else ctx.moveTo(X(x), Y(y));
        started = true;
      });
      ctx.stroke();
    }
    ctx.setLineDash([]);
    if (this.cursor !== null && Number.isFinite(this.cursor)) {
      const cx = X(Math.min(x1, Math.max(x0, this.cursor)));
      ctx.strokeStyle = 'rgba(236, 230, 214, 0.7)';
      ctx.beginPath();
      ctx.moveTo(cx, pad.t);
      ctx.lineTo(cx, pad.t + ph);
      ctx.stroke();
    }
  }
}
