// The brakes of the drum page: LuAZ-969M «Volynianka».
//
// The plant's repair manual (1983, p. 235 on) prints the system: the same shoes at the front and at the rear, floating
// ones with a common support below and one wheel cylinder of two pistons between them, so one leads and one trails; drums
// of 230 mm and wheel cylinders of 25 mm all round; two circuits, one per axle, each with a master cylinder of 22 mm of
// its own; a vacuum servo in the front line alone; a cable from the hand lever to the rear shoes.
//
// The servo's knee is read off the manual's own graph of the pressure behind it over the one before it (fig. 201). It
// comes in at 3-5 kgf/cm² and gives all it has at about 30, where 60 stand behind it; two straight lines of the core's
// law, 2.4 times up to 1.8 MPa and then a constant 2.5 MPa more, stay within 5 kgf/cm² of the curve up to 60.
//
// One pedal of ratio 8 pushes the two master cylinders side by side: the front one straight, the rear one through a
// spring, which the manual calls the regulator of the brake forces. How stiff it is and how far it is preloaded is not
// printed. The core has one pushrod for both circuits and holds the rear pressure back past a knee, so both numbers are
// taken to keep two rules: the front wheels of the laden car lock first on all the grip its own tyres can give, and that
// car slows at 7 m/s² under 490 N on the pedal, which is the owner's manual's check of the servo (1989, p. 26). The
// front rod then has about three quarters of the pedal's force, and 6 stands for the ratio of 8. The stroke of a master
// cylinder is the pedal's, 158-166 mm to the floor, over 8.
//
// Estimates: the width and the reach of the linings, the place of their support, and the fluid, which the manual names
// by a brand («Tom», «Neva») and not by a DOT class.

import { brakeRecord } from '../../brakes/record.ts';

const SHOES = { radiusM: 0.115, widthM: 0.04, arcDeg: [20, 140], pivotM: 0.095, armM: 0.19, lining: 'lining', layout: 'simplex', cylinderM: 0.025 } as const;

export const BRAKES = brakeRecord({
  car: 'luaz-969m',
  page: 'drum',
  spec: {
    front: { kind: 'drum', ...SHOES },
    rear: { kind: 'drum', ...SHOES },
    circuits: 'front-rear',
    booster: { kind: 'line-vacuum', circuit: 0, gain: 2.4, kneePa: 1.8e6 },
    master: { boreM: 0.022, strokeM: 0.02 },
    pedalRatio: 6,
    rearLimiter: { by: 'pedal-spring', kneePa: 4e5, slope: 0.2 },
    parking: { kind: 'cable-drum', pull: { by: 'hand', forceN: 400, ratio: 6 } },
    fluid: { kind: 'DOT 4', water: 0 },
    abs: false,
    esp: false,
    regen: false,
  },
  sources: [
    {
      url: 'https://ride-classic.com/library/rukovodstvo-po-remontu-luaz-969m',
      fields: [
        ...['front', 'rear'].flatMap((axle) => ['kind', 'radiusM', 'layout', 'cylinderM'].map((f) => `${axle}.${f}`)),
        'circuits', 'booster', 'master', 'rearLimiter.by', 'parking.kind',
      ],
    },
    { url: 'https://ride-classic.com/library/instrukciya-luaz-969m', fields: ['circuits', 'booster.kind', 'booster.circuit', 'parking.kind'] },
  ],
  unverified: [
    ...['front', 'rear'].flatMap((axle) => ['widthM', 'arcDeg', 'pivotM', 'armM', 'lining'].map((f) => `${axle}.${f}`)),
    'pedalRatio', 'rearLimiter.kneePa', 'rearLimiter.slope', 'parking.pull', 'fluid', 'abs', 'esp', 'regen',
  ],
  options: [],
  measured: [],
});
