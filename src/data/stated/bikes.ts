// Written by «node scripts/sources.ts write» from sources/: do not edit (docs/sources.md).

import type { Stated } from '../../shared/stated.ts';

export const STATED: Readonly<Record<string, Stated>> = {
  'honda-cg125': {
    sources: [
      'https://www.atlashonda.com.pk/cg-125-red/',
      'https://www.todomecanica.com/component/k2/download/9151_dcbe15200f4291edc264d05255897701.html',
    ],
    secondary: [
      'https://www.jtsprockets.com/catalogue/model/s166',
      'https://en.wikipedia.org/wiki/Honda_CG125',
    ],
    unverified: [
      'riderKg',
      'cdA',
      'crr',
      'wheelInertia',
      'cushNmPerRad',
      'brakeNm',
      'primaryNmPerRad',
      'basketInertia',
      'published.powerHp',
      'clutch',
    ],
  },
};
