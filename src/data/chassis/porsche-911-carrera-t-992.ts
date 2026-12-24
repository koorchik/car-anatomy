// Porsche 911 Carrera T (992): what the suspension knows of it beyond the shared car record (stage P7-geom).
//
// Porsche's US technical specifications (November 2022, primary): a MacPherson strut front axle and an aluminium
// multilink rear axle, variable-ratio electromechanical steering, and a turning circle of 36.8 ft (11.2 m) without
// rear-axle steering. The sheet clips the axle rows after "with anti-" and "with"; anti-roll bars at both ends are in
// Porsche Cars Australia's text on the T. That 36.8 ft is the diameter the outer front tyre's outer edge traces (kerb
// to kerb) is our reading of the US sheet. The hardpoints are not published: the corners are typical geometry
// (src/suspension/car-chassis.ts).

import { Metres } from '../../shared/units.ts';
import type { ChassisCar } from '../../suspension/car-chassis.ts';
import { statedOf } from '../../shared/stated.ts';
import { STATED } from '../stated/chassis.ts';

/** 36.8 ft in metres. */
const TURNING_CIRCLE_M = 36.8 * 0.3048;

export const PORSCHE_911_CARRERA_T_992: ChassisCar = {
  car: 'porsche-911-carrera-t-992',
  front: { layout: 'macpherson', knuckle: 'plain' },
  rear: { layout: 'multilink' },
  turning: { kind: 'kerb-diameter', m: Metres(TURNING_CIRCLE_M) },
  antiRollBars: { front: true, rear: true },
  ...statedOf(STATED, 'porsche-911-carrera-t-992'),
};
