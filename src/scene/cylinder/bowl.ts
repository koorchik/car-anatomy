// The bowl in a diesel piston's crown. The core knows only how much room there is over the piston at the top; here nearly
// all of it goes into the bowl and the rest into a thin gap over the crown's rim, so that the space drawn holds as much gas
// as the record's. The form is a usual one, not any engine's: deep round the edge with a cone in the middle.
//
// Frame of the deck, scene units: y up from the deck, the bore's axis at x = z = 0. Pure; the shader has the same depth.

import type { Chamber } from '../../combustion/chamber.ts';
import { UNITS } from './scale.ts';

/** Between the rim of the crown and the deck at TDC, m [estimate: about a gasket's thickness]. */
const SQUISH = 0.0011;
/** Deepest point over the radius, how sharp the edge's corner is, and the cone's height over the depth and its foot over the radius. */
const FORM = { deep: 0.72, corner: 5, cone: 0.42, foot: 0.72 } as const;

/** Depth of the bowl under the crown at `r` of its radius, 0 to 1, over the deepest it would be without its cone. */
export const bowlForm = (r: number): number => {
  if (r >= 1) return 0;
  const cone = Math.max(0, 1 - r / FORM.foot);
  return Math.sqrt(1 - r ** FORM.corner) - FORM.cone * cone * cone * (3 - 2 * cone);
};
/** The same for a shader: `bowlForm(float r)`. */
export const BOWL_GLSL = /* glsl */ `
  float bowlForm(float r) {
    if (r >= 1.0) return 0.0;
    float cone = max(0.0, 1.0 - r / ${FORM.foot});
    return sqrt(1.0 - pow(r, ${FORM.corner.toFixed(1)})) - ${FORM.cone} * cone * cone * (3.0 - 2.0 * cone);
  }
`;

const RINGS = 48;
/** Volume of the bowl of radius 1 and depth 1 out to each ring, by the middles of the rings. */
const FILLED = new Float64Array(RINGS + 1);
for (let i = 0; i < RINGS; i++) {
  const r = (i + 0.5) / RINGS;
  FILLED[i + 1] = FILLED[i]! + (2 * Math.PI * r * bowlForm(r)) / RINGS;
}

export class Bowl {
  readonly radius: number;
  readonly depth: number;
  readonly volume: number;
  /** Of the bore. */
  readonly bore: number;
  /** Between the rim and the deck at TDC: what the model stands its piston by in place of the core's flat gap. */
  readonly squish: number;
  /** Radii the dots are spread by, for shares of the gas from 0 to 1 in equal steps, and the clearance they are of. */
  private readonly spread = new Float64Array(RINGS + 1);
  private spreadAt = NaN;

  constructor(ch: Chamber) {
    const area = ch.area * UNITS ** 2;
    this.bore = ch.radius * UNITS;
    // A piston squeezed hard has no room for a bowl: some of it is left all the same.
    this.squish = Math.min(SQUISH, 0.5 * ch.gap) * UNITS;
    this.volume = ch.gap * UNITS * area - this.squish * area;
    const whole = FILLED[RINGS]!;
    const round = Math.cbrt(this.volume / (whole * FORM.deep));
    this.radius = Math.min(round, 0.78 * this.bore);
    this.depth = this.volume / (whole * this.radius ** 2);
  }

  /** Under the crown at a distance from the axis. */
  depthAt(r: number): number {
    return this.depth * bowlForm(r / this.radius);
  }

  /** Room out to a radius, with the crown `gap` under the roof. */
  private roomTo(r: number, gap: number): number {
    const at = Math.min(1, r / this.radius) * RINGS;
    const i = Math.min(RINGS - 1, Math.floor(at));
    const filled = FILLED[i]! + (FILLED[i + 1]! - FILLED[i]!) * (at - i);
    return Math.PI * r * r * gap + filled * this.radius ** 2 * this.depth;
  }

  /**
   * How far from the axis a share of the gas lies whose even place over the bore is `share` of its area: at TDC nearly all
   * of it is over the bowl, so the gas is pressed inwards as the piston comes up.
   */
  radiusOf(share: number, gap: number): number {
    if (gap !== this.spreadAt) {
      this.spreadAt = gap;
      const all = this.roomTo(this.bore, gap);
      // Room grows with the radius: one walk outwards finds every step of the table.
      let r = 0;
      let under = 0;
      const dr = this.bore / 160;
      for (let k = 0; k <= RINGS; k++) {
        const wanted = (k / RINGS) * all;
        while (r < this.bore) {
          const next = this.roomTo(r + dr, gap);
          if (next >= wanted) {
            this.spread[k] = r + (next > under ? dr * Math.max(0, (wanted - under) / (next - under)) : 0);
            break;
          }
          r += dr;
          under = next;
          this.spread[k] = r;
        }
      }
      this.spread[RINGS] = this.bore;
    }
    const at = Math.min(1, Math.max(0, share)) * RINGS;
    const i = Math.min(RINGS - 1, Math.floor(at));
    const a = this.spread[i]!;
    // The first ring is a disc: its radius grows with the root of the share.
    return i === 0 ? this.spread[1]! * Math.sqrt(at) : a + (this.spread[i + 1]! - a) * (at - i);
  }
}
