// The print of the scene «Patch» on the dash, seen from above with the travel to the right: the brush model's picture on
// a print of its true shape, and the factory tyre's print under the same load as a dashed outline behind it. One scale
// for both, and it holds while the controls move, so that a longer print is longer on the screen.

import { paintPatch } from '../../scene/suspension/patch-paint.ts';
import type { Print, PrintEdges } from '../../tyres/patch.ts';
import type { ContactPatch } from '../../vehicle/tyre-patch.ts';

export interface PrintPicture {
  readonly contact: ContactPatch;
  readonly print: Print;
  readonly edges: PrintEdges;
  readonly ghost: Print;
}

const INK = '#f1efe6';
/** Room for the arrow of the travel, px. */
const ARROW = 34;
/** The least span of the picture, mm: along the travel and across it. */
const SPAN = { along: 190, across: 210 };
const BRUSH = 512;

export class PrintView {
  private readonly canvas: HTMLCanvasElement;
  private readonly brush = document.createElement('canvas');
  private width = 0;
  private height = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.brush.width = this.brush.height = BRUSH;
  }

  resize(): void {
    const box = this.canvas.getBoundingClientRect();
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    this.width = Math.round(box.width);
    this.height = Math.round(box.height);
    this.canvas.width = Math.max(1, Math.round(this.width * ratio));
    this.canvas.height = Math.max(1, Math.round(this.height * ratio));
    this.canvas.getContext('2d')?.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  draw({ contact, print, edges, ghost }: PrintPicture): void {
    const ctx = this.canvas.getContext('2d');
    const { width: w, height: h } = this;
    if (!ctx || w < 40 || h < 40) return;
    ctx.clearRect(0, 0, w, h);
    const longest = Math.max(SPAN.along, edges.inner, edges.outer, ghost.length);
    const widest = Math.max(SPAN.across, print.width, ghost.width);
    const scale = Math.min((w - 2 * ARROW) / longest, (h - 4) / widest);
    const [cx, cy] = [w / 2, h / 2];

    const pen = this.brush.getContext('2d')!;
    pen.clearRect(0, 0, BRUSH, BRUSH);
    paintPatch(pen, { phi: contact.phi, across: contact.dirY, x0: 0, y0: 0, w: BRUSH, h: BRUSH, leadRight: true, lines: true });
    // Row by row, for the two edges of a leaning wheel's print differ in length: up is the wheel's left, its outer edge.
    const high = Math.max(1, Math.round(print.width * scale));
    const top = Math.round(cy - high / 2);
    for (let row = 0; row < high; row++) {
      const share = (row + 0.5) / high;
      const long = (edges.outer + (edges.inner - edges.outer) * share) * scale;
      ctx.drawImage(this.brush, 0, Math.min(BRUSH - 1, share * BRUSH), BRUSH, Math.max(1, BRUSH / high), cx - long / 2, top + row, long, 1);
    }

    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(cx - (ghost.length * scale) / 2, cy - (ghost.width * scale) / 2, ghost.length * scale, ghost.width * scale);
    ctx.setLineDash([]);

    // The travel, ahead of the leading edge.
    const from = cx + (Math.max(edges.inner, edges.outer, ghost.length) * scale) / 2 + 6;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.moveTo(from, cy);
    ctx.lineTo(from + 18, cy);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(from + 24, cy);
    ctx.lineTo(from + 15, cy - 4.5);
    ctx.lineTo(from + 15, cy + 4.5);
    ctx.closePath();
    ctx.fill();
  }
}
