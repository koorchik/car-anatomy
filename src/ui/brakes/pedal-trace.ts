// The pedal in the card of a demonstration: how high it stands under the foot over the last moments, and what it reads
// now. The scene gives the curve (SceneDemo.pedal) from its record; nothing is kept here between two frames.

import { t } from '../../i18n/t.ts';
import type { PedalCurve } from './scene.ts';
import './demo.css';

const HEIGHT = 64;
const POINTS = 120;
const PAD = 5;

export class PedalTrace {
  private readonly canvas: HTMLCanvasElement;
  private readonly now: HTMLElement;
  private readonly axis: HTMLElement;
  private readonly box: HTMLElement;

  constructor(extra: HTMLElement) {
    extra.innerHTML = `<div class="brk-demo-pedal"><p><span>${t('Педаль під ногою')}</span><b></b></p><canvas role="img" aria-label="${t('Висота педалі: лінія вгору означає, що педаль штовхає ногу')}"></canvas><p class="brk-demo-axis"></p></div>`;
    this.box = extra.firstElementChild as HTMLElement;
    this.canvas = this.box.querySelector('canvas')!;
    this.now = this.box.querySelector('b')!;
    this.axis = this.box.querySelector('.brk-demo-axis')!;
  }

  draw(curve: PedalCurve | null): void {
    // Before the record there is no pedal yet: its place is kept, or the card would jump.
    this.box.classList.toggle('waits', curve === null);
    if (!curve) return;
    if (this.now.textContent !== curve.now) this.now.textContent = curve.now;
    if (this.axis.textContent !== curve.axis) this.axis.textContent = curve.axis;
    const { canvas } = this;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = canvas.clientWidth;
    if (width === 0) return;
    if (canvas.width !== Math.round(width * dpr)) Object.assign(canvas, { width: Math.round(width * dpr), height: Math.round(HEIGHT * dpr) });
    const c = canvas.getContext('2d')!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, width, HEIGHT);
    const { at, span, lo, hi } = curve;
    const y = (mm: number): number => HEIGHT - PAD - ((Math.min(hi, Math.max(lo, mm)) - lo) / Math.max(1e-9, hi - lo)) * (HEIGHT - 2 * PAD);
    c.strokeStyle = getComputedStyle(canvas).color;
    c.globalAlpha = 0.25;
    c.lineWidth = 1;
    c.beginPath();
    for (const level of [lo, hi]) {
      c.moveTo(0, y(level));
      c.lineTo(width, y(level));
    }
    c.stroke();
    c.globalAlpha = 1;
    c.lineWidth = 2;
    c.beginPath();
    for (let i = 0; i <= POINTS; i++) c.lineTo((i / POINTS) * (width - PAD), y(curve.height(at - span * (1 - i / POINTS))));
    c.stroke();
    c.fillStyle = c.strokeStyle;
    c.beginPath();
    c.arc(width - PAD, y(curve.height(at)), 3.5, 0, 2 * Math.PI);
    c.fill();
  }
}
