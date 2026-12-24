// Written by «node scripts/sources.ts write» from sources/: do not edit (docs/sources.md).

import type { Stated } from '../../shared/stated.ts';
import type { BodyCarId } from '../ids.ts';

export const STATED: Readonly<Partial<Record<BodyCarId, Stated>>> = {
  'luaz-969m': {
    sources: [
      'https://ride-classic.com/sites/default/files/books/2020-09/ra-luaz-969m.rus_.pdf',
      'https://ride-classic.com/library/instrukciya-luaz-969m',
      'https://ride-classic.com/library/rukovodstvo-po-remontu-luaz-969m',
    ],
    secondary: [],
    unverified: [
      'redline',
      'ignition',
      'cooling',
      'years',
      'torqueRpm',
      'fuel',
      'valvesPerCyl',
    ],
  },
};
