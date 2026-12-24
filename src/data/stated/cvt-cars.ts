// Written by «node scripts/sources.ts write» from sources/: do not edit (docs/sources.md).

import type { Stated } from '../../shared/stated.ts';

export const STATED: Readonly<Record<string, Stated>> = {
  'subaru-forester-sj': {
    sources: [
      'https://s3.amazonaws.com/subarumedia.iconicweb.com/mediasite/specs/2017_Forester_specs-official.pdf',
      'https://archive.org/details/2014-2018-Subaru-Forester-SJ-Service-Manual',
    ],
    secondary: [],
    unverified: [
      'rear.propshaft.tubeWallMm',
      'rear.propshaft.ujoints',
      'rear.propshaft.centreBearing',
      'rear.propshaftLengthM',
      'halfshaft',
      'lockupKmh',
      'differential',
      'rear.differential',
      'finalDrive.kind',
      'wheelInertia',
    ],
  },
};
