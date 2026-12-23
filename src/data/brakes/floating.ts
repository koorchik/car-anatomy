// The brakes of the floating-calliper page: BMW M3 (E30).
//
// BMW's homologation form for the car, FISA A-5327 of 1987 (primary), gives in its item 803 both chambers of the tandem
// master cylinder, 23.81 mm; one piston of 54 mm in front and of 38 mm behind; the discs, 280 × 25 mm vented and
// 282 × 12 mm solid, with the inner edges of their rubbing rings, 174 and 198 mm; an ATE Mastervac servo, ABS, and a cable
// from a lever between the seats to the rear wheels. Its photographs show both discs plain and in one piece. Brembo's
// parts catalogue for the M3 2.3 (secondary) gives the parking shoes, 160 × 25 mm; the 19.05 mm it has for the master
// cylinder is not the form's.
//
// The form gives the length of the pads, 112 and 88.5 mm, but not their area: with the rings no more than 59 and 37 cm²
// fits. The areas here are estimates below that, measured on the outlines of the pads for this car in Pagid's racing
// catalogue, which are drawn for identification only. The radii the pads press at are estimates too, inside the rings and
// taken alike, so that the split between the axles is the pistons' own: 54² to 38², 0.669 in front.
//
// The form also says that the car has a "braking adjuster" in the engine compartment, and neither what it is nor at what
// pressure it works. The record cannot model that, so it has no valve and leaves the rear axle to the ABS.

import { brakeRecord } from '../../brakes/record.ts';

const FORM = 'https://historicdb.fia.com/sites/default/files/car_attachment/1662735601/homologation_form_number_5327_group_a.pdf';

export const BRAKES = brakeRecord({
  car: 'bmw-m3-e30',
  page: 'floating',
  spec: {
    front: {
      kind: 'disc', outerM: 0.28, innerM: 0.174, thicknessM: 0.025, cheekM: 0.007, vanes: 36, face: 'plain', hat: 'one-piece', material: 'iron',
      calliper: { kind: 'floating', pistonsM: [0.054] }, padAreaM2: 0.0047, effectiveRadiusM: 0.118, pad: 'street',
    },
    rear: {
      kind: 'disc', outerM: 0.282, innerM: 0.198, thicknessM: 0.012, cheekM: 0.006, vanes: 0, face: 'plain', hat: 'one-piece', material: 'iron',
      calliper: { kind: 'floating', pistonsM: [0.038] }, padAreaM2: 0.0028, effectiveRadiusM: 0.118, pad: 'street',
    },
    circuits: 'front-rear',
    booster: { kind: 'vacuum', gain: 4.5, kneeN: 600 },
    master: { boreM: 0.02381, strokeM: 0.018 },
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
      url: FORM,
      fields: [
        ...['front', 'rear'].flatMap((axle) => ['kind', 'outerM', 'innerM', 'thicknessM', 'face', 'hat', 'calliper'].map((f) => `${axle}.${f}`)),
        'rear.vanes', 'booster.kind', 'master.boreM', 'parking.pull.by', 'abs',
      ],
    },
    {
      url: 'https://www.bremboparts.com/europe/en/catalogue/bmw-3-e30-m3-2-3/000000035-1',
      fields: ['parking.kind', 'parking.shoes.radiusM', 'parking.shoes.widthM'],
      secondary: true,
    },
  ],
  unverified: [
    ...['front', 'rear'].flatMap((axle) =>
      ['cheekM', 'material', 'padAreaM2', 'effectiveRadiusM', 'pad'].map((f) => `${axle}.${f}`)),
    'front.vanes', 'circuits', 'booster.gain', 'booster.kneeN', 'master.strokeM', 'pedalRatio', 'rearLimiter',
    'parking.shoes.layout', 'parking.shoes.arcDeg', 'parking.shoes.pivotM', 'parking.shoes.armM', 'parking.shoes.lining', 'parking.pull.forceN', 'parking.pull.ratio',
    'fluid', 'esp', 'regen',
  ],
  options: [],
  // auto motor und sport's test of 2022, on new tyres; read as a search excerpt.
  measured: [{ fromKmh: 100, toKmh: 0, metres: 39.5, tyres: '205/55 R15', option: null, stop: null, url: null, by: 'auto motor und sport, 2022' }],
});
