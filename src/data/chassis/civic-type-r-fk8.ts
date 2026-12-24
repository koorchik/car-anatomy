// Honda Civic Type R FK8: what the suspension knows of it beyond the shared car record (stage P7-geom).
//
// Honda Europe's 2017 release (primary): a lower-arm MacPherson strut with Honda's dual-axis knuckle in front, an
// all-new multilink at the rear, dual-pinion variable-ratio electric rack-and-pinion steering, 2.11 turns from lock
// to lock, a turning circle of 11.78 m at the wheels (12.56 m at the body). Honda Japan's spec sheet for the
// 2020-2021 car (6BA-FK8, primary): torsion-bar anti-roll bars front and rear, and a minimum turning radius of 5.9 m
// (最小回転半径: the radius the outer front tyre's contact centre traces, as Japanese sheets give it). American Honda's
// 2018 sheet: a tubular front bar of 29.0 x 5.0 mm and a solid rear one of 20.5 mm. The hardpoints are not published: the corners are typical geometry (src/suspension/car-chassis.ts).

import { Metres, Millimetres } from '../../shared/units.ts';
import type { ChassisCar } from '../../suspension/car-chassis.ts';
import { statedOf } from '../../shared/stated.ts';
import { STATED } from '../stated/chassis.ts';

export const CIVIC_TYPE_R_FK8: ChassisCar = {
  car: 'civic-type-r-fk8',
  front: { layout: 'macpherson', knuckle: 'dual-axis' },
  rear: { layout: 'multilink' },
  turning: { kind: 'radius', m: Metres(5.9) },
  steering: { turns: 2.11 },
  assist: 'electric-pinion',
  antiRollBars: { front: true, rear: true },
  barSizes: { front: { mm: Millimetres(29), wallMm: Millimetres(5) }, rear: { mm: Millimetres(20.5) } },
  ...statedOf(STATED, 'civic-type-r-fk8'),
};
