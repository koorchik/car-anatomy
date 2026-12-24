// Written by «node scripts/sources.ts write» from sources/: do not edit (docs/sources.md).

import type { Stated } from '../../shared/stated.ts';
import type { BodyCarId } from '../ids.ts';

export const STATED: Readonly<Partial<Record<BodyCarId, Stated>>> = {
  'toyota-prius-xw30': {
    sources: [
      'https://web.archive.org/web/20101226001731/http://pressroom.toyota.com/pr/tms/toyota/document/10_Prius_Product_Info_final.pdf',
      'https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/Prius-gen3-UK-launch-pack-2009.pdf',
      'https://info.ornl.gov/sites/publications/Files/Pub26762.pdf',
    ],
    secondary: [],
    unverified: [
      'battery.maxChargeKw',
      'battery.socMin',
      'battery.socMax',
      'battery.socStart',
      'control.engineMaxRpm',
      'damper',
      'differential',
      'halfshaft',
      'wheelInertia',
    ],
  },
};
