// The brakes of the blended page: Tesla Model 3 Long Range AWD.
//
// Tesla's owner's manual of the 2017-2023 car (primary) gives the discs, 320 × 25 mm and 335 × 20 mm, all of them
// ventilated, ABS on four wheels with electronic distribution, stability control, regeneration on the accelerator, and
// the electric parking brake inside the rear callipers. Its service manual (primary) has DOT 4 in the lines, an
// electromechanical booster, and a rear calliper with a single piston on a bracket bolted to the knuckle; a calliper made
// so floats, though the manual does not say the word.
// Brembo's catalogue has a front calliper of four 42 mm pistons for the car without the sports package, read as a search
// excerpt only. The rear bore, the radii and everything between the foot and the lines are estimates.
//
// That the circuits are split diagonally is our inference, so it stays `unverified`: the service manual's routines for the
// ESP unit bleed the front left calliper with the rear right one and the front right with the rear left, and do not speak
// of circuits.
//
// The pedal is hydraulic: a motor in place of the vacuum servo helps the foot, whose own force still reaches the pads.
// Bosch's data sheet of the iBooster gives up to 6.2 kN of help; that this car has that very unit is not verified.

import { brakeRecord } from '../../brakes/record.ts';

const SERVICE = 'https://service.tesla.com/docs/Model3/ServiceManual/en-us';

export const BRAKES = brakeRecord({
  car: 'tesla-model-3-lr-awd',
  page: 'blended',
  spec: {
    front: {
      kind: 'disc', outerM: 0.32, innerM: 0.21, thicknessM: 0.025, cheekM: 0.007, vanes: 40, face: 'plain', hat: 'one-piece', material: 'iron',
      calliper: { kind: 'fixed', pistonsM: [0.042, 0.042] }, padAreaM2: 0.0075, effectiveRadiusM: 0.134, pad: 'street',
    },
    rear: {
      kind: 'disc', outerM: 0.335, innerM: 0.235, thicknessM: 0.02, cheekM: 0.006, vanes: 40, face: 'plain', hat: 'one-piece', material: 'iron',
      calliper: { kind: 'floating', pistonsM: [0.042] }, padAreaM2: 0.0045, effectiveRadiusM: 0.143, pad: 'street',
    },
    circuits: 'diagonal',
    booster: { kind: 'electromechanical', gain: 6, assistMaxN: 6200 },
    master: { boreM: 0.0254, strokeM: 0.018 },
    pedalRatio: 4,
    rearLimiter: null,
    parking: { kind: 'calliper', clampN: 15_000 },
    fluid: { kind: 'DOT 4', water: 0 },
    abs: true,
    esp: true,
    regen: true,
  },
  sources: [
    {
      url: 'https://www.tesla.cn/ownersmanual/2017_2023_model3/en_cn/GUID-E414862C-CFA1-4A0B-9548-BE21C32CAA58.html',
      fields: ['front.kind', 'rear.kind', 'front.outerM', 'rear.outerM', 'front.thicknessM', 'rear.thicknessM', 'parking.kind', 'abs', 'esp', 'regen'],
    },
    { url: `${SERVICE}/GUID-EF8545A1-11E1-4087-8153-6B945FE0BAEA.html`, fields: ['rear.calliper.kind'] },
    { url: `${SERVICE}/GUID-0CE8F156-928A-4338-A693-CF6EEB9055E6.html`, fields: ['booster.kind'] },
    { url: `${SERVICE}/GUID-E7469E86-090D-4A12-842C-7AAD00446096.html`, fields: ['fluid.kind'] },
  ],
  unverified: [
    ...['front', 'rear'].flatMap((axle) => ['innerM', 'cheekM', 'vanes', 'face', 'hat', 'material', 'padAreaM2', 'effectiveRadiusM', 'pad'].map((f) => `${axle}.${f}`)),
    'front.calliper', 'rear.calliper.pistonsM',
    'circuits', 'booster.gain', 'booster.assistMaxN', 'master', 'pedalRatio', 'rearLimiter', 'parking.clampN', 'fluid.water',
  ],
  options: [],
  // Consumer Reports, May 2018: the mean of its stops from 60 mph, 152 ft; the first was about 130 ft. That is before the
  // car with two motors was sold, so it was most likely the one with one. ADAC's stop is of the Long Range AWD itself.
  measured: [
    { fromKmh: 96.56, toKmh: 0, metres: 46.3, tyres: null, option: null, stop: 'mean', url: 'https://web.archive.org/web/20190110052405/https://www.consumerreports.org/hybrids-evs/tesla-model-3-review-falls-short-of-consumer-reports-recommendation/', by: 'Consumer Reports, 2018' },
    { fromKmh: 100, toKmh: 0, metres: 34.1, tyres: 'Hankook Ventus S1 evo3 235/40 R19', option: null, stop: null, url: 'https://res.cloudinary.com/adacde/image/upload/v1571751244/ADAC-eV/KOR/Text/PDF/Tesla_Model_3_Long_Range_AWD_ybki8e.pdf', by: 'ADAC' },
  ],
});
