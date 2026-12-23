// The brakes of the floating-calliper page: BMW M3 (E30).
//
// Brembo's parts catalogue for the M3 2.3 (secondary) gives one piston of 54 mm to each front calliper and of 38 mm to
// each rear one, parking shoes of 160 × 25 mm, and a master cylinder of 19.05 mm. BimmerWorld, a dealer in parts for these
// cars, names "the stock E30 M3 23.8mm master cylinder" instead (secondary, bimmerworld.com, the 25 mm master cylinder
// kit). The two disagree. The record takes 23.8 mm: 19.05 mm would ask 90 N of the foot for 1 g, and brake the car harder
// with a dead booster than any other car here. It stays unverified. The same page of the catalogue has the
// outlines of the pads, 158 × 57 mm and 123 × 45 mm, backing plates and ears counted, from which the rubbing areas here
// are estimates. BMW's history of the M3 names the vented front disc, the single-piston callipers and the drum of the
// parking brake inside the rear disc, but only an excerpt of it was read (docs/research/brakes.md, 2). That the ABS was
// standard is in BMW's story of the car's 30 years, read whole.
//
// The discs' sizes (280 × 25 and 282 × 12 mm) differ between parts sellers. The effective radii are estimates, taken
// alike, so that the split between the axles is the pistons' own: 54² to 38², 0.669 in front. Whether the car has a
// valve in the rear lines is not known; the record has none and leaves the rear axle to the ABS.

import { brakeRecord } from '../../brakes/record.ts';

export const BRAKES = brakeRecord({
  car: 'bmw-m3-e30',
  page: 'floating',
  spec: {
    front: {
      kind: 'disc', outerM: 0.28, innerM: 0.18, thicknessM: 0.025, cheekM: 0.007, vanes: 36, face: 'plain', hat: 'one-piece', material: 'iron',
      calliper: { kind: 'floating', pistonsM: [0.054] }, padAreaM2: 0.007, effectiveRadiusM: 0.118, pad: 'street',
    },
    rear: {
      kind: 'disc', outerM: 0.282, innerM: 0.19, thicknessM: 0.012, cheekM: 0.006, vanes: 0, face: 'plain', hat: 'one-piece', material: 'iron',
      calliper: { kind: 'floating', pistonsM: [0.038] }, padAreaM2: 0.0042, effectiveRadiusM: 0.118, pad: 'street',
    },
    circuits: 'front-rear',
    booster: { kind: 'vacuum', gain: 4.5, kneeN: 600 },
    master: { boreM: 0.0238, strokeM: 0.018 },
    pedalRatio: 4,
    rearLimiter: null,
    parking: {
      kind: 'drum-in-disc',
      shoes: { radiusM: 0.08, widthM: 0.025, layout: 'duo-servo', arcDeg: [20, 140], pivotM: 0.066, armM: 0.132, lining: 'lining' },
      pull: { by: 'hand', forceN: 400, ratio: 6 },
    },
    fluid: { kind: 'DOT 4', water: 0 },
    abs: true,
    esp: false,
    regen: false,
  },
  sources: [
    {
      url: 'https://www.bremboparts.com/europe/en/catalogue/bmw-3-e30-m3-2-3/000000035-1',
      fields: ['front.kind', 'rear.kind', 'front.calliper', 'rear.calliper', 'parking.kind', 'parking.shoes.radiusM', 'parking.shoes.widthM'],
      secondary: true,
    },
    { url: 'https://newsroom.bmwgroup.com/global/30-years-of-the-bmw-m3---the-story-behind-the-legend', fields: ['abs'] },
  ],
  unverified: [
    ...['front', 'rear'].flatMap((axle) =>
      ['outerM', 'innerM', 'thicknessM', 'cheekM', 'vanes', 'face', 'hat', 'material', 'padAreaM2', 'effectiveRadiusM', 'pad'].map((f) => `${axle}.${f}`)),
    'circuits', 'booster', 'master', 'pedalRatio', 'rearLimiter',
    'parking.shoes.layout', 'parking.shoes.arcDeg', 'parking.shoes.pivotM', 'parking.shoes.armM', 'parking.shoes.lining', 'parking.pull',
    'fluid', 'esp', 'regen',
  ],
  options: [],
  // auto motor und sport's test of 2022, on new tyres; read as a search excerpt.
  measured: [{ fromKmh: 100, toKmh: 0, metres: 39.5, tyres: '205/55 R15', newTyres: true, option: null, stop: null, url: null, by: 'auto motor und sport, 2022' }],
});
