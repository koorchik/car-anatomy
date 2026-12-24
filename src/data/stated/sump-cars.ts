// Written by «node scripts/sources.ts write» from sources/: do not edit (docs/sources.md).

import type { Stated } from '../../shared/stated.ts';
import type { BodyCarId } from '../ids.ts';

export const STATED: Readonly<Partial<Record<BodyCarId, Stated>>> = {
  'chevrolet-camaro-ss-gen6': {
    sources: [
      'https://gm-techlink.com/wp-content/uploads/2024/11/TechLink-engine-oil-capacities-2024_B.pdf',
    ],
    secondary: [],
    unverified: [
      'well',
    ],
  },
  'subaru-wrx-sti-va': {
    sources: [],
    secondary: [],
    unverified: [
      'well',
    ],
  },
  'civic-type-r-fk8': {
    sources: [],
    secondary: [],
    unverified: [
      'well',
    ],
  },
  'porsche-cayman-s-981': {
    sources: [
      'https://www.stuttcars.com/wp-content/uploads/2021/05/Cayman-981-2012-10-EN-2.pdf',
    ],
    secondary: [
      'https://automotivetechinfo.com/wp-content/uploads/2018/11/Evolution-of-Porsche-Oiling-System-Part-2.pdf',
    ],
    unverified: [
      'well',
    ],
  },
  'porsche-911-gt3-991-2': {
    sources: [
      'https://www.stuttcars.com/wp-content/uploads/2021/05/Porsche_US-911GT3_2018.pdf',
    ],
    secondary: [],
    unverified: [],
  },
  'chevrolet-corvette-z06-c8': {
    sources: [
      'https://gm-techlink.com/wp-content/uploads/2026/02/TechLink-engine-oil-capacities-2026_B.pdf',
    ],
    secondary: [],
    unverified: [],
  },
  'porsche-911-carrera-t-992': {
    sources: [
      'https://newsroom.porsche.com/dam/jcr:f50e6bb0-6e82-4062-b167-532afdf23ac9/992%20911%20Carrera%20T%20Technical%20Specifications.pdf',
    ],
    secondary: [],
    unverified: [
      'well',
    ],
  },
  'porsche-718-cayman-gt4': {
    sources: [
      'https://newsroom.porsche.com/dam/jcr:a6e80e45-d9d7-4cb8-a43d-16a6da449e0b/2020_718_Cayman_GT4_and_718_Spyder_tech_specs.pdf.PDF',
    ],
    secondary: [],
    unverified: [
      'well',
    ],
  },
};
