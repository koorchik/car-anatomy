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
import { statedOf } from '../../shared/stated.ts';
import { STATED } from '../stated/brakes.ts';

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
  options: [],
  // Consumer Reports, May 2018: the mean of its stops from 60 mph, 152 ft; the first was about 130 ft. That is before the
  // car with two motors was sold, so it was most likely the one with one. ADAC's stop is of the Long Range AWD itself.
  measured: [
    { fromKmh: 96.56, toKmh: 0, metres: 46.3, tyres: null, option: null, stop: 'mean', by: 'Consumer Reports, 2018' },
    { fromKmh: 100, toKmh: 0, metres: 34.1, tyres: 'Hankook Ventus S1 evo3 235/40 R19', option: null, stop: null, by: 'ADAC' },
  ],
}, statedOf(STATED, 'tesla-model-3-lr-awd'));
