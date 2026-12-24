// Subaru WRX STI (VA): what the suspension knows of it beyond the shared car record (stage C8b).
//
// Subaru of America's 2015 specifications (primary, the press kit's «Specifications» document): four-wheel independent
// suspension, inverted struts with forged aluminium lower A-arms in front, a double-wishbone rear with coil springs and
// damper units, stabilizer bars of 24 mm in front and 20 mm at the rear, a quick-ratio rack with hydraulic assist
// (13.0:1, 2.5 turns from lock to lock), and a turning circle of «36.0», in feet by Subaru of America's trim comparison of the 2019 car (10.97
// m). That it is measured kerb to kerb at the outer tyre, as US sheets usually are, is our reading. The hardpoints are
// not published: both corners are typical geometry (src/suspension/car-chassis.ts), the rear the double-wishbone
// template's typical corner on the car's track.

import { Metres, Millimetres } from '../../shared/units.ts';
import type { ChassisCar } from '../../suspension/car-chassis.ts';
import { statedOf } from '../../shared/stated.ts';
import { STATED } from '../stated/chassis.ts';

/** 36.0 ft in metres. */
const TURNING_CIRCLE_M = 36.0 * 0.3048;

export const SUBARU_WRX_STI_VA: ChassisCar = {
  car: 'subaru-wrx-sti-va',
  front: { layout: 'macpherson', knuckle: 'plain' },
  rear: { layout: 'double-wishbone' },
  turning: { kind: 'kerb-diameter', m: Metres(TURNING_CIRCLE_M) },
  steering: { ratioCentre: 13 },
  assist: 'hydraulic',
  antiRollBars: { front: true, rear: true },
  barSizes: { front: { mm: Millimetres(24) }, rear: { mm: Millimetres(20) } },
  ...statedOf(STATED, 'subaru-wrx-sti-va'),
};
