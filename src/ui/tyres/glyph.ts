// The tread of each type of tyre as a sketch for the table: a piece of it seen from above, cut from the same pattern as the
// 3D tyre's (src/scene/tyres/tread-data.ts), so the card and the page show one tread. Without Three.js: the home page
// reaches the catalogue.

import { TREAD_PATTERNS } from '../../scene/tyres/tread-data.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';

/** The sketch, in units of its viewBox, and how much of a real tyre it shows. */
const WIDTH = 88;
const HEIGHT = 72;
const PER_MM = WIDTH / 225;
/** Round a tyre of 650 mm. */
const ROUND_MM = 2040;

const at = (v: number): string => String(Math.round(v * 10) / 10);

export function treadGlyph(id: TyreId): string {
  const { pitches, ribs, studs = [] } = TREAD_PATTERNS[id];
  const pitch = (ROUND_MM / pitches) * PER_MM;
  const x = (share: number): number => (WIDTH / 2) * (1 + share);
  let blocks = '';
  let sipesPath = '';
  for (const { from, to, gap, skew = 0, sipes = 0 } of ribs) {
    /** How far a cut runs on from the rib's middle to its edge. */
    const slant = (skew * (to - from) * pitch) / 2;
    const cut = (y: number): string => `${at(x(from))} ${at(y - slant)}L${at(x(to))} ${at(y + slant)}`;
    if (gap === 0) blocks += `M${at(x(from))} 0H${at(x(to))}V${HEIGHT}H${at(x(from))}z`;
    for (let top = -slant - pitch; top < HEIGHT + slant; top += pitch) {
      const bottom = top + pitch * (1 - gap);
      if (gap > 0) blocks += `M${cut(top)}L${at(x(to))} ${at(bottom + slant)}L${at(x(from))} ${at(bottom - slant)}z`;
      for (let k = 1; k <= sipes; k++) sipesPath += `M${cut(top + ((bottom - top) * k) / (sipes + 1))}`;
    }
  }
  const rows = Math.ceil(HEIGHT / pitch) + 1;
  // Each stud of a pitch stands a little further on than the one before it, as in the 3D.
  const pins = studs.flatMap((share, i) => Array.from({ length: rows }, (_, k) => `<circle cx="${at(x(share))}" cy="${at((k + ((i * 2) % studs.length) / studs.length) * pitch)}" r="1.8"/>`));
  return `<svg class="ty-glyph" viewBox="0 0 ${WIDTH} ${HEIGHT}" aria-hidden="true"><path class="ty-g-block" d="${blocks}"/>${sipesPath ? `<path class="ty-g-sipe" d="${sipesPath}"/>` : ''}${pins.join('')}</svg>`;
}
