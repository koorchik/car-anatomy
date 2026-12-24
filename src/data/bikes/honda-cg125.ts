// The Honda CG125, the motorcycle of the sequential gearbox page (stage K17a).
//
// Checked: the 2.50-18 and 3.00-17 tyres and the 1204 mm wheelbase on the page of Atlas Honda, Honda's licensee that
// still builds the bike; 105 kg ready to ride and 105 km/h in the English Wikipedia (secondary, the top speed from
// Motor Cycle News); the 15 and 41 tooth sprockets, the five friction plates of the clutch and its 7.6 kgf·m rating in
// Hartford's service manual of 1999, p. 2-5, the one document found for the four-speed gearbox (Haynes counts the same
// five plates in Honda's UK bikes); the 428 chain in JT Sprockets' catalogue (secondary). Until this set was taken
// whole, the page mixed the 14/45 sprockets of the five-speed bike of 2006 with the four-speed gearbox. Our estimates:
// the rider, the drag area of an upright rider, the rolling resistance, the wheels' inertia, the cush rubbers, the
// brake, the size of the clutch plates and the primary drive's damping.

import { defineBike } from '../../drivetrain/define-record.ts';
import { wetClutch } from '../../drivetrain/bike.ts';
import { statedOf } from '../../shared/stated.ts';
import { KGF_N, Millimetres, NewtonMetres } from '../../shared/units.ts';
import { STATED } from '../stated/bikes.ts';

/** What the clutch holds: 7.6 kgf·m, Hartford's «torque rating», N·m. Twice the engine's peak through the primary drive. */
const CLUTCH_HOLD_NM = 7.6 * KGF_N;
/** Five friction plates, four plain ones between them, the centre and the pressure plate: ten faces. */
const CLUTCH_FACES = 10;

export const HONDA_CG125 = defineBike({
  id: 'honda-cg125',
  name: 'Honda CG125',
  years: '1976–2008',
  engine: 'i1/honda-cg125',
  gearbox: 'sequential',
  massKg: 105,
  riderKg: 75,
  wheelbaseM: 1.204,
  tyres: { front: '2.50-18', rear: '3.00-17' },
  chain: { front: 15, rear: 41, pitch: '428' },
  cdA: 0.6,
  crr: 0.02,
  wheelInertia: { front: 0.25, rear: 0.35 },
  cushNmPerRad: 2500,
  brakeNm: 450,
  clutch: wetClutch(NewtonMetres(CLUTCH_HOLD_NM), CLUTCH_FACES, Millimetres(40), Millimetres(55)),
  primaryNmPerRad: 600,
  basketInertia: 0.003,
  published: { vmaxKmh: 105, powerHp: 10.5 },
  ...statedOf(STATED, 'honda-cg125'),
});
