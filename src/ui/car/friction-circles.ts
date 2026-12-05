// The four tyres' friction circles of the car lap (whole-car plan, the lap replay, item 1), as seen from above: the
// front wheels at the top. Each ring is what its wheel can make at its load now, the dot the force it makes as a share
// of that (forward up, left to the left), a dot past the ring red; under each, the wheel's load, its label written
// again only when the load changes by a tenth of a kilonewton.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';

const BONE = '#ece6d6';
const DIM = 'rgba(236, 230, 214, 0.55)';
const RULE = 'rgba(236, 230, 214, 0.16)';
const RED = '#ff5a3c';
const AMBER = '#e8a93a';

const KN = new Intl.NumberFormat(numberLocale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export class FrictionCircles {
  readonly element = document.createElement('canvas');
  private readonly ctx = this.element.getContext('2d')!;
  private w = 1;
  private h = 1;
  /** Each wheel's load label and the tenths of a kilonewton it was written for: written again only when they change. */
  private readonly labels = ['', '', '', ''];
  private readonly tenths = new Int32Array(4).fill(-1);

  constructor() {
    this.element.setAttribute('role', 'img');
    this.element.setAttribute('aria-label', t('Кола тертя чотирьох шин: передні вгорі, точка — сила шини як частка того, що шина може дати'));
  }

  resize(width: number, height: number): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = Math.max(40, width);
    this.h = Math.max(40, height);
    this.element.width = Math.round(this.w * dpr);
    this.element.height = Math.round(this.h * dpr);
    this.element.style.width = `${this.w}px`;
    this.element.style.height = `${this.h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /** Per wheel FL, FR, RL, RR: force along and across as shares of the wheel's peaks, and its load, N. */
  draw(ux: ArrayLike<number>, uy: ArrayLike<number>, fz: ArrayLike<number>): void {
    const c = this.ctx;
    const { w, h } = this;
    c.clearRect(0, 0, w, h);
    const cellW = w / 2;
    const cellH = h / 2;
    const r = Math.max(6, Math.min(cellW / 2 - 8, (cellH - 14) / 2 - 4));
    c.font = '10px Fira Sans, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'top';
    for (let i = 0; i < 4; i++) {
      // The car's left on the picture's left: the left wheels in the left column.
      const col = i % 2;
      const row = i < 2 ? 0 : 1;
      const cx = cellW * col + cellW / 2;
      const cy = cellH * row + r + 4;
      c.lineWidth = 1;
      c.strokeStyle = RULE;
      c.beginPath();
      c.moveTo(cx - r, cy);
      c.lineTo(cx + r, cy);
      c.moveTo(cx, cy - r);
      c.lineTo(cx, cy + r);
      c.stroke();
      c.strokeStyle = BONE;
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      c.stroke();
      const x = ux[i]!;
      const y = uy[i]!;
      const u = Math.hypot(x, y);
      const over = u > 1.001;
      // Left is to the left of the ring, forward up; a wheel far past its ring stays at the edge, red.
      const k = u > 1.3 ? 1.3 / u : 1;
      c.fillStyle = over ? RED : AMBER;
      c.beginPath();
      c.arc(cx - y * k * r, cy - x * k * r, 4, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = over ? RED : DIM;
      const tenth = Math.round(fz[i]! / 100);
      if (tenth !== this.tenths[i]) {
        this.tenths[i] = tenth;
        this.labels[i] = t('{kn} кН', { kn: KN.format(tenth / 10) });
      }
      c.fillText(this.labels[i]!, cx, cy + r + 2);
    }
  }
}
