// The circuit from above with the car on it; a press on it puts the car there.

import { t } from '../../i18n/t.ts';
import type { Metres } from '../../shared/units.ts';
import type { Track } from '../../vehicle/track.ts';

const MARGIN = 9;

export class LapMap {
  private readonly root: SVGSVGElement;
  private readonly dot: SVGCircleElement;
  private readonly track: Track;
  private at = -1;

  /** `box` gets the drawing; `seek` hears the metre of the lap that was pressed. */
  constructor(box: HTMLElement, track: Track, seek: (s: Metres) => void) {
    this.track = track;
    const { x, y } = track;
    const [left, right, low, high] = [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)];
    const m = ((right - left) * MARGIN) / 100;
    let way = '';
    for (let i = 0; i < track.n; i += 6) way += `${i ? 'L' : 'M'}${x[i]!.toFixed(1)} ${(-y[i]!).toFixed(1)}`;
    box.innerHTML = `<svg viewBox="${left - m} ${-high - m} ${right - left + 2 * m} ${high - low + 2 * m}" role="img" aria-label="${t('Коло згори. Натисни місце, щоб поставити туди авто')}"><path d="${way}Z" vector-effect="non-scaling-stroke" /><path class="tya-start" d="M${x[0]!} ${-y[0]! - 14}v28" vector-effect="non-scaling-stroke" /><circle r="${(m * 0.42).toFixed(1)}" /></svg>`;
    this.root = box.querySelector('svg')!;
    this.dot = box.querySelector('circle')!;
    this.root.addEventListener('click', (event) => {
      const matrix = this.root.getScreenCTM();
      if (!matrix) return;
      const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      let near = 0;
      let best = Infinity;
      for (let i = 0; i < track.n; i += 2) {
        const d = Math.hypot(x[i]! - p.x, -y[i]! - p.y);
        if (d < best) [best, near] = [d, i];
      }
      if (best * matrix.a < 28) seek((near * track.ds) as Metres);
    });
  }

  move(index: number): void {
    if (index === this.at) return;
    this.at = index;
    this.dot.setAttribute('cx', String(this.track.x[index]!));
    this.dot.setAttribute('cy', String(-this.track.y[index]!));
  }
}
