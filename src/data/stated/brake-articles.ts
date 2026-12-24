// Written by «node scripts/sources.ts write» from sources/: do not edit (docs/sources.md).

import type { Stated } from '../../shared/stated.ts';

export const STATED: Readonly<Record<string, Stated>> = {
  'blended': {
    sources: [
      'https://www.tesla.cn/ownersmanual/2017_2023_model3/en_cn/GUID-E414862C-CFA1-4A0B-9548-BE21C32CAA58.html',
      'https://service.tesla.com/docs/Model3/ServiceManual/en-us/GUID-0CE8F156-928A-4338-A693-CF6EEB9055E6.html',
      'https://service.tesla.com/docs/Model3/ServiceManual/en-us/GUID-242044A0-A455-4E05-A408-E9702C8BB268.html',
      'https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/Prius-gen3-UK-launch-pack-2009.pdf',
      'https://www.tesla.cn/ownersmanual/2017_2023_model3/en_cn/GUID-3DFFB071-C0F6-474D-8A45-17BE1A006365.html',
      'https://www.mlit.go.jp/common/001003914.pdf',
    ],
    secondary: [
      'https://automotivetechinfo.com/wp-content/uploads/2022/04/Understanding-the-Toyota-Hybrid-Braking-System.pdf',
    ],
    unverified: [],
  },
  'drum': {
    sources: [
      'https://ride-classic.com/library/rukovodstvo-po-remontu-luaz-969m',
      'https://ride-classic.com/library/instrukciya-luaz-969m',
    ],
    secondary: [
      'https://uk.wikipedia.org/wiki/%D0%97%D0%90%D0%97-1102',
    ],
    unverified: [],
  },
  'fixed': {
    sources: [
      'https://newsroom.porsche.com/dam/jcr:9d3bf006-e826-425e-9e0f-ed340ac1dca4/Press_Kit_2020_718_Spyder_Cayman_GT4.pdf.PDF',
      'https://newsroom.porsche.com/dam/jcr:025790c8-dd18-4c32-a87f-eeaaa9c09113/PAG-718-cayman-gt4-rs-EN.pdf',
      'https://www.ecfr.gov/current/title-49/section-571.135',
    ],
    secondary: [
      'https://www.auto-motor-und-sport.de/test/porsche-718-cayman-gt4-bremsentest/',
    ],
    unverified: [],
  },
  'floating': {
    sources: [
      'https://historicdb.fia.com/sites/default/files/car_attachment/1662735601/homologation_form_number_5327_group_a.pdf',
    ],
    secondary: [
      'https://uk.wikipedia.org/wiki/%D0%97%D0%90%D0%97-1102',
    ],
    unverified: [],
  },
};
