// The brakes of the blended page: Tesla Model 3 Long Range AWD.
//
// Tesla's owner's manual of the 2017-2023 car (primary) gives the discs, 320 × 25 mm and 335 × 20 mm, all of them
// ventilated, ABS on four wheels with electronic distribution, stability control, regeneration on the accelerator, and
// the electric parking brake inside the rear callipers. Brembo's catalogue has a front calliper of four 42 mm pistons
// for the car without the sports package, and the owners' forum a rear one with a single piston that floats; both were
// read as search excerpts only. The rear bore, the radii and everything between the foot and the lines are estimates.
//
// The pedal is hydraulic: a motor in place of the vacuum servo helps the foot, whose own force still reaches the pads.
// Bosch's data sheet of the iBooster gives up to 6.2 kN of help; that this car has that very unit is not verified.

import { brakeRecord } from '../../brakes/record.ts';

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
    circuits: 'front-rear',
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
  ],
  unverified: [
    ...['front', 'rear'].flatMap((axle) => ['innerM', 'cheekM', 'vanes', 'face', 'hat', 'material', 'calliper', 'padAreaM2', 'effectiveRadiusM', 'pad'].map((f) => `${axle}.${f}`)),
    'circuits', 'booster', 'master', 'pedalRatio', 'rearLimiter', 'parking.clampN', 'fluid',
  ],
  options: [],
  // Consumer Reports, 2018: the mean of its stops from 60 mph, 152 ft; the first was about 130 ft.
  measured: [{ fromKmh: 96.56, toKmh: 0, metres: 46.3, tyres: null, option: null, stop: 'mean', url: null, by: 'Consumer Reports, 2018' }],
});
