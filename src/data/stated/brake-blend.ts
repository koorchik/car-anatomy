// Written by «node scripts/sources.ts write» from sources/: do not edit (docs/sources.md).

import type { Stated } from '../../shared/stated.ts';
import type { BodyCarId } from '../ids.ts';

export const STATED: Readonly<Partial<Record<BodyCarId, Stated>>> = {
  'tesla-model-3-lr-awd': {
    sources: [
      'https://www.tesla.cn/ownersmanual/2017_2023_model3/en_cn/GUID-E414862C-CFA1-4A0B-9548-BE21C32CAA58.html',
      'https://dis.epa.gov/otaqpub/display_file.jsp?docid=46969&flag=1',
    ],
    secondary: [],
    unverified: [],
  },
};
