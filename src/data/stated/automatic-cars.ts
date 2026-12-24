// Written by «node scripts/sources.ts write» from sources/: do not edit (docs/sources.md).

import type { Stated } from '../../shared/stated.ts';
import type { BodyCarId } from '../ids.ts';

export const STATED: Readonly<Partial<Record<BodyCarId, Stated>>> = {
  'toyota-gr-supra-a90': {
    sources: [
      'https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/240429-GR-Supra-Tech-Specs.pdf',
    ],
    secondary: [],
    unverified: [
      'differential',
      'driveline.diffOutputs',
      'driveline.propshaft',
      'finalDrive.kind',
      'dynamics.propshaft',
      'dynamics.halfshaft',
      'dynamics.wheelInertia',
    ],
  },
};
