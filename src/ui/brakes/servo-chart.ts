// The chart of the self-servo scene: C* up against the friction of the lining along, for the three drums and the disc,
// with the brake shown as a bold line and a point on it. The better the lining grips, the steeper a drum's line; the
// disc's stays straight. Where a shoe of the shown brake locks itself, a red line stands, and nothing is drawn past it.
//
// servoLines() is pure, for the tests; ServoChart draws it, moves the points and takes a friction from a click.

import { SERVO_KINDS, type ServoBrakes, type ServoKind } from '../../brakes/servo.ts';
import { t } from '../../i18n/t.ts';
import { servoName } from './servo-notes.ts';
import { GRAB } from './servo-setup.ts';
import { esc, num } from './words.ts';

/** What the chart has room for: friction along, C* up. */
export const SERVO_CHART = { from: 0.2, to: 0.6, top: 8 } as const;
const STEP = 0.005;

/** A point of the chart: friction and C*. */
export type ServoAt = readonly [mu: number, cStar: number];

/** The lines, each up to the first point past the top or to where a shoe locks itself. */
export function servoLines(brakes: ServoBrakes, forward: boolean): Record<ServoKind, ServoAt[]> {
  const line = (kind: ServoKind): ServoAt[] => {
    const out: ServoAt[] = [];
    const count = Math.round((SERVO_CHART.to - SERVO_CHART.from) / STEP);
    for (let i = 0; i <= count; i++) {
      const mu = SERVO_CHART.from + i * STEP;
      const { cStar, locks } = brakes.at(kind, mu, forward);
      if (locks || !Number.isFinite(cStar)) break;
      out.push([mu, cStar]);
      if (cStar > SERVO_CHART.top) break;
    }
    return out;
  };
  return Object.fromEntries(SERVO_KINDS.map((kind) => [kind, line(kind)])) as Record<ServoKind, ServoAt[]>;
}

const BOX = { left: 30, top: 18, right: 82, bottom: 34 } as const;
const PLOT = { w: 286, h: 168 } as const;
const W = BOX.left + PLOT.w + BOX.right;
const H = BOX.top + PLOT.h + BOX.bottom;
const x = (mu: number): number => BOX.left + ((mu - SERVO_CHART.from) / (SERVO_CHART.to - SERVO_CHART.from)) * PLOT.w;
const y = (c: number): number => BOX.top + (1 - c / SERVO_CHART.top) * PLOT.h;
const r1 = (v: number): string => String(Math.round(v * 10) / 10);
const path = (points: readonly ServoAt[]): string => points.map(([a, b], i) => `${i ? 'L' : 'M'}${r1(x(a))} ${r1(y(b))}`).join('');
/** Names at the right end stand at least so far apart. */
const NAME_GAP = 15;
/** About as wide as a letter of a name is, and the least room between two names over the plot. */
const LETTER = 6.8;
const NAME_ROOM = 6;

/** Where a name stands: over the line's way out at the top, or beside its right end. */
interface NameAt {
  kind: ServoKind;
  x: number;
  y: number;
  anchor: 'start' | 'middle';
}

function names(lines: Record<ServoKind, ServoAt[]>): NameAt[] {
  const out: NameAt[] = [];
  const beside: NameAt[] = [];
  for (const kind of SERVO_KINDS) {
    const last = lines[kind].at(-1);
    if (!last) continue;
    const [mu, c] = last;
    if (c >= SERVO_CHART.top) out.push({ kind, x: x(mu), y: BOX.top - 5, anchor: 'middle' });
    else if (mu < SERVO_CHART.to - STEP) out.push({ kind, x: x(mu), y: y(c) - 6, anchor: 'middle' });
    else beside.push({ kind, x: x(mu) + 6, y: y(c) + 4, anchor: 'start' });
  }
  // From the bottom up, each pushed over the one below it.
  beside.sort((a, b) => b.y - a.y);
  for (let i = 1; i < beside.length; i++) beside[i]!.y = Math.min(beside[i]!.y, beside[i - 1]!.y - NAME_GAP);
  // Those over the plot, from the right, each pushed off the one after it.
  const over = out.filter((n) => n.y < BOX.top).sort((a, b) => b.x - a.x);
  const half = (n: NameAt): number => (servoName(n.kind).length * LETTER) / 2;
  for (let i = 1; i < over.length; i++) over[i]!.x = Math.min(over[i]!.x, over[i - 1]!.x - half(over[i - 1]!) - half(over[i]!) - NAME_ROOM);
  return [...out, ...beside];
}

export const servoChartHtml = (): string => `<section class="dash-col brk-chart-col"><svg class="brk-chart brk-servo-chart" id="brk-servo-chart" viewBox="0 0 ${W} ${H}" role="img">
      <defs><clipPath id="brk-servo-clip"><rect x="${BOX.left}" y="${BOX.top}" width="${PLOT.w}" height="${PLOT.h}"/></clipPath></defs>
      <g id="brk-servo-lines"></g>
      <g id="brk-servo-points"></g>
    </svg></section>`;

export class ServoChart {
  private readonly svg: SVGSVGElement;
  private readonly lines: SVGElement;
  private readonly points: SVGElement;
  private drawn = '';

  /** Works the markup of servoChartHtml inside `root`; `pick` takes the friction the visitor points at. */
  constructor(root: ParentNode, pick: (mu: number) => void) {
    this.svg = root.querySelector('#brk-servo-chart')!;
    this.lines = root.querySelector('#brk-servo-lines')!;
    this.points = root.querySelector('#brk-servo-points')!;
    const at = (event: MouseEvent): void => {
      const box = this.svg.getBoundingClientRect();
      if (box.width === 0) return;
      const px = ((event.clientX - box.left) / box.width) * W;
      pick(SERVO_CHART.from + ((px - BOX.left) / PLOT.w) * (SERVO_CHART.to - SERVO_CHART.from));
    };
    // A finger that drags here scrolls the dash, so on a touch screen only a tap counts.
    this.svg.addEventListener('click', at);
    this.svg.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'mouse' && (event.buttons & 1) === 1) at(event);
    });
  }

  draw(brakes: ServoBrakes, forward: boolean, shown: ServoKind): void {
    const lines = servoLines(brakes, forward);
    const base = y(0);
    const right = BOX.left + PLOT.w;
    const grid = [2, 4, 6, 8]
      .map((c) => `<path class="brk-c-grid" d="M${BOX.left} ${r1(y(c))}H${right}"/><text class="brk-c-num" x="${BOX.left - 6}" y="${r1(y(c) + 4)}" text-anchor="end">${c}</text>`)
      .join('');
    const ticks = [0.2, 0.3, 0.4, 0.5, 0.6].map((mu) => `<text class="brk-c-num" x="${r1(x(mu))}" y="${r1(base + 14)}" text-anchor="middle">${num(mu, 1)}</text>`).join('');
    const order = [...SERVO_KINDS].sort((a, b) => Number(a === shown) - Number(b === shown));
    const curves = order.map((kind) => `<path class="brk-s-line${kind === shown ? ' shown' : ''}" data-kind="${kind}" d="${path(lines[kind])}"/>`).join('');
    const words = names(lines)
      .map((n) => `<text class="brk-s-name${n.kind === shown ? ' shown' : ''}" x="${r1(n.x)}" y="${r1(n.y)}" text-anchor="${n.anchor}">${esc(servoName(n.kind))}</text>`)
      .join('');
    const lock = brakes.lockMu(shown, forward);
    const edge = lock < SERVO_CHART.to
      ? `<path class="brk-s-lock" d="M${r1(x(lock))} ${BOX.top}V${r1(base)}"/><text class="brk-s-lock-text" x="${r1(x(lock) + 5)}" y="${r1(BOX.top + 34)}">${esc(t('самоклин'))}</text>`
      : '';
    this.lines.innerHTML = `${grid}<g clip-path="url(#brk-servo-clip)">${curves}${edge}</g>
      <path class="brk-c-axis" d="M${BOX.left} ${BOX.top}V${r1(base)}H${right}"/>${ticks}${words}
      <text class="brk-c-name" x="${right}" y="${H - 5}" text-anchor="end">${esc(t('тертя накладки μ →'))}</text>`;
    this.svg.setAttribute('aria-label', t('Скільки сили тертя дає кожне гальмо на одиницю притискання залежно від тертя накладки'));
  }

  /** The point on the shown brake's line, and with the better grip also where it came from, here and on the disc. */
  move(brakes: ServoBrakes, forward: boolean, shown: ServoKind, mu: number, grab: boolean): void {
    const key = [forward, shown, mu, grab, brakes.lockMu(shown, forward)].join();
    if (key === this.drawn) return;
    this.drawn = key;
    const dot = (kind: ServoKind, at: number, style: string): string => {
      const { cStar, locks } = brakes.at(kind, at, forward);
      const over = locks || cStar > SERVO_CHART.top;
      const cx = x(Math.min(SERVO_CHART.to, at));
      const cy = over ? BOX.top + 6 : y(cStar);
      // Past the top a triangle points the way.
      return over ? `<path class="brk-s-dot ${style}" d="M${r1(cx - 6)} ${r1(cy + 5)}L${r1(cx)} ${r1(cy - 5)}L${r1(cx + 6)} ${r1(cy + 5)}Z"/>` : `<circle class="brk-s-dot ${style}" cx="${r1(cx)}" cy="${r1(cy)}" r="6"/>`;
    };
    if (!grab) {
      this.points.innerHTML = `<path class="brk-s-at" d="M${r1(x(mu))} ${BOX.top}V${r1(y(0))}"/>${dot(shown, mu, 'now')}`;
      return;
    }
    const to = mu * (1 + GRAB);
    const jump = (kind: ServoKind): string => `${dot(kind, mu, 'was')}${dot(kind, to, kind === shown ? 'now' : 'disc')}`;
    this.points.innerHTML = `<path class="brk-s-at" d="M${r1(x(mu))} ${BOX.top}V${r1(y(0))}M${r1(x(Math.min(SERVO_CHART.to, to)))} ${BOX.top}V${r1(y(0))}"/>${shown === 'disc' ? '' : jump('disc')}${jump(shown)}`;
  }
}
