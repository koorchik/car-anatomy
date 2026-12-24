// Written by «node scripts/sources.ts write» from sources/: do not edit (docs/sources.md).

import type { Stated } from '../../shared/stated.ts';
import type { BodyCarId } from '../ids.ts';

export const STATED: Readonly<Partial<Record<BodyCarId, Stated>>> = {
  'audi-q5-8r': {
    sources: [],
    secondary: [
      'https://www.auto-motor-und-sport.de/test/audi-q5-2-0-tfsi-quattro/technische-daten/',
    ],
    unverified: [],
  },
  'audi-q5-fy': {
    sources: [
      'https://uploads.audi-mediacenter.com/system/production/car_motorizations/1120/file_de/cea98844230377952a6f24d0db8d613766f88572/TD-Audi-Q5-45-TFSI-quattro-S_tronic-195kW-MHEV_240402.pdf',
    ],
    secondary: [],
    unverified: [],
  },
  'porsche-macan-95b': {
    sources: [
      'https://newsroom.porsche.com/dam/jcr:b47ff7c0-5982-4f32-8831-b3eda1ad486e/PAG_Macan_TD_EN.pdf',
      'https://newsroom.porsche.com/dam/jcr:ad3f096e-4983-4ade-8298-51a9e739327b/PAG_Macan_EN.pdf',
    ],
    secondary: [],
    unverified: [],
  },
};
