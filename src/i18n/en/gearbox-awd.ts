// English for the gearboxes of the four-wheel-drive cars (src/data/gearboxes/awd.ts), by record id. They have no page of their own.

import type { GearboxTextEn } from './apply-gearbox.ts';

export const GEARBOX_AWD_EN: Record<string, GearboxTextEn> = {
  'audi-0b5': {
    verifyNote:
      'The ratios 3.69 / 2.24 / 1.56 / 1.18 / 0.92 / 0.74 / 0.62, reverse 2.94 and the final drive 4.66 come from the data table of an auto motor und sport test. The service table of the 0B5 for the Q5 2.0 TFSI gives them to more places and with the teeth: 13/48, 21/47, 34/53, 40/47, 47/43, 51/38, 60/37 and an 18/53 reverse. ' +
      'That the odd gears sit on the solid shaft and the even ones and reverse on the hollow one, and the order of the gears, 4, 6, 2, R, 1, 3, 7, 5, come from an Audi text of 2008, which we read in a copy. ' +
      'We picked the model’s teeth before we read that table, so only first and reverse agree with it. The modules, helix angles, the 90 mm center distance, the single output shaft, the sleeves and the clutch plates are our reconstruction too. It gives every ratio to the last published digit, and a 42/9 final drive gives 4.67. Audi’s third and reverse have triple-cone synchronizers; the model has double-cone ones.',
  },
  'audi-0cj': {
    verifyNote:
      'The ratios 3.188 / 2.190 / 1.517 / 1.057 / 0.738 / 0.557 / 0.433, reverse 2.750 and the final drive 5.302 come from Audi’s data sheet of the Q5 45 TFSI quattro S tronic (April 2024). ' +
      'The gearbox code 0CJ is named in an Audi service bulletin on quattro ultra. ' +
      'Audi does not publish the tooth counts, the shafts or the order of the gears. All of that is our reconstruction, modeled on the earlier 0B5: a single output shaft and a 90 mm center distance. It gives five of the gears and reverse to within 0.1%, sixth to 0.2% and seventh (19/44) to 0.3%, and a 53/10 final drive gives 5.300.',
  },
  'porsche-macan-pdk': {
    verifyNote:
      'The ratios 3.69 / 2.15 / 1.41 / 1.03 / 0.79 / 0.63 / 0.52, reverse 2.94 and the rear axle’s final drive 4.67 come from Porsche’s technical data for the Macan (August 2021). ' +
      'Porsche does not publish the front final drive, the tooth counts, the shafts or the order of the gears. The reconstruction is ours: a single output shaft, a 90 mm center distance and the gears in the order of Audi’s 0B5. It gives every ratio to the last published digit. We chose the front pair, 61/13 (4.69), so that both axles turn almost alike on their tires.',
  },
};
