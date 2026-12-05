// The Honda CG125, the motorcycle of the sequential gearbox page (stage K17a).
//
// Checked: the 2.50-18 and 3.00-17 tyres and the 1204 mm wheelbase on the page of Atlas Honda, Honda's licensee that
// still builds the bike; 105 kg ready to ride and 105 km/h in the English Wikipedia (secondary, the top speed from
// Motor Cycle News); the 14 and 45 tooth sprockets with a 428 chain of the 2006 bike in JT Sprockets' catalogue
// (secondary). Our estimates: the rider, the drag area of an upright rider, the rolling resistance, the wheels'
// inertia, the cush rubbers, the brake, the clutch pack and the primary drive's damping.

import { wetClutch, type BikeRecord } from '../../drivetrain/bike.ts';

/** The clutch holds three times the engine's peak torque (9.5 N·m) through the primary drive (3.333) [estimate]. */
const CLUTCH_HOLD_NM = 3 * 9.5 * 3.333;

export const HONDA_CG125: BikeRecord = {
  id: 'honda-cg125',
  name: 'Honda CG125',
  years: '1976–2008',
  engine: 'i1/honda-cg125',
  gearbox: 'sequential',
  massKg: 105,
  riderKg: 75,
  wheelbaseM: 1.204,
  tyres: { front: '2.50-18', rear: '3.00-17' },
  chain: { front: 14, rear: 45, pitch: '428' },
  cdA: 0.6,
  crr: 0.02,
  wheelInertia: { front: 0.25, rear: 0.35 },
  cushNmPerRad: 2500,
  brakeNm: 450,
  clutch: wetClutch(CLUTCH_HOLD_NM, 8, 40, 55),
  primaryNmPerRad: 600,
  basketInertia: 0.003,
  published: { vmaxKmh: 105, powerHp: 10.5 },
  sources: ['https://www.atlashonda.com.pk/cg-125-red/', 'https://en.wikipedia.org/wiki/Honda_CG125', 'https://www.jtsprockets.com/catalogue/model/s166'],
  unverified: ['massKg', 'riderKg', 'chain', 'cdA', 'crr', 'wheelInertia', 'cushNmPerRad', 'brakeNm', 'clutch', 'primaryNmPerRad', 'basketInertia', 'published.vmaxKmh'],
};
