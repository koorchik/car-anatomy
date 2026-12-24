// The circuit from above with the car on it and a dot for each ghost, which the scene sees only while it is near; a press
// on the map puts the car there.

import { t } from '../../i18n/t.ts';
import type { GhostState } from '../../scene/tyres/attack-model.ts';
import type { Metres } from '../../shared/units.ts';
import type { Track } from '../../vehicle/track.ts';

const MARGIN = 9;

export class LapMap {
  private readonly root: SVGSVGElement;
  private readonly dot: SVGCircleElement;
  private readonly ghosts: readonly SVGCircleElement[];
  private readonly track: Track;
  private at = -1;
  /** The sample each ghost's dot stands at. */
  private readonly stand: number[];

  /** `box` gets the drawing; `ghosts` are their colours; `seek` hears the metre of the lap that was pressed. */
  constructor(box: HTMLElement, track: Track, ghosts: readonly string[], seek: (s: Metres) => void) {
    this.track = track;
    const { x, y } = track;
    const [left, right, low, high] = [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)];
    const m = ((right - left) * MARGIN) / 100;
    let way = '';
    for (let i = 0; i < track.n; i += 6) way += `${i ? 'L' : 'M'}${x[i]!.toFixed(1)} ${(-y[i]!).toFixed(1)}`;
    box.innerHTML = `<svg viewBox="${left - m} ${-high - m} ${right - left + 2 * m} ${high - low + 2 * m}" role="img" aria-label="${t('Коло згори. Натисни місце, щоб поставити туди авто')}"><path d="${way}Z" vector-effect="non-scaling-stroke" /><path class="tya-start" d="M${x[0]!} ${-y[0]! - 14}v28" vector-effect="non-scaling-stroke" />${ghosts.map((colour) => `<circle class="tya-map-ghost" style="fill:${colour}" r="${(m * 0.36).toFixed(1)}" hidden />`).join('')}<circle class="tya-map-car" r="${(m * 0.42).toFixed(1)}" /></svg>`;
    this.root = box.querySelector('svg')!;
    this.dot = box.querySelector('.tya-map-car')!;
    this.ghosts = [...box.querySelectorAll<SVGCircleElement>('.tya-map-ghost')];
    this.stand = this.ghosts.map(() => -1);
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

  move(index: number, ghosts: readonly GhostState[]): void {
    const { ds, n } = this.track;
    for (let seat = 0; seat < this.ghosts.length; seat++) {
      const { ahead, hidden } = ghosts[seat]!;
      const at = hidden ? -1 : (((index + Math.round(ahead / ds)) % n) + n) % n;
      if (at === this.stand[seat]) continue;
      this.stand[seat] = at;
      this.ghosts[seat]!.toggleAttribute('hidden', hidden);
      if (!hidden) this.put(this.ghosts[seat]!, at);
    }
    if (index === this.at) return;
    this.at = index;
    this.put(this.dot, index);
  }

  private put(dot: SVGCircleElement, index: number): void {
    const { x, y } = this.track;
    dot.setAttribute('cx', String(x[index]!));
    dot.setAttribute('cy', String(-y[index]!));
  }
}
