// BMW M3 (E30): what the suspension knows of it beyond the shared car record (stage C8a).
//
// auto motor und sport's data sheet of its test car (a 1988 M3 with the catalyst, tested 05/2022; secondary, but its
// own measurement): MacPherson struts on transverse arms in front, semi-trailing arms ("Schräglenker") with coil
// springs at the rear, anti-roll bars on both axles, a turning circle of 10.9 m to the left and 11.0 m to the right,
// steering ratio 19.6:1 and 3.50 turns of the wheel. Wikipedia's «BMW 3 Series (E30)» names the same struts and
// semi-trailing arms for the whole range. The larger circle is taken; that it is measured kerb to kerb at the outer
// tyre, as the German "Wendekreis" usually is, is our reading. FISA's homologation forms: bars of 19 and 14.5 mm (N-5327,
// article 706), a rack of 19.6:1 with power assist (A-5327, article 804); that the assist is hydraulic follows from the
// year, 1987: no car had an electric one before 1988 (steering-cars.ts). The hardpoints are not published: both corners are
// typical geometry (src/suspension/car-chassis.ts), the rear the semi-trailing page's typical arm.

import { Metres, Millimetres } from '../../shared/units.ts';
import type { ChassisCar } from '../../suspension/car-chassis.ts';
import { statedOf } from '../../shared/stated.ts';
import { STATED } from '../stated/chassis.ts';

export const BMW_M3_E30: ChassisCar = {
  car: 'bmw-m3-e30',
  front: { layout: 'macpherson', knuckle: 'plain' },
  rear: { layout: 'semi-trailing' },
  turning: { kind: 'kerb-diameter', m: Metres(11.0) },
  steering: { ratioCentre: 19.6 },
  assist: 'hydraulic',
  antiRollBars: { front: true, rear: true },
  barSizes: { front: { mm: Millimetres(19) }, rear: { mm: Millimetres(14.5) } },
  ...statedOf(STATED, 'bmw-m3-e30'),
};
