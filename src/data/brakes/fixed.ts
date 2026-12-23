// The brakes of the fixed-calliper page: Porsche 718 Cayman GT4. The page's car wears the carbon-ceramic discs (PCCB),
// an option at Porsche, and the iron ones the car comes with as standard stand under `options`; a page must say so.
//
// Porsche's technical specifications for the 2020 car (primary) give the layout: two circuits, a vacuum booster, an
// electric duo-servo parking brake, fixed aluminium callipers with six pistons in front and four behind, perforated
// vented composite discs on aluminium hats with their diameters and thicknesses, for both kinds, and PSM with ABS.
//
// Porsche publishes no bores. auto motor und sport writes that the brakes came one to one from the 911 GT3
// (docs/research/brakes.md, 2), and of the 991 GT3 the owners' forum has six of 30 mm in front, but two figures for the
// rear: 34 mm, and a front-to-rear ratio of the piston areas of 1.504, which only four of 30 mm give. The record takes
// the 30 mm: with 34 mm the rear axle would lock first from half a g on. Both came from search excerpts, so all the
// bores are unverified. So are the pads (a street pad is another one on ceramic discs than on iron ones, friction.ts), the effective radii, the inside of the discs, and everything between the
// foot and the lines.

import { brakeRecord } from '../../brakes/record.ts';

const SPECS = 'https://newsroom.porsche.com/dam/jcr:a6e80e45-d9d7-4cb8-a43d-16a6da449e0b/2020_718_Cayman_GT4_and_718_Spyder_tech_specs.pdf.PDF';
const PRESS_KIT = 'https://newsroom.porsche.com/dam/jcr:9d3bf006-e826-425e-9e0f-ed340ac1dca4/Press_Kit_2020_718_Spyder_Cayman_GT4.pdf.PDF';

const PUBLISHED = [
  ...['front', 'rear'].flatMap((axle) => ['kind', 'outerM', 'thicknessM', 'face', 'hat', 'material', 'calliper.kind'].map((f) => `${axle}.${f}`)),
  'booster.kind', 'parking.kind', 'parking.shoes.layout', 'parking.pull.by', 'abs', 'esp',
];
const UNPUBLISHED = [
  ...['front', 'rear'].flatMap((axle) => ['innerM', 'cheekM', 'vanes', 'calliper.pistonsM', 'padAreaM2', 'effectiveRadiusM', 'pad'].map((f) => `${axle}.${f}`)),
  'circuits', 'booster.gain', 'booster.kneeN', 'master', 'pedalRatio', 'rearLimiter',
  'parking.shoes.radiusM', 'parking.shoes.widthM', 'parking.shoes.arcDeg', 'parking.shoes.pivotM', 'parking.shoes.armM', 'parking.shoes.lining',
  'parking.pull.forceN', 'parking.pull.ratio', 'fluid', 'regen',
];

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
      calliper: { kind: 'fixed', pistonsM: [0.03, 0.03] }, padAreaM2: 0.0065, effectiveRadiusM: 0.165, pad: 'street',
    },
    ...SHARED,
  },
  sources: [
    { url: SPECS, fields: PUBLISHED },
    { url: PRESS_KIT, fields: ['front.outerM', 'rear.outerM', 'front.material', 'rear.material', 'esp'] },
  ],
  unverified: UNPUBLISHED,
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
          calliper: { kind: 'fixed', pistonsM: [0.03, 0.03] }, padAreaM2: 0.0062, effectiveRadiusM: 0.16, pad: 'street',
        },
        ...SHARED,
      },
      sources: [
        { url: SPECS, fields: PUBLISHED },
        { url: PRESS_KIT, fields: ['front.outerM', 'rear.outerM', 'front.calliper.kind', 'rear.calliper.kind', 'front.hat', 'rear.hat', 'esp'] },
      ],
      unverified: UNPUBLISHED,
    },
  ],
  // auto motor und sport drove at 6 °C, on tyres made for the summer, with the ceramic discs. autozeitung.de does not say
  // which its car had.
  measured: [
    { fromKmh: 100, toKmh: 0, metres: 34.4, tyres: 'Michelin Pilot Sport Cup 2 N1', option: null, stop: null, url: 'https://www.auto-motor-und-sport.de/test/porsche-718-cayman-gt4-bremsentest/' },
    { fromKmh: 100, toKmh: 0, metres: 33.9, tyres: null, option: null, stop: 'cold', url: 'https://www.autozeitung.de/porsche-718-cayman-gt4-test-198406.html' },
    { fromKmh: 100, toKmh: 0, metres: 32.2, tyres: null, option: null, stop: 'warm', url: 'https://www.autozeitung.de/porsche-718-cayman-gt4-test-198406.html' },
  ],
});
