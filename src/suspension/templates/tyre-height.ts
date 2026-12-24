// The heights of the links' typical hardpoints on a car's own tyres. The wishbone and five-link templates give their
// ball joints, arm pivots and steering arm as heights above the road, drawn round a wheel of one size. A taller tyre
// lifts the hub, and with it the knuckle and the subframe: the same axle stands higher, its points where they were from
// the hub. Left at the old heights, the hub of an off-road tyre climbs up to the upper ball joint, the arms change their
// slope, and the roll centre falls below the road with the camber gain the wrong way round.
//
// The rim may be too small for a ball joint so far from the hub: the joint then moves in to the rim's room, and the
// arm's pivots move with it, so the arm keeps its slope. Metres; no text, no DOM.

import { outerDiameterM, ROLLING_SHARE } from '../../vehicle/tyre-size.ts';
import { Inches, Metres, Millimetres } from '../../shared/units.ts';

/** The tyre the typical heights are drawn for: the designer's default car stands on it (225/45 R17).
 *  @source suspension/heights-on-tyre */
export const TYPICAL_TYRE = { widthMm: Millimetres(225), aspect: 45, rimIn: Inches(17) } as const;

/** Clearance of a ball joint inside the rim, m. @source suspension/heights-on-tyre */
export const RIM_CLEARANCE_M = 0.025;

/** A tyre as the hardpoints see it: the height of the wheel centre, m, and the rim. */
export interface WheelStand {
  wheelCentreZM: Metres;
  rimIn: Inches;
}

export const TYPICAL_STAND: WheelStand = {
  wheelCentreZM: Metres((ROLLING_SHARE * outerDiameterM({ ...TYPICAL_TYRE, speed: '' })) / 2),
  rimIn: TYPICAL_TYRE.rimIn,
};

/** Heights above the road of a wishbone's (or a five-link's) hardpoints, m. */
export interface LinkHeights {
  lowerPivotZM: Metres;
  lowerBallZM: Metres;
  upperBallZM: Metres;
  tieRodZM: Metres;
}

/** Metres in whole micrometres, written as the designer's millimetres over a thousand: a design and a chassis made
 *  from the same record then hold the same numbers to the last bit. */
const um = (m: number): number => Math.round(m * 1e6) / 1e3 / 1000;

/** The heights of an axle that stood on wheels `from` and now stands on wheels `to`.
 *  @source suspension/heights-on-tyre */
export function heightsOn(h: LinkHeights, from: WheelStand, to: WheelStand): LinkHeights {
  const up = to.wheelCentreZM - from.wheelCentreZM;
  const room = (to.rimIn * 0.0254) / 2 - RIM_CLEARANCE_M;
  const lower = um(h.lowerBallZM + up);
  const upper = um(h.upperBallZM + up);
  // Whole micrometres inside the room, so a design's own limits (constraints.ts) leave them alone.
  const lowerIn = lower < to.wheelCentreZM - room ? Math.ceil((to.wheelCentreZM - room) * 1e6) / 1e3 / 1000 : lower;
  return {
    lowerPivotZM: Metres(um(h.lowerPivotZM + up + (lowerIn - lower))),
    lowerBallZM: Metres(lowerIn),
    upperBallZM: Metres(upper > to.wheelCentreZM + room ? Math.floor((to.wheelCentreZM + room) * 1e6) / 1e3 / 1000 : upper),
    tieRodZM: Metres(um(h.tieRodZM + up)),
  };
}

/** The typical heights on a car's own wheels. */
export const typicalHeightsOn = (h: LinkHeights, to: WheelStand): LinkHeights => heightsOn(h, TYPICAL_STAND, to);
