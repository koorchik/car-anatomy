// The steering wheel of the scene 'A split road' in the dash: it turns with the front wheels of the record, by the ratio
// of the site's typical rack (STEERING_RATIO), with two hands on its rim or, let go, below it. The hands go round with
// the rim [illustration]: a person would shift them.

import { t } from '../../i18n/t.ts';
import { num } from './words.ts';

const HAND = 'M-9 -13q9 -6 18 0l2 17q-1 10 -11 10t-11 -10z';

export const splitWheelHtml = (): string => `<section class="dash-col brk-sp-wheel-col">
      <svg class="brk-sp-wheel" id="brk-sp-wheel" viewBox="0 0 132 132" aria-hidden="true">
        <g class="brk-sp-turns" id="brk-sp-turns">
          <circle class="brk-sp-rim" cx="66" cy="66" r="50"/>
          <path class="brk-sp-spoke" d="M20 62h32M80 62h32M66 78v36"/>
          <circle class="brk-sp-hub" cx="66" cy="66" r="16"/>
          <path class="brk-sp-top" d="M66 10v12"/>
          <g class="brk-sp-hands"><path d="${HAND}" transform="translate(16 64)"/><path d="${HAND}" transform="translate(116 64) scale(-1 1)"/></g>
        </g>
        <g class="brk-sp-off"><path d="${HAND}" transform="translate(22 118) rotate(-24)"/><path d="${HAND}" transform="translate(110 118) scale(-1 1) rotate(-24)"/></g>
      </svg>
      <p class="brk-sp-wheel-text"><b id="brk-sp-wheel-deg"></b><span id="brk-sp-wheel-says"></span></p>
    </section>`;

/** Turned less than this the wheel stands straight, °. */
const STRAIGHT_DEG = 1;

/** Where the wheel stands: degrees to the left positive. */
export const wheelText = (deg: number): string =>
  Math.abs(deg) < STRAIGHT_DEG ? t('прямо') : deg > 0 ? t('{n}° ліворуч', { n: num(deg) }) : t('{n}° праворуч', { n: num(-deg) });

export class SplitWheel {
  private readonly root: SVGElement;
  private readonly turns: SVGElement;
  private at = '';

  constructor(root: ParentNode) {
    this.root = root.querySelector<SVGElement>('#brk-sp-wheel')!;
    this.turns = root.querySelector<SVGElement>('#brk-sp-turns')!;
  }

  setHands(on: boolean): void {
    this.root.classList.toggle('off', !on);
  }

  /** Degrees of the steering wheel to the left. */
  turn(deg: number): void {
    const at = `rotate(${-deg.toFixed(1)} 66 66)`;
    if (at === this.at) return;
    this.at = at;
    this.turns.setAttribute('transform', at);
  }
}
