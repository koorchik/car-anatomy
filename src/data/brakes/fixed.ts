// The brakes of the fixed-calliper page: Porsche 718 Cayman GT4. The page's car wears the carbon-ceramic discs (PCCB),
// an option at Porsche, and the iron ones the car comes with as standard stand under `options`; a page must say so.
//
// Porsche's technical specifications for the 2020 car (primary) give the layout: two circuits, a vacuum booster, an
// electric duo-servo parking brake, fixed aluminium callipers with six pistons in front and four behind, perforated
// vented composite discs on aluminium hats with their diameters and thicknesses, for both kinds, and PSM with ABS.
//
// Porsche publishes no bores; those here are two parts makers' (secondary). Demon Speed's insulators for the pistons of the
// GT4 and the 991 GT3, from which auto motor und sport writes that the brakes came one to one (docs/research/brakes.md, 2),
// are 30 mm in front and 34 mm behind, and Girodisc's seals for the rear callipers of the two are 34 mm. With them and the
// radii here the rear axle, by the brakes alone, locks first from little more than half a g on: the magazine calls the rear
// brakes too large for this car, and the electronics hold them back. Brembo's catalogue has the parking shoes of this very
// car, 180 × 25 mm.
//
// The pads (a street pad is another one on ceramic discs than on iron ones, friction.ts), the effective radii, the inside of the discs and everything between the foot and the lines are estimates.

import { brakeRecord } from '../../brakes/record.ts';
import { statedOf } from '../../shared/stated.ts';
import { STATED } from '../stated/brakes.ts';

const SHARED = {
  circuits: 'front-rear',
  booster: { kind: 'vacuum', gain: 5, kneeN: 1100 },
  master: { boreM: 0.0254, strokeM: 0.018 },
  pedalRatio: 4,
  rearLimiter: null,
  parking: {
    kind: 'drum-in-disc',
    shoes: { radiusM: 0.09, widthM: 0.025, layout: 'duo-servo', arcDeg: [20, 140], pivotM: 0.074, armM: 0.148, lining: 'lining' },
    pull: { by: 'motor', forceN: 1000, ratio: 1.5 },
  },
  fluid: { kind: 'DOT 4', water: 0 },
  abs: true,
  esp: true,
  regen: false,
} as const;

export const BRAKES = brakeRecord({
  car: 'porsche-718-cayman-gt4',
  page: 'fixed',
  spec: {
    front: {
      kind: 'disc', outerM: 0.41, innerM: 0.275, thicknessM: 0.036, cheekM: 0.01, vanes: 72, face: 'drilled', hat: 'two-piece', material: 'carbon-ceramic',
      calliper: { kind: 'fixed', pistonsM: [0.03, 0.03, 0.03] }, padAreaM2: 0.0095, effectiveRadiusM: 0.174, pad: 'street',
    },
    rear: {
      kind: 'disc', outerM: 0.39, innerM: 0.26, thicknessM: 0.032, cheekM: 0.009, vanes: 72, face: 'drilled', hat: 'two-piece', material: 'carbon-ceramic',
      calliper: { kind: 'fixed', pistonsM: [0.034, 0.034] }, padAreaM2: 0.0065, effectiveRadiusM: 0.165, pad: 'street',
    },
    ...SHARED,
  },
  options: [
    {
      id: 'iron',
      spec: {
        front: {
          kind: 'disc', outerM: 0.38, innerM: 0.25, thicknessM: 0.034, cheekM: 0.009, vanes: 72, face: 'drilled', hat: 'two-piece', material: 'iron',
          calliper: { kind: 'fixed', pistonsM: [0.03, 0.03, 0.03] }, padAreaM2: 0.0085, effectiveRadiusM: 0.16, pad: 'street',
        },
        rear: {
          kind: 'disc', outerM: 0.38, innerM: 0.25, thicknessM: 0.03, cheekM: 0.008, vanes: 72, face: 'drilled', hat: 'two-piece', material: 'iron',
          calliper: { kind: 'fixed', pistonsM: [0.034, 0.034] }, padAreaM2: 0.0062, effectiveRadiusM: 0.16, pad: 'street',
        },
        ...SHARED,
      },
    },
  ],
  // auto motor und sport drove at 6 °C, on tyres made for the summer, with the ceramic discs. autozeitung.de does not say
  // which its car had.
  measured: [
    { fromKmh: 100, toKmh: 0, metres: 34.4, tyres: 'Michelin Pilot Sport Cup 2 N1', option: null, stop: null },
    { fromKmh: 100, toKmh: 0, metres: 33.9, tyres: null, option: null, stop: 'cold' },
    { fromKmh: 100, toKmh: 0, metres: 32.2, tyres: null, option: null, stop: 'warm' },
  ],
}, statedOf(STATED, 'porsche-718-cayman-gt4'));
