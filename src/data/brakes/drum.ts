// The brakes of the drum page: LuAZ-969M «Volynianka».
//
// Ukrainian Wikipedia (secondary) describes the system: drums on all four wheels with self-adjusting shoes, two
// circuits, one per axle, a vacuum servo in the line of the front one only, and a mechanical parking brake on the rear
// wheels. No size of these drums was found in a source the site takes, nor which layout the front ones have. Every
// dimension here is therefore a typical drum for wheels of 13 inches, the one of the table in docs/research/brakes.md,
// 3; the front shoes are taken as duplex and the rear ones as simplex, the usual pair of cars with drums all round.
// The servo in the front line alone moves the split forwards, as a rear limiter would, until it gives all it has; past
// that the foot adds the same to both axles and the rear's share grows again.

import { brakeRecord } from '../../brakes/record.ts';

const SHOES = { radiusM: 0.115, widthM: 0.04, arcDeg: [20, 140], pivotM: 0.095, armM: 0.19, lining: 'lining' } as const;

export const BRAKES = brakeRecord({
  car: 'luaz-969m',
  page: 'drum',
  spec: {
    front: { kind: 'drum', ...SHOES, layout: 'duplex', cylinderM: 0.025 },
    rear: { kind: 'drum', ...SHOES, layout: 'simplex', cylinderM: 0.02 },
    circuits: 'front-rear',
    booster: { kind: 'line-vacuum', circuit: 0, gain: 2.5, kneePa: 3e6 },
    master: { boreM: 0.022, strokeM: 0.018 },
    pedalRatio: 5,
    rearLimiter: null,
    parking: { kind: 'cable-drum', pull: { by: 'hand', forceN: 400, ratio: 6 } },
    fluid: { kind: 'DOT 4', water: 0 },
    abs: false,
    esp: false,
    regen: false,
  },
  sources: [
    {
      url: 'https://uk.wikipedia.org/wiki/%D0%9B%D1%83%D0%90%D0%97-969%D0%9C',
      fields: ['front.kind', 'rear.kind', 'circuits', 'booster.kind', 'booster.circuit', 'parking.kind'],
      secondary: true,
    },
  ],
  unverified: [
    ...['front', 'rear'].flatMap((axle) => ['radiusM', 'widthM', 'arcDeg', 'pivotM', 'armM', 'lining', 'layout', 'cylinderM'].map((f) => `${axle}.${f}`)),
    'booster.gain', 'booster.kneePa', 'master', 'pedalRatio', 'rearLimiter', 'parking.pull', 'fluid', 'abs', 'esp', 'regen',
  ],
  options: [],
  measured: [],
});
