// Written by «node scripts/sources.ts write» from sources/: do not edit (docs/sources.md).

import type { Stated } from '../../shared/stated.ts';
import type { BodyCarId } from '../ids.ts';

export const STATED: Readonly<Partial<Record<BodyCarId, Stated>>> = {
  'tesla-model-3-lr-awd': {
    sources: [
      'https://www.tesla.cn/ownersmanual/2017_2023_model3/en_cn/GUID-56562137-FC31-4110-A13C-9A9FC6657BF0.html',
      'https://web.archive.org/web/20190711213232/https://www.tesla.com/en_EU/model3',
      'https://www.tesla.cn/ownersmanual/2017_2023_model3/en_cn/GUID-FDDB10EF-FFA9-46EB-B8CC-03614AE92B6B.html',
      'https://static.nhtsa.gov/nhtsa/downloads/Safercar/Safercar_data.csv',
      'https://www.epa.gov/sites/default/files/2018-10/18tstcar-2018-10-24.xlsx',
      'https://res.cloudinary.com/adacde/image/upload/v1571751244/ADAC-eV/KOR/Text/PDF/Tesla_Model_3_Long_Range_AWD_ybki8e.pdf',
    ],
    secondary: [],
    unverified: [
      'years',
      'motorCodes',
      'body.cgHeightM',
      'published.vmaxLimited',
      'dimensions.profile',
    ],
  },
};
