// Written by «node scripts/sources.ts write» from sources/: do not edit (docs/sources.md).

import type { Stated } from '../../shared/stated.ts';

export const STATED: Readonly<Record<string, Stated>> = {
  'porsche-macan-pdk': {
    sources: [
      'https://newsroom.porsche.com/pdf/ff58c04d-0f94-4c82-a778-be44a0d82653',
      'https://newsroom.porsche.com/dam/jcr:b47ff7c0-5982-4f32-8831-b3eda1ad486e/PAG_Macan_TD_EN.pdf',
    ],
    secondary: [],
    unverified: [
      'modes[1].espBands',
      'modes[2].espBands',
      'modes[1].pedalPower',
      'modes[1].shift.later',
      'modes[1].shift.hysteresis',
      'modes[1].shift.cornerMs2',
      'modes[1].shift.time',
      'modes[1].coupling.gain',
      'modes[1].coupling.wake',
      'modes[2].pedalPower',
      'modes[2].shift.later',
      'modes[2].shift.hysteresis',
      'modes[2].shift.cornerMs2',
      'modes[2].shift.time',
      'modes[2].coupling.preloadNm',
      'modes[2].coupling.gain',
      'modes[2].coupling.wake',
      'modes[1].idleRaiseRpm',
      'modes[2].idleRaiseRpm',
    ],
  },
  'dct/porsche-718-cayman-gt4': {
    sources: [
      'https://www.porsche.co.jp/owner_service/manual/pdf/718_GT4_Spyder_2021.pdf',
      'https://newsroom.porsche.com/pdf/ff58c04d-0f94-4c82-a778-be44a0d82653',
    ],
    secondary: [],
    unverified: [
      'modes[1].shift.later',
      'modes[1].shift.hysteresis',
      'modes[1].shift.cornerMs2',
      'modes[1].shift.time',
    ],
  },
  'audi-0cj': {
    sources: [
      'https://www.audi-technology-portal.de/en/download?file=1602',
      'https://static.nhtsa.gov/odi/tsbs/2015/MC-10118336-9999.pdf',
    ],
    secondary: [],
    unverified: [
      'modes[1].espBands',
      'modes[1].pedalPower',
      'modes[1].shift.later',
      'modes[1].shift.hysteresis',
      'modes[1].shift.cornerMs2',
      'modes[1].shift.time',
      'modes[1].coupling.gain',
      'modes[1].coupling.wake',
    ],
  },
};
